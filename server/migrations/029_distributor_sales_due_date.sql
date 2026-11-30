-- MIGRATION 029: restore the optional due-date column used by distributor receivables.
-- Production inspection confirmed this column is missing although application
-- routes read it for receivables/aging and write it when approving sales reports.
-- Additive and idempotent: existing sales reports and transactions are preserved.

ALTER TABLE distributor_sales_reports
  ADD COLUMN IF NOT EXISTS due_date DATE NULL;
