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
} from "../../services/formatters.js";
import type { User, Supplier, Product, Location, Item, Options } from "../../services/types.js";

export function CashReconciliation({ token }: { token: string }) {
  const [accounts, setAccounts] = useState<any[]>([]),
    [sessions, setSessions] = useState<any[]>([]),
    [accountId, setAccountId] = useState(""),
    [opening, setOpening] = useState(""),
    [notes, setNotes] = useState(""),
    [closing, setClosing] = useState<Record<number, string>>({}),
    [from, setFrom] = useState(() =>
      new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA"),
    ),
    [to, setTo] = useState(today()),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [exporting, setExporting] = useState(false),
    [hasMore, setHasMore] = useState(false),
    [loadedFrom, setLoadedFrom] = useState(""),
    [loadedTo, setLoadedTo] = useState(""),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [actionModal, setActionModal] = useState<"cancel" | "close" | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [actionSessionId, setActionSessionId] = useState<number | null>(null);
  async function load() {
    setLoading(true);
    setError("");
    try {
      const [a, s] = await Promise.all([
        request("/api/cash-reconciliation/accounts", token),
        request(
          "/api/cash-reconciliation/sessions?from=" +
            encodeURIComponent(from) +
            "&to=" +
            encodeURIComponent(to) +
            "&limit=500&offset=0",
          token,
        ),
      ]);
      setAccounts(a.accounts || []);
      setSessions(s.sessions || []);
      setHasMore(Boolean(s.has_more));
      setLoadedFrom(from);
      setLoadedTo(to);
      if (!accountId && a.accounts?.length) setAccountId(String(a.accounts[0].id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat rekonsiliasi kas");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [from, to]);
  async function loadMore() {
    if (!hasMore || loading || from !== loadedFrom || to !== loadedTo) return;
    setLoading(true);
    setError("");
    try {
      const d = await request(
        "/api/cash-reconciliation/sessions?from=" +
          encodeURIComponent(from) +
          "&to=" +
          encodeURIComponent(to) +
          "&limit=500&offset=" +
          sessions.length,
        token,
      );
      setSessions((prev) => [...prev, ...(d.sessions || [])]);
      setHasMore(Boolean(d.has_more));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat halaman sesi berikutnya");
    } finally {
      setLoading(false);
    }
  }
  async function fetchAllSessions(maxRows = 10000) {
    let all: any[] = [],
      offset = 0,
      more = true;
    while (more && all.length < maxRows) {
      const limit = Math.min(500, maxRows - all.length);
      const d = await request(
        "/api/cash-reconciliation/sessions?from=" +
          encodeURIComponent(from) +
          "&to=" +
          encodeURIComponent(to) +
          "&limit=" +
          limit +
          "&offset=" +
          offset,
        token,
      );
      all = all.concat(d.sessions || []);
      more = Boolean(d.has_more);
      offset += Number(d.sessions?.length || 0);
      if (!d.sessions?.length) break;
    }
    return { rows: all, truncated: more };
  }
  async function openSession(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/cash-reconciliation/sessions/open", token, {
        method: "POST",
        body: JSON.stringify({
          cash_account_id: Number(accountId),
          opening_count: Number(opening),
          notes,
        }),
      });
      setMessage(d.message || "Sesi dibuka");
      setOpening("");
      setNotes("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuka sesi");
    } finally {
      setBusy(false);
    }
  }
  function cancelSession(id: number) {
    setActionSessionId(id); setCancelReason(""); setActionModal("cancel");
  }
  function closeSession(id: number) {
    const amount = Number(closing[id]);
    if (!Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) !== amount * 100) {
      setError("Saldo tutup harus positif atau nol dan maksimal dua desimal.");
      return;
    }
    setActionSessionId(id); setActionModal("close");
  }
  async function confirmCashAction() {
    if (actionSessionId === null || !actionModal) return;
    if (actionModal === "cancel" && cancelReason.trim().length < 10) {
      setError("Pembatalan tidak dilakukan; alasan minimal 10 karakter.");
      return;
    }
    const id = actionSessionId;
    setBusy(true); setError(""); setMessage("");
    try {
      const d = actionModal === "cancel"
        ? await request("/api/cash-reconciliation/sessions/" + id + "/cancel", token, {method:"POST",body:JSON.stringify({reason:cancelReason.trim()})})
        : await request("/api/cash-reconciliation/sessions/" + id + "/close", token, {method:"POST",body:JSON.stringify({closing_count:Number(closing[id])})});
      setMessage(d.message || (actionModal === "cancel" ? "Sesi dibatalkan" : "Sesi ditutup"));
      if (actionModal === "close") setClosing({ ...closing, [id]: "" });
      setActionModal(null); setActionSessionId(null); setCancelReason(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal memproses sesi"); }
    finally { setBusy(false); }
  }
  async function exportPdfHistory() {
    setExporting(true);
    setError("");
    try {
      const all = await fetchAllSessions();
      const data = all.rows;
      const body = data
        .map(
          (s) =>
            "<tr>" +
            [
              s.session_code,
              s.cash_account_name,
              s.account_type,
              s.source_type || "GENERAL",
              s.status,
              displayUtcSqlDateTime(s.opened_at),
              money(s.opening_count),
              money(s.system_opening),
              money(s.opening_variance),
              s.closed_at ? displayUtcSqlDateTime(s.closed_at) : "—",
              s.closing_count == null ? "—" : money(s.closing_count),
              s.expected_closing == null ? "—" : money(s.expected_closing),
              s.variance == null ? "—" : money(s.variance),
              s.notes || "—",
            ]
              .map((v) => "<td>" + escapeHtml(String(v)) + "</td>")
              .join("") +
            "</tr>",
        )
        .join("");
      const note = all.truncated
        ? "Ekspor dibatasi 10.000 sesi; persempit rentang tanggal untuk hasil lengkap."
        : "Seluruh sesi pada rentang dimuat.";
      printHtml(
        "Rekonsiliasi Kas & Bank",
        `<h1>REKONSILIASI KAS & BANK</h1><p class="meta">Periode dibuka ${escapeHtml(from)} s.d. ${escapeHtml(to)} · Dibuat ${escapeHtml(new Date().toLocaleString("id-ID"))} · ${data.length} sesi</p><table><thead><tr><th>Kode</th><th>Akun</th><th>Tipe</th><th>Sumber</th><th>Status</th><th>Buka</th><th>Awal fisik</th><th>Awal buku</th><th>Selisih awal</th><th>Tutup</th><th>Akhir fisik</th><th>Expected</th><th>Selisih akhir</th><th>Catatan</th></tr></thead><tbody>${body}</tbody></table><p class="note">${escapeHtml(note)} Sesi ini merupakan rekonsiliasi informasi, tidak membuat jurnal koreksi otomatis.</p>`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencetak laporan rekonsiliasi");
    } finally {
      setExporting(false);
    }
  }
  async function exportHistory() {
    setExporting(true);
    setError("");
    try {
      const all = await fetchAllSessions();
      const rows = [
        [
          "REKONSILIASI KAS/BANK",
          from,
          to,
          "Dibuat",
          new Date().toLocaleString("id-ID"),
          "Jumlah sesi",
          all.rows.length,
        ],
        [
          "Kode sesi",
          "Akun",
          "Tipe",
          "Sumber",
          "Status",
          "Dibuka",
          "Saldo awal fisik",
          "Saldo awal sistem",
          "Selisih awal",
          "Ditutup",
          "Saldo akhir fisik",
          "Saldo akhir sistem",
          "Selisih",
          "Catatan",
        ],
        ...all.rows.map((s) => [
          s.session_code,
          s.cash_account_name,
          s.account_type,
          s.source_type || "GENERAL",
          s.status,
          s.opened_at,
          s.opening_count,
          s.system_opening ?? "",
          s.opening_variance ?? "",
          s.closed_at || "",
          s.closing_count ?? "",
          s.expected_closing ?? "",
          s.variance ?? "",
          s.notes || "",
        ]),
      ];
      if (all.truncated)
        rows.push([
          "PERINGATAN",
          "Ekspor dibatasi 10.000 sesi. Persempit rentang tanggal untuk hasil lengkap.",
        ]);
      downloadCsv(
        "rekonsiliasi-kas-" + from + "-" + to + ".csv",
        rows.map((r) => r.map(csvCell).join(",")).join("\r\n"),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal ekspor rekonsiliasi");
    } finally {
      setExporting(false);
    }
  }
  return (
    <section className="purchase-page">
      <div className="purchase-intro">
        <div>
          <span className="eyebrow">PENGENDALIAN FISIK KAS/BANK</span>
          <h2>Rekonsiliasi Kas & Bank</h2>
          <p>
            Hitung saldo pembukaan dan penutupan. Sistem menghitung mutasi jurnal posted selama
            sesi. Selisih dicatat untuk audit; tidak membuat jurnal otomatis.
          </p>
        </div>
        <button className="secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={15} /> Muat ulang
        </button>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && <div className="form-alert success-alert">{message}</div>}
      <form className="panel purchase-panel" onSubmit={openSession}>
        <div className="form-section-title">
          <span>01</span>
          <div>
            <h3>Buka sesi hitung</h3>
            <p>
              Satu sesi aktif per akun kas/bank. Waktu buka dan tutup dicatat otomatis oleh
              database; tidak dapat dimundurkan atau diubah manual.
            </p>
          </div>
        </div>
        <div className="form-grid">
          <label className="field">
            Akun kas/bank *
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
              <option value="">Pilih akun</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name} ({a.account_type}/{a.source_type || "GENERAL"}) — saldo buku{" "}
                  {money(a.system_balance)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Saldo fisik awal *
            <input
              type="number"
              min="0"
              step="0.01"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
              required
            />
          </label>
          <label className="field full-field">
            Catatan awal
            <input maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
        <button className="primary-button" disabled={busy || !accountId}>
          Buka sesi
        </button>
      </form>
      <section className="panel purchase-panel">
        <div className="section-head">
          <div>
            <h2>Sesi terbuka</h2>
            <p>Masukkan saldo fisik penutupan; waktu tutup dicatat otomatis oleh database.</p>
          </div>
        </div>
        {loading ? (
          <p>Memuat...</p>
        ) : sessions.filter((s) => s.status === "OPEN").length === 0 ? (
          <p className="muted">Tidak ada sesi terbuka dalam filter periode.</p>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Akun</th>
                  <th>Kode sesi</th>
                  <th>Sumber</th>
                  <th>Waktu buka</th>
                  <th>Saldo awal fisik</th>
                  <th>Saldo awal sistem</th>
                  <th>Selisih awal</th>
                  <th>Saldo fisik tutup</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sessions
                  .filter((s) => s.status === "OPEN")
                  .map((s) => (
                    <tr key={s.id}>
                      <td>{s.cash_account_name}</td>
                      <td>{s.session_code}</td>
                      <td>{s.source_type || "GENERAL"}</td>
                      <td>{displayUtcSqlDateTime(s.opened_at)}</td>
                      <td>{money(s.opening_count)}</td>
                      <td>{money(s.system_opening)}</td>
                      <td>{money(s.opening_variance)}</td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={closing[s.id] || ""}
                          onChange={(e) => setClosing({ ...closing, [s.id]: e.target.value })}
                          placeholder="Hitung fisik"
                        />
                      </td>
                      <td>
                        <button
                          className="primary-button"
                          disabled={busy || closing[s.id] == null || closing[s.id] === ""}
                          onClick={() => closeSession(s.id)}
                        >
                          Tutup sesi
                        </button>
                        <button
                          className="secondary-button"
                          disabled={busy}
                          onClick={() => cancelSession(s.id)}
                        >
                          Batalkan sesi
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel purchase-panel">
        <div className="section-head">
          <div>
            <h2>Histori rekonsiliasi</h2>
            <p>
              Snapshot sesi berdasarkan periode waktu buka. {sessions.length} sesi dimuat
              {hasMore ? " (masih ada halaman berikutnya)" : ""}.
            </p>
          </div>
          <button className="secondary-button" onClick={exportHistory} disabled={exporting}>
            {exporting ? "Ekspor…" : "Ekspor CSV seluruh periode"}
          </button>
          <button className="secondary-button" onClick={exportPdfHistory} disabled={exporting}>
            {exporting ? "Memproses…" : "Cetak / PDF seluruh periode"}
          </button>
        </div>
        <div className="form-grid">
          <label className="field">
            Dari
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            Sampai
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {sessions.length === 0 ? (
          <p className="muted">Tidak ada sesi dalam periode.</p>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Akun</th>
                  <th>Sumber</th>
                  <th>Status</th>
                  <th>Waktu buka</th>
                  <th>Awal fisik</th>
                  <th>Awal sistem</th>
                  <th>Selisih awal</th>
                  <th>Waktu tutup</th>
                  <th>Akhir fisik</th>
                  <th>Expected</th>
                  <th>Selisih</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>{s.session_code}</td>
                    <td>{s.cash_account_name}</td>
                    <td>{s.source_type || "GENERAL"}</td>
                    <td>{s.status}</td>
                    <td>{displayUtcSqlDateTime(s.opened_at)}</td>
                    <td>{money(s.opening_count)}</td>
                    <td>{money(s.system_opening)}</td>
                    <td>{money(s.opening_variance)}</td>
                    <td>{s.closed_at ? displayUtcSqlDateTime(s.closed_at) : "—"}</td>
                    <td>{s.closing_count == null ? "—" : money(s.closing_count)}</td>
                    <td>{s.expected_closing == null ? "—" : money(s.expected_closing)}</td>
                    <td>{s.variance == null ? "—" : money(s.variance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasMore && (
          <div className="review-actions" style={{ marginTop: 12 }}>
            <button
              className="secondary-button"
              onClick={loadMore}
              disabled={loading || from !== loadedFrom || to !== loadedTo}
            >
              {loading ? "Memuat…" : "Muat 500 sesi berikutnya"}
            </button>
          </div>
        )}
      </section>
      <div className="notice">
        Mutasi yang dihitung berasal dari jurnal posted dengan timestamp pembuatan selama sesi dan
        akun ledger terkait. Pembukaan sesi harus dihitung fisik; bank dapat direkonsiliasi terhadap
        saldo rekening. Selisih tidak otomatis dianggap kehilangan/utang dan tidak membuat jurnal.
      </div>
  <ActionModal open={actionModal!==null} title={actionModal==="cancel"?"Batalkan sesi rekonsiliasi":"Tutup sesi rekonsiliasi"} description={actionModal==="cancel"?"Sesi akan dibatalkan tanpa membuat jurnal.":"Sesi akan ditutup; selisih hanya dicatat untuk audit dan tidak membuat jurnal."} busy={busy} confirmLabel={actionModal==="cancel"?"Batalkan sesi":"Tutup sesi"} tone={actionModal==="cancel"?"danger":"primary"} confirmDisabled={actionModal==="cancel"&&!cancelReason.trim()} onClose={()=>{if(!busy)setActionModal(null)}} onConfirm={confirmCashAction}>{actionModal==="cancel"&&<label className="field">Alasan pembatalan *<textarea value={cancelReason} onChange={e=>setCancelReason(e.target.value)} minLength={10} maxLength={1000} required autoFocus /></label>}</ActionModal>
    </section>
  );
}
