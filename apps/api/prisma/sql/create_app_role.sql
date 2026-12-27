-- Least-privilege runtime PostgreSQL role for apps/api.
-- Run as database owner/migrator AFTER migrations complete.
-- Replace PASSWORD placeholder securely via your Secrets Manager / psql -v.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zevora_app') THEN
    CREATE ROLE zevora_app LOGIN PASSWORD 'REPLACE_VIA_SECURE_ENV';
  END IF;
END
$$;

REVOKE ALL ON DATABASE zevora FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;

GRANT CONNECT ON DATABASE zevora TO zevora_app;
GRANT USAGE ON SCHEMA public TO zevora_app;

-- Default DML only (no DDL, no TRUNCATE, no REFERENCES mutation)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zevora_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zevora_app;

-- Enforce append-only rights on audit_logs and stock_movements
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM zevora_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE stock_movements FROM zevora_app;

-- Automatically grant least privilege on future tables created by zevora_migrator
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO zevora_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO zevora_app;
