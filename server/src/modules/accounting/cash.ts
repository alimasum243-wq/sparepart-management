import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../../db.js";
import { authMiddleware, ownerMiddleware } from "../../distributor.js";
import {
  money2,
  isDateOnly,
  hasAtMost2Decimals,
  hasAtMost3Decimals,
  needsRetailPriceOverride,
  validRetailOverrideReason,
  salesQuantityMeetsMoq,
  validUnitCost,
  cashSessionExpectedClosing,
  cashSessionVariance,
  validCashSessionCount,
  validCashSessionCancelReason,
  validTransactionHistoryPagination,
  validCashAccountSource,
  safeOperationalMessage,
  locationAverageUnitCost,
  manualJournalAccountAllowed,
  validOpeningBalanceAmount,
  validCashLedgerAccount,
} from "../../validation.js";
import {
  todayJakarta,
  getWarehouseLocationId,
  stockBalanceAtLocation,
  refreshProductAverageCost,
  assertAccountingPeriodOpen,
  purchaseReturnMigrationStatus,
  assertCashBalance,
} from "../shared.js";

const router = Router();
router.get(
  "/api/cash-reconciliation/accounts",
  authMiddleware,
  ownerMiddleware,
  async (req, res) => {
    const tenantId = Number((req as any).tenantId);
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT ca.id,ca.account_code,ca.account_name,ca.account_type,ca.source_type,COALESCE(mapped.id,fallback.id) ledger_account_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code,COALESCE(mapped.account_name,fallback.account_name) ledger_name,COALESCE(b.balance,0) system_balance FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 LEFT JOIN (SELECT jl.account_id,SUM(jl.debit-jl.credit) balance FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.tenant_id=jl.tenant_id AND je.status='POSTED' WHERE jl.tenant_id=? GROUP BY jl.account_id) b ON b.account_id=COALESCE(mapped.id,fallback.id) WHERE ca.tenant_id=? AND ca.is_active=1 ORDER BY ca.account_type,ca.account_name`,
        [tenantId, tenantId],
      );
      return res.json({ ok: true, accounts: rows });
    } catch (e) {
      return res
        .status(503)
        .json({ ok: false, message: safeOperationalMessage(e, "Gagal memuat akun kas/bank.") });
    }
  },
);
router.post(
  "/api/cash-reconciliation/sessions/:id/cancel",
  authMiddleware,
  ownerMiddleware,
  async (req, res) => {
    const tenantId = Number((req as any).tenantId),
      id = Number(req.params.id),
      reason = String(req.body?.reason || "").trim();
    if (!Number.isInteger(id) || id <= 0 || !validCashSessionCancelReason(reason))
      return res
        .status(400)
        .json({
          ok: false,
          message: "ID dan alasan pembatalan minimal 10 karakter (maks. 1000) wajib diisi.",
        });
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM cash_reconciliation_sessions WHERE id=? AND tenant_id=? AND status='OPEN' FOR UPDATE`,
        [id, tenantId],
      );
      if (!rows.length) throw new Error("Sesi tidak ditemukan atau sudah ditutup/dibatalkan.");
      const session = rows[0];
      await conn.execute(
        `UPDATE cash_reconciliation_sessions SET status='CANCELLED',closed_at=CURRENT_TIMESTAMP,closed_by_user_id=?,notes=CONCAT(COALESCE(notes,''),CASE WHEN COALESCE(notes,'')='' THEN '' ELSE '\\n' END,'DIBATALKAN: ',?) WHERE id=? AND tenant_id=? AND status='OPEN'`,
        [(req as any).identity!.id, reason, id, tenantId],
      );
      await conn.execute(
        `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'CANCEL','CASH_RECONCILIATION_SESSION',?,?)`,
        [
          tenantId,
          (req as any).identity!.id,
          id,
          `Pembatalan sesi ${session.session_code}: ${reason}`,
        ],
      );
      await conn.commit();
      return res.json({ ok: true, message: "Sesi dibatalkan; tidak ada jurnal yang dibuat." });
    } catch (e) {
      await conn.rollback();
      return res
        .status(400)
        .json({ ok: false, message: safeOperationalMessage(e, "Gagal membatalkan sesi.") });
    } finally {
      conn.release();
    }
  },
);
router.get(
  "/api/cash-reconciliation/sessions",
  authMiddleware,
  ownerMiddleware,
  async (req, res) => {
    const tenantId = Number((req as any).tenantId),
      from = String(req.query.from || ""),
      to = String(req.query.to || ""),
      limit = Number(req.query.limit || 500),
      offset = Number(req.query.offset || 0);
    if (
      ((from || to) && (!isDateOnly(from) || !isDateOnly(to) || from > to)) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 500 ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset > 100000
    )
      return res
        .status(400)
        .json({ ok: false, message: "Rentang tanggal atau pagination rekonsiliasi tidak valid." });
    try {
      const [rows] = await pool.execute<RowDataPacket[]>(
        `SELECT s.*,ca.account_name cash_account_name,ca.account_type,ca.source_type FROM cash_reconciliation_sessions s JOIN cash_accounts ca ON ca.id=s.cash_account_id AND ca.tenant_id=s.tenant_id WHERE s.tenant_id=? AND (s.status='OPEN' OR (?='' OR DATE(s.opened_at) BETWEEN ? AND ?)) ORDER BY s.opened_at DESC,s.id DESC LIMIT ? OFFSET ?`,
        [tenantId, from, from, to, limit + 1, offset],
      );
      return res.json({
        ok: true,
        sessions: rows.slice(0, limit),
        has_more: rows.length > limit,
        limit,
        offset,
      });
    } catch (e) {
      return res
        .status(503)
        .json({
          ok: false,
          message: safeOperationalMessage(
            e,
            "Tabel rekonsiliasi belum tersedia; jalankan migration 020 setelah audit schema.",
          ),
        });
    }
  },
);
router.post(
  "/api/cash-reconciliation/sessions/open",
  authMiddleware,
  ownerMiddleware,
  async (req, res) => {
    const tenantId = Number((req as any).tenantId),
      accountId = Number(req.body?.cash_account_id),
      opening = Number(req.body?.opening_count),
      notes = String(req.body?.notes || "").trim();
    if (
      !Number.isInteger(accountId) ||
      accountId <= 0 ||
      !validCashSessionCount(opening) ||
      notes.length > 1000
    )
      return res
        .status(400)
        .json({ ok: false, message: "Akun, saldo awal fisik, atau catatan tidak valid." });
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [accounts] = await conn.execute<RowDataPacket[]>(
        `SELECT ca.id,ca.account_name,ca.account_type,COALESCE(mapped.id,fallback.id) ledger_account_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1 FOR UPDATE`,
        [accountId, tenantId],
      );
      if (!accounts.length || !accounts[0].ledger_account_id)
        throw new Error("Akun kas/bank aktif atau akun ledger tidak ditemukan.");
      const [ledgerCheck] = await conn.execute<RowDataPacket[]>(
        `SELECT id,account_type FROM accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,
        [accounts[0].ledger_account_id, tenantId],
      );
      if (
        !ledgerCheck.length ||
        ledgerCheck[0].account_type !== "ASSET" ||
        !validCashLedgerAccount(String(accounts[0].account_type), String(accounts[0].ledger_code))
      )
        throw new Error("Akun ledger harus ASSET dan sesuai kelompok kode kas/bank.");
      const [open] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM cash_reconciliation_sessions WHERE tenant_id=? AND cash_account_id=? AND status='OPEN' FOR UPDATE`,
        [tenantId, accountId],
      );
      if (open.length)
        throw new Error(
          "Masih ada sesi rekonsiliasi terbuka untuk akun ini. Tutup sesi sebelumnya.",
        );
      const code = "CRS-" + Date.now() + "-" + randomUUID().slice(0, 8).toUpperCase();
      const [ins] = await conn.execute<ResultSetHeader>(
        `INSERT INTO cash_reconciliation_sessions (tenant_id,session_code,cash_account_id,opened_at,opening_count,system_opening,opening_variance,opened_by_user_id,status,notes) VALUES (?,?,?,CURRENT_TIMESTAMP,?,0,0,?,'OPEN',?)`,
        [tenantId, code, accountId, opening, (req as any).identity!.id, notes || null],
      );
      const [sessionRows] = await conn.execute<RowDataPacket[]>(
        `SELECT opened_at FROM cash_reconciliation_sessions WHERE id=? AND tenant_id=?`,
        [ins.insertId, tenantId],
      );
      const openedAt = sessionRows[0].opened_at;
      const [openingLedger] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(jl.debit-jl.credit),0) system_opening FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.status='POSTED' WHERE jl.tenant_id=? AND je.tenant_id=? AND jl.account_id=? AND jl.created_at<?`,
        [tenantId, tenantId, accounts[0].ledger_account_id, openedAt],
      );
      const systemOpening = money2(Number(openingLedger[0]?.system_opening || 0)),
        openingVariance = money2(opening - systemOpening);
      await conn.execute(
        `UPDATE cash_reconciliation_sessions SET system_opening=?,opening_variance=? WHERE id=? AND tenant_id=? AND status='OPEN'`,
        [systemOpening, openingVariance, ins.insertId, tenantId],
      );
      await conn.execute(
        `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'OPEN','CASH_RECONCILIATION_SESSION',?,?)`,
        [
          tenantId,
          (req as any).identity!.id,
          ins.insertId,
          `Buka sesi rekonsiliasi ${code}; timestamp DB; saldo fisik awal Rp${opening}; saldo sistem Rp${systemOpening}; selisih awal Rp${openingVariance}`,
        ],
      );
      await conn.commit();
      return res
        .status(201)
        .json({
          ok: true,
          session: { id: ins.insertId, session_code: code, status: "OPEN", opened_at: openedAt },
          message: "Sesi dibuka dengan waktu database; tidak ada jurnal yang dibuat.",
        });
    } catch (e) {
      await conn.rollback();
      return res
        .status(400)
        .json({
          ok: false,
          message: safeOperationalMessage(e, "Gagal membuka sesi rekonsiliasi."),
        });
    } finally {
      conn.release();
    }
  },
);
router.post(
  "/api/cash-reconciliation/sessions/:id/close",
  authMiddleware,
  ownerMiddleware,
  async (req, res) => {
    const tenantId = Number((req as any).tenantId),
      id = Number(req.params.id),
      closing = Number(req.body?.closing_count);
    if (!Number.isInteger(id) || id <= 0 || !validCashSessionCount(closing))
      return res.status(400).json({ ok: false, message: "ID atau saldo akhir fisik tidak valid." });
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [sessions] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM cash_reconciliation_sessions WHERE id=? AND tenant_id=? AND status='OPEN' FOR UPDATE`,
        [id, tenantId],
      );
      if (!sessions.length) throw new Error("Sesi tidak ditemukan atau sudah ditutup.");
      const session = sessions[0];
      const [accounts] = await conn.execute<RowDataPacket[]>(
        `SELECT ca.account_type,COALESCE(mapped.id,fallback.id) ledger_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1 FOR UPDATE`,
        [session.cash_account_id, tenantId],
      );
      if (!accounts.length || !accounts[0].ledger_id)
        throw new Error("Akun ledger kas/bank tidak ditemukan.");
      const [ledgerCheck] = await conn.execute<RowDataPacket[]>(
        `SELECT id,account_type FROM accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,
        [accounts[0].ledger_id, tenantId],
      );
      if (
        !ledgerCheck.length ||
        ledgerCheck[0].account_type !== "ASSET" ||
        !validCashLedgerAccount(String(accounts[0].account_type), String(accounts[0].ledger_code))
      )
        throw new Error("Akun ledger harus ASSET dan sesuai kelompok kode kas/bank.");
      const [closeClock] = await conn.execute<RowDataPacket[]>(
        `SELECT CURRENT_TIMESTAMP closed_at`,
      );
      const closedAt = closeClock[0].closed_at;
      const [moves] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(jl.debit-jl.credit),0) net_movement FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.status='POSTED' WHERE jl.tenant_id=? AND je.tenant_id=? AND jl.account_id=? AND jl.created_at>=? AND jl.created_at<=?`,
        [tenantId, tenantId, accounts[0].ledger_id, session.opened_at, closedAt],
      );
      const expected = cashSessionExpectedClosing(
          Number(session.system_opening),
          Number(moves[0].net_movement || 0),
        ),
        variance = cashSessionVariance(closing, expected);
      await conn.execute(
        `UPDATE cash_reconciliation_sessions SET status='CLOSED',closed_at=?,closing_count=?,expected_closing=?,variance=?,closed_by_user_id=? WHERE id=? AND tenant_id=? AND status='OPEN'`,
        [closedAt, closing, expected, variance, (req as any).identity!.id, id, tenantId],
      );
      await conn.execute(
        `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'CLOSE','CASH_RECONCILIATION_SESSION',?,?)`,
        [
          tenantId,
          (req as any).identity!.id,
          id,
          `Tutup sesi ${session.session_code}; timestamp DB; system opening Rp${session.system_opening}; expected Rp${expected}; counted Rp${closing}; variance Rp${variance}`,
        ],
      );
      await conn.commit();
      return res.json({
        ok: true,
        session: {
          id,
          expected_closing: expected,
          closing_count: closing,
          variance,
          status: "CLOSED",
          closed_at: closedAt,
        },
        message:
          "Sesi ditutup dengan waktu database. Selisih dicatat untuk audit; tidak otomatis membuat jurnal.",
      });
    } catch (e) {
      await conn.rollback();
      return res
        .status(400)
        .json({
          ok: false,
          message: safeOperationalMessage(e, "Gagal menutup sesi rekonsiliasi."),
        });
    } finally {
      conn.release();
    }
  },
);
router.get("/api/opening-balances", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  try {
    const [items] = await pool.execute<RowDataPacket[]>(
      `SELECT b.id,b.batch_code,b.cash_account_id,ca.account_name,ca.account_type,b.ledger_account_id,b.balance_date,b.amount,b.notes,b.journal_entry_id,je.journal_code,b.created_at FROM opening_balance_batches b JOIN cash_accounts ca ON ca.id=b.cash_account_id LEFT JOIN journal_entries je ON je.id=b.journal_entry_id WHERE b.tenant_id=? AND ca.tenant_id=b.tenant_id AND (je.tenant_id=b.tenant_id OR je.id IS NULL) AND b.status='POSTED' ORDER BY b.balance_date DESC,b.id DESC LIMIT 500`,
      [tenantId],
    );
    return res.json({ ok: true, items });
  } catch (e) {
    return res
      .status(503)
      .json({
        ok: false,
        message: safeOperationalMessage(
          e,
          "Fitur Saldo Awal belum tersedia; jalankan migration 026_opening_cash_balances.sql.",
        ),
      });
  }
});
router.post("/api/opening-balances", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const cashAccountId = Number(req.body?.cash_account_id),
    date = String(req.body?.balance_date || ""),
    amount = Number(req.body?.amount),
    notes = String(req.body?.notes || "").trim();
  if (
    !Number.isInteger(cashAccountId) ||
    cashAccountId <= 0 ||
    !isDateOnly(date) ||
    !validOpeningBalanceAmount(amount) ||
    notes.length > 500
  )
    return res
      .status(400)
      .json({ ok: false, message: "Akun, tanggal, nominal saldo awal, atau catatan tidak valid." });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await assertAccountingPeriodOpen(conn, date, tenantId);
    const [cash] = await conn.execute<RowDataPacket[]>(
      `SELECT ca.id,ca.account_name,ca.account_type,COALESCE(mapped.id,fallback.id) ledger_id FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.is_active=1 WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1 FOR UPDATE`,
      [cashAccountId, tenantId],
    );
    if (!cash.length) throw new Error("Akun kas/bank tidak aktif atau tidak ditemukan.");
    const ledgerId = Number(cash[0].ledger_id || 0);
    const [ledger] = await conn.execute<RowDataPacket[]>(
      `SELECT id,account_code,account_type FROM accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,
      [ledgerId, tenantId],
    );
    if (
      !ledger.length ||
      ledger[0].account_type !== "ASSET" ||
      !validCashLedgerAccount(String(cash[0].account_type), String(ledger[0].account_code))
    )
      throw new Error(
        "Akun ledger harus sesuai jenis akun kas/bank (kelompok kode 110x untuk kas atau 111x untuk bank).",
      );
    const [openingEquity] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM accounts WHERE tenant_id=? AND account_code='3900' AND account_type='EQUITY' AND is_active=1 FOR UPDATE`,
      [tenantId],
    );
    if (!openingEquity.length)
      throw new Error("Akun 3900 Ekuitas Saldo Awal belum tersedia. Jalankan migration 026.");
    const [existing] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM opening_balance_batches WHERE tenant_id=? AND (cash_account_id=? OR ledger_account_id=?) FOR UPDATE`,
      [tenantId, cashAccountId, ledgerId],
    );
    if (existing.length)
      throw new Error("Saldo awal untuk akun kas/bank atau ledger ini sudah pernah dicatat.");
    const [legacy] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM opening_balances WHERE tenant_id=? AND account_id=? AND (debit>0 OR credit>0) LIMIT 1 FOR UPDATE`,
      [tenantId, ledgerId],
    );
    if (legacy.length)
      throw new Error(
        "Sudah ada saldo awal lama untuk akun ledger ini. Periksa histori sebelum menambah saldo awal baru.",
      );
    const [capitalTx] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM cash_transactions WHERE tenant_id=? AND transaction_type='CAPITAL' AND to_cash_account_id=? AND status='POSTED' LIMIT 1 FOR UPDATE`,
      [tenantId, cashAccountId],
    );
    if (capitalTx.length)
      throw new Error(
        "Akun ini sudah memiliki transaksi setoran modal. Jangan catat nominal yang sama lagi sebagai saldo awal.",
      );
    const [prior] = await conn.execute<RowDataPacket[]>(
      `SELECT je.id FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id WHERE jl.tenant_id=? AND je.tenant_id=? AND jl.account_id=? AND je.status='POSTED' AND je.journal_date<=? LIMIT 1 FOR UPDATE`,
      [tenantId, tenantId, ledgerId, date],
    );
    if (prior.length)
      throw new Error(
        "Sudah ada transaksi pada atau sebelum tanggal saldo awal. Catat saldo awal sebagai transaksi pertama pada akun ini atau periksa histori terlebih dahulu.",
      );
    const batchCode = `OB-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [batch] = await conn.execute<ResultSetHeader>(
      `INSERT INTO opening_balance_batches (tenant_id,batch_code,cash_account_id,ledger_account_id,balance_date,amount,notes,created_by_user_id,status) VALUES (?,?,?,?,?,?,?,?,'POSTED')`,
      [
        tenantId,
        batchCode,
        cashAccountId,
        ledgerId,
        date,
        amount,
        notes || null,
        (req as any).identity?.id || null,
      ],
    );
    const journalCode = `JRN-${batchCode}`;
    const [journal] = await conn.execute<ResultSetHeader>(
      `INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'OPENING_BALANCE', ?, ?, 'POSTED', ?)`,
      [
        tenantId,
        journalCode,
        date,
        batch.insertId,
        `Saldo awal ${cash[0].account_name}`,
        (req as any).identity?.id || null,
      ],
    );
    const journalId = Number(journal.insertId);
    await conn.execute(
      `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?),(?,?,?,0,?,?)`,
      [
        tenantId,
        journalId,
        ledgerId,
        amount,
        `Saldo awal ${cash[0].account_name}`,
        journalId,
        Number(openingEquity[0].id),
        amount,
        "Ekuitas saldo awal usaha",
      ],
    );
    await conn.execute(
      `UPDATE opening_balance_batches SET journal_entry_id=? WHERE id=? AND tenant_id=?`,
      [journalId, batch.insertId, tenantId],
    );
    await conn.execute(
      `INSERT INTO opening_balances (tenant_id,account_id,balance_date,debit,credit,notes,batch_id,journal_entry_id,created_by_user_id) VALUES (?,?,?,?,0,?,?,?,?)`,
      [
        tenantId,
        ledgerId,
        date,
        amount,
        notes || batchCode,
        batch.insertId,
        journalId,
        (req as any).identity?.id || null,
      ],
    );
    await conn.execute(
      `INSERT INTO opening_balances (tenant_id,account_id,balance_date,debit,credit,notes,batch_id,journal_entry_id,created_by_user_id) VALUES (?,?,?, ?,0,?,?,?,?)`,
      [
        tenantId,
        Number(openingEquity[0].id),
        date,
        amount,
        notes || batchCode,
        batch.insertId,
        journalId,
        (req as any).identity?.id || null,
      ],
    );
    await conn.execute(
      `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','OPENING_BALANCE',?,?)`,
      [
        tenantId,
        (req as any).identity?.id || null,
        batch.insertId,
        `Saldo awal ${cash[0].account_name}: ${amount}; jurnal ${journalCode}`,
      ],
    );
    await conn.commit();
    return res
      .status(201)
      .json({
        ok: true,
        message: "Saldo awal kas/bank berhasil dicatat dan dijurnal.",
        batch_code: batchCode,
        journal_code: journalCode,
        journal_entry_id: journalId,
        amount,
      });
  } catch (e) {
    await conn.rollback();
    const duplicate = (e as { code?: string })?.code === "ER_DUP_ENTRY";
    return res
      .status(duplicate ? 409 : 400)
      .json({
        ok: false,
        message: safeOperationalMessage(e, "Gagal mencatat saldo awal kas/bank."),
      });
  } finally {
    conn.release();
  }
});
router.get("/api/cash-management", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  try {
    const [accounts] = await pool.execute<RowDataPacket[]>(
      `SELECT ca.id,ca.account_code,ca.account_name,ca.account_type,ca.source_type,COALESCE(mapped.id,fallback.id) ledger_account_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code,COALESCE(mapped.account_name,fallback.account_name) ledger_name,COALESCE(b.balance,0) balance FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 LEFT JOIN (SELECT jl.account_id,SUM(jl.debit-jl.credit) balance FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.tenant_id=jl.tenant_id AND je.status='POSTED' WHERE jl.tenant_id=? GROUP BY jl.account_id) b ON b.account_id=COALESCE(mapped.id,fallback.id) WHERE ca.tenant_id=? AND ca.is_active=1 ORDER BY ca.account_type,ca.account_name`,
      [tenantId, tenantId],
    );
    const [history] = await pool.execute<RowDataPacket[]>(
      `SELECT t.*,f.account_name from_account_name,f.source_type from_source_type,ta.account_name to_account_name,ta.source_type to_source_type FROM cash_transactions t LEFT JOIN cash_accounts f ON f.id=t.from_cash_account_id AND f.tenant_id=t.tenant_id LEFT JOIN cash_accounts ta ON ta.id=t.to_cash_account_id AND ta.tenant_id=t.tenant_id WHERE t.tenant_id=? ORDER BY t.transaction_date DESC,t.id DESC LIMIT 200`,
      [tenantId],
    );
    return res.json({ ok: true, accounts, history });
  } catch {
    return res.status(500).json({ ok: false, message: "Gagal memuat kas/bank dan histori." });
  }
});

router.post("/api/cash-accounts", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const name = String(req.body?.account_name || "").trim(),
    type = String(req.body?.account_type || "").toUpperCase(),
    source = String(req.body?.source_type || "GENERAL").toUpperCase();
  if (
    !name ||
    name.length > 100 ||
    !["CASH", "BANK"].includes(type) ||
    !validCashAccountSource(source)
  )
    return res
      .status(400)
      .json({ ok: false, message: "Nama akun dan jenis kas/bank valid wajib diisi." });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const prefix = type === "BANK" ? "111" : "110",
      base = type === "BANK" ? 1110 : 1100;
    const [codes] = await conn.execute<RowDataPacket[]>(
      `SELECT account_code FROM accounts WHERE tenant_id=? AND account_code LIKE ? AND account_code REGEXP '^[0-9]+$' ORDER BY account_code FOR UPDATE`,
      [tenantId, `${prefix}%`],
    );
    let code = base;
    for (const r of codes) {
      const n = Number(r.account_code);
      if (n >= code) code = n + 1;
    }
    if (!validCashLedgerAccount(type, String(code)))
      throw new Error(
        "Kelompok kode akun kas/bank sudah penuh. Buat akun hanya dalam kelompok 110x untuk kas atau 111x untuk bank.",
      );
    const accountName = `${type === "BANK" ? "Bank" : "Kas"} - ${name}`;
    await conn.execute(
      `INSERT INTO accounts (tenant_id,account_code,account_name,account_type,is_active) VALUES (?,?,?, 'ASSET',1)`,
      [tenantId, String(code), accountName],
    );
    const [a] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM accounts WHERE tenant_id=? AND account_code=?`,
      [tenantId, String(code)],
    );
    const [ca] = await conn.execute<ResultSetHeader>(
      `INSERT INTO cash_accounts (tenant_id,account_code,account_name,account_type,is_active,ledger_account_id,source_type) VALUES (?,?,?,?,1,?,?)`,
      [tenantId, String(code), name, type, a[0].id, source],
    );
    await conn.execute(
      `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'CREATE','CASH_ACCOUNT',?,?)`,
      [
        tenantId,
        (req as any).identity?.id || null,
        ca.insertId,
        `Akun ${type} ${name} dibuat; sumber ${source}; ledger ${code}`,
      ],
    );
    await conn.commit();
    return res
      .status(201)
      .json({
        ok: true,
        message: "Akun kas/bank dibuat.",
        id: ca.insertId,
        account_code: String(code),
      });
  } catch (e) {
    await conn.rollback();
    return res
      .status(400)
      .json({ ok: false, message: safeOperationalMessage(e, "Gagal membuat akun kas/bank.") });
  } finally {
    conn.release();
  }
});

router.patch("/api/cash-accounts/:id/source", async (req, res) => {
  const tenantId = Number((req as any).tenantId),
    id = Number(req.params.id),
    source = String(req.body?.source_type || "").toUpperCase();
  if (!Number.isInteger(id) || id <= 0 || !validCashAccountSource(source))
    return res
      .status(400)
      .json({ ok: false, message: "ID akun atau kategori sumber kas tidak valid." });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [accounts] = await conn.execute<RowDataPacket[]>(
      `SELECT id,account_name,account_type,ledger_account_id,source_type FROM cash_accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,
      [id, tenantId],
    );
    if (!accounts.length) throw new Error("Akun kas/bank tidak aktif atau tidak ditemukan.");
    const a = accounts[0];
    if (String(a.source_type || "GENERAL").toUpperCase() === source) {
      await conn.commit();
      return res.json({ ok: true, message: "Kategori sumber akun tidak berubah." });
    }
    const [sessions] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM cash_reconciliation_sessions WHERE tenant_id=? AND cash_account_id=? AND status='OPEN' FOR UPDATE`,
      [tenantId, id],
    );
    if (sessions.length)
      throw new Error("Tutup sesi rekonsiliasi akun sebelum mengubah kategori sumber.");
    const code = String(a.account_type).toUpperCase() === "BANK" ? "1110" : "1100";
    const [mapped] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,
      [Number(a.ledger_account_id || 0), tenantId],
    );
    let ledgerId = Number(mapped[0]?.id || 0);
    if (!ledgerId) {
      const [fallback] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM accounts WHERE tenant_id=? AND account_code=? AND is_active=1 FOR UPDATE`,
        [tenantId, code],
      );
      ledgerId = Number(fallback[0]?.id || 0);
    }
    if (!ledgerId) throw new Error("Akun ledger aktif tidak ditemukan.");
    const [usage] = await conn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) used_count FROM journal_lines WHERE tenant_id=? AND account_id=?`,
      [tenantId, ledgerId],
    );
    const [cashUsage] = await conn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) used_count FROM cash_transactions WHERE tenant_id=? AND (from_cash_account_id=? OR to_cash_account_id=?)`,
      [tenantId, id, id],
    );
    if (Number(usage[0]?.used_count || 0) > 0 || Number(cashUsage[0]?.used_count || 0) > 0)
      throw new Error(
        "Kategori sumber akun yang sudah memiliki transaksi tidak boleh diubah. Buat akun baru untuk kategori lain.",
      );
    await conn.execute(
      `UPDATE cash_accounts SET source_type=? WHERE id=? AND tenant_id=? AND is_active=1`,
      [source, id, tenantId],
    );
    await conn.execute(
      `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'UPDATE','CASH_ACCOUNT_SOURCE',?,?)`,
      [
        tenantId,
        (req as any).identity?.id || null,
        id,
        `Kategori sumber akun ${a.account_name} diubah dari ${a.source_type || "GENERAL"} menjadi ${source}`,
      ],
    );
    await conn.commit();
    return res.json({
      ok: true,
      message: "Kategori sumber akun berhasil diubah.",
      source_type: source,
    });
  } catch (e) {
    await conn.rollback();
    return res
      .status(400)
      .json({
        ok: false,
        message: safeOperationalMessage(e, "Gagal mengubah kategori sumber akun."),
      });
  } finally {
    conn.release();
  }
});
router.post("/api/cash-management", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const {
    transaction_type,
    transaction_date,
    amount,
    from_cash_account_id,
    to_cash_account_id,
    reason,
  } = req.body || {};
  const type = String(transaction_type || "").toUpperCase(),
    amt = Number(amount),
    fromId = Number(from_cash_account_id || 0),
    toId = Number(to_cash_account_id || 0);
  if (
    !["CAPITAL", "DRAW", "TRANSFER"].includes(type) ||
    !isDateOnly(transaction_date) ||
    !Number.isFinite(amt) ||
    amt <= 0 ||
    amt > 1000000000000 ||
    !hasAtMost2Decimals(amt) ||
    !String(reason || "").trim() ||
    String(reason || "").length > 1000
  )
    return res
      .status(400)
      .json({ ok: false, message: "Jenis, tanggal, nominal, dan keterangan valid wajib diisi." });
  if (
    (type === "CAPITAL" && !toId) ||
    (type === "DRAW" && !fromId) ||
    (type === "TRANSFER" && (!fromId || !toId || fromId === toId))
  )
    return res.status(400).json({ ok: false, message: "Pilih akun kas/bank yang valid." });
  const ids = [...new Set([fromId, toId].filter((x) => x > 0))].sort((a, b) => a - b);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await assertAccountingPeriodOpen(conn, transaction_date, tenantId);
    const placeholders = ids.map(() => "?").join(",");
    const [cash] = await conn.execute<RowDataPacket[]>(
      `SELECT id,account_type,ledger_account_id FROM cash_accounts WHERE tenant_id=? AND id IN (${placeholders}) AND is_active=1 ORDER BY id FOR UPDATE`,
      [tenantId, ...ids],
    );
    if (cash.length !== ids.length)
      throw new Error("Akun kas/bank tidak aktif atau tidak ditemukan.");
    const accountLedger = async (id: number) => {
      const row = cash.find((x: any) => Number(x.id) === id);
      if (!row) throw new Error("Akun kas/bank tidak ditemukan.");
      const code = String(row.account_type).toUpperCase() === "BANK" ? "1110" : "1100";
      const [a] = await conn.execute<RowDataPacket[]>(
        `SELECT id,account_type,account_code FROM accounts WHERE id=? AND tenant_id=? AND is_active=1`,
        [Number(row.ledger_account_id || 0), tenantId],
      );
      let ledger = a[0];
      if (!ledger) {
        const [fallback] = await conn.execute<RowDataPacket[]>(
          `SELECT id,account_type,account_code FROM accounts WHERE tenant_id=? AND account_code=? AND is_active=1`,
          [tenantId, code],
        );
        ledger = fallback[0];
      }
      if (
        !ledger ||
        ledger.account_type !== "ASSET" ||
        !validCashLedgerAccount(String(row.account_type), String(ledger.account_code))
      )
        throw new Error(
          `Akun ledger ${code} tidak tersedia, bukan ASSET, atau kelompok kodenya tidak sesuai.`,
        );
      return Number(ledger.id);
    };
    const fromLedger = fromId ? await accountLedger(fromId) : null,
      toLedger = toId ? await accountLedger(toId) : null;
    if (type === "TRANSFER" && fromLedger === toLedger)
      throw new Error(
        "Transfer antar akun dengan ledger sama belum dapat dicatat; buat akun kas/bank terpisah.",
      );
    if (type === "DRAW" || type === "TRANSFER") {
      const sourceLedger = Number(fromLedger);
      const [ledgerLock] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,
        [sourceLedger, tenantId],
      );
      if (!ledgerLock.length) throw new Error("Akun ledger sumber kas/bank tidak tersedia.");
      const [bal] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(jl.debit-jl.credit),0) balance FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.status='POSTED' WHERE jl.tenant_id=? AND je.tenant_id=? AND jl.account_id=?`,
        [tenantId, tenantId, sourceLedger],
      );
      if (Number(bal[0]?.balance || 0) < amt) throw new Error("Saldo kas/bank tidak mencukupi.");
    }
    const [accounts] = await conn.execute<RowDataPacket[]>(
      `SELECT id,account_code FROM accounts WHERE tenant_id=? AND account_code IN ('3100','3200') AND is_active=1`,
      [tenantId],
    );
    const capital = Number(accounts.find((a: any) => a.account_code === "3100")?.id || 0),
      draw = Number(accounts.find((a: any) => a.account_code === "3200")?.id || 0);
    if ((type === "CAPITAL" && !capital) || (type === "DRAW" && !draw))
      throw new Error("Akun modal/prive belum tersedia.");
    const code = `CASH-${type}-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const journalCode = `JRN-${code}`;
    const [j] = await conn.execute<ResultSetHeader>(
      `INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?,?,?,?,'POSTED',?)`,
      [
        tenantId,
        journalCode,
        transaction_date,
        "CASH_MANAGEMENT",
        0,
        `${type}: ${reason}`,
        (req as any).identity?.id || null,
      ],
    );
    const journalId = Number(j.insertId);
    if (type === "CAPITAL")
      await conn.execute(
        `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?),(?,?,?,0,?,?)`,
        [
          tenantId,
          journalId,
          toLedger,
          amt,
          `Setoran modal ke ${toId}`,
          tenantId,
          journalId,
          capital,
          amt,
          `Modal pemilik: ${reason}`,
        ],
      );
    else if (type === "DRAW")
      await conn.execute(
        `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?),(?,?,?,0,?,?)`,
        [
          tenantId,
          journalId,
          draw,
          amt,
          `Prive pemilik: ${reason}`,
          tenantId,
          journalId,
          fromLedger,
          amt,
          `Prive dari akun ${fromId}`,
        ],
      );
    else
      await conn.execute(
        `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?),(?,?,?,0,?,?)`,
        [
          tenantId,
          journalId,
          toLedger,
          amt,
          `Transfer masuk ke ${toId}`,
          tenantId,
          journalId,
          fromLedger,
          amt,
          `Transfer keluar dari ${fromId}`,
        ],
      );
    const [tx] = await conn.execute<ResultSetHeader>(
      `INSERT INTO cash_transactions (tenant_id,transaction_code,transaction_type,transaction_date,from_cash_account_id,to_cash_account_id,amount,reason,journal_entry_id,status,created_by_user_id,posted_at) VALUES (?,?,?,?,?,?,?,?,?,'POSTED',?,CURRENT_TIMESTAMP)`,
      [
        tenantId,
        code,
        type,
        transaction_date,
        fromId || null,
        toId || null,
        amt,
        String(reason).trim(),
        journalId,
        (req as any).identity?.id || null,
      ],
    );
    await conn.execute(`UPDATE journal_entries SET source_id=? WHERE id=? AND tenant_id=?`, [
      tx.insertId,
      journalId,
      tenantId,
    ]);
    await conn.execute(
      `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','CASH_TRANSACTION',?,?)`,
      [tenantId, (req as any).identity?.id || null, tx.insertId, `${code} ${type} ${amt}`],
    );
    await conn.commit();
    return res
      .status(201)
      .json({
        ok: true,
        message: "Transaksi kas/bank berhasil dicatat dan dijurnal.",
        transaction_code: code,
        journal_entry_id: journalId,
      });
  } catch (e) {
    await conn.rollback();
    return res
      .status(400)
      .json({
        ok: false,
        message: safeOperationalMessage(e, "Gagal mencatat transaksi kas/bank."),
      });
  } finally {
    conn.release();
  }
});

export default router;
