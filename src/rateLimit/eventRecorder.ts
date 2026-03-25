import pool from '../../db/pool';
import redis from '../config/redis';
import { SlidingWindowResult } from './slidingWindow';
import { RateLimitTier } from './tierChecker';
import { GLOBAL_LIMIT } from '../config/rateLimits';


export function recordBreach(params: {
  tenantId:  string;
  apiKeyId:  string;
  tier:      RateLimitTier;
  endpoint:  string | null;
  result:    SlidingWindowResult;
}): void {
  const { tenantId, apiKeyId, tier, endpoint, result } = params;

  pool
    .query(
      `INSERT INTO rate_limit_events
         (tenant_id, api_key_id, tier, endpoint, limit_value, actual_count, warning_sent)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
      [tenantId, apiKeyId, tier, endpoint, result.limit, result.current]
    )
    .catch((err: Error) =>
      console.error('[rateLimit] Failed to record breach event:', err.message)
    );
}


function warningDebounceKey(tenantId: string): string {
  return `rl:warning_sent:${tenantId}`;
}

export async function checkAndWarnAt80Percent(params: {
  tenantId:     string;
  apiKeyId:     string;
  globalResult: SlidingWindowResult;
}): Promise<void> {
  const { tenantId, apiKeyId, globalResult } = params;

  const pct = globalResult.current / GLOBAL_LIMIT;
  if (pct < 0.8) return;

  const alreadySent = await redis.get(warningDebounceKey(tenantId));
  if (alreadySent) return;

  await redis.set(warningDebounceKey(tenantId), '1', 'EX', 3600);

  pool
    .query(
      `INSERT INTO rate_limit_events
         (tenant_id, api_key_id, tier, endpoint, limit_value, actual_count, warning_sent)
       VALUES ($1, $2, 'global', NULL, $3, $4, TRUE)`,
      [tenantId, apiKeyId, GLOBAL_LIMIT, globalResult.current]
    )
    .catch((err: Error) =>
      console.error('[rateLimit] Failed to record warning event:', err.message)
    );

  import('../queue/emailQueue')
    .then(({ enqueueEmail }) =>
      enqueueEmail({
        type:      'rateLimitWarning',
        tenantId,
        recipient: '',  
        
        payload: {
          currentCount: globalResult.current,
          limit:        GLOBAL_LIMIT,
          percentage:   Math.round(pct * 100),
          resetAt:      new Date(globalResult.resetAt * 1000).toISOString(),
        },
      })
    )
    .catch((err: Error) =>
      console.error('[rateLimit] Failed to enqueue warning email:', err.message)
    );
}