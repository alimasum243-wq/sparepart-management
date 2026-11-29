-- MIGRATION 027: supplier return credit notes and settlement.
-- Additive and idempotent. Existing purchase-return records are preserved.
INSERT INTO accounts (account_code,account_name,account_type,is_active)
SELECT '1210','Piutang Retur Pemasok','ASSET',1
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE account_code='1210');

ALTER TABLE purchase_returns ADD COLUMN IF NOT EXISTS payable_offset_amount DECIMAL(18,2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_returns ADD COLUMN IF NOT EXISTS supplier_credit_amount DECIMAL(18,2) NOT NULL DEFAULT 0;

-- Historical purchase returns were allowed only up to the open payable and always debited AP.
-- Backfill their subledger split so AP reconciliation remains accurate after this migration.
UPDATE purchase_returns
SET payable_offset_amount=total
WHERE payable_offset_amount=0 AND supplier_credit_amount=0;

CREATE TABLE IF NOT EXISTS supplier_credit_notes (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  credit_code VARCHAR(60) NOT NULL,
  supplier_id BIGINT NOT NULL,
  purchase_return_id BIGINT NOT NULL,
  original_amount DECIMAL(18,2) NOT NULL,
  remaining_amount DECIMAL(18,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supplier_credit_code (credit_code),
  UNIQUE KEY uq_supplier_credit_return (purchase_return_id),
  KEY idx_supplier_credit_supplier_status (supplier_id,status)
);

CREATE TABLE IF NOT EXISTS supplier_credit_settlements (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  settlement_code VARCHAR(60) NOT NULL,
  credit_note_id BIGINT NOT NULL,
  supplier_id BIGINT NOT NULL,
  settlement_type VARCHAR(30) NOT NULL,
  purchase_id BIGINT NULL,
  cash_account_id BIGINT NULL,
  settlement_date DATE NOT NULL,
  amount DECIMAL(18,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  journal_entry_id BIGINT NULL,
  created_by_user_id BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supplier_credit_settlement_code (settlement_code),
  KEY idx_supplier_credit_settlement_note (credit_note_id),
  KEY idx_supplier_credit_settlement_purchase (purchase_id),
  KEY idx_supplier_credit_settlement_date (settlement_date),
  UNIQUE KEY uq_supplier_credit_settlement_journal (journal_entry_id)
);
