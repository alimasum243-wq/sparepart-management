# Production Readiness Execution Plan

**Current gate:** BLOCKED — not approved for real transactions.
**Branch:** `main`
**Scope:** Code hardening PRs have been merged; this plan tracks remaining TiDB runtime, reconciliation, deployment, backup and UAT evidence. Enzonic deployment has not been verified. User chose to skip a manual backup for initial testing and reports the target `sparepart_db` has no real business transactions; test entries, if later performed online, must be clearly synthetic and the risk is accepted by the user. Backup/restore evidence remains a production-readiness blocker.

## Verified baseline (reported/observed)
- User reports migrations 001–025 are applied; four migration-025 tables were confirmed present by the user. This remains user-reported, not an independent database connection.
- Migration 026 is merged and the user reported successful TiDB execution on 2026-11-29: opening_balance_batches, three opening_balances reference columns, and account 3900 Ekuitas Saldo Awal were confirmed. This is user-reported, not independently queried by the assistant.
- PRs #13–#18, #20–#26, and #30–#37 are merged. PR #15 aligns HPP to location-weighted average cost; PR #16 requires shortage claims to reference a delivery; PR #17/#24 protect control accounts and all 110x/111x cash/bank ledgers from manual journals; PR #18/#21/#22 add the opening cash workflow, batch status and credit 3900 rather than 3100; PR #20 allows GENERAL cash accounts to be shared across channels; PR #23 supports 110x/111x subaccounts; PR #25 prevents account-code overflow; PR #26 adds read-only TiDB integrity checks; PR #30 rejects distributor remittances above open receivables; PR #31 rechecks pending consignment stock reservations at approval; PR #32 credits opening stock to 3900 rather than new owner capital.
- CI passed on those PR heads before merge. Re-check the exact latest main SHA and main-branch workflows before deployment.
- Code review is not proof of runtime transaction correctness; the read-only SQL checks are in `docs/TIDB_TRANSACTION_INTEGRITY_AUDIT.sql`.

## Test environment rules
1. Preferred: use an isolated TiDB test database/instance or sanitized clone. User has chosen to test the currently unused online target `sparepart_db` instead and skip manual backup; this is an explicit risk choice, not a safe general recommendation. Do not enter real business transactions during test. Synthetic test records must be labeled and their cleanup/retention plan documented; do not run destructive cleanup scripts.
2. No real credentials in Git, logs, screenshots, or test artifacts. Do not ask the assistant to connect to the user's DB.
3. Record exact commit SHA, TiDB version, schema/migration state, tester, timestamp/timezone, test case ID, expected and actual results, evidence reference, and cleanup confirmation.
4. Do not mark a case passed from static code review alone. Record `PASS`, `FAIL`, `BLOCKED`, or `NOT RUN`.
5. For failed cases, stop affected flow; do not continue with dependent tests until root cause and corrective action are documented.
6. Test data should be synthetic and tagged; test cleanup must be verified with read-only queries.

## Stage A — Integration and accounting transaction tests
Environment: user chose online application testing rather than local setup. Because the assistant cannot access deployment controls or the database directly, online runtime acceptance requires the user to open the deployed app and provide observed results. The reported empty database status is not independently verified.

### A1. Opening balances and trial balance
- [x] User reported migration 026 applied successfully and confirmed `opening_balance_batches`, three added `opening_balances` reference columns, and account 3900 Ekuitas Saldo Awal on 2026-11-29.
- [ ] Record the pre-existing Rp40,000,000 cash in KAS-UTAMA through the Saldo Awal Kas/Bank form. Expected journal: Dr 1100 Kas Rp40,000,000 / Cr 3900 Ekuitas Saldo Awal Rp40,000,000. Do not also record the same amount as Setoran Modal 3100.
- [ ] Record the two agreed cash purchases separately through Pembelian after the opening balance; verify cash remaining Rp2,665,000 after Rp22,310,000 and Rp15,025,000 purchases, assuming no other cash movements.
- [ ] Enter opening inventory by product/location only through the stock opening adjustment workflow, not a manual journal to account 1300. Opening stock gains now credit 3900 Ekuitas Saldo Awal rather than 3100 Modal Pemilik (PR #32 merged; CI passed).
- [ ] Confirm no opening AR/AP balances are required; a dedicated opening AR/AP wizard is not implemented.
- [ ] Trial balance debit equals credit.
- [ ] Inventory opening quantities, costs, locations, and inventory GL reconcile exactly.
- [ ] Duplicate opening entry is prevented/detected.

### A2. Transaction posting and rollback
Run each test with before/after ledger and stock snapshots:
- [ ] Purchase receipt is paid in full through cash/bank, increases stock, and posts inventory/cash journal exactly once.
- [ ] Supplier payment allocation is used only to settle verified legacy unpaid invoices; ordinary new purchases must already be paid.
- [ ] Retail sale reduces warehouse stock, posts receipt, revenue, HPP and journal atomically.
- [ ] Retail return restores stock/valuation and reverses the correct sale/HPP/receipt impact.
- [ ] Apply migration 027 from `server/migrations/027_supplier_return_credit_notes.sql` before any purchase return; verify account 1210, two new purchase_returns columns, and both supplier-credit tables.
- [ ] Purchase return reduces warehouse stock. For a fully paid invoice, the return creates a supplier credit note (1210) that is tracked and refunded or otherwise settled under an explicitly approved supplier agreement; it must not create an ordinary supplier payable.
- [ ] Distributor consignment delivery moves stock location only; no revenue or receivable until approved sell-through.
- [ ] Distributor sell-through report submission remains pending and has no posted GL/stock effect until owner approval.
- [ ] Approval posts stock/receivable/revenue/HPP/journal once.
- [ ] Distributor payment submission is pending; verification/allocation posts cash/AR once. Partial payments are supported; overpayments are rejected (PR #30 merged).
- [ ] Unsold consignment return request remains pending; approval moves good/damaged quantities to correct locations once.
- [ ] Stock adjustment/damage/loss posts movement and accounting according to configured reason.
- [ ] Expense, capital, draw, transfer, manual journal, and period close reconcile.
- [ ] Injected mid-transaction failure rolls back all related writes (no partial stock, cash, receivable, or journal).

## Stage B — Concurrency and idempotency
Use simultaneous requests from separate sessions and compare ledger snapshots:
- [ ] Retail requests competing for same SKU cannot oversell.
- [ ] Distributor reports cannot claim the same available consignment stock twice.
- [ ] Do not use shortage claims as posted stock/financial transactions yet: current approval/settlement records review metadata only and does not adjust distributor stock, create a distributor receivable, receive cash, or post a journal. Keep this workflow out of live operations until its accounting treatment is agreed and implemented.
- [ ] Duplicate/replayed approval cannot post twice.
- [ ] Simultaneous payment submit/verify cannot over-allocate or duplicate cash/AR.
- [ ] Cash/bank payments, expenses, refunds, and supplier payments cannot create unintended negative balances.
- [ ] Return requests cannot return already-sold or already-returned stock.
- [ ] Duplicate submission, retry, timeout-after-commit, rejection, cancellation, partial payment, and rejection of setoran above outstanding receivables are explicit and safe. Distributor advances/unapplied receipts are not supported.
- [ ] Location-weighted-average HPP for warehouse retail sales, consignment dispatch, distributor stock returns and inventory adjustments verified with hand-calculated cases.
- [ ] Purchase returns are reviewed for invoice-cost versus current-location-average differences; no FIFO lot allocation exists yet.

## Stage C — Access control and security
- [ ] Test unauthenticated, owner, admin (if configured), and distributor permissions on each route.
- [ ] Distributor A cannot access Distributor B's data by modifying IDs, URL parameters, query strings, or request bodies.
- [ ] Sessions revoked on logout, password reset, deactivation, and role/distributor reassignment.
- [ ] Owner bootstrap is one-time, rate-limited, disabled after setup, and produces audit evidence.
- [ ] Validation rejects malformed, negative, non-finite, over-limit, and unauthorized values.
- [ ] SQL uses parameters; server errors are sanitized; secrets are not exposed.
- [ ] Production TLS, secure cookie settings, CORS allowlist, rate limits, and secret configuration reviewed.
- [ ] Audit trail for create/edit/approve/reject/post/void/adjust/export is protected and complete.

## Stage D — Reconciliation and reporting
- [ ] Cash/bank opening and closing, receipts, refunds, expenses, purchases, supplier payments, transfers, and distributor remittances reconcile by account/date/source. GENERAL is a shared account type; RETAIL and SALES remain channel-specific.
- [ ] Transfers are balanced and do not become income/expense or double count movements.
- [ ] Verified distributor receipts must equal allocations to approved outstanding invoices; amounts above outstanding receivables are rejected. AR balances reconcile to ledger.
- [ ] Legacy supplier AP/payments (if any), supplier-credit notes and settlements (1210), retail receipts/refunds, expenses, capital/draw reconcile.
- [ ] Stock cards, warehouse/consignment/damaged quantities and location-weighted inventory value reconcile to inventory GL 1300.
- [ ] Dashboard, channel comparison, P&L, balance sheet, trial balance, AR/AP, stock reports and audit reports use correct posted/pending/voided status.
- [ ] Ecer vs Sales reports use historical price/HPP snapshots and allocated operating cost; no consignment delivery is counted as sales.
- [ ] CSV/PDF totals equal on-screen reports and source transactions; filters/date boundaries/timezone, pagination, and large exports tested.
- [ ] All discrepancies zero or individually documented, approved, and corrected; no unexplained balancing plugs.

## Stage E — Backup and recovery
**User decision:** manual backup before initial testing is skipped. This remains an accepted test-phase risk only; backup/restore proof is still required before production use.
- [ ] Confirm TiDB backup/export schedule, retention, access, encryption, and backup identifier/timestamp.
- [ ] Restore backup into isolated target (never overwrite the live database).
- [ ] Verify schema, indexes, key table counts, inventory/cash/AR/AP/journal totals, and application connectivity.
- [ ] Document responsible recovery person, RPO/RTO, restore instructions, and recovery decision points.

## Stage F — Owner and distributor UAT
Owner flows:
- [ ] Products/prices/MOQ, purchases, supplier payment, retail sale/return/refund, expense, capital/draw, cash-bank transfer, stock adjustment/opname, journal, period close.
- [ ] Approve/reject distributor reports, verify payments, approve/reject consignment returns.
- [ ] Check dashboard, stock card, cash-source reconciliation, aging, P&L, balance sheet, trial balance, exports, print slips, and audit log.

Distributor flows:
- [ ] Login/reset, own stock and handover notes, sales report submission, rejection/approval status.
- [ ] Payment submission, allocated/paid/partial status; overpayment is rejected.
- [ ] Unsold return request, inspection evidence, good/damaged classification, return status.
- [ ] Transaction notes, print/reprint, stock history, and cross-distributor denial.

- [ ] Desktop and mobile browser tests complete; print/PDF layouts readable.
- [ ] UAT evidence and owner sign-off recorded.

## Remaining feature gaps (not equivalent to test failures)
- Bank statement import/matching exists, but matching is informational only; no automatic posting or bank reconciliation journal workflow.
- Opening balance workflow currently covers cash/bank only; opening AR/AP is not implemented. Opening inventory is handled through stock opening adjustment.
- Self-service password change and forgot-password OTP via phone/email/WhatsApp are not implemented.
- Standard cash flow statement is not implemented; P&L and balance sheet are available.
- Complete standard PDF/print slips for all transaction types and audited reprints still need UAT.
- Unified investor report and drill-down across all modules still need end-to-end verification.
- Legacy cash_accounts rows that share one ledger_account_id still need to be checked; new accounts are assigned unique 110x/111x ledger subaccounts and code generation is capped to those families.
- Purchase returns use the original purchase invoice unit cost; no FIFO lot allocation tracks whether that exact purchase lot remains on hand. Review valuation differences when purchase prices vary.
- Supplier credit-note workflow is merged in PR #37. Migration 027 must be applied and reconciled before using any purchase return, because the purchase-return endpoint always writes its new columns.
- Transaction API idempotency keys for timeout-after-commit retries are not implemented across all posting endpoints.
- Verify deployment configuration, monitoring, backup, TLS, domain/CORS/cookies, rollback.

## Evidence template
For every test:
- Case ID:
- Commit SHA:
- TiDB version / isolated environment:
- Tester and timestamp (timezone):
- Setup/data:
- Steps:
- Expected:
- Actual:
- Result (PASS/FAIL/BLOCKED/NOT RUN):
- Evidence reference:
- Difference/root cause:
- Corrective commit or follow-up:
- Cleanup verified:

## Final gate
Only approve merge/deployment/real use when exact final-head CI is green, integration and concurrency tests pass in isolated TiDB, reconciliation differences are zero/explained, backup restore is proven, security/E2E and desktop/mobile UAT are signed off, remaining feature gaps are closed or formally accepted with risk, and owner signs the evidence log.
