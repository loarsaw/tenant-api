import { Request, Response, NextFunction } from 'express';
import Redis from 'ioredis'; 
import { AppError } from '../utils/AppError';
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

interface RateLimitConfig {
  name: string;
  limit: number;
  windowMs: number;
  scope: 'tenant' | 'endpoint' | 'key';
}

async function checkSlidingWindow(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const windowStart = now - windowMs;

  const multi = redis.multi();
  multi.zremrangebyscore(key, 0, windowStart);
  multi.zadd(key, now, `${now}-${Math.random()}`);
  multi.zcard(key);
  multi.pexpire(key, windowMs);

  const results = await multi.exec();
  const currentCount = (results?.[2][1] as number) || 0;

  const oldestTimestampResult = await redis.zrange(key, 0, 0, 'WITHSCORES');
  const oldestTimestamp = oldestTimestampResult.length > 0 ? parseInt(oldestTimestampResult[1]) : now;
  const resetInSeconds = Math.ceil((oldestTimestamp + windowMs - now) / 1000);

  return {
    limit,
    currentCount,
    remaining: Math.max(0, limit - currentCount),
    resetInSeconds: Math.max(0, resetInSeconds),
    isExceeded: currentCount > limit,
  };
}

export const rateLimit = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.tenant || !req.currentUser || !req.apiKey) {
     return next(AppError.unauthorized('Authentication context missing for rate limiting'));
     
  }

  const tenantId = req.tenant.id;
  const apiKeyId = req.apiKey.id;
  const endpoint = `${req.method}:${req.baseUrl}${req.path}`;

  const tiers: RateLimitConfig[] = [
    { name: 'Global', limit: 1000, windowMs: 60000, scope: 'tenant' },
    { name: 'Endpoint', limit: 200, windowMs: 60000, scope: 'endpoint' }, // Example limit
    { name: 'Burst', limit: 50, windowMs: 5000, scope: 'key' }
  ];

  try {
    for (const tier of tiers) {
      let redisKey = `rl:${tier.name.toLowerCase()}:`;

      if (tier.scope === 'tenant') redisKey += tenantId;
      if (tier.scope === 'endpoint') redisKey += `${tenantId}:${endpoint}`;
      if (tier.scope === 'key') redisKey += apiKeyId;

      const stats = await checkSlidingWindow(redisKey, tier.limit, tier.windowMs);

      res.setHeader('X-RateLimit-Limit', tier.limit);
      res.setHeader('X-RateLimit-Remaining', stats.remaining);
      res.setHeader('X-RateLimit-Reset', stats.resetInSeconds);

      if (stats.isExceeded) {
         res.status(429).json({
          error: 'Too Many Requests',
          message: `Rate limit exceeded for tier: ${tier.name}`,
          tier: tier.name,
          limit: tier.limit,
          current: stats.currentCount,
          retry_after_seconds: stats.resetInSeconds
        });
        return
      }
    }

    next();
  } catch (error) {
    console.error('Rate limit error:', error);
    next();
  }
};
