import { PoolClient } from 'pg';
import pool from '../../../db/pool';
import type { User } from '../../types';

export async function findUserById(
  userId: string,
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<User | null> {
  const result = await client.query<User>(
    `SELECT * FROM users
     WHERE id = $1 AND tenant_id = $2`,
    [userId, tenantId]
  );
  return result.rows[0] ?? null;
}

export async function findUserByEmail(
  email: string,
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<User | null> {
  const result = await client.query<User>(
    `SELECT * FROM users
     WHERE email = $1 AND tenant_id = $2`,
    [email, tenantId]
  );
  return result.rows[0] ?? null;
}

export async function listUsersByTenant(
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<User[]> {
  const result = await client.query<User>(
    `SELECT * FROM users
     WHERE tenant_id = $1 AND is_active = TRUE
     ORDER BY created_at ASC`,
    [tenantId]
  );
  return result.rows;
}

export async function insertUser(
  params: {
    tenantId:   string;
    email:      string;
    name:       string;
    role:       'owner' | 'member';
    invitedBy?: string;
  },
  client: PoolClient | typeof pool = pool
): Promise<User> {
  const result = await client.query<User>(
    `INSERT INTO users (tenant_id, email, name, role, invited_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [params.tenantId, params.email, params.name, params.role, params.invitedBy ?? null]
  );
  return result.rows[0]!;
}

export async function updateUserRole(
  userId: string,
  tenantId: string,
  newRole: 'owner' | 'member',
  client: PoolClient | typeof pool = pool
): Promise<User | null> {
  const result = await client.query<User>(
    `UPDATE users
     SET role = $1, updated_at = NOW()
     WHERE id = $2 AND tenant_id = $3
     RETURNING *`,
    [newRole, userId, tenantId]
  );
  return result.rows[0] ?? null;
}

export async function deactivateUser(
  userId: string,
  tenantId: string,
  client: PoolClient | typeof pool = pool
): Promise<User | null> {
  const result = await client.query<User>(
    `UPDATE users
     SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1 AND tenant_id = $2
     RETURNING *`,
    [userId, tenantId]
  );
  return result.rows[0] ?? null;
}
