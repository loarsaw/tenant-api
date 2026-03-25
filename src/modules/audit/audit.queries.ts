import { PoolClient } from "pg";
import pool from "../../../db/pool";
import type { AuditLog, CursorPage } from "../../types";

export async function insertAuditLog(
    params: {
        id: string;
        tenantId: string;
        actorUserId: string | null;
        actorKeyId: string | null;
        actorIp: string;
        action: string;
        resourceType: string;
        resourceId: string;
        previousValue: Record<string, unknown> | null;
        newValue: Record<string, unknown> | null;
        chainHash: string;
        prevHash: string;
        createdAt: string;
    },
    client: PoolClient | typeof pool = pool
): Promise<AuditLog> {
    const result = await client.query<AuditLog>(
        `INSERT INTO audit_logs (
       id, tenant_id, actor_user_id, actor_key_id, actor_ip,
       action, resource_type, resource_id,
       previous_value, new_value,
       chain_hash, prev_hash, created_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
        [
            params.id,
            params.tenantId,
            params.actorUserId,
            params.actorKeyId,
            params.actorIp,
            params.action,
            params.resourceType,
            params.resourceId,
            params.previousValue ? JSON.stringify(params.previousValue) : null,
            params.newValue ? JSON.stringify(params.newValue) : null,
            params.chainHash,
            params.prevHash,
            params.createdAt,
        ]
    );
    return result.rows[0]!;
}

export interface AuditQueryFilters {
    tenantId: string;
    userId?: string;
    action?: string;
    resourceType?: string;
    from?: string; 
    to?: string; 
    cursor?: string; 
    limit: number;
}

export async function queryAuditLogs(
    filters: AuditQueryFilters,
    client: PoolClient | typeof pool = pool
): Promise<CursorPage<AuditLog>> {
    const { tenantId, userId, action, resourceType, from, to, cursor, limit } =
        filters;

    const conditions: string[] = ["a.tenant_id = $1"];
    const values: unknown[] = [tenantId];
    let idx = 2;

    if (userId) {
        conditions.push(`a.actor_user_id = $${idx++}`);
        values.push(userId);
    }

    if (action) {
        conditions.push(`a.action = $${idx++}`);
        values.push(action);
    }

    if (resourceType) {
        conditions.push(`a.resource_type = $${idx++}`);
        values.push(resourceType);
    }

    if (from) {
        conditions.push(`a.created_at >= $${idx++}`);
        values.push(from);
    }

    if (to) {
        conditions.push(`a.created_at <= $${idx++}`);
        values.push(to);
    }

    if (cursor) {
        const cursorRow = await client.query<{ created_at: Date }>(
            "SELECT created_at FROM audit_logs WHERE id = $1 AND tenant_id = $2",
            [cursor, tenantId]
        );

        if (cursorRow.rows[0]) {
            conditions.push(`(a.created_at, a.id) < ($${idx}, $${idx + 1})`);
            values.push(cursorRow.rows[0].created_at, cursor);
            idx += 2;
        }
    }

    const fetchLimit = limit + 1;
    values.push(fetchLimit);

    const query = `
    SELECT a.*
    FROM audit_logs a
    WHERE ${conditions.join(" AND ")}
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT $${idx}
  `;

    const result = await client.query<AuditLog>(query, values);
    const rows = result.rows;

    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? (data[data.length - 1]?.id ?? null) : null;

    return { data, nextCursor, hasMore };
}

export async function fetchAllForVerification(
    tenantId: string,
    client: PoolClient | typeof pool = pool
): Promise<AuditLog[]> {
    const result = await client.query<AuditLog>(
        `SELECT * FROM audit_logs
     WHERE tenant_id = $1
     ORDER BY created_at ASC, id ASC`,
        [tenantId]
    );
    return result.rows;
}

export async function getLatestAuditEntry(
    tenantId: string,
    client: PoolClient | typeof pool = pool
): Promise<AuditLog | null> {
    const result = await client.query<AuditLog>(
        `SELECT * FROM audit_logs
     WHERE tenant_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
        [tenantId]
    );
    return result.rows[0] ?? null;
}
