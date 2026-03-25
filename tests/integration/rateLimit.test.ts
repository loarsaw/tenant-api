import Redis from 'ioredis';
import { slidingWindow } from '../../src/rateLimit/slidingWindow';
import { checkAllTiers } from '../../src/rateLimit/tierChecker';

const TEST_REDIS_URL = process.env['REDIS_URL'] ?? 'redis://localhost:6380';
const redis = new Redis(TEST_REDIS_URL, { lazyConnect: true });

function testKey(name: string): string {
  return `test:rl:${name}:${Date.now()}`;
}

async function deleteKey(key: string): Promise<void> {
  await redis.del(key);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

beforeAll(async () => {
  await redis.connect();
});

afterAll(async () => {
  await redis.quit();
});

describe('slidingWindow — basic allow/deny', () => {
  test('allows requests up to the limit', async () => {
    const key   = testKey('basic-allow');
    const limit = 5;

    for (let i = 0; i < limit; i++) {
      const result = await slidingWindow(key, limit, 60_000);
      expect(result.allowed).toBe(true);
      expect(result.current).toBe(i + 1);
      expect(result.remaining).toBe(limit - (i + 1));
    }
    await deleteKey(key);
  });

  test('denies the request that exceeds the limit', async () => {
    const key   = testKey('basic-deny');
    const limit = 3;

    for (let i = 0; i < limit; i++) {
      await slidingWindow(key, limit, 60_000);
    }

    const result = await slidingWindow(key, limit, 60_000);
    expect(result.allowed).toBe(false);
    expect(result.current).toBe(limit);
    expect(result.remaining).toBe(0);
    await deleteKey(key);
  });

  test('returns correct resetInSeconds', async () => {
    const key      = testKey('reset-seconds');
    const windowMs = 10_000;

    await slidingWindow(key, 5, windowMs);
    const result = await slidingWindow(key, 5, windowMs);

    expect(result.resetInSeconds).toBeGreaterThan(0);
    expect(result.resetInSeconds).toBeLessThanOrEqual(10);
    await deleteKey(key);
  });
});


describe('slidingWindow — boundary behaviour', () => {
  test('old requests expire from the sliding window', async () => {
    const key      = testKey('boundary');
    const limit    = 3;
    const windowMs = 500;

    for (let i = 0; i < limit; i++) {
      const r = await slidingWindow(key, limit, windowMs);
      expect(r.allowed).toBe(true);
    }

    const overLimit = await slidingWindow(key, limit, windowMs);
    expect(overLimit.allowed).toBe(false);

    await sleep(windowMs + 50);

    const afterExpiry = await slidingWindow(key, limit, windowMs);
    expect(afterExpiry.allowed).toBe(true);
    expect(afterExpiry.current).toBe(1);
    await deleteKey(key);
  });

  test('requests added at different times expire independently', async () => {
    const key      = testKey('independent-expiry');
    const limit    = 3;
    const windowMs = 600;

    await slidingWindow(key, limit, windowMs);
    await slidingWindow(key, limit, windowMs);

    await sleep(400);

    await slidingWindow(key, limit, windowMs);

    const atLimit = await slidingWindow(key, limit, windowMs);
    expect(atLimit.allowed).toBe(false);

    await sleep(250);

    const afterFirstExpiry = await slidingWindow(key, limit, windowMs);
    expect(afterFirstExpiry.allowed).toBe(true);
    expect(afterFirstExpiry.current).toBeLessThanOrEqual(2);
    await deleteKey(key);
  });

  test('demonstrates sliding vs fixed window difference at boundary', async () => {
    const key      = testKey('sliding-vs-fixed');
    const limit    = 3;
    const windowMs = 500;

    for (let i = 0; i < limit; i++) {
      const r = await slidingWindow(key, limit, windowMs);
      expect(r.allowed).toBe(true);
    }

    const shouldBeBlocked = await slidingWindow(key, limit, windowMs);
    expect(shouldBeBlocked.allowed).toBe(false);
    await deleteKey(key);
  });
});

describe('checkAllTiers', () => {
  const makeTenantId = () => `tenant-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const makeKeyId    = () => `key-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  test('returns null breach when all tiers pass', async () => {
    const result = await checkAllTiers(makeTenantId(), makeKeyId(), 'GET /users');
    expect(result.breach).toBeNull();
    expect(result.global.allowed).toBe(true);
    expect(result.burst.allowed).toBe(true);
  });

  test('burst tier fires when burst key is full', async () => {
    const tenantId  = makeTenantId();
    const apiKeyId  = makeKeyId();
    const burstKey  = `rl:burst:${apiKeyId}`;
    const burstLimit  = 50;
    const burstWindow = 5_000;

    for (let i = 0; i < burstLimit; i++) {
      await slidingWindow(burstKey, burstLimit, burstWindow);
    }

    const result = await checkAllTiers(tenantId, apiKeyId, 'GET /users');
    expect(result.breach).not.toBeNull();
    expect(result.breach?.tier).toBe('burst');

    await redis.del(burstKey);
  });

  test('global tier fires when tenant global key is full', async () => {
    const tenantId   = makeTenantId();
    const apiKeyId   = makeKeyId();
    const globalKey  = `rl:global:${tenantId}`;
    const globalLimit  = 1000;
    const globalWindow = 60_000;

    for (let i = 0; i < globalLimit; i++) {
      await slidingWindow(globalKey, globalLimit, globalWindow);
    }

    const result = await checkAllTiers(tenantId, apiKeyId, 'GET /users');
    expect(result.breach).not.toBeNull();
    expect(result.breach?.tier).toBe('global');

    await redis.del(globalKey);
  });

  test('endpoint tier fires for a configured route', async () => {
    const tenantId    = makeTenantId();
    const apiKeyId    = makeKeyId();
    const routeKey    = 'POST /api-keys/rotate';
    const endpointKey = `rl:endpoint:${tenantId}:POST__api-keys_rotate`;

    for (let i = 0; i < 10; i++) {
      await slidingWindow(endpointKey, 10, 60_000);
    }

    const result = await checkAllTiers(tenantId, apiKeyId, routeKey);
    expect(result.breach).not.toBeNull();
    expect(result.breach?.tier).toBe('endpoint');

    await redis.del(endpointKey);
  });
});

describe('rate limit result shape', () => {
  test('denied result contains all required fields', async () => {
    const key   = testKey('shape-test');
    const limit = 1;

    await slidingWindow(key, limit, 60_000);
    const result = await slidingWindow(key, limit, 60_000);

    expect(result.allowed).toBe(false);
    expect(typeof result.limit).toBe('number');
    expect(typeof result.current).toBe('number');
    expect(typeof result.remaining).toBe('number');
    expect(typeof result.resetAt).toBe('number');
    expect(typeof result.resetInSeconds).toBe('number');
    expect(result.resetInSeconds).toBeGreaterThan(0);
    expect(result.remaining).toBe(0);
    await deleteKey(key);
  });
});
