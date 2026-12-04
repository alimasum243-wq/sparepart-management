-- READ-ONLY transaction integrity audit for Sparepart Management System.
-- Run only after confirming the required tables/columns exist in sparepart_db.
-- This script contains SELECT statements only. It does not change business data.
-- Run after migrations 025, 026 and 027 have been applied.

SELECT DATABASE() AS database_name, VERSION() AS tidb_version, NOW() AS checked_at;

-- 1. Trial balance: posted journal debit must equal credit.
SELECT
  COALESCE(SUM(jl.debit),0) AS total_debit,
  COALESCE(SUM(jl.credit),0) AS total_credit,
  ROUND(COALESCE(SUM(jl.debit),0)-COALESCE(SUM(jl.credit),0),2) AS difference
FROM journal_entries je
JOIN journal_lines jl ON jl.journal_entry_id=je.id
WHERE je.status='POSTED';

-- 2. Individual posted journals that are unbalanced or have no lines.
SELECT je.id,je.journal_code,je.journal_date,je.source_type,je.source_id,
       COUNT(jl.id) line_count,
       COALESCE(SUM(jl.debit),0) debit_total,
       COALESCE(SUM(jl.credit),0) credit_total,
       ROUND(COALESCE(SUM(jl.debit),0)-COALESCE(SUM(jl.credit),0),2) difference
FROM journal_entries je
LEFT JOIN journal_lines jl ON jl.journal_entry_id=je.id
WHERE je.status='POSTED'
GROUP BY je.id,je.journal_code,je.journal_date,je.source_type,je.source_id
HAVING COUNT(jl.id)=0 OR ABS(COALESCE(SUM(jl.debit),0)-COALESCE(SUM(jl.credit),0))>0.01
ORDER BY je.journal_date,je.id;

-- 3. Duplicate posted journal sources. Any result needs investigation.
SELECT source_type,source_id,COUNT(*) journal_count,
       GROUP_CONCAT(journal_code ORDER BY id) journal_codes
FROM journal_entries
WHERE status='POSTED' AND source_id IS NOT NULL AND source_id>0
GROUP BY source_type,source_id
HAVING COUNT(*)>1
ORDER BY source_type,source_id;

-- 4. Negative on-hand stock by product and location.
SELECT p.id product_id,p.sku,p.product_name,sl.id location_id,sl.location_name,
       SUM(CASE WHEN sm.to_location_id=sl.id THEN sm.quantity ELSE 0 END)-
       SUM(CASE WHEN sm.from_location_id=sl.id THEN sm.quantity ELSE 0 END) on_hand_qty
FROM stock_movements sm
JOIN products p ON p.id=sm.product_id
JOIN stock_locations sl ON sl.id=sm.to_location_id OR sl.id=sm.from_location_id
GROUP BY p.id,p.sku,p.product_name,sl.id,sl.location_name
HAVING on_hand_qty < -0.0005
ORDER BY p.product_name,sl.location_name;

-- 5. Inventory movement valuation versus general-ledger inventory account 1300.
-- Movement value = incoming movement cost minus outgoing movement cost across all locations.
SELECT
  (SELECT COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)-
                 COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)
   FROM stock_movements) AS stock_movement_value,
  (SELECT COALESCE(SUM(jl.debit-jl.credit),0)
   FROM journal_entries je
   JOIN journal_lines jl ON jl.journal_entry_id=je.id
   JOIN accounts a ON a.id=jl.account_id
   WHERE je.status='POSTED' AND a.account_code='1300') AS inventory_gl_balance,
  ROUND(
   (SELECT COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)-
                  COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)
    FROM stock_movements) -
   (SELECT COALESCE(SUM(jl.debit-jl.credit),0)
    FROM journal_entries je
    JOIN journal_lines jl ON jl.journal_entry_id=je.id
    JOIN accounts a ON a.id=jl.account_id
    WHERE je.status='POSTED' AND a.account_code='1300'),2
  ) AS difference;

-- 6. Product average cost versus current global stock movement average.
-- Only positive on-hand quantities are compared.
SELECT p.id,p.sku,p.product_name,p.average_cost,
       stock.qty_on_hand,
       ROUND(stock.stock_value/NULLIF(stock.qty_on_hand,0),2) movement_average_cost,
       ROUND(p.average_cost-(stock.stock_value/NULLIF(stock.qty_on_hand,0)),2) difference
FROM products p
JOIN (
  SELECT product_id,
    SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity ELSE 0 END)-
    SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity ELSE 0 END) qty_on_hand,
    SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END)-
    SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END) stock_value
  FROM stock_movements
  GROUP BY product_id
) stock ON stock.product_id=p.id
WHERE stock.qty_on_hand>0
  AND ABS(p.average_cost-(stock.stock_value/NULLIF(stock.qty_on_hand,0)))>0.01
ORDER BY p.product_name;

-- 7. Distributor receivable subledger versus GL account 1200.
-- Expected AR = approved sales - posted distributor returns - verified payment allocations.
SELECT
  COALESCE((SELECT SUM(i.line_total)
            FROM distributor_sales_reports r
            JOIN distributor_sales_report_items i ON i.report_id=r.id
            WHERE r.status='APPROVED'),0) approved_sales,
  COALESCE((SELECT SUM(i.refund_total)
            FROM distributor_sales_returns r
            JOIN distributor_sales_return_items i ON i.distributor_sales_return_id=r.id
            WHERE r.status='POSTED'),0) posted_returns,
  COALESCE((SELECT SUM(a.allocated_amount)
            FROM distributor_payment_allocations a
            JOIN distributor_payment_submissions p ON p.id=a.payment_submission_id
            WHERE p.status='VERIFIED'),0) allocated_payments,
  COALESCE((SELECT SUM(jl.debit-jl.credit)
            FROM journal_entries je
            JOIN journal_lines jl ON jl.journal_entry_id=je.id
            JOIN accounts a ON a.id=jl.account_id
            WHERE je.status='POSTED' AND a.account_code='1200'),0) ar_gl_balance,
  ROUND(
    COALESCE((SELECT SUM(i.line_total) FROM distributor_sales_reports r JOIN distributor_sales_report_items i ON i.report_id=r.id WHERE r.status='APPROVED'),0)
    -COALESCE((SELECT SUM(i.refund_total) FROM distributor_sales_returns r JOIN distributor_sales_return_items i ON i.distributor_sales_return_id=r.id WHERE r.status='POSTED'),0)
    -COALESCE((SELECT SUM(a.allocated_amount) FROM distributor_payment_allocations a JOIN distributor_payment_submissions p ON p.id=a.payment_submission_id WHERE p.status='VERIFIED'),0)
    -COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id JOIN accounts a ON a.id=jl.account_id WHERE je.status='POSTED' AND a.account_code='1200'),0),2
  ) ar_difference;

-- 8. Purchases are paid in full through cash/bank at entry; supplier payables are not
-- created for new purchases. Any returned row in the exception query needs review.
SELECT
  COUNT(*) posted_purchase_count,
  COALESCE(SUM(p.grand_total),0) posted_purchase_total,
  COALESCE(SUM(CASE WHEN p.cash_account_id IS NULL THEN 1 ELSE 0 END),0) purchases_missing_cash_account,
  COALESCE((SELECT SUM(a.allocated_amount)
            FROM supplier_payment_allocations a
            JOIN supplier_payments sp ON sp.id=a.supplier_payment_id
            WHERE sp.posted_at IS NOT NULL),0) legacy_supplier_payment_allocations,
  COALESCE((SELECT SUM(jl.credit-jl.debit)
            FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
            JOIN accounts a ON a.id=jl.account_id
            WHERE je.status='POSTED' AND a.account_code='2100'),0) ap_gl_balance,
  COALESCE((SELECT SUM(jl.debit)
            FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
            JOIN accounts a ON a.id=jl.account_id
            WHERE je.status='POSTED' AND je.source_type='PURCHASE_RETURN' AND a.account_code='2100'),0) purchase_return_ap_debits;

-- Nullable cash_account_id preserves legacy compatibility, but each new posted
-- purchase must identify a real active cash/bank account.
SELECT p.id,p.purchase_code,p.purchase_date,p.grand_total,p.cash_account_id,
       ca.account_name,ca.account_type,ca.is_active
FROM purchases p LEFT JOIN cash_accounts ca ON ca.id=p.cash_account_id
WHERE p.status='POSTED' AND (p.cash_account_id IS NULL OR ca.id IS NULL OR ca.is_active<>1)
ORDER BY p.purchase_date,p.id;

-- 9. Distributor overpayments/unapplied balances are NOT supported by the confirmed business rules.
-- Expected result: zero rows below and zero balances in the summary. Any legacy nonzero amount
-- requires owner review; do not create account 2200 or treat unsold consignment stock as payment.
SELECT id,submission_code,distributor_id,payment_date,amount,unapplied_amount,status
FROM distributor_payment_submissions
WHERE unapplied_amount>0.009
ORDER BY payment_date,id;

SELECT
  COALESCE((SELECT SUM(unapplied_amount) FROM distributor_payment_submissions WHERE status='VERIFIED'),0) legacy_unapplied_total,
  COALESCE((SELECT SUM(jl.credit-jl.debit)
            FROM journal_entries je
            JOIN journal_lines jl ON jl.journal_entry_id=je.id
            JOIN accounts a ON a.id=jl.account_id
            WHERE je.status='POSTED' AND a.account_code='2200'),0) legacy_2200_balance;

-- 10. Shortage claims that exceed the quantity on their delivery.
SELECT c.delivery_id,i.product_id,i.product_name_snapshot,
       SUM(CASE WHEN c.status='PENDING' THEN i.quantity_claimed
                WHEN c.status='APPROVED' THEN i.quantity_approved ELSE 0 END) claimed_qty,
       SUM(di.quantity) delivered_qty
FROM distributor_shortage_claims c
JOIN distributor_shortage_claim_items i ON i.claim_id=c.id
JOIN consignment_delivery_items di ON di.delivery_id=c.delivery_id AND di.product_id=i.product_id
WHERE c.status IN ('PENDING','APPROVED')
GROUP BY c.delivery_id,i.product_id,i.product_name_snapshot
HAVING claimed_qty>delivered_qty
ORDER BY c.delivery_id,i.product_id;

-- 11. Legacy active shortage claims without a delivery reference.
-- New API submissions require delivery_id; any returned row is legacy data requiring review.
SELECT id,claim_code,distributor_id,status,claim_date
FROM distributor_shortage_claims
WHERE delivery_id IS NULL AND status IN ('PENDING','APPROVED');

-- 12. Pending operational records must not already have posted journals.
SELECT 'DISTRIBUTOR_SALES_REPORT' entity_type,id,report_code status_code,CAST(journal_entry_id AS CHAR) posting_reference
FROM distributor_sales_reports
WHERE status='SUBMITTED' AND journal_entry_id IS NOT NULL
UNION ALL
SELECT 'DISTRIBUTOR_PAYMENT',id,submission_code,CAST(journal_entry_id AS CHAR)
FROM distributor_payment_submissions
WHERE status='PENDING' AND journal_entry_id IS NOT NULL
UNION ALL
SELECT 'CONSIGNMENT_RETURN',id,request_code,CAST(posted_at AS CHAR)
FROM distributor_consignment_return_requests
WHERE status='PENDING' AND posted_at IS NOT NULL;

-- 13. Duplicate bank-statement-to-journal matches should be impossible due unique index.
SELECT matched_journal_entry_id,COUNT(*) duplicate_count
FROM bank_statement_rows
WHERE matched_journal_entry_id IS NOT NULL
GROUP BY matched_journal_entry_id
HAVING COUNT(*)>1;

-- 14. Cash accounts sharing one GL ledger account make per-account balances ambiguous.
-- Any result should be reviewed; the intended setup is one physical cash/bank account per ledger account.
SELECT ledger_account_id,COUNT(*) account_count,
       GROUP_CONCAT(account_code ORDER BY id) cash_account_codes,
       GROUP_CONCAT(account_name ORDER BY id) cash_account_names
FROM cash_accounts
WHERE is_active=1 AND ledger_account_id IS NOT NULL
GROUP BY ledger_account_id
HAVING COUNT(*)>1;

-- 15. Retail and distributor receipts must use a channel-specific or shared GENERAL cash account.
SELECT 'RETAIL_SALE' entity_type,s.id transaction_id,ca.account_name,ca.source_type
FROM retail_sales s JOIN cash_accounts ca ON ca.id=s.cash_account_id
WHERE s.status='POSTED' AND ca.source_type NOT IN ('RETAIL','GENERAL')
UNION ALL
SELECT 'DISTRIBUTOR_PAYMENT',p.id,ca.account_name,ca.source_type
FROM distributor_payment_submissions p JOIN cash_accounts ca ON ca.id=p.destination_cash_account_id
WHERE p.status='VERIFIED' AND p.destination_cash_account_id IS NOT NULL
  AND ca.source_type NOT IN ('SALES','GENERAL');

-- 16. Opening balance batches must match their linked journal and the opening-balance detail rows.
SELECT b.id,b.batch_code,b.balance_date,b.amount,
       COALESCE(ob.debit_total,0) opening_debit,
       COALESCE(ob.credit_total,0) opening_credit,
       COALESCE(jl.debit_total,0) journal_debit,
       COALESCE(jl.credit_total,0) journal_credit
FROM opening_balance_batches b
LEFT JOIN (
  SELECT batch_id,SUM(debit) debit_total,SUM(credit) credit_total
  FROM opening_balances GROUP BY batch_id
) ob ON ob.batch_id=b.id
LEFT JOIN (
  SELECT journal_entry_id,SUM(debit) debit_total,SUM(credit) credit_total
  FROM journal_lines GROUP BY journal_entry_id
) jl ON jl.journal_entry_id=b.journal_entry_id
WHERE ABS(COALESCE(ob.debit_total,0)-b.amount)>0.01
   OR ABS(COALESCE(ob.credit_total,0)-b.amount)>0.01
   OR ABS(COALESCE(jl.debit_total,0)-b.amount)>0.01
   OR ABS(COALESCE(jl.credit_total,0)-b.amount)>0.01;

-- 17. Opening balance equity should be credited to 3900, not owner capital 3100.
SELECT b.batch_code,b.amount,
       SUM(CASE WHEN a.account_code='3900' THEN jl.credit-jl.debit ELSE 0 END) opening_equity_credit,
       SUM(CASE WHEN a.account_code='3100' THEN jl.credit-jl.debit ELSE 0 END) owner_capital_credit
FROM opening_balance_batches b
JOIN journal_lines jl ON jl.journal_entry_id=b.journal_entry_id
JOIN accounts a ON a.id=jl.account_id
GROUP BY b.id,b.batch_code,b.amount
HAVING ABS(opening_equity_credit-b.amount)>0.01 OR ABS(owner_capital_credit)>0.01;

-- 18. Supplier return credit-note subledger versus GL account 1210.
-- Every posted purchase return creates a full receivable (1210), never an AP offset.
-- Settlements are refunds actually received into cash/bank. Applying credit to a
-- future purchase is unsupported by the full-payment-at-entry policy.
SELECT
  COALESCE((SELECT SUM(supplier_credit_amount) FROM purchase_returns WHERE status='POSTED'),0) posted_return_credit_total,
  COALESCE((SELECT SUM(original_amount) FROM supplier_credit_notes),0) credit_notes_created,
  COALESCE((SELECT SUM(amount) FROM supplier_credit_settlements WHERE status='POSTED' AND settlement_type='REFUND'),0) refunds_received,
  COALESCE((SELECT SUM(amount) FROM supplier_credit_settlements WHERE status='POSTED' AND settlement_type<>'REFUND'),0) unsupported_non_refund_settlements,
  COALESCE((SELECT SUM(remaining_amount) FROM supplier_credit_notes WHERE status='OPEN'),0) credit_notes_open,
  COALESCE((SELECT SUM(jl.debit-jl.credit)
            FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id
            JOIN accounts a ON a.id=jl.account_id
            WHERE je.status='POSTED' AND a.account_code='1210'),0) supplier_credit_gl_balance,
  ROUND(
    COALESCE((SELECT SUM(original_amount) FROM supplier_credit_notes),0)
    -COALESCE((SELECT SUM(amount) FROM supplier_credit_settlements WHERE status='POSTED' AND settlement_type='REFUND'),0)
    -COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id JOIN accounts a ON a.id=jl.account_id WHERE je.status='POSTED' AND a.account_code='1210'),0),2
  ) supplier_credit_difference,
  ROUND(
    COALESCE((SELECT SUM(supplier_credit_amount) FROM purchase_returns WHERE status='POSTED'),0)
    -COALESCE((SELECT SUM(original_amount) FROM supplier_credit_notes),0),2
  ) return_to_credit_note_difference;

-- 19. Supplier credit-note balances must match original amounts less settlements.
SELECT n.id,n.credit_code,n.original_amount,n.remaining_amount,
       COALESCE(s.settled_amount,0) settled_amount,
       ROUND(n.original_amount-COALESCE(s.settled_amount,0),2) expected_remaining
FROM supplier_credit_notes n
LEFT JOIN (SELECT credit_note_id,SUM(amount) settled_amount FROM supplier_credit_settlements WHERE status='POSTED' GROUP BY credit_note_id) s ON s.credit_note_id=n.id
WHERE ABS(n.remaining_amount-(n.original_amount-COALESCE(s.settled_amount,0)))>0.01
   OR (n.status='SETTLED' AND n.remaining_amount>0.01)
   OR (n.status='OPEN' AND n.remaining_amount<=0.01);

-- 20. Supplier credit settlements must have a posted, balanced journal and valid destination.
SELECT s.id,s.settlement_code,s.settlement_type,s.amount,s.status,s.journal_entry_id,
       je.status journal_status,COALESCE(SUM(jl.debit),0) debit_total,COALESCE(SUM(jl.credit),0) credit_total
FROM supplier_credit_settlements s
LEFT JOIN journal_entries je ON je.id=s.journal_entry_id
LEFT JOIN journal_lines jl ON jl.journal_entry_id=je.id
GROUP BY s.id,s.settlement_code,s.settlement_type,s.amount,s.status,s.journal_entry_id,je.status
HAVING s.status<>'POSTED' OR je.id IS NULL OR je.status<>'POSTED'
   OR ABS(COALESCE(SUM(jl.debit),0)-COALESCE(SUM(jl.credit),0))>0.01;
