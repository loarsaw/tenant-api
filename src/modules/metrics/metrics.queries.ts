import pool from '../../../db/pool';

export interface TenantMetrics {
  tenantId:            string;
  tenantName:          string;
  billingPeriodStart:  string;
  billingPeriodEnd:    string;
  totalRequests:       number;
  requestsByEndpoint:  Record<string, number>;
  rateLimitBreaches:   number;
  breachesByTier:      Record<string, number>;
  emailStats: {
    total:        number;
    delivered:    number;
    failed:       number;
    deadLettered: number;
    successRate:  number | null;  
  };
}

function getBillingPeriod(): { start: string; end: string } {
  const now   = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return {
    start: start.toISOString(),
    end:   now.toISOString(),
  };
}

export async function fetchTenantMetrics(tenantId: string): Promise<TenantMetrics> {
  const { start, end } = getBillingPeriod();

  
  const [tenantResult, rlResult, emailResult] = await Promise.all([

    
    pool.query<{ name: string }>(
      'SELECT name FROM tenants WHERE id = $1',
      [tenantId]
    ),

    
    pool.query<{
      tier:           string;
      endpoint:       string | null;
      breach_count:   string;
    }>(
      `SELECT
         tier,
         endpoint,
         COUNT(*) AS breach_count
       FROM rate_limit_events
       WHERE tenant_id    = $1
         AND created_at  >= $2
         AND created_at  <= $3
         AND warning_sent = FALSE
       GROUP BY tier, endpoint`,
      [tenantId, start, end]
    ),

    
    pool.query<{
      status: string;
      cnt:    string;
    }>(
      `SELECT status, COUNT(*) AS cnt
       FROM email_delivery_log
       WHERE tenant_id  = $1
         AND queued_at >= $2
         AND queued_at <= $3
       GROUP BY status`,
      [tenantId, start, end]
    ),
  ]);

  const tenantName = tenantResult.rows[0]?.name ?? 'Unknown';

  
  let totalBreaches  = 0;
  const breachesByTier: Record<string, number>     = {};
  const requestsByEndpoint: Record<string, number> = {};

  for (const row of rlResult.rows) {
    const count = parseInt(row.breach_count, 10);
    totalBreaches += count;

    breachesByTier[row.tier] = (breachesByTier[row.tier] ?? 0) + count;

    if (row.endpoint) {
      requestsByEndpoint[row.endpoint] =
        (requestsByEndpoint[row.endpoint] ?? 0) + count;
    }
  }

  
  const emailCounts: Record<string, number> = {};
  for (const row of emailResult.rows) {
    emailCounts[row.status] = parseInt(row.cnt, 10);
  }

  const emailTotal       = Object.values(emailCounts).reduce((a, b) => a + b, 0);
  const emailDelivered   = emailCounts['delivered']    ?? 0;
  const emailFailed      = emailCounts['failed']       ?? 0;
  const emailDeadLettered = emailCounts['dead_lettered'] ?? 0;
  const emailSuccessRate = emailTotal > 0
    ? Math.round((emailDelivered / emailTotal) * 100)
    : null;

  return {
    tenantId,
    tenantName,
    billingPeriodStart: start,
    billingPeriodEnd:   end,
    totalRequests:      totalBreaches,   
    requestsByEndpoint,
    rateLimitBreaches:  totalBreaches,
    breachesByTier,
    emailStats: {
      total:        emailTotal,
      delivered:    emailDelivered,
      failed:       emailFailed,
      deadLettered: emailDeadLettered,
      successRate:  emailSuccessRate,
    },
  };
}

export async function fetchAllTenantMetrics(): Promise<TenantMetrics[]> {
  const result = await pool.query<{ id: string }>(
    'SELECT id FROM tenants WHERE is_active = TRUE ORDER BY created_at ASC'
  );

  const metrics = await Promise.all(
    result.rows.map((r) => fetchTenantMetrics(r.id))
  );

  return metrics;
}
