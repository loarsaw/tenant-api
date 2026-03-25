import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

const REDIS_URL = process.env['REDIS_URL'] ?? 'redis://localhost:6380';

export const testRedis = new Redis(REDIS_URL, {
  lazyConnect:          true,
  maxRetriesPerRequest: 3,
});

export async function flushRateLimitKeys(params: {
  tenantId?: string;
  apiKeyId?: string;
}): Promise<void> {
  const patterns: string[] = [];

  if (params.tenantId) {
    patterns.push(`rl:global:${params.tenantId}`);
    patterns.push(`rl:endpoint:${params.tenantId}:*`);
    patterns.push(`rl:warning_sent:${params.tenantId}`);
  }

  if (params.apiKeyId) {
    patterns.push(`rl:burst:${params.apiKeyId}`);
  }

  for (const pattern of patterns) {
    if (pattern.includes('*')) {
      const keys = await testRedis.keys(pattern);
      if (keys.length > 0) {
        await testRedis.del(...keys);
      }
    } else {
      await testRedis.del(pattern);
    }
  }
}

export async function flushAllRateLimitKeys(): Promise<void> {
  const keys = await testRedis.keys('rl:*');
  if (keys.length > 0) {
    await testRedis.del(...keys);
  }
}

export async function flushTestKeys(): Promise<void> {
  const keys = await testRedis.keys('test:*');
  if (keys.length > 0) {
    await testRedis.del(...keys);
  }
}

export async function closeTestRedis(): Promise<void> {
  await testRedis.quit();
}
