import { withTransaction } from '../../../db/pool';
import { generateRawKey, extractKeyPrefix } from '../../utils/generateKey';
import { hashApiKey } from '../../utils/hash';
import { AppError } from '../../utils/AppError';
import { env } from '../../config/env';
import {
  findActiveKeyByUser,
  insertApiKey,
  rotateKey,
  revokeKey,
  listKeysByTenant,
} from './apiKeys.queries';
import { enqueueApiKeyRotated } from '../../queue/emailQueue';
import type { ApiKey } from '../../types';

export interface CreatedKeyResult {
  apiKey:  ApiKey;
  rawKey:  string;
}

export interface RotatedKeyResult {
  newApiKey:  ApiKey;
  rawKey:     string;
  oldKeyId:   string;
  expiresAt:  Date;
}

export async function createApiKey(
  tenantId: string,
  userId: string
): Promise<CreatedKeyResult> {
  const existing = await findActiveKeyByUser(userId, tenantId);
  if (existing) {
    throw AppError.conflict('User already has an active API key. Rotate or revoke it first.');
  }
  const rawKey    = generateRawKey();
  const keyHash   = await hashApiKey(rawKey);
  const keyPrefix = extractKeyPrefix(rawKey);
  const apiKey    = await insertApiKey({ tenantId, userId, keyHash, keyPrefix });
  return { apiKey, rawKey };
}

export interface RotateApiKeyParams {
  tenantId:      string;
  userId:        string;
  currentKeyId:  string;
  ownerEmail:    string;
  ownerName:     string;
  tenantName:    string;
}

export async function rotateApiKey(params: RotateApiKeyParams): Promise<RotatedKeyResult> {
  const rawKey       = generateRawKey();
  const keyHash      = await hashApiKey(rawKey);
  const keyPrefix    = extractKeyPrefix(rawKey);
  const graceMinutes = env.KEY_ROTATION_GRACE_MINUTES;

  const { oldKey, newKey } = await withTransaction(async (client) => {
    return rotateKey(
      {
        oldKeyId:     params.currentKeyId,
        newKeyHash:   keyHash,
        newKeyPrefix: keyPrefix,
        tenantId:     params.tenantId,
        userId:       params.userId,
        graceMinutes,
      },
      client
    );
  });

  const expiresAt = oldKey.expires_at ?? new Date(Date.now() + graceMinutes * 60_000);

  // Fire-and-forget — enqueue security notification email
  enqueueApiKeyRotated({
    tenantId:      params.tenantId,
    ownerEmail:    params.ownerEmail,
    ownerName:     params.ownerName,
    tenantName:    params.tenantName,
    keyPrefix:     newKey.key_prefix,
    oldKeyId:      oldKey.id,
    expiresAt:     expiresAt.toISOString(),
    rotatedByName: params.ownerName,
    rotatedAt:     new Date().toISOString(),
  }).catch((err: Error) =>
    console.error('[apiKeys.service] Failed to enqueue rotation email:', err.message)
  );

  return { newApiKey: newKey, rawKey, oldKeyId: oldKey.id, expiresAt };
}

export async function revokeApiKey(keyId: string, tenantId: string): Promise<ApiKey> {
  const revoked = await revokeKey(keyId, tenantId);
  if (!revoked) throw AppError.notFound('API key');
  return revoked;
}

export async function listApiKeys(tenantId: string): Promise<Omit<ApiKey, 'key_hash'>[]> {
  const keys = await listKeysByTenant(tenantId);
  return keys.map(({ key_hash: _, ...safe }) => safe);
}
