import { createHash, randomBytes } from 'crypto';
import { Pool } from 'pg';
import argon2 from 'argon2';
import dotenv from 'dotenv';

dotenv.config();

const DATABASE_URL = process.env['DATABASE_URL'];
if (!DATABASE_URL) {
  console.error('[seed] ERROR: DATABASE_URL is not set');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });

interface TenantRow {
  id: string;
  name: string;
  slug: string;
}

interface UserRow {
  id: string;
  tenant_id: string;
  email: string;
  name: string;
  role: 'owner' | 'member';
}

interface ApiKeyRow {
  id: string;
  tenant_id: string;
  user_id: string;
  raw_key: string;
}





function generateRawKey(): string {
  return 'mta_' + randomBytes(24).toString('base64url');
}

function keyPrefix(raw: string): string {
  
  return raw.slice(0, 16);
}

async function hashKey(raw: string): Promise<string> {
  return argon2.hash(raw, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}





function computeChainHash(entry: {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  actor_user_id: string | null;
  actor_key_id: string | null;
  actor_ip: string;
  previous_value: unknown;
  new_value: unknown;
  created_at: string;
  prev_hash: string;
}): string {
  const content = [
    entry.id,
    entry.action,
    entry.resource_type,
    entry.resource_id,
    entry.actor_user_id ?? '',
    entry.actor_key_id ?? '',
    entry.actor_ip,
    JSON.stringify(entry.previous_value ?? null),
    JSON.stringify(entry.new_value ?? null),
    entry.created_at,
    entry.prev_hash,
  ].join('|');

  return createHash('sha256').update(content).digest('hex');
}





async function seedTenants(client: import('pg').PoolClient): Promise<TenantRow[]> {
  const tenants = [
    { name: 'Acme Corp',   slug: 'acme-corp'  },
    { name: 'Globex Inc',  slug: 'globex-inc' },
  ];

  const rows: TenantRow[] = [];

  for (const t of tenants) {
    const result = await client.query<TenantRow>(
      `INSERT INTO tenants (name, slug)
       VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, slug`,
      [t.name, t.slug]
    );
    rows.push(result.rows[0]!);
    console.log(`[seed] Tenant: ${t.name} (${result.rows[0]!.id})`);
  }

  return rows;
}

async function seedUsers(
  client: import('pg').PoolClient,
  tenant: TenantRow
): Promise<UserRow[]> {
  const definitions = [
    { email: `owner@${tenant.slug}.example`,   name: `${tenant.name} Owner`,   role: 'owner'  as const },
    { email: `alice@${tenant.slug}.example`,   name: 'Alice',                  role: 'member' as const },
    { email: `bob@${tenant.slug}.example`,     name: 'Bob',                    role: 'member' as const },
  ];

  const rows: UserRow[] = [];

  for (const u of definitions) {
    const result = await client.query<UserRow>(
      `INSERT INTO users (tenant_id, email, name, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (tenant_id, email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, tenant_id, email, name, role`,
      [tenant.id, u.email, u.name, u.role]
    );
    rows.push(result.rows[0]!);
    console.log(`[seed]   User: ${u.name} (${u.role}) — ${u.email}`);
  }

  return rows;
}

async function seedApiKeys(
  client: import('pg').PoolClient,
  users: UserRow[],
  tenant: TenantRow
): Promise<ApiKeyRow[]> {
  const keys: ApiKeyRow[] = [];

  for (const user of users) {
    const raw = generateRawKey();
    const hash = await hashKey(raw);
    const prefix = keyPrefix(raw);

    const result = await client.query<{ id: string }>(
      `INSERT INTO api_keys (tenant_id, user_id, key_hash, key_prefix, status)
       VALUES ($1, $2, $3, $4, 'active')
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [tenant.id, user.id, hash, prefix]
    );

    
    let keyId: string;
    if (result.rows[0]) {
      keyId = result.rows[0].id;
      keys.push({ id: keyId, tenant_id: tenant.id, user_id: user.id, raw_key: raw });
    } else {
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM api_keys WHERE user_id = $1 AND status = $2',
        [user.id, 'active']
      );
      keyId = existing.rows[0]!.id;
      keys.push({ id: keyId, tenant_id: tenant.id, user_id: user.id, raw_key: '(existing — not shown)' });
    }
  }

  return keys;
}

async function seedAuditLog(
  client: import('pg').PoolClient,
  tenant: TenantRow,
  users: UserRow[],
  apiKeys: ApiKeyRow[]
): Promise<void> {
  const owner = users.find((u) => u.role === 'owner')!;
  const alice = users.find((u) => u.name === 'Alice')!;
  const bob   = users.find((u) => u.name === 'Bob')!;
  const ownerKey = apiKeys.find((k) => k.user_id === owner.id)!;

  
  const existing = await client.query(
    'SELECT COUNT(*) FROM audit_logs WHERE tenant_id = $1',
    [tenant.id]
  );
  if (parseInt((existing.rows[0] as { count: string }).count) > 0) {
    console.log(`[seed]   Audit log already seeded for ${tenant.name} — skipping`);
    return;
  }

  
  const baseTime = new Date('2024-01-15T09:00:00.000Z');
  const minute = 60_000;

  const entries: Array<{
    id: string;
    action: string;
    resource_type: string;
    resource_id: string;
    actor_user_id: string | null;
    actor_key_id: string | null;
    actor_ip: string;
    previous_value: unknown;
    new_value: unknown;
    created_at: string;
  }> = [
    {
      id: crypto.randomUUID(),
      action: 'TENANT_CREATED',
      resource_type: 'tenant',
      resource_id: tenant.id,
      actor_user_id: null,
      actor_key_id: null,
      actor_ip: '10.0.0.1',
      previous_value: null,
      new_value: { name: tenant.name, slug: tenant.slug },
      created_at: new Date(baseTime.getTime() + 0 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'USER_CREATED',
      resource_type: 'user',
      resource_id: owner.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '10.0.0.1',
      previous_value: null,
      new_value: { email: owner.email, role: 'owner' },
      created_at: new Date(baseTime.getTime() + 1 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'API_KEY_CREATED',
      resource_type: 'api_key',
      resource_id: ownerKey.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '10.0.0.1',
      previous_value: null,
      new_value: { key_prefix: ownerKey.id.slice(0, 8), status: 'active' },
      created_at: new Date(baseTime.getTime() + 2 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'USER_INVITED',
      resource_type: 'user',
      resource_id: alice.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '10.0.0.1',
      previous_value: null,
      new_value: { email: alice.email, role: 'member' },
      created_at: new Date(baseTime.getTime() + 3 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'USER_INVITED',
      resource_type: 'user',
      resource_id: bob.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '10.0.0.1',
      previous_value: null,
      new_value: { email: bob.email, role: 'member' },
      created_at: new Date(baseTime.getTime() + 4 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'USER_ROLE_CHANGED',
      resource_type: 'user',
      resource_id: alice.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '203.0.113.42',
      previous_value: { role: 'member' },
      new_value: { role: 'member' }, 
      created_at: new Date(baseTime.getTime() + 10 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'API_KEY_ROTATED',
      resource_type: 'api_key',
      resource_id: ownerKey.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '203.0.113.42',
      previous_value: { status: 'active' },
      new_value: { status: 'rotating', expires_at: new Date(baseTime.getTime() + 25 * minute).toISOString() },
      created_at: new Date(baseTime.getTime() + 20 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'API_KEY_EXPIRED',
      resource_type: 'api_key',
      resource_id: ownerKey.id,
      actor_user_id: null,
      actor_key_id: null,
      actor_ip: '10.0.0.1',
      previous_value: { status: 'rotating' },
      new_value: { status: 'revoked' },
      created_at: new Date(baseTime.getTime() + 35 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'TENANT_SETTINGS_UPDATED',
      resource_type: 'tenant',
      resource_id: tenant.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '198.51.100.7',
      previous_value: { name: tenant.name },
      new_value: { name: tenant.name },
      created_at: new Date(baseTime.getTime() + 60 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'USER_DEACTIVATED',
      resource_type: 'user',
      resource_id: bob.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '198.51.100.7',
      previous_value: { is_active: true },
      new_value: { is_active: false },
      created_at: new Date(baseTime.getTime() + 90 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'USER_REACTIVATED',
      resource_type: 'user',
      resource_id: bob.id,
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '198.51.100.7',
      previous_value: { is_active: false },
      new_value: { is_active: true },
      created_at: new Date(baseTime.getTime() + 120 * minute).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      action: 'API_KEY_CREATED',
      resource_type: 'api_key',
      resource_id: crypto.randomUUID(),
      actor_user_id: owner.id,
      actor_key_id: ownerKey.id,
      actor_ip: '203.0.113.42',
      previous_value: null,
      new_value: { status: 'active' },
      created_at: new Date(baseTime.getTime() + 150 * minute).toISOString(),
    },
  ];

  
  let prevHash = 'GENESIS';

  for (const entry of entries) {
    const chainHash = computeChainHash({ ...entry, prev_hash: prevHash });

    await client.query(
      `INSERT INTO audit_logs (
         id, tenant_id, actor_user_id, actor_key_id, actor_ip,
         action, resource_type, resource_id,
         previous_value, new_value,
         chain_hash, prev_hash, created_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        entry.id,
        tenant.id,
        entry.actor_user_id,
        entry.actor_key_id,
        entry.actor_ip,
        entry.action,
        entry.resource_type,
        entry.resource_id,
        entry.previous_value ? JSON.stringify(entry.previous_value) : null,
        entry.new_value ? JSON.stringify(entry.new_value) : null,
        chainHash,
        prevHash,
        entry.created_at,
      ]
    );

    prevHash = chainHash;
  }

  console.log(`[seed]   Audit log: ${entries.length} entries with valid chain for ${tenant.name}`);
}

async function seedRateLimitEvents(
  client: import('pg').PoolClient,
  tenant: TenantRow,
  apiKeys: ApiKeyRow[]
): Promise<void> {
  const ownerKey = apiKeys[0]!;
  const now = new Date();

  
  const events = [
    
    { tier: 'burst',    endpoint: null,         limit_value: 50,   actual_count: 52,   warning_sent: false, offset_minutes: 30 },
    { tier: 'burst',    endpoint: null,         limit_value: 50,   actual_count: 58,   warning_sent: false, offset_minutes: 45 },
    
    { tier: 'endpoint', endpoint: '/api/users', limit_value: 100,  actual_count: 103,  warning_sent: false, offset_minutes: 60 },
    
    { tier: 'global',   endpoint: null,         limit_value: 1000, actual_count: 812,  warning_sent: true,  offset_minutes: 90 },
    
    { tier: 'global',   endpoint: null,         limit_value: 1000, actual_count: 1003, warning_sent: false, offset_minutes: 95 },
  ];

  for (const e of events) {
    const createdAt = new Date(now.getTime() - e.offset_minutes * 60_000);
    await client.query(
      `INSERT INTO rate_limit_events
         (tenant_id, api_key_id, tier, endpoint, limit_value, actual_count, warning_sent, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        tenant.id,
        ownerKey.id,
        e.tier,
        e.endpoint,
        e.limit_value,
        e.actual_count,
        e.warning_sent,
        createdAt.toISOString(),
      ]
    );
  }

  console.log(`[seed]   Rate limit events: ${events.length} events for ${tenant.name}`);
}





async function main(): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    console.log('\n[seed] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('[seed] Starting database seed');
    console.log('[seed] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const tenants = await seedTenants(client);
    const allApiKeys: Array<ApiKeyRow & { tenant: TenantRow; user: UserRow }> = [];

    for (const tenant of tenants) {
      console.log(`\n[seed] ── ${tenant.name} ──`);
      const users = await seedUsers(client, tenant);
      const apiKeys = await seedApiKeys(client, users, tenant);
      await seedAuditLog(client, tenant, users, apiKeys);
      await seedRateLimitEvents(client, tenant, apiKeys);

      for (let i = 0; i < users.length; i++) {
        allApiKeys.push({ ...apiKeys[i]!, tenant, user: users[i]! });
      }
    }

    await client.query('COMMIT');

    
    console.log('\n[seed] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('[seed] API KEYS (save these — they will not be shown again)');
    console.log('[seed] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    for (const k of allApiKeys) {
      console.log(`  Tenant : ${k.tenant.name}`);
      console.log(`  User   : ${k.user.name} (${k.user.role})`);
      console.log(`  Email  : ${k.user.email}`);
      console.log(`  API Key: ${k.raw_key}`);
      console.log();
    }

    console.log('[seed] ✓ Seed complete\n');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[seed] ✗ Seed failed — rolled back:', err instanceof Error ? err.message : err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[seed] Fatal:', err);
  process.exit(1);
});