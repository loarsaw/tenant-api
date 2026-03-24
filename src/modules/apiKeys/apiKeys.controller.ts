import { Request, Response } from 'express';
import * as apiKeysService from './apiKeys.service';

export async function createKey(req: Request, res: Response): Promise<void> {
  const { apiKey, rawKey } = await apiKeysService.createApiKey(req.tenant.id, req.currentUser.id);
  res.status(201).json({
    data: {
      id:         apiKey.id,
      key_prefix: apiKey.key_prefix,
      status:     apiKey.status,
      created_at: apiKey.created_at,
      api_key:    rawKey,
      warning:    'Store this key securely — it will not be shown again.',
    },
  });
}

export async function rotateKey(req: Request, res: Response): Promise<void> {
  const result = await apiKeysService.rotateApiKey({
    tenantId:     req.tenant.id,
    userId:       req.currentUser.id,
    currentKeyId: req.apiKey.id,
    ownerEmail:   req.currentUser.email,
    ownerName:    req.currentUser.name,
    tenantName:   req.tenant.name,
  });
  res.status(200).json({
    data: {
      new_key: {
        id:         result.newApiKey.id,
        key_prefix: result.newApiKey.key_prefix,
        status:     result.newApiKey.status,
        created_at: result.newApiKey.created_at,
        api_key:    result.rawKey,
        warning:    'Store this key securely — it will not be shown again.',
      },
      old_key: {
        id:         result.oldKeyId,
        status:     'rotating',
        expires_at: result.expiresAt,
        message:    `Your old key remains valid until ${result.expiresAt.toISOString()}`,
      },
    },
  });
}

export async function revokeKey(req: Request, res: Response): Promise<void> {
  const { keyId } = req.params as { keyId: string };
  const revoked = await apiKeysService.revokeApiKey(keyId, req.tenant.id);
  res.status(200).json({ data: { id: revoked.id, status: revoked.status, updated_at: revoked.updated_at } });
}

export async function listKeys(req: Request, res: Response): Promise<void> {
  const keys = await apiKeysService.listApiKeys(req.tenant.id);
  res.status(200).json({ data: keys });
}
