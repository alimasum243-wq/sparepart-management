-- 034_tenant_audit_rule_settings.sql
-- TiDB clustered-primary-key-safe swap. Runner preflights tenant_id + composite PK and
-- applies this only when the legacy singleton table is still in its original state.
CREATE TABLE IF NOT EXISTS audit_rule_settings_v2 (
  tenant_id BIGINT NOT NULL DEFAULT 1,
  id TINYINT NOT NULL,
  retail_drop_threshold_percent DECIMAL(5,2) NOT NULL DEFAULT 20.00,
  sales_rise_threshold_percent DECIMAL(5,2) NOT NULL DEFAULT 20.00,
  rapid_sales_note_minutes INT NOT NULL DEFAULT 10,
  updated_by_user_id BIGINT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id, id)
) ENGINE=InnoDB;

TRUNCATE TABLE audit_rule_settings_v2;

INSERT INTO audit_rule_settings_v2
  (tenant_id, id, retail_drop_threshold_percent, sales_rise_threshold_percent, rapid_sales_note_minutes, updated_by_user_id, updated_at)
SELECT
  COALESCE(tenant_id, 1), id, retail_drop_threshold_percent, sales_rise_threshold_percent, rapid_sales_note_minutes, updated_by_user_id, updated_at
FROM audit_rule_settings;

RENAME TABLE audit_rule_settings TO audit_rule_settings_legacy_034,
             audit_rule_settings_v2 TO audit_rule_settings;

DROP TABLE audit_rule_settings_legacy_034;
