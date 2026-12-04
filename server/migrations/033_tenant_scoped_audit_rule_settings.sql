-- 033: scope audit rule settings to the owning tenant.
-- Apply after 013 and after tenant foundation 030.
-- Existing global settings are assigned to the legacy tenant (tenant_id=1).
-- This migration is additive and does not alter audit thresholds or business data.

ALTER TABLE audit_rule_settings
  ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

-- Widen the legacy row key so each tenant can have its own settings row.
ALTER TABLE audit_rule_settings
  MODIFY COLUMN id BIGINT NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_audit_rule_settings_tenant
  ON audit_rule_settings (tenant_id);

-- Preserve existing tenant-1 settings. Only seed a default when no row exists.
INSERT INTO audit_rule_settings
  (id, tenant_id, retail_drop_threshold_percent, sales_rise_threshold_percent, rapid_sales_note_minutes)
SELECT COALESCE((SELECT MAX(id) FROM audit_rule_settings), 0) + 1,
       1, 20.00, 20.00, 10
WHERE NOT EXISTS (
  SELECT 1 FROM audit_rule_settings WHERE tenant_id = 1
);
