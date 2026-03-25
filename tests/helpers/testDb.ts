import { Pool } from 'pg';
import argon2 from 'argon2';
import { randomBytes } from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const DATABASE_URL =
  process.env['DATABASE_URL'] ??
  'postgresql://postgres:postgres@localhost:5434/multitenant_api';

export const testPool = new Pool({ connectionString: DATABASE_URL });

export async function createTestTenant(
  name   = 'Test Tenant',
  slug?: string
): Promise<{ id: string; name: string; slug: string }> {
  const resolvedSlug =
    slug ?? `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const result = await testPool.query<{ id: string; name: string; slug: string }>(
    `INSERT INTO tenants (name, slug)
     VALUES ($1, $2)
     RETURNING id, name, slug`,
    [name, resolvedSlug]
  );
  return result.rows[0]!;
}

export async function cleanupTenant(tenantId: string): Promise<void> {
  const client = await testPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_no_delete');
    await client.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_no_update');
    await client.query('DELETE FROM audit_logs         WHERE tenant_id = $1', [tenantId]);
    await client.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_no_delete');
    await client.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_no_update');
    await client.query('DELETE FROM email_delivery_log WHERE tenant_id = $1', [tenantId]);
    await client.query('DELETE FROM rate_limit_events  WHERE tenant_id = $1', [tenantId]);
    await client.query('DELETE FROM tenants            WHERE id        = $1', [tenantId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.warn(`[testDb] Cleanup failed for tenant ${tenantId}:`, err);
  } finally {
    client.release();
  }
}

export async function createTestUser(params: {
  tenantId:   string;
  email?:     string;
  name?:      string;
  role?:      'owner' | 'member';
  invitedBy?: string;
}): Promise<{
  id: string; tenant_id: string; email: string;
  name: string; role: string; is_active: boolean;
}> {
  const email = params.email ?? `test-${Date.now()}@example.com`;
  const name  = params.name  ?? 'Test User';
  const role  = params.role  ?? 'member';

  const result = await testPool.query(
    `INSERT INTO users (tenant_id, email, name, role, invited_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, tenant_id, email, name, role, is_active`,
    [params.tenantId, email, name, role, params.invitedBy ?? null]
  );
  return result.rows[0]!;
}

export function generateTestRawKey(): string {
  return 'mta_' + randomBytes(24).toString('base64url');
}

export async function createTestApiKey(params: {
  tenantId: string;
  userId:   string;
  status?:  'active' | 'rotating' | 'revoked';
}): Promise<{ id: string; raw_key: string; key_prefix: string }> {
  const rawKey    = generateTestRawKey();
  const keyHash   = await argon2.hash(rawKey, { type: argon2.argon2id });
  const keyPrefix = rawKey.slice(0, 16);
  const status    = params.status ?? 'active';

  const result = await testPool.query<{ id: string }>(
    `INSERT INTO api_keys (tenant_id, user_id, key_hash, key_prefix, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [params.tenantId, params.userId, keyHash, keyPrefix, status]
  );
  return { id: result.rows[0]!.id, raw_key: rawKey, key_prefix: keyPrefix };
}

export interface TestFixture {
  tenant:    { id: string; name: string; slug: string };
  owner:     { id: string; email: string; name: string; role: string };
  member:    { id: string; email: string; name: string; role: string };
  ownerKey:  { id: string; raw_key: string };
  memberKey: { id: string; raw_key: string };
}

export async function createFullFixture(suffix = ''): Promise<TestFixture> {
  const label  = suffix || Date.now().toString();
  const tenant = await createTestTenant(`Test Tenant ${label}`);

  const owner = await createTestUser({
    tenantId: tenant.id,
    email:    `owner-${label}@example.com`,
    name:     'Test Owner',
    role:     'owner',
  });

  const member = await createTestUser({
    tenantId:  tenant.id,
    email:     `member-${label}@example.com`,
    name:      'Test Member',
    role:      'member',
    invitedBy: owner.id,
  });

  const ownerKey  = await createTestApiKey({ tenantId: tenant.id, userId: owner.id });
  const memberKey = await createTestApiKey({ tenantId: tenant.id, userId: member.id });

  return {
    tenant,
    owner:     { id: owner.id,  email: owner.email,  name: owner.name,  role: owner.role },
    member:    { id: member.id, email: member.email, name: member.name, role: member.role },
    ownerKey:  { id: ownerKey.id,  raw_key: ownerKey.raw_key },
    memberKey: { id: memberKey.id, raw_key: memberKey.raw_key },
  };
}

export async function closeTestDb(): Promise<void> {
  await testPool.end();
}
