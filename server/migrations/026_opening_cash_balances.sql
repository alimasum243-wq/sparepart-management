-- MIGRATION 026: auditable opening cash/bank balances linked to a posted journal.
-- Additive: preserves legacy opening_balances rows; no existing balances are rewritten.

CREATE TABLE IF NOT EXISTS opening_balance_batches (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  batch_code VARCHAR(60) NOT NULL,
  cash_account_id BIGINT NOT NULL,
  ledger_account_id BIGINT NOT NULL,
  balance_date DATE NOT NULL,
  amount DECIMAL(18,2) NOT NULL,
  notes VARCHAR(500) NULL,
  journal_entry_id BIGINT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  created_by_user_id BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_opening_balance_batch_code (batch_code),
  UNIQUE KEY uq_opening_balance_cash_account (cash_account_id),
  UNIQUE KEY uq_opening_balance_ledger_account (ledger_account_id),
  UNIQUE KEY uq_opening_balance_journal (journal_entry_id),
  KEY idx_opening_balance_batches_date (balance_date)
);

-- Ensure databases that ran an earlier 026 revision also receive the required status column.
ALTER TABLE opening_balance_batches ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'POSTED';
ALTER TABLE opening_balances ADD COLUMN IF NOT EXISTS batch_id BIGINT NULL;
ALTER TABLE opening_balances ADD COLUMN IF NOT EXISTS journal_entry_id BIGINT NULL;
ALTER TABLE opening_balances ADD COLUMN IF NOT EXISTS created_by_user_id BIGINT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_opening_balance_batch_account
  ON opening_balances (batch_id, account_id);
CREATE INDEX IF NOT EXISTS idx_opening_balances_journal
  ON opening_balances (journal_entry_id);

-- Opening balance offset is kept separate from new owner capital contributions.
INSERT INTO accounts (account_code,account_name,account_type,is_active)
SELECT '3900','Ekuitas Saldo Awal','EQUITY',1
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE account_code='3900');
