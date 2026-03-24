import { createHash } from 'crypto';

export interface ChainHashInput {
  id:             string;
  action:         string;
  resource_type:  string;
  resource_id:    string;
  actor_user_id:  string | null;
  actor_key_id:   string | null;
  actor_ip:       string;
  previous_value: Record<string, unknown> | null;
  new_value:      Record<string, unknown> | null;
  created_at:     string; 
  prev_hash:      string; 
  
}


export function computeChainHash(input: ChainHashInput): string {
  const content = [
    input.id,
    input.action,
    input.resource_type,
    input.resource_id,
    input.actor_user_id   ?? '',
    input.actor_key_id    ?? '',
    input.actor_ip,
    JSON.stringify(input.previous_value ?? null),
    JSON.stringify(input.new_value      ?? null),
    input.created_at,
    input.prev_hash,
  ].join('|');

  return createHash('sha256').update(content, 'utf8').digest('hex');
}

export const GENESIS_HASH = 'GENESIS';
