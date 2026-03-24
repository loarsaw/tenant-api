-- =============================================================================
-- 005_create_email_delivery_log.sql
-- Tracks every email send attempt — success, failure, and dead-lettered jobs
-- =============================================================================

CREATE TYPE email_status AS ENUM ('pending', 'delivered', 'failed', 'dead_lettered');

CREATE TABLE email_delivery_log (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID         NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,

  -- BullMQ job ID — used to correlate log entries with queue events
  job_id          TEXT         NOT NULL,

  recipient       TEXT         NOT NULL,
  template        TEXT         NOT NULL,  -- e.g. userInvited, apiKeyRotated, rateLimitWarning
  subject         TEXT         NOT NULL,

  status          email_status NOT NULL DEFAULT 'pending',
  attempt_count   INTEGER      NOT NULL DEFAULT 0,

  -- Nodemailer preview URL (Ethereal only) — null for real SMTP sends
  preview_url     TEXT,

  -- Error message from the last failed attempt
  last_error      TEXT,

  -- Timestamps
  queued_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_attempt_at TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,

  -- Constraint: delivered_at only set when status = 'delivered'
  CONSTRAINT email_delivered_at_consistency
    CHECK (
      (status = 'delivered' AND delivered_at IS NOT NULL) OR
      (status != 'delivered' AND delivered_at IS NULL)
    )
);

-- Lookup by job ID (BullMQ worker updates status after each attempt)
CREATE INDEX idx_email_log_job_id      ON email_delivery_log (job_id);
CREATE INDEX idx_email_log_tenant_id   ON email_delivery_log (tenant_id);
CREATE INDEX idx_email_log_status      ON email_delivery_log (status);
CREATE INDEX idx_email_log_recipient   ON email_delivery_log (recipient);

-- For /metrics: email success rate per tenant in billing period
CREATE INDEX idx_email_log_tenant_queued
  ON email_delivery_log (tenant_id, queued_at DESC);
