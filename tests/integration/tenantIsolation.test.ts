import request from 'supertest';
import { createApp } from '../../src/app';
import {
  createFullFixture,
  cleanupTenant,
  createTestUser,
  testPool,
  TestFixture,
} from '../helpers/testDb';
import { flushRateLimitKeys, testRedis } from '../helpers/testRedis';

const app = createApp();

let fixtureA: TestFixture;
let fixtureB: TestFixture;

beforeAll(async () => {
  await testRedis.connect();
  fixtureA = await createFullFixture('isolation-A');
  fixtureB = await createFullFixture('isolation-B');
});

afterAll(async () => {
  await cleanupTenant(fixtureA.tenant.id);
  await cleanupTenant(fixtureB.tenant.id);
  await flushRateLimitKeys({ tenantId: fixtureA.tenant.id });
  await flushRateLimitKeys({ tenantId: fixtureB.tenant.id });
  await testRedis.quit();
});

describe('User isolation', () => {
  test("Tenant A cannot see Tenant B's users", async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);

    expect(res.status).toBe(200);
    const userIds = res.body.data.map((u: { id: string }) => u.id);
    expect(userIds).toContain(fixtureA.owner.id);
    expect(userIds).not.toContain(fixtureB.owner.id);
    expect(userIds).not.toContain(fixtureB.member.id);
  });

  test("Tenant A cannot GET a Tenant B user by ID — returns 404", async () => {
    const res = await request(app)
      .get(`/users/${fixtureB.member.id}`)
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test("Tenant A cannot deactivate a Tenant B user", async () => {
    const res = await request(app)
      .delete(`/users/${fixtureB.member.id}`)
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);

    expect(res.status).toBe(404);
  });

  test("Tenant A cannot change a Tenant B user's role", async () => {
    const res = await request(app)
      .patch(`/users/${fixtureB.member.id}/role`)
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`)
      .send({ role: 'owner' });

    expect(res.status).toBe(404);
  });
});

describe('API key isolation', () => {
  test("Tenant A cannot list Tenant B's keys", async () => {
    const res = await request(app)
      .get('/api-keys')
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);

    expect(res.status).toBe(200);
    const keyIds = res.body.data.map((k: { id: string }) => k.id);
    expect(keyIds).not.toContain(fixtureB.ownerKey.id);
    expect(keyIds).not.toContain(fixtureB.memberKey.id);
  });

  test("Tenant A cannot revoke Tenant B's key", async () => {
    const res = await request(app)
      .delete(`/api-keys/${fixtureB.ownerKey.id}`)
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);

    expect(res.status).toBe(404);
  });

  test("Tenant B key still works after Tenant A tried to revoke it", async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${fixtureB.ownerKey.raw_key}`);

    expect(res.status).toBe(200);
  });
});


describe('Audit log isolation', () => {
  test("Tenant A audit log only contains Tenant A entries", async () => {
    const res = await request(app)
      .get('/audit')
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);

    expect(res.status).toBe(200);
    for (const entry of res.body.data) {
      expect(entry.tenant_id).toBe(fixtureA.tenant.id);
    }
  });
});


describe('Authentication rejection', () => {
  test('No Authorization header returns 401', async () => {
    const res = await request(app).get('/users');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test('Malformed key returns 401', async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', 'Bearer not_a_valid_key');
    expect(res.status).toBe(401);
  });

  test('Made-up key returns 401', async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', 'Bearer mta_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    expect(res.status).toBe(401);
  });

  test('Tenant B key accessing Tenant A resource returns 404', async () => {
    const res = await request(app)
      .get(`/users/${fixtureA.member.id}`)
      .set('Authorization', `Bearer ${fixtureB.ownerKey.raw_key}`);
    expect(res.status).toBe(404);
  });
});


describe('Role enforcement', () => {
  test('Member cannot invite a user', async () => {
    const res = await request(app)
      .post('/users/invite')
      .set('Authorization', `Bearer ${fixtureA.memberKey.raw_key}`)
      .send({ email: 'new@example.com', name: 'New', role: 'member' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('Member cannot rotate an API key', async () => {
    const res = await request(app)
      .post('/api-keys/rotate')
      .set('Authorization', `Bearer ${fixtureA.memberKey.raw_key}`);
    expect(res.status).toBe(403);
  });

  test('Member cannot revoke an API key', async () => {
    const res = await request(app)
      .delete(`/api-keys/${fixtureA.ownerKey.id}`)
      .set('Authorization', `Bearer ${fixtureA.memberKey.raw_key}`);
    expect(res.status).toBe(403);
  });

  test('Member cannot access the audit log', async () => {
    const res = await request(app)
      .get('/audit')
      .set('Authorization', `Bearer ${fixtureA.memberKey.raw_key}`);
    expect(res.status).toBe(403);
  });

  test('Member CAN list users', async () => {
    const res = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${fixtureA.memberKey.raw_key}`);
    expect(res.status).toBe(200);
  });

  test('Member CAN get a single user', async () => {
    const res = await request(app)
      .get(`/users/${fixtureA.owner.id}`)
      .set('Authorization', `Bearer ${fixtureA.memberKey.raw_key}`);
    expect(res.status).toBe(200);
  });
});

describe('Internal endpoint protection', () => {
  test('Tenant key cannot access /health', async () => {
    const res = await request(app)
      .get('/health')
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);
    expect(res.status).toBe(401);
  });

  test('Tenant key cannot access /metrics', async () => {
    const res = await request(app)
      .get('/metrics')
      .set('Authorization', `Bearer ${fixtureA.ownerKey.raw_key}`);
    expect(res.status).toBe(401);
  });

  test('Correct internal key can access /health', async () => {
    const internalKey =
      process.env['INTERNAL_API_KEY'] ?? 'dev_internal_secret_change_in_prod';
    const res = await request(app)
      .get('/health')
      .set('Authorization', `Bearer ${internalKey}`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBeDefined();
  });
});


describe('Error response shape', () => {
  test('All errors follow { error: { code, message } } shape', async () => {
    const responses = await Promise.all([
      request(app).get('/users'),
      request(app).get('/users').set('Authorization', 'Bearer bad_key'),
      request(app).get('/nonexistent-route'),
    ]);

    for (const res of responses) {
      expect(res.body).toHaveProperty('error');
      expect(res.body.error).toHaveProperty('code');
      expect(res.body.error).toHaveProperty('message');
      expect(typeof res.body.error.code).toBe('string');
      expect(typeof res.body.error.message).toBe('string');
    }
  });
});
