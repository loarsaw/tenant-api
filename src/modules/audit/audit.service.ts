import { randomUUID } from 'crypto';
import { PoolClient } from 'pg';
import pool, { withTransaction } from '../../../db/pool';
import { computeChainHash, GENESIS_HASH } from '../../utils/chainHash';
import {
  insertAuditLog,
  getLatestAuditEntry,
  fetchAllForVerification,
  queryAuditLogs,
  AuditQueryFilters,
} from './audit.queries';
import type { AuditLog, CursorPage } from '../../types';

export interface WriteAuditParams {
  tenantId:      string;
  actorUserId:   string | null;
  actorKeyId:    string | null;
  actorIp:       string;
  action:        string;
  resourceType:  string;
  resourceId:    string;
  previousValue: Record<string, unknown> | null;
  newValue:      Record<string, unknown> | null;
}

export async function writeAudit(params: WriteAuditParams): Promise<AuditLog> {
  return withTransaction(async (client: PoolClient) => {
   
    const lockKey = tenantLockKey(params.tenantId);
    await client.query('SELECT pg_advisory_xact_lock($1)', [lockKey]);

    const latest  = await getLatestAuditEntry(params.tenantId, client);
    const prevHash = latest?.chain_hash ?? GENESIS_HASH;

    const id        = randomUUID();
    const createdAt = new Date().toISOString();

    const chainHash = computeChainHash({
      id,
      action:         params.action,
      resource_type:  params.resourceType,
      resource_id:    params.resourceId,
      actor_user_id:  params.actorUserId,
      actor_key_id:   params.actorKeyId,
      actor_ip:       params.actorIp,
      previous_value: params.previousValue,
      new_value:      params.newValue,
      created_at:     createdAt,
      prev_hash:      prevHash,
    });

    return insertAuditLog(
      {
        id,
        tenantId:      params.tenantId,
        actorUserId:   params.actorUserId,
        actorKeyId:    params.actorKeyId,
        actorIp:       params.actorIp,
        action:        params.action,
        resourceType:  params.resourceType,
        resourceId:    params.resourceId,
        previousValue: params.previousValue,
        newValue:      params.newValue,
        chainHash,
        prevHash,
        createdAt,
      },
      client
    );
  });
}

export async function getAuditLogs(
  filters: AuditQueryFilters
): Promise<CursorPage<AuditLog>> {
  return queryAuditLogs(filters);
}

export interface VerifyResult {
  intact:              boolean;
  entriesChecked:      number;
  firstBrokenEntryId:  string | null;
  message:             string;
}

export async function verifyChain(tenantId: string): Promise<VerifyResult> {
  const entries = await fetchAllForVerification(tenantId);

  if (entries.length === 0) {
    return {
      intact:             true,
      entriesChecked:     0,
      firstBrokenEntryId: null,
      message:            'No audit entries found for this tenant.',
    };
  }

  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;

   
    if (entry.prev_hash !== expectedPrevHash) {
      return {
        intact:             false,
        entriesChecked:     i + 1,
        firstBrokenEntryId: entry.id,
        message:
          `Chain broken at entry ${i + 1} of ${entries.length}. ` +
          `Entry ID: ${entry.id}. ` +
          `Expected prev_hash does not match stored prev_hash.`,
      };
    }
    const expectedHash = computeChainHash({
      id:             entry.id,
      action:         entry.action,
      resource_type:  entry.resource_type,
      resource_id:    entry.resource_id,
      actor_user_id:  entry.actor_user_id,
      actor_key_id:   entry.actor_key_id,
      actor_ip:       entry.actor_ip,
      previous_value: entry.previous_value,
      new_value:      entry.new_value,
      created_at:     new Date(entry.created_at).toISOString(),
      prev_hash:      entry.prev_hash,
    });

    if (expectedHash !== entry.chain_hash) {
      return {
        intact:             false,
        entriesChecked:     i + 1,
        firstBrokenEntryId: entry.id,
        message:
          `Chain broken at entry ${i + 1} of ${entries.length}. ` +
          `Entry ID: ${entry.id}. ` +
          `Stored hash does not match recomputed hash — entry may have been tampered with.`,
      };
    }

    expectedPrevHash = entry.chain_hash;
  }

  return {
    intact:             true,
    entriesChecked:     entries.length,
    firstBrokenEntryId: null,
    message:            `All ${entries.length} entries verified successfully.`,
  };
}

function tenantLockKey(tenantId: string): number {
  const hex = tenantId.replace(/-/g, '').slice(0, 8);
  return parseInt(hex, 16);
}
