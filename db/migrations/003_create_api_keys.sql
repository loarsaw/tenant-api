
CREATE TYPE api_key_status AS ENUM ('active', 'rotating', 'revoked');

CREATE TABLE api_keys (
  id              UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID           NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  user_id         UUID           NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key_hash        TEXT           NOT NULL,
  key_prefix      TEXT           NOT NULL,
  status          api_key_status NOT NULL DEFAULT 'active',
  expires_at      TIMESTAMPTZ,
  rotated_to_id   UUID           REFERENCES api_keys (id) ON DELETE SET NULL,

  last_used_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_api_keys_one_active_per_user
  ON api_keys (user_id)
  WHERE status = 'active';

CREATE TRIGGER api_keys_updated_at
  BEFORE UPDATE ON api_keys
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_api_keys_tenant_id ON api_keys (tenant_id);
CREATE INDEX idx_api_keys_user_id   ON api_keys (user_id);
CREATE INDEX idx_api_keys_status_expires
  ON api_keys (status, expires_at)
  WHERE status = 'rotating';
