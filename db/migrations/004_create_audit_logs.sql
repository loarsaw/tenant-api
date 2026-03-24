
CREATE TABLE audit_logs (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID        NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,

  actor_user_id   UUID        REFERENCES users (id) ON DELETE SET NULL,
  actor_key_id    UUID        REFERENCES api_keys (id) ON DELETE SET NULL,
  actor_ip        INET        NOT NULL,

  action          TEXT        NOT NULL,  -- e.g. USER_INVITED, API_KEY_ROTATED
  resource_type   TEXT        NOT NULL,  -- e.g. user, api_key, tenant
  resource_id     TEXT        NOT NULL,  -- UUID of the affected resource

  previous_value  JSONB,
  new_value       JSONB,

  chain_hash      TEXT        NOT NULL,
  prev_hash       TEXT        NOT NULL,  -- "GENESIS" for the first entry per tenant

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()

  -- NOTE: No updated_at — this table is append-only. The trigger below
  -- enforces this at the database level.
);

-- =============================================================================
-- Append-only enforcement trigger
-- This fires BEFORE any UPDATE or DELETE attempt and aborts the transaction.
-- It cannot be bypassed without SUPERUSER privileges.
-- =============================================================================

CREATE OR REPLACE FUNCTION prevent_audit_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION
    'audit_logs is append-only: % operations are not permitted. '
    'Attempted on entry id=%. '
    'If this was triggered by application code, this is a bug.',
    TG_OP,
    OLD.id
  USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_no_update
  BEFORE UPDATE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

CREATE TRIGGER audit_no_delete
  BEFORE DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

-- TRUNCATE guard — prevents wiping the whole table
CREATE OR REPLACE FUNCTION prevent_audit_truncate()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION
    'audit_logs is append-only: TRUNCATE is not permitted.'
  USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_no_truncate
  BEFORE TRUNCATE ON audit_logs
  EXECUTE FUNCTION prevent_audit_truncate();

-- =============================================================================
-- Indexes for filtered queries + cursor-based pagination
-- =============================================================================

-- Primary query pattern: all logs for a tenant, newest first
CREATE INDEX idx_audit_tenant_created
  ON audit_logs (tenant_id, created_at DESC);

-- Filter by actor user
CREATE INDEX idx_audit_tenant_user
  ON audit_logs (tenant_id, actor_user_id);

-- Filter by action type (e.g. API_KEY_ROTATED)
CREATE INDEX idx_audit_tenant_action
  ON audit_logs (tenant_id, action);

-- Filter by resource type (e.g. api_key, user)
CREATE INDEX idx_audit_tenant_resource_type
  ON audit_logs (tenant_id, resource_type);

-- Chain verification: get entries in insertion order per tenant
CREATE INDEX idx_audit_tenant_chain
  ON audit_logs (tenant_id, created_at ASC, id ASC);
