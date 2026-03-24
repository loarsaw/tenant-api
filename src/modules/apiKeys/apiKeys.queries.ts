import { PoolClient } from 'pg';
import pool from '../../../db/pool';
import type { ApiKey } from '../../types';


export async function findKeyById(
  keyId: string,
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<ApiKey | null> {
  const result = await client.query<ApiKey>(
    `SELECT * FROM api_keys
     WHERE id = $1 AND tenant_id = $2`,
    [keyId, tenantId]
  );
  return result.rows[0] ?? null;
}


export async function findActiveKeyByUser(
  userId: string,
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<ApiKey | null> {
  const result = await client.query<ApiKey>(
    `SELECT * FROM api_keys
     WHERE user_id = $1 AND tenant_id = $2 AND status = 'active'`,
    [userId, tenantId]
  );
  return result.rows[0] ?? null;
}


export async function listKeysByTenant(
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<ApiKey[]> {
  const result = await client.query<ApiKey>(
    `SELECT * FROM api_keys
     WHERE tenant_id = $1
     ORDER BY created_at DESC`,
    [tenantId]
  );
  return result.rows;
}


export async function insertApiKey(
  params: {
    tenantId:  string;
    userId:    string;
    keyHash:   string;
    keyPrefix: string;
  },
  client: PoolClient | typeof pool = pool
): Promise<ApiKey> {
  const result = await client.query<ApiKey>(
    `INSERT INTO api_keys (tenant_id, user_id, key_hash, key_prefix, status)
     VALUES ($1, $2, $3, $4, 'active')
     RETURNING *`,
    [params.tenantId, params.userId, params.keyHash, params.keyPrefix]
  );
  return result.rows[0]!;
}


export async function rotateKey(
  params: {
    oldKeyId:      string;
    newKeyHash:    string;
    newKeyPrefix:  string;
    tenantId:      string;
    userId:        string;
    graceMinutes:  number;
  },
  client: PoolClient
): Promise<{ oldKey: ApiKey; newKey: ApiKey }> {
  // 1. Mark old key as rotating with a grace-period expiry
  const oldResult = await client.query<ApiKey>(
    `UPDATE api_keys
     SET status     = 'rotating',
         expires_at = NOW() + ($1 || ' minutes')::INTERVAL,
         updated_at = NOW()
     WHERE id = $2 AND tenant_id = $3 AND status = 'active'
     RETURNING *`,
    [params.graceMinutes, params.oldKeyId, params.tenantId]
  );

  if (oldResult.rowCount === 0) {
    throw new Error('No active key found to rotate — may have already been rotated');
  }

  const oldKey = oldResult.rows[0]!;

  // 2. Insert the new active key, linking back to the old one
  const newResult = await client.query<ApiKey>(
    `INSERT INTO api_keys (tenant_id, user_id, key_hash, key_prefix, status)
     VALUES ($1, $2, $3, $4, 'active')
     RETURNING *`,
    [params.tenantId, params.userId, params.newKeyHash, params.newKeyPrefix]
  );

  const newKey = newResult.rows[0]!;

  // 3. Link old key → new key for audit trail
  await client.query(
    `UPDATE api_keys SET rotated_to_id = $1 WHERE id = $2`,
    [newKey.id, oldKey.id]
  );

  return { oldKey, newKey };
}


export async function revokeKey(
  keyId: string,
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<ApiKey | null> {
  const result = await client.query<ApiKey>(
    `UPDATE api_keys
     SET status     = 'revoked',
         expires_at = NULL,
         updated_at = NOW()
     WHERE id = $1 AND tenant_id = $2
     RETURNING *`,
    [keyId, tenantId]
  );
  return result.rows[0] ?? null;
}


export async function expireGracePeriodKeys(
  client: PoolClient | typeof pool = pool
): Promise<string[]> {
  const result = await client.query<{ id: string }>(
    `UPDATE api_keys
     SET status     = 'revoked',
         updated_at = NOW()
     WHERE status = 'rotating' AND expires_at < NOW()
     RETURNING id`
  );
  return result.rows.map((r) => r.id);
}
