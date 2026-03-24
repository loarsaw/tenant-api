CREATE TYPE user_role AS ENUM ('owner', 'member');

CREATE TABLE users (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  email        TEXT        NOT NULL,
  name         TEXT        NOT NULL,
  role         user_role   NOT NULL DEFAULT 'member',
  is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
  invited_by   UUID        REFERENCES users (id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users
  ADD CONSTRAINT users_email_unique_per_tenant
  UNIQUE (tenant_id, email);

ALTER TABLE users
  ADD CONSTRAINT users_email_format
  CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_users_tenant_id     ON users (tenant_id);
CREATE INDEX idx_users_tenant_email  ON users (tenant_id, email);
CREATE INDEX idx_users_tenant_active ON users (tenant_id, is_active);
