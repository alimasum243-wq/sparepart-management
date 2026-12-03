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

export function BankReconciliation({ token }: { token: string }) {
  const [accounts, setAccounts] = useState<any[]>([]),
    [accountId, setAccountId] = useState(""),
    [fileName, setFileName] = useState(""),
    [rows, setRows] = useState<any[]>([]),
    [imported, setImported] = useState<any>(null),
    [suggestions, setSuggestions] = useState<any[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    request("/api/cash-management", token)
      .then((d) =>
        setAccounts(
          (d.accounts || []).filter((a: any) => a.account_type === "BANK" && a.is_active !== 0),
        ),
      )
      .catch((e) => setError(e.message));
  }, []);
  async function choose(file?: File) {
    if (!file) return;
    setError("");
    setMessage("");
    try {
      const parsed = parseBankCsv(await file.text());
      setRows(parsed);
      setFileName(file.name);
      setImported(null);
      setSuggestions([]);
      setMessage(parsed.length + " baris berhasil dibaca. Periksa preview sebelum import.");
    } catch (e) {
      setRows([]);
      setError(e instanceof Error ? e.message : "CSV gagal dibaca");
    }
  }
  async function importStatement() {
    if (!accountId || !rows.length) return;
    setLoading(true);
    setError("");
    try {
      const dates = rows.map((x) => x.transaction_date).sort();
      const d = await request("/api/admin/bank-reconciliation/imports", token, {
        method: "POST",
        body: JSON.stringify({
          cash_account_id: Number(accountId),
          period_start: dates[0],
          period_end: dates[dates.length - 1],
          source_file_name: fileName,
          rows,
        }),
      });
      setImported(d.import);
      const s = await request(
        "/api/admin/bank-reconciliation/imports/" + d.import.id + "/suggestions",
        token,
      );
      setSuggestions(s.suggestions || []);
      setMessage("Import berhasil. Cocokkan kandidat secara manual; belum ada jurnal yang diubah.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import gagal");
    } finally {
      setLoading(false);
    }
  }
  async function match(rowId: number, journalId: number) {
    setLoading(true);
    setError("");
    try {
      await request("/api/admin/bank-reconciliation/rows/" + rowId + "/match", token, {
        method: "POST",
        body: JSON.stringify({ journal_entry_id: journalId, note: "Matching manual oleh pemilik" }),
      });
      const s = await request(
        "/api/admin/bank-reconciliation/imports/" + imported.id + "/suggestions",
        token,
      );
      setSuggestions(s.suggestions || []);
      setMessage("Matching tersimpan dan tercatat di audit log.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Matching gagal");
    } finally {
      setLoading(false);
    }
  }
  return (
    <section className="purchase-page">
      <div className="purchase-intro">
        <div>
          <span className="eyebrow">REKONSILIASI BANK EKSTERNAL</span>
          <h2>Import statement dan cocokkan jurnal</h2>
          <p>
            Import CSV normalized, lalu owner mengonfirmasi kandidat yang nominalnya dan tanggalnya
            cocok. Tidak ada jurnal yang dibuat/diubah.
          </p>
        </div>
      </div>
      {error && (
        <div className="form-alert error-alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}
      {message && (
        <div className="form-alert success-alert">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}
      <section className="panel purchase-panel">
        <div className="form-grid">
          <label className="field">
            Akun bank *
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Pilih akun bank</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            File statement CSV *
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => choose(e.target.files?.[0])}
            />
            <small>
              Header wajib: tanggal, keterangan, debit, kredit. Referensi/saldo opsional. Separator
              koma atau titik koma.
            </small>
          </label>
        </div>
        {rows.length > 0 && (
          <>
            <h3>Preview ({rows.length} baris)</h3>
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Referensi</th>
                    <th>Keterangan</th>
                    <th>Debit</th>
                    <th>Kredit</th>
                    <th>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 30).map((r: any, i: number) => (
                    <tr key={i}>
                      <td>{r.transaction_date}</td>
                      <td>{r.external_reference || "—"}</td>
                      <td>{r.description}</td>
                      <td>{money(r.debit)}</td>
                      <td>{money(r.credit)}</td>
                      <td>{r.running_balance == null ? "—" : money(r.running_balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > 30 && <small>Preview 30 baris pertama.</small>}
            </div>
            <button
              className="primary-button"
              onClick={importStatement}
              disabled={loading || !accountId}
            >
              {loading ? "Memproses..." : "Import statement"}
            </button>
          </>
        )}
      </section>
      {imported && (
        <section className="panel purchase-panel">
          <h3>Matching import: {imported.import_code}</h3>
          <p>
            Baris: {imported.row_count} · Fingerprint: {imported.fingerprint}
          </p>
          {suggestions.map((s: any) => (
            <div className="purchase-item" key={s.statement_row.id}>
              <strong>
                {s.statement_row.transaction_date} — {s.statement_row.description}
              </strong>
              <p>
                Debit {money(s.statement_row.debit)} · Kredit {money(s.statement_row.credit)} ·
                Status {s.statement_row.match_status}
              </p>
              {s.candidates.length ? (
                <div>
                  {s.candidates.map((c: any) => (
                    <div className="form-actions" key={c.journal_entry_id}>
                      <span>
                        {c.journal_code} · {c.journal_date} · {c.source_type} · ledger net{" "}
                        {money(c.ledger_net)}
                      </span>
                      <button
                        className="secondary-button"
                        disabled={loading}
                        onClick={() =>
                          match(Number(s.statement_row.id), Number(c.journal_entry_id))
                        }
                      >
                        Cocokkan
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">Tidak ada kandidat nominal dan tanggal yang cocok.</p>
              )}
            </div>
          ))}
        </section>
      )}
    </section>
  );
}
