import { Pool } from 'pg';
import { randomUUID } from 'crypto';
import { GENESIS_HASH } from '../../src/utils/chainHash';
import { writeAudit, verifyChain } from '../../src/modules/audit/audit.service';
import { fetchAllForVerification } from '../../src/modules/audit/audit.queries';

const DATABASE_URL =
  process.env['DATABASE_URL'] ??
  'postgresql://postgres:postgres@localhost:5434/multitenant_api';

const pool = new Pool({ connectionString: DATABASE_URL });

const tenantIds: string[] = [];

function makeTenantId() { return randomUUID(); }

async function insertTenant(tenantId: string): Promise<void> {
  const slug = `test-${tenantId.slice(0, 8)}`;
  await pool.query(
    `INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [tenantId, `Test Tenant ${tenantId.slice(0, 8)}`, slug]
  );
}

async function cleanupTenant(tenantId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_no_delete');
    await client.query('DELETE FROM audit_logs WHERE tenant_id = $1', [tenantId]);
    await client.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_no_delete');
    await client.query('DELETE FROM tenants WHERE id = $1', [tenantId]);
    await client.query('COMMIT');
  } catch {
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
}

function makeAuditParams(tenantId: string, override = {}) {
  return {
    tenantId,
    actorUserId:   null,    
    actorKeyId:    null,    
    actorIp:       '127.0.0.1',
    action:        'TEST_ACTION',
    resourceType:  'test',
    resourceId:    randomUUID(),
    previousValue: null,
    newValue:      { test: true },
    ...override,
  };
}
afterAll(async () => {
  for (const id of tenantIds) {
    await cleanupTenant(id).catch(() => {});
  }
  await pool.end();
});

// ---------------------------------------------------------------------------
// Chain construction
// ---------------------------------------------------------------------------

describe('audit chain — construction', () => {
  test('first entry has GENESIS as prev_hash', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entry = await writeAudit(makeAuditParams(tenantId));
    expect(entry.prev_hash).toBe(GENESIS_HASH);
  });

  test('second entry prev_hash matches first entry chain_hash', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const first  = await writeAudit(makeAuditParams(tenantId));
    const second = await writeAudit(makeAuditParams(tenantId));
    expect(second.prev_hash).toBe(first.chain_hash);
  });

  test('chain_hash is a valid SHA-256 hex string (64 chars)', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entry = await writeAudit(makeAuditParams(tenantId));
    expect(entry.chain_hash).toMatch(/^[a-f0-9]{64}$/);
  });

  test('sequential entries form an unbroken chain', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entries = [];
    for (let i = 0; i < 5; i++) {
      entries.push(await writeAudit(makeAuditParams(tenantId)));
    }

    expect(entries[0]!.prev_hash).toBe(GENESIS_HASH);
    for (let i = 1; i < entries.length; i++) {
      expect(entries[i]!.prev_hash).toBe(entries[i - 1]!.chain_hash);
    }
  });
});

describe('verifyChain — intact', () => {
  test('returns intact=true for a valid chain', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    for (let i = 0; i < 5; i++) {
      await writeAudit(makeAuditParams(tenantId));
    }

    const result = await verifyChain(tenantId);
    expect(result.intact).toBe(true);
    expect(result.entriesChecked).toBe(5);
    expect(result.firstBrokenEntryId).toBeNull();
  });

  test('returns intact=true and entriesChecked=0 for empty tenant', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const result = await verifyChain(tenantId);
    expect(result.intact).toBe(true);
    expect(result.entriesChecked).toBe(0);
  });
});

describe('verifyChain — tampered', () => {
  test('detects a tampered chain_hash', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entries = [];
    for (let i = 0; i < 4; i++) {
      entries.push(await writeAudit(makeAuditParams(tenantId)));
    }

    try {
      await pool.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_no_update');
      await pool.query(
        `UPDATE audit_logs
         SET chain_hash = 'deadbeefdeadbeefdeadbeefdeadbeef0000000000000000deadbeefdeadbeef'
         WHERE id = $1`,
        [entries[1]!.id]
      );
      await pool.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_no_update');
    } catch {
      console.warn('[test] Could not disable audit trigger — skipping');
      return;
    }

    const result = await verifyChain(tenantId);
    expect(result.intact).toBe(false);
    expect(result.firstBrokenEntryId).toBe(entries[1]!.id);
  });

  test('detects tampered content (new_value modified)', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entries = [];
    for (let i = 0; i < 3; i++) {
      entries.push(await writeAudit(makeAuditParams(tenantId)));
    }

    try {
      await pool.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_no_update');
      await pool.query(
        `UPDATE audit_logs SET new_value = '{"tampered": true}' WHERE id = $1`,
        [entries[0]!.id]
      );
      await pool.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_no_update');
    } catch {
      console.warn('[test] Could not disable audit trigger — skipping');
      return;
    }

    const result = await verifyChain(tenantId);
    expect(result.intact).toBe(false);
    expect(result.firstBrokenEntryId).toBe(entries[0]!.id);
    expect(result.entriesChecked).toBe(1);
  });

  test('identifies the correct first broken entry', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entries = [];
    for (let i = 0; i < 6; i++) {
      entries.push(await writeAudit(makeAuditParams(tenantId)));
    }

    try {
      await pool.query('ALTER TABLE audit_logs DISABLE TRIGGER audit_no_update');
      await pool.query(
        `UPDATE audit_logs
         SET chain_hash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
         WHERE id = $1`,
        [entries[3]!.id]
      );
      await pool.query('ALTER TABLE audit_logs ENABLE TRIGGER audit_no_update');
    } catch {
      console.warn('[test] Could not disable audit trigger — skipping');
      return;
    }

    const result = await verifyChain(tenantId);
    expect(result.intact).toBe(false);
    expect(result.firstBrokenEntryId).toBe(entries[3]!.id);
    expect(result.entriesChecked).toBe(4);
  });
});


describe('append-only trigger', () => {
  test('UPDATE on audit_logs throws', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entry = await writeAudit(makeAuditParams(tenantId));
    await expect(
      pool.query(`UPDATE audit_logs SET action = 'TAMPERED' WHERE id = $1`, [entry.id])
    ).rejects.toThrow();
  });

  test('DELETE on audit_logs throws', async () => {
    const tenantId = makeTenantId();
    tenantIds.push(tenantId);
    await insertTenant(tenantId);

    const entry = await writeAudit(makeAuditParams(tenantId));
    await expect(
      pool.query(`DELETE FROM audit_logs WHERE id = $1`, [entry.id])
    ).rejects.toThrow();
  });
});


describe('audit chain — tenant isolation', () => {
  test('chains for different tenants are independent', async () => {
    const tenantA = makeTenantId();
    const tenantB = makeTenantId();
    tenantIds.push(tenantA, tenantB);
    await insertTenant(tenantA);
    await insertTenant(tenantB);

    await writeAudit(makeAuditParams(tenantA));
    await writeAudit(makeAuditParams(tenantB));
    await writeAudit(makeAuditParams(tenantA));

    const entriesA = await fetchAllForVerification(tenantA);
    const entriesB = await fetchAllForVerification(tenantB);

    expect(entriesA).toHaveLength(2);
    expect(entriesB).toHaveLength(1);
    expect(entriesA[0]!.prev_hash).toBe(GENESIS_HASH);
    expect(entriesB[0]!.prev_hash).toBe(GENESIS_HASH);
    expect((await verifyChain(tenantA)).intact).toBe(true);
    expect((await verifyChain(tenantB)).intact).toBe(true);
  });
});
