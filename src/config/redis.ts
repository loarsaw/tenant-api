import Redis from 'ioredis';
import { env } from './env';

const redis = new Redis(env.REDIS_URL, {
  retryStrategy(times: number) {
    const delay = Math.min(times * 200, 30_000);
    console.warn(`[redis] Reconnecting... attempt ${times}, delay ${delay}ms`);
    return delay;
  },
  lazyConnect: false,
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
});

redis.on('connect', () => {
  console.log('[redis] Connected');
});

redis.on('error', (err: Error) => {
  console.error('[redis] Error:', err.message);
});

redis.on('close', () => {
  console.warn('[redis] Connection closed');
});

export default redis;

export async function checkRedisHealth(): Promise<boolean> {
  try {
    await redis.ping();
    return true;
  } catch {
    return false;
  }
}