import { Request, Response, NextFunction } from 'express';
import pool from '../../db/pool';
import { verifyApiKey } from '../utils/hash';
import { AppError } from '../utils/AppError';
import type { ApiKey, User, Tenant } from '../types';

interface KeyRow {
  key_id:        string;
  key_hash:      string;
  key_prefix:    string;
  key_status:    string;
  key_expires_at: Date | null;
  user_id:       string;
  user_email:    string;
  user_name:     string;
  user_role:     string;
  user_is_active: boolean;
  tenant_id:     string;
  tenant_name:   string;
  tenant_slug:   string;
  tenant_is_active: boolean;
}

async function fetchCandidateKeys(keyPrefix: string): Promise<KeyRow[]> {
  const result = await pool.query<KeyRow>(
    `SELECT
       ak.id            AS key_id,
       ak.key_hash,
       ak.key_prefix,
       ak.status        AS key_status,
       ak.expires_at    AS key_expires_at,
       u.id             AS user_id,
       u.email          AS user_email,
       u.name           AS user_name,
       u.role           AS user_role,
       u.is_active      AS user_is_active,
       t.id             AS tenant_id,
       t.name           AS tenant_name,
       t.slug           AS tenant_slug,
       t.is_active      AS tenant_is_active
     FROM api_keys ak
     JOIN users   u ON u.id = ak.user_id
     JOIN tenants t ON t.id = ak.tenant_id
     WHERE ak.key_prefix = $1
       AND ak.status IN ('active', 'rotating')`,
    [keyPrefix]
  );
  return result.rows;
}

function touchLastUsed(keyId: string): void {
  pool
    .query('UPDATE api_keys SET last_used_at = NOW() WHERE id = $1', [keyId])
    .catch((err: Error) => {
      console.error('[authenticate] Failed to update last_used_at:', err.message);
    });
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
 
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Missing or malformed Authorization header. Expected: Bearer <api_key>'));
  }

  const rawKey = authHeader.slice('Bearer '.length).trim();
  if (!rawKey.startsWith('mta_') || rawKey.length < 20) {
    return next(AppError.unauthorized('Invalid API key format'));
  }

  const keyPrefix = rawKey.slice(0, 16);
  const candidates = await fetchCandidateKeys(keyPrefix);

  if (candidates.length === 0) {
    return next(AppError.unauthorized('Invalid API key'));
  }

  let matchedRow: KeyRow | null = null;

  for (const row of candidates) {
    const valid = await verifyApiKey(rawKey, row.key_hash);
    if (valid) {
      matchedRow = row;
      break;
    }
  }

  if (!matchedRow) {
    return next(AppError.unauthorized('Invalid API key'));
  }

  
  if (matchedRow.key_status === 'rotating') {
    const expiresAt = matchedRow.key_expires_at;
    if (!expiresAt || new Date() > expiresAt) {
  
      pool
        .query(
          `UPDATE api_keys SET status = 'revoked', updated_at = NOW() WHERE id = $1`,
          [matchedRow.key_id]
        )
        .catch((err: Error) =>
          console.error('[authenticate] Failed to revoke expired rotating key:', err.message)
        );
      return next(AppError.unauthorized('API key has expired after rotation grace period'));
    }
  }

  if (!matchedRow.tenant_is_active) {
    return next(AppError.unauthorized('Tenant account is inactive'));
  }

  if (!matchedRow.user_is_active) {
    return next(AppError.unauthorized('User account is inactive'));
  }

  const tenant: Tenant = {
    id:         matchedRow.tenant_id,
    name:       matchedRow.tenant_name,
    slug:       matchedRow.tenant_slug,
    is_active:  matchedRow.tenant_is_active,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const currentUser: User = {
    id:          matchedRow.user_id,
    tenant_id:   matchedRow.tenant_id,
    email:       matchedRow.user_email,
    name:        matchedRow.user_name,
    role:        matchedRow.user_role as 'owner' | 'member',
    is_active:   matchedRow.user_is_active,
    invited_by:  null,
    created_at:  new Date(),
    updated_at:  new Date(),
  };

  const apiKey: ApiKey = {
    id:            matchedRow.key_id,
    tenant_id:     matchedRow.tenant_id,
    user_id:       matchedRow.user_id,
    key_hash:      matchedRow.key_hash,
    key_prefix:    matchedRow.key_prefix,
    status:        matchedRow.key_status as 'active' | 'rotating' | 'revoked',
    expires_at:    matchedRow.key_expires_at,
    rotated_to_id: null,
    last_used_at:  null,
    created_at:    new Date(),
    updated_at:    new Date(),
  };

  req.tenant      = tenant;
  req.currentUser = currentUser;
  req.apiKey      = apiKey;

  touchLastUsed(matchedRow.key_id);

  next();
}
