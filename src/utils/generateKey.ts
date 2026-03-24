import { randomBytes } from 'crypto';

export function generateRawKey(): string {
  return 'mta_' + randomBytes(32).toString('base64url');
}

export function extractKeyPrefix(rawKey: string): string {
  return rawKey.slice(0, 16);
}
