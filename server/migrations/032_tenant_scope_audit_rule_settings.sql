-- 032_tenant_scope_audit_rule_settings.sql
-- Per-tenant audit thresholds. REVIEW ONLY: do not execute automatically or in CI.
-- Run only after migration 031 has been reviewed and applied in the target database.
-- This additive table avoids altering the legacy global audit_rule_settings primary key.

CREATE TABLE IF NOT EXISTS tenant_audit_rule_settings (
  tenant_id BIGINT NOT NULL,
  retail_drop_threshold_percent DECIMAL(5,2) NOT NULL DEFAULT 20.00,
  sales_rise_threshold_percent DECIMAL(5,2) NOT NULL DEFAULT 20.00,
  rapid_sales_note_minutes INT NOT NULL DEFAULT 10,
  updated_by_user_id BIGINT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id),
  KEY idx_tenant_audit_rule_settings_updated_by (updated_by_user_id)
) ENGINE=InnoDB;

-- Preserve the legacy defaults and provision one row for every existing tenant.
INSERT INTO tenant_audit_rule_settings (
  tenant_id,
  retail_drop_threshold_percent,
  sales_rise_threshold_percent,
  rapid_sales_note_minutes,
  updated_by_user_id
)
SELECT
  t.id,
  COALESCE(legacy.retail_drop_threshold_percent, 20.00),
  COALESCE(legacy.sales_rise_threshold_percent, 20.00),
  COALESCE(legacy.rapid_sales_note_minutes, 10),
  NULL
FROM tenants t
LEFT JOIN audit_rule_settings legacy ON legacy.id = 1
LEFT JOIN tenant_audit_rule_settings current_settings ON current_settings.tenant_id = t.id
WHERE current_settings.tenant_id IS NULL;
