-- 034: tenant-scope owner audit rule settings.
-- Existing singleton settings row remains assigned to tenant 1 (tenant_id DEFAULT 1).
-- Run once after migration 033; do not rerun after its ledger entry is recorded.
ALTER TABLE audit_rule_settings
  ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

ALTER TABLE audit_rule_settings
  DROP PRIMARY KEY,
  ADD PRIMARY KEY (tenant_id, id);
