import { slidingWindow, SlidingWindowResult } from './slidingWindow';
import {
  GLOBAL_LIMIT,
  GLOBAL_WINDOW,
  BURST_LIMIT,
  BURST_WINDOW,
  ENDPOINT_LIMITS,
} from '../config/rateLimits';

export type RateLimitTier = 'burst' | 'global' | 'endpoint';

export interface TierResult {
  tier:           RateLimitTier;
  result:         SlidingWindowResult;
  endpointLabel?: string;
}

export interface ThreeTierResult {
  breach:   TierResult | null;
  global:   SlidingWindowResult;
  burst:    SlidingWindowResult;
  endpoint: SlidingWindowResult | null;
}

function burstKey(apiKeyId: string): string {
  return `rl:burst:${apiKeyId}`;
}

function globalKey(tenantId: string): string {
  return `rl:global:${tenantId}`;
}

function endpointKey(tenantId: string, routeKey: string): string {
  const safe = routeKey.replace(/[^a-zA-Z0-9_\-:/]/g, '_');
  return `rl:endpoint:${tenantId}:${safe}`;
}

export async function checkAllTiers(
  tenantId:  string,
  apiKeyId:  string,
  routeKey:  string
): Promise<ThreeTierResult> {
  const burstResult = await slidingWindow(
    burstKey(apiKeyId),
    BURST_LIMIT,
    BURST_WINDOW
  );

  if (!burstResult.allowed) {
    const globalResult = await slidingWindow(
      globalKey(tenantId),
      GLOBAL_LIMIT,
      GLOBAL_WINDOW
    );
    return {
      breach:   { tier: 'burst', result: burstResult },
      global:   globalResult,
      burst:    burstResult,
      endpoint: null,
    };
  }

  const globalResult = await slidingWindow(
    globalKey(tenantId),
    GLOBAL_LIMIT,
    GLOBAL_WINDOW
  );

  if (!globalResult.allowed) {
    return {
      breach:   { tier: 'global', result: globalResult },
      global:   globalResult,
      burst:    burstResult,
      endpoint: null,
    };
  }

  const endpointConfig = ENDPOINT_LIMITS[routeKey];

  if (!endpointConfig) {
    return {
      breach:   null,
      global:   globalResult,
      burst:    burstResult,
      endpoint: null,
    };
  }

  const endpointResult = await slidingWindow(
    endpointKey(tenantId, routeKey),
    endpointConfig.limit,
    endpointConfig.windowMs
  );

  if (!endpointResult.allowed) {
    return {
      breach: {
        tier:          'endpoint',
        result:        endpointResult,
        endpointLabel: endpointConfig.description,
      },
      global:   globalResult,
      burst:    burstResult,
      endpoint: endpointResult,
    };
  }

  return {
    breach:   null,
    global:   globalResult,
    burst:    burstResult,
    endpoint: endpointResult,
  };
}