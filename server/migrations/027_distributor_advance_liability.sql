-- Adds the liability ledger used for verified distributor remittances that exceed posted receivables.
-- Additive and safe for existing chart-of-accounts data.
INSERT INTO accounts (account_code, account_name, account_type, is_active)
SELECT '2200', 'Uang Muka Distributor', 'LIABILITY', 1
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE account_code = '2200');
