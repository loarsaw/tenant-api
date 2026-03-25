import { Request, Response } from 'express';
import { checkDbHealth } from '../../../db/pool';
import { checkRedisHealth } from '../../config/redis';
import { getAverageResponseTime, getRequestCount } from '../../utils/responseTime';
import { emailQueue } from '../../queue/emailQueue';
import { deadLetterQueue } from '../../queue/deadLetterQueue';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const startedAt = Date.now();

  
  const [dbHealthy, redisHealthy, emailQueueCounts, dlqCounts] =
    await Promise.allSettled([
      checkDbHealth(),
      checkRedisHealth(),
      emailQueue.getJobCounts('waiting', 'active', 'delayed', 'failed'),
      deadLetterQueue.getJobCounts('waiting', 'failed'),
    ]);

  const db    = dbHealthy.status    === 'fulfilled' && dbHealthy.value;
  const redis = redisHealthy.status === 'fulfilled' && redisHealthy.value;

  const queueCounts = emailQueueCounts.status === 'fulfilled'
    ? emailQueueCounts.value
    : { waiting: -1, active: -1, delayed: -1, failed: -1 };

  const dlq = dlqCounts.status === 'fulfilled'
    ? dlqCounts.value
    : { waiting: -1, failed: -1 };

  const avgResponseTime = getAverageResponseTime();
  const requestCount    = getRequestCount();

  
  const allHealthy = db && redis;
  const status     = allHealthy ? 'healthy' : 'degraded';

  const body = {
    status,
    timestamp:   new Date().toISOString(),
    uptime:      Math.floor(process.uptime()),   
    uptimeHuman: formatUptime(process.uptime()),
    checks: {
      database: {
        status:  db    ? 'up' : 'down',
        healthy: db,
      },
      redis: {
        status:  redis ? 'up' : 'down',
        healthy: redis,
      },
      emailQueue: {
        status:  'up',
        pending: (queueCounts.waiting ?? 0) + (queueCounts.active ?? 0) + (queueCounts.delayed ?? 0),
        failed:  queueCounts.failed  ?? 0,
        active:  queueCounts.active  ?? 0,
        delayed: queueCounts.delayed ?? 0,
      },
      deadLetterQueue: {
        depth: (dlq.waiting ?? 0) + (dlq.failed ?? 0),
      },
    },
    performance: {
      avgResponseTimeMs:      avgResponseTime,
      requestsLast60Seconds:  requestCount,
      checkDurationMs:        Date.now() - startedAt,
    },
  };

  
  res.status(allHealthy ? 200 : 503).json({ data: body });
}





function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600)  / 60);
  const s = Math.floor(seconds % 60);

  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
