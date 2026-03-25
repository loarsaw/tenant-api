import pool from '../../db/pool';
// import type { EmailStatus } from '../types';

export async function createDeliveryLog(params: {
  jobId:     string;
  tenantId:  string;
  recipient: string;
  template:  string;
  subject:   string;
}): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO email_delivery_log
       (job_id, tenant_id, recipient, template, subject, status, attempt_count, queued_at)
     VALUES ($1, $2, $3, $4, $5, 'pending', 0, NOW())
     ON CONFLICT (job_id) DO UPDATE
       SET template  = EXCLUDED.template,
           subject   = EXCLUDED.subject,
           recipient = EXCLUDED.recipient
     RETURNING id`,
    [params.jobId, params.tenantId, params.recipient, params.template, params.subject]
  );
  return result.rows[0]!.id;
}

export async function markDelivered(params: {
  jobId:       string;
  previewUrl:  string | null;
  attemptCount: number;
}): Promise<void> {
  await pool.query(
    `UPDATE email_delivery_log
     SET status          = 'delivered',
         attempt_count   = $1,
         preview_url     = $2,
         last_attempt_at = NOW(),
         delivered_at    = NOW()
     WHERE job_id = $3`,
    [params.attemptCount, params.previewUrl, params.jobId]
  );
}

export async function markFailed(params: {
  jobId:        string;
  error:        string;
  attemptCount: number;
}): Promise<void> {
  await pool.query(
    `UPDATE email_delivery_log
     SET status          = 'failed',
         last_error      = $1,
         attempt_count   = $2,
         last_attempt_at = NOW()
     WHERE job_id = $3`,
    [params.error, params.attemptCount, params.jobId]
  );
}


export async function markDeadLettered(params: {
  jobId:        string;
  error:        string;
  attemptCount: number;
}): Promise<void> {
  await pool.query(
    `UPDATE email_delivery_log
     SET status          = 'dead_lettered',
         last_error      = $1,
         attempt_count   = $2,
         last_attempt_at = NOW()
     WHERE job_id = $3`,
    [params.error, params.attemptCount, params.jobId]
  );
}
