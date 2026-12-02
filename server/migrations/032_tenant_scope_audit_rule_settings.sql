-- 032_tenant_scope_audit_rule_settings.sql
-- Per-tenant audit thresholds. REVIEW ONLY: do not execute automatically or in CI.
-- Run only after migration 031 has been reviewed and applied in the target database.

ALTER TABLE audit_rule_settings
  ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

-- The legacy table used a global tinyint primary key (normally id=1).
-- Widen it before creating one settings row per tenant.
ALTER TABLE audit_rule_settings
  MODIFY COLUMN id BIGINT NOT NULL AUTO_INCREMENT;

ALTER TABLE audit_rule_settings
  ADD UNIQUE INDEX IF NOT EXISTS uq_audit_rule_settings_tenant_id (tenant_id);

-- Preserve existing tenant settings; create defaults for any tenant that does
-- not yet have its own row. Defaults match the legacy single-tenant settings.
INSERT INTO audit_rule_settings (
  tenant_id,
  retail_drop_threshold_percent,
  sales_rise_threshold_percent,
  rapid_sales_note_minutes,
  updated_by_user_id
)
SELECT
  t.id,
  20.00,
  20.00,
  10,
  NULL
FROM tenants t
LEFT JOIN audit_rule_settings ars ON ars.tenant_id = t.id
WHERE ars.id IS NULL;
