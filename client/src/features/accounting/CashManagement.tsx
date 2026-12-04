import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Truck,
  ReceiptText,
  Wallet,
  Users,
  BarChart3,
  Menu,
  X,
  ShieldCheck,
  Database,
  ChevronRight,
  ChevronDown,
  ClipboardList,
  Plus,
  Trash2,
  RefreshCw,
  Save,
  AlertCircle,
  CheckCircle2,
  LogOut,
  Pencil,
  Power,
  RotateCcw,
  History,
  Download,
  Eye,
  EyeOff,
  Search,
  Printer,
  FileText,
  Check,
  XCircle,
  Calendar,
  ArrowDown,
  ArrowUp,
  Banknote,
  CircleDollarSign,
  Clock,
  UserRound,
  Settings,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react";
import { API, request } from "../../services/api.js";
import SearchableProductSelect from "../../components/SearchableProductSelect.js";
import ActionModal from "../../components/ActionModal.js";
import { useToast } from "../../components/ToastProvider.js";
import { parseBankCsv } from "../../services/bank-csv.js";
import {
  today,
  money,
  csvCell,
  downloadCsv,
  escapeHtml,
  printHtml,
  datetimeLocalNow,
  datetimeLocalToUtcSql,
  displayUtcSqlDateTime,
  formatDocStatus,
} from "../../services/formatters.js";
import type { User, Supplier, Product, Location, Item, Options } from "../../services/types.js";

export function CashManagement({ token }: { token: string }) {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [openingBalances, setOpeningBalances] = useState<any[]>([]);
  const [openingReady, setOpeningReady] = useState(false);
  const [openingError, setOpeningError] = useState("");
  const [openingDate, setOpeningDate] = useState(today());
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingCashAccountId, setOpeningCashAccountId] = useState("");
  const [openingNotes, setOpeningNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState("CASH");
  const [accountSource, setAccountSource] = useState("GENERAL");
  const [type, setType] = useState("CAPITAL");
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [reason, setReason] = useState("");
  const [actionModal, setActionModal] = useState<"opening" | "transaction" | null>(null);
  const availableOpeningAccounts = accounts.filter(
    (a) => !openingBalances.some((b) => Number(b.cash_account_id) === Number(a.id)),
  );
  async function load() {
    let cashAccounts: any[] = [];
    try {
      const d = await request("/api/cash-management", token);
      cashAccounts = d.accounts || [];
      setAccounts(cashAccounts);
      setHistory(d.history || []);
      if (!fromId && cashAccounts.length) setFromId(String(cashAccounts[0].id));
      if (!toId && cashAccounts.length) setToId(String(cashAccounts[0].id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat kas/bank");
    }
    try {
      const o = await request("/api/opening-balances", token);
      const items = o.items || [];
      setOpeningBalances(items);
      setOpeningReady(true);
      setOpeningError("");
      const opened = new Set(items.map((b: any) => Number(b.cash_account_id)));
      const choices = cashAccounts.filter((a: any) => !opened.has(Number(a.id)));
      setOpeningCashAccountId((current) =>
        choices.some((a: any) => String(a.id) === current)
          ? current
          : String(
              (
                choices.find((a: any) => a.account_code === "KAS-UTAMA") ||
                choices.find((a: any) => a.account_type === "CASH") ||
                choices[0]
              )?.id || "",
            ),
      );
    } catch (e) {
      setOpeningReady(false);
      setOpeningError(
        e instanceof Error ? e.message : "Fitur Saldo Awal belum tersedia; jalankan migration 026.",
      );
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function updateSource(id: number, source: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/cash-accounts/" + id + "/source", token, {
        method: "PATCH",
        body: JSON.stringify({ source_type: source }),
      });
      setMessage(d.message || "Kategori sumber akun diperbarui");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengubah kategori sumber akun");
      await load();
    } finally {
      setBusy(false);
    }
  }
  async function createAccount(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/cash-accounts", token, {
        method: "POST",
        body: JSON.stringify({
          account_name: accountName,
          account_type: accountType,
          source_type: accountSource,
        }),
      });
      setMessage(`${d.message} Kode: ${d.account_code}`);
      setAccountName("");
      setAccountSource("GENERAL");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat akun");
    } finally {
      setBusy(false);
    }
  }
  async function submitOpening(e: FormEvent) {
    e.preventDefault();
    const n = Number(openingAmount);
    if (!openingCashAccountId || !Number.isFinite(n) || n <= 0 || Math.round(n * 100) !== n * 100) {
      setOpeningError("Pilih akun dan isi nominal saldo awal yang valid.");
      return;
    }
    const account = accounts.find((a) => String(a.id) === openingCashAccountId);
    setActionModal("opening");
  }
  async function confirmOpeningBalance() {
    const n=Number(openingAmount); const account=accounts.find((a) => String(a.id) === openingCashAccountId); setActionModal(null); setBusy(true);
    setOpeningError("");
    setError("");
    setMessage("");
    try {
      const d = await request("/api/opening-balances", token, {
        method: "POST",
        body: JSON.stringify({
          cash_account_id: Number(openingCashAccountId),
          balance_date: openingDate,
          amount: n,
          notes: openingNotes,
        }),
      });
      setMessage(`${d.message} Nomor ${d.batch_code} · Jurnal ${d.journal_code}`);
      setOpeningAmount("");
      setOpeningNotes("");
      await load();
    } catch (e) {
      setOpeningError(e instanceof Error ? e.message : "Gagal mencatat saldo awal");
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0 || Math.round(n * 100) !== n * 100) {
      setError("Nominal wajib positif dan maksimal dua desimal.");
      return;
    }
    if (
      (type === "CAPITAL" && !toId) ||
      (type === "DRAW" && !fromId) ||
      (type === "TRANSFER" && (!fromId || !toId || fromId === toId))
    ) {
      setError("Pilih akun kas/bank yang sesuai.");
      return;
    }
    setActionModal("transaction");
  }
  async function confirmCashManagement() {
    const n=Number(amount); setActionModal(null); setBusy(true);
    setError("");
    setMessage("");
    try {
      const body = {
        transaction_type: type,
        transaction_date: date,
        amount: n,
        from_cash_account_id: type === "CAPITAL" ? undefined : Number(fromId),
        to_cash_account_id: type === "DRAW" ? undefined : Number(toId),
        reason,
      };
      const d = await request("/api/cash-management", token, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setMessage(`${d.message} Nomor ${d.transaction_code}`);
      setAmount("");
      setReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencatat transaksi");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <h2>Kas, Modal, Prive & Transfer</h2>
            <p>
              Semua transaksi langsung dibukukan ke jurnal. Transfer antar akun tidak menjadi
              pendapatan/beban.
            </p>
          </div>
          <button className="secondary-button" onClick={load}>
            <RefreshCw size={15} /> Muat Ulang
          </button>
        </div>
        {error && <div className="form-alert error-alert">{error}</div>}
        {message && <div className="form-alert success-alert">{message}</div>}
        <div className="product-table-wrap">
          <table className="product-table mobile-cards">
            <thead>
              <tr>
                <th>Akun</th>
                <th>Jenis</th>
                <th>Sumber</th>
                <th>Kode ledger</th>
                <th>Saldo buku</th>
                <th>Atur sumber</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td data-label="Akun">
                    <strong>{a.account_name}</strong>
                  </td>
                  <td data-label="Jenis">{a.account_type}</td>
                  <td data-label="Sumber">{a.source_type || "GENERAL"}</td>
                  <td data-label="Kode ledger">{a.ledger_code}</td>
                  <td data-label="Saldo buku">
                    <strong>{money(Number(a.balance))}</strong>
                  </td>
                  <td data-label="Atur sumber">
                    <select
                      value={a.source_type || "GENERAL"}
                      disabled={busy}
                      onChange={(e) => updateSource(Number(a.id), e.target.value)}
                    >
                      <option value="GENERAL">Umum / bersama</option>
                      <option value="RETAIL">Ecer</option>
                      <option value="SALES">Sales</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="form-section-title full-field">
          <span>01</span>
          <div>
            <h3>Saldo awal kas/bank</h3>
            <p>
              Catat uang yang sudah tersedia pada tanggal mulai pembukuan. Sistem membuat jurnal
              debit kas/bank dan kredit Ekuitas Saldo Awal. Ini bukan setoran modal pemilik.
            </p>
          </div>
        </div>
        {openingError && <div className="form-alert error-alert">{openingError}</div>}
        {openingReady && (
          <form className="form-grid" onSubmit={submitOpening}>
            <label className="field">
              Akun kas/bank *
              <select
                value={openingCashAccountId}
                onChange={(e) => setOpeningCashAccountId(e.target.value)}
                required
              >
                <option value="">Pilih akun</option>
                {availableOpeningAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_name} · {a.account_type}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Tanggal saldo awal *
              <input
                type="date"
                value={openingDate}
                onChange={(e) => setOpeningDate(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Nominal saldo awal *
              <input
                type="number"
                min="0.01"
                max="1000000000000"
                step="0.01"
                value={openingAmount}
                onChange={(e) => setOpeningAmount(e.target.value)}
                required
              />
            </label>
            <label className="field full-field">
              Catatan
              <input
                value={openingNotes}
                onChange={(e) => setOpeningNotes(e.target.value)}
                maxLength={500}
                placeholder="Contoh: Saldo kas usaha pada awal pembukuan"
              />
            </label>
            <button className="primary-button" disabled={busy || !availableOpeningAccounts.length}>
              {busy
                ? "Mencatat..."
                : availableOpeningAccounts.length
                  ? "Catat saldo awal"
                  : "Semua akun sudah memiliki saldo awal"}
            </button>
          </form>
        )}
        {openingReady && openingBalances.length > 0 && (
          <div className="product-table-wrap">
            <table className="product-table mobile-cards">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Akun</th>
                  <th>Nominal</th>
                  <th>Nomor saldo awal</th>
                  <th>Jurnal</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {openingBalances.map((b) => (
                  <tr key={b.id}>
                    <td data-label="Tanggal">{String(b.balance_date).slice(0, 10)}</td>
                    <td data-label="Akun">{b.account_name}</td>
                    <td data-label="Nominal">{money(Number(b.amount))}</td>
                    <td data-label="Nomor saldo awal">{b.batch_code}</td>
                    <td data-label="Jurnal">{b.journal_code || "—"}</td>
                    <td data-label="Catatan">{b.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <form className="form-grid" onSubmit={createAccount}>
          <div className="form-section-title full-field">
            <span>02</span>
            <div>
              <h3>Tambah akun kas/bank</h3>
              <p>
                Umum / bersama dapat dipakai untuk pembelian, biaya, penjualan ecer, dan setoran
                Sales. Kategori Ecer atau Sales membatasi akun untuk kanal tersebut.
              </p>
            </div>
          </div>
          <label className="field">
            Nama akun *
            <input
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              maxLength={100}
              required
              placeholder="Kas toko / BCA / Mandiri"
            />
          </label>
          <label className="field">
            Jenis *
            <select value={accountType} onChange={(e) => setAccountType(e.target.value)}>
              <option value="CASH">Kas</option>
              <option value="BANK">Bank</option>
            </select>
          </label>
          <label className="field">
            Sumber akun *
            <select value={accountSource} onChange={(e) => setAccountSource(e.target.value)}>
              <option value="GENERAL">Umum / bersama</option>
              <option value="RETAIL">Ecer</option>
              <option value="SALES">Sales</option>
            </select>
          </label>
          <button className="primary-button" disabled={busy}>
            Buat akun
          </button>
        </form>
        <form className="form-grid" onSubmit={submit}>
          <div className="form-section-title full-field">
            <span>03</span>
            <div>
              <h3>Transaksi kas/bank</h3>
              <p>Setoran modal, prive pemilik, atau transfer internal.</p>
            </div>
          </div>
          <label className="field">
            Jenis transaksi *
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="CAPITAL">Setoran modal</option>
              <option value="DRAW">Prive pemilik</option>
              <option value="TRANSFER">Transfer kas/bank</option>
            </select>
          </label>
          <label className="field">
            Tanggal *
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          {type !== "CAPITAL" && (
            <label className="field">
              Dari akun *
              <select value={fromId} onChange={(e) => setFromId(e.target.value)} required>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_name} — {money(Number(a.balance))}
                  </option>
                ))}
              </select>
            </label>
          )}
          {type !== "DRAW" && (
            <label className="field">
              Ke akun *
              <select value={toId} onChange={(e) => setToId(e.target.value)} required>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            Nominal *
            <input
              type="number"
              min="0.01"
              max="1000000000000"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label className="field full-field">
            Keterangan *
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              required
              placeholder="Sumber modal / tujuan transfer / alasan prive"
            />
          </label>
          <button className="primary-button" disabled={busy}>
            {busy ? "Mencatat..." : "Catat permanen & buat jurnal"}
          </button>
        </form>
      </section>
      <section className="panel">
        <div className="section-head">
          <div>
            <h3>Histori transaksi kas/bank</h3>
            <p>Modal, prive, dan transfer internal.</p>
          </div>
        </div>
        {history.length === 0 ? (
          <div className="empty-state">
            <Wallet size={28} />
            <p>Belum ada transaksi kas/bank.</p>
          </div>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table mobile-cards">
              <thead>
                <tr>
                  <th>Nomor</th>
                  <th>Tanggal</th>
                  <th>Jenis</th>
                  <th>Dari</th>
                  <th>Sumber dari</th>
                  <th>Ke</th>
                  <th>Sumber ke</th>
                  <th>Nominal</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td data-label="Nomor">{h.transaction_code}</td>
                    <td data-label="Tanggal">{String(h.transaction_date).slice(0, 10)}</td>
                    <td data-label="Jenis">{h.transaction_type}</td>
                    <td data-label="Dari">{h.from_account_name || "—"}</td>
                    <td data-label="Sumber dari">{h.from_source_type || "—"}</td>
                    <td data-label="Ke">{h.to_account_name || "—"}</td>
                    <td data-label="Sumber ke">{h.to_source_type || "—"}</td>
                    <td data-label="Nominal">{money(Number(h.amount))}</td>
                    <td data-label="Status">{h.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
  <ActionModal open={actionModal!==null} title={actionModal==="opening"?"Catat saldo awal kas/bank":"Catat Permanen transaksi kas/bank"} description={actionModal==="opening"?<>Saldo awal <strong>{accounts.find((a)=>String(a.id)===openingCashAccountId)?.account_name||"kas/bank"}</strong> sebesar {money(Number(openingAmount))} akan dijurnal ke Kas/Bank dan Ekuitas Saldo Awal.</>:<>{type==="CAPITAL"?"Setoran modal":type==="DRAW"?"Prive pemilik":"Transfer kas/bank"} sebesar <strong>{money(Number(amount))}</strong> akan langsung dibukukan.</>} busy={busy} confirmLabel={actionModal==="opening"?"Catat saldo awal":"Catat Permanen transaksi"} onClose={()=>{if(!busy)setActionModal(null)}} onConfirm={actionModal==="opening"?confirmOpeningBalance:confirmCashManagement}/>
      </section>
    </div>
  );
}
