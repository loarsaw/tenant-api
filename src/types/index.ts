export interface Tenant {
  id:         string;
  name:       string;
  slug:       string;
  is_active:  boolean;
  created_at: Date;
  updated_at: Date;
}

export type UserRole = 'owner' | 'member';

export interface User {
  id:           string;
  tenant_id:    string;
  email:        string;
  name:         string;
  role:         UserRole;
  is_active:    boolean;
  invited_by:   string | null;
  created_at:   Date;
  updated_at:   Date;
}


export type ApiKeyStatus = 'active' | 'rotating' | 'revoked';

export interface ApiKey {
  id:             string;
  tenant_id:      string;
  user_id:        string;
  key_hash:       string;
  key_prefix:     string;
  status:         ApiKeyStatus;
  expires_at:     Date | null;
  rotated_to_id:  string | null;
  last_used_at:   Date | null;
  created_at:     Date;
  updated_at:     Date;
}


export interface AuditLog {
  id:             string;
  tenant_id:      string;
  actor_user_id:  string | null;
  actor_key_id:   string | null;
  actor_ip:       string;
  action:         string;
  resource_type:  string;
  resource_id:    string;
  previous_value: Record<string, unknown> | null;
  new_value:      Record<string, unknown> | null;
  chain_hash:     string;
  prev_hash:      string;
  created_at:     Date;
}


export type EmailStatus = 'pending' | 'delivered' | 'failed' | 'dead_lettered';

export interface EmailDeliveryLog {
  id:              string;
  tenant_id:       string;
  job_id:          string;
  recipient:       string;
  template:        string;
  subject:         string;
  status:          EmailStatus;
  attempt_count:   number;
  preview_url:     string | null;
  last_error:      string | null;
  queued_at:       Date;
  last_attempt_at: Date | null;
  delivered_at:    Date | null;
}


export type RateLimitTier = 'global' | 'endpoint' | 'burst';

export interface RateLimitEvent {
  id:           string;
  tenant_id:    string;
  api_key_id:   string | null;
  tier:         RateLimitTier;
  endpoint:     string | null;
  limit_value:  number;
  actual_count: number;
  warning_sent: boolean;
  created_at:   Date;
}


export interface CursorPage<T> {
  data:        T[];
  nextCursor:  string | null;
  hasMore:     boolean;
}
export interface ApiError {
  error: {
    code:     string;
    message:  string;
    details?: Record<string, unknown>;
  };
}
