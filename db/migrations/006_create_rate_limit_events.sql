-- =============================================================================
-- 006_create_rate_limit_events.sql
-- Tracks rate limit threshold breaches for the 80% warning email
-- and per-tenant /metrics reporting
-- =============================================================================

CREATE TYPE rate_limit_tier AS ENUM ('global', 'endpoint', 'burst');

CREATE TABLE rate_limit_events (
  id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID            NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  api_key_id      UUID            REFERENCES api_keys (id) ON DELETE SET NULL,

  tier            rate_limit_tier NOT NULL,

  -- The endpoint that was rate limited (NULL for global / burst tiers)
  endpoint        TEXT,

  -- The limit that was hit and the actual count at time of breach
  limit_value     INTEGER         NOT NULL,
  actual_count    INTEGER         NOT NULL,

  -- Whether a warning email was triggered by this event
  -- (only relevant when actual_count / limit_value >= 0.80 for global tier)
  warning_sent    BOOLEAN         NOT NULL DEFAULT FALSE,

  created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- For /metrics: breach count per tenant in billing period
CREATE INDEX idx_rl_events_tenant_created
  ON rate_limit_events (tenant_id, created_at DESC);

-- For the 80% warning email deduplication:
-- "has a warning email been sent for this tenant in the last hour?"
CREATE INDEX idx_rl_events_warning_sent
  ON rate_limit_events (tenant_id, warning_sent, created_at DESC)
  WHERE warning_sent = TRUE;

-- Per-endpoint breakdown for /metrics
CREATE INDEX idx_rl_events_tenant_endpoint
  ON rate_limit_events (tenant_id, endpoint)
  WHERE endpoint IS NOT NULL;

-- Breach count by tier for reporting
CREATE INDEX idx_rl_events_tenant_tier
  ON rate_limit_events (tenant_id, tier);
