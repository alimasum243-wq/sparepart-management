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

export function ReceivablesAging({ token }: { token: string }) {
  const [data, setData] = useState<any>({ invoices: [], summary: {} });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true);
    try {
      const d = await request("/api/admin/receivables-aging", token);
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat aging piutang");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  function exportCsv() {
    const rows = [
      [
        "Invoice",
        "Laporan",
        "Distributor",
        "Tanggal",
        "Jatuh tempo",
        "Hari lewat",
        "Bucket",
        "Saldo",
      ],
      ...(data.invoices || []).map((r: any) => [
        r.invoice_code || r.report_code,
        r.report_code,
        r.distributor_name,
        String(r.report_date).slice(0, 10),
        r.due_date ? String(r.due_date).slice(0, 10) : "",
        r.days_overdue,
        r.bucket,
        r.balance,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    downloadCsv("aging-piutang.csv", csv);
  }
  function exportPdf() {
    const invoices = data.invoices || [];
    const rows = invoices
      .map(
        (r: any) =>
          "<tr>" +
          [
            r.invoice_code || r.report_code,
            r.distributor_name,
            String(r.report_date).slice(0, 10),
            r.due_date ? String(r.due_date).slice(0, 10) : "—",
            r.days_overdue,
            r.bucket,
            money(Number(r.balance)),
          ]
            .map((v) => "<td>" + escapeHtml(v) + "</td>")
            .join("") +
          "</tr>",
      )
      .join("");
    const summary = Object.entries(data.summary || {})
      .map(
        ([b, v]) =>
          "<tr><td>" +
          escapeHtml(b === "CURRENT" ? "Belum jatuh tempo" : b + " hari") +
          "</td><td>" +
          money(Number(v)) +
          "</td></tr>",
      )
      .join("");
    printHtml(
      "Aging Piutang Distributor",
      '<h1>AGING PIUTANG DISTRIBUTOR</h1><p class="meta">Tanggal dibuat: ' +
        escapeHtml(new Date().toLocaleString("id-ID")) +
        " · " +
        invoices.length +
        " invoice terbuka</p><h2>Ringkasan bucket</h2><table><thead><tr><th>Umur</th><th>Saldo</th></tr></thead><tbody>" +
        summary +
        "</tbody></table><h2>Invoice terbuka</h2><table><thead><tr><th>Invoice</th><th>Sales</th><th>Tanggal</th><th>Jatuh tempo</th><th>Lewat hari</th><th>Bucket</th><th>Saldo</th></tr></thead><tbody>" +
        rows +
        '</tbody></table><div class="note">Saldo mengikuti alokasi pembayaran dan retur yang tercatat. Pastikan data transaksi telah direkonsiliasi.</div>',
    );
  }
  return (
    <div className="page-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <h2>Aging Piutang Distributor</h2>
            <p>Piutang yang belum teralokasi pembayaran, berdasarkan invoice dan jatuh tempo.</p>
          </div>
          <div className="review-actions">
            <button className="secondary-button" onClick={load}>
              <RefreshCw size={15} /> Refresh
            </button>
            <button className="primary-button" onClick={exportCsv}>
              <Download size={15} /> CSV
            </button>
            <button className="secondary-button" onClick={exportPdf}>
              <Download size={15} /> Cetak / PDF
            </button>
          </div>
        </div>
        {error && <div className="form-alert error-alert">{error}</div>}
        {loading ? (
          <p>Memuat...</p>
        ) : (
          <div className="portal-stats">
            {["CURRENT", "1-30", "31-60", "61-90", "90+"].map((b) => (
              <article key={b}>
                <small>{b === "CURRENT" ? "Belum jatuh tempo" : `${b} hari`}</small>
                <strong>{money(Number(data.summary?.[b] || 0))}</strong>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="panel">
        <div className="section-head">
          <div>
            <h3>Invoice terbuka</h3>
            <p>Saldo per invoice setelah retur dan pembayaran yang sudah dialokasikan.</p>
          </div>
        </div>
        {loading ? (
          <p>Memuat...</p>
        ) : !data.invoices?.length ? (
          <div className="empty-state">
            <BarChart3 size={28} />
            <p>Tidak ada invoice terbuka.</p>
          </div>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Distributor</th>
                  <th>Tanggal</th>
                  <th>Jatuh tempo</th>
                  <th>Lewat hari</th>
                  <th>Bucket</th>
                  <th>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.map((r: any) => (
                  <tr key={r.id}>
                    <td>{r.invoice_code || r.report_code}</td>
                    <td>{r.distributor_name}</td>
                    <td>{String(r.report_date).slice(0, 10)}</td>
                    <td>{r.due_date ? String(r.due_date).slice(0, 10) : "—"}</td>
                    <td>{r.days_overdue}</td>
                    <td>
                      <span className="tag">{r.bucket}</span>
                    </td>
                    <td>
                      <strong>{money(Number(r.balance))}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
