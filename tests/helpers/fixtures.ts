import { Tenant, User, ApiKey } from '../../src/types';

export const TENANT_A: Tenant = {
  id:         'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  name:       'Acme Corp',
  slug:       'acme-corp',
  is_active:  true,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

export const TENANT_B: Tenant = {
  id:         'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  name:       'Globex Inc',
  slug:       'globex-inc',
  is_active:  true,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

export const OWNER_A: User = {
  id:         'aaaaaaaa-aaaa-aaaa-aaaa-000000000001',
  tenant_id:  TENANT_A.id,
  email:      'owner@acme-corp.example',
  name:       'Acme Owner',
  role:       'owner',
  is_active:  true,
  invited_by: null,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

export const MEMBER_A: User = {
  id:         'aaaaaaaa-aaaa-aaaa-aaaa-000000000002',
  tenant_id:  TENANT_A.id,
  email:      'alice@acme-corp.example',
  name:       'Alice',
  role:       'member',
  is_active:  true,
  invited_by: OWNER_A.id,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

export const OWNER_B: User = {
  id:         'bbbbbbbb-bbbb-bbbb-bbbb-000000000001',
  tenant_id:  TENANT_B.id,
  email:      'owner@globex-inc.example',
  name:       'Globex Owner',
  role:       'owner',
  is_active:  true,
  invited_by: null,
  created_at: new Date('2024-01-01'),
  updated_at: new Date('2024-01-01'),
};

export const API_KEY_OWNER_A: ApiKey = {
  id:            'aaaaaaaa-aaaa-aaaa-aaaa-key000000001',
  tenant_id:     TENANT_A.id,
  user_id:       OWNER_A.id,
  key_hash:      '$argon2id$v=19$m=65536,t=3,p=1$fake_hash_for_testing',
  key_prefix:    'mta_testownerkey',
  status:        'active',
  expires_at:    null,
  rotated_to_id: null,
  last_used_at:  null,
  created_at:    new Date('2024-01-01'),
  updated_at:    new Date('2024-01-01'),
};

export const API_KEY_MEMBER_A: ApiKey = {
  id:            'aaaaaaaa-aaaa-aaaa-aaaa-key000000002',
  tenant_id:     TENANT_A.id,
  user_id:       MEMBER_A.id,
  key_hash:      '$argon2id$v=19$m=65536,t=3,p=1$fake_hash_for_testing_2',
  key_prefix:    'mta_testmemberkey',
  status:        'active',
  expires_at:    null,
  rotated_to_id: null,
  last_used_at:  null,
  created_at:    new Date('2024-01-01'),
  updated_at:    new Date('2024-01-01'),
};

export function bearerHeader(rawKey: string): string {
  return `Bearer ${rawKey}`;
}

export function authHeaders(rawKey: string): Record<string, string> {
  return {
    'Authorization': bearerHeader(rawKey),
    'Content-Type':  'application/json',
  };
}

export function internalHeaders(): Record<string, string> {
  const key = process.env['INTERNAL_API_KEY'] ?? 'dev_internal_secret_change_in_prod';
  return {
    'Authorization': `Bearer ${key}`,
    'Content-Type':  'application/json',
  };
}
