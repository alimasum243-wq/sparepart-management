-- MIGRATION 028: repair missing purchase cash-account reference.
-- The original migration 009 includes this column, but production schema
-- inspection confirmed it is absent while supplier_payments.cash_account_id exists.
-- Additive and idempotent: preserves all existing purchase rows and values.

ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS cash_account_id BIGINT NULL;
