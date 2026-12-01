-- 030_multi_tenant_foundation.sql
-- Additive foundation only. Never auto-run against production TiDB.
-- Re-runnable on TiDB versions supporting ADD COLUMN/INDEX IF NOT EXISTS.
-- Existing Hj. Umiyati rows are assigned to tenant_id=1 by DEFAULT 1.

CREATE TABLE IF NOT EXISTS tenants (
  id BIGINT NOT NULL AUTO_INCREMENT,
  tenant_code VARCHAR(30) NOT NULL,
  business_name VARCHAR(150) NOT NULL,
  plan_tier VARCHAR(20) NOT NULL DEFAULT 'FREE',
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tenants_code (tenant_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tenant_settings (
  id BIGINT NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT NOT NULL,
  business_phone VARCHAR(30) NULL,
  business_address TEXT NULL,
  wa_gateway_provider VARCHAR(30) NULL,
  wa_gateway_api_key VARCHAR(255) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tenant_settings_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- INSERT IGNORE avoids overwriting existing tenant records or settings.
INSERT IGNORE INTO tenants (id, tenant_code, business_name, plan_tier, status)
VALUES (1, 'UMI-001', 'Sparepart Kompor Hj. Umiyati', 'DISTRIBUTOR', 'ACTIVE');

-- Wave 1 only. DEFAULT 1 preserves existing Hj. Umiyati rows and legacy inserts.
ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE users ADD INDEX IF NOT EXISTS idx_users_tenant_id (tenant_id);

ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE auth_sessions ADD INDEX IF NOT EXISTS idx_auth_sessions_tenant_id (tenant_id);

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE audit_logs ADD INDEX IF NOT EXISTS idx_audit_logs_tenant_id (tenant_id);

-- Replace global username uniqueness with per-tenant uniqueness.
ALTER TABLE users DROP INDEX IF EXISTS uq_users_username;
SET @tenant_username_index_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND INDEX_NAME = 'uq_users_tenant_username'
);
SET @tenant_username_index_sql = IF(
  @tenant_username_index_exists > 0,
  'SELECT 1',
  'ALTER TABLE users ADD UNIQUE INDEX uq_users_tenant_username (tenant_id, username)'
);
PREPARE tenant_username_index_stmt FROM @tenant_username_index_sql;
EXECUTE tenant_username_index_stmt;
DEALLOCATE PREPARE tenant_username_index_stmt;

-- Create the initial settings row without overwriting existing settings.
INSERT IGNORE INTO tenant_settings (tenant_id) VALUES (1);
