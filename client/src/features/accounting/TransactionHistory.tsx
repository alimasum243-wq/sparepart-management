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

export function TransactionHistory({ token }: { token: string }) {
  const [from, setFrom] = useState(
    new Date(new Date().getFullYear(), 0, 1).toLocaleDateString("en-CA"),
  );
  const [to, setTo] = useState(today());
  const [rows, setRows] = useState<any[]>([]);
  const [loadedFrom, setLoadedFrom] = useState(""),
    [loadedTo, setLoadedTo] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  async function load() {
    setError("");
    setLoading(true);
    try {
      const d = await request(
        `/api/transactions/history?from=${from}&to=${to}&limit=500&offset=0`,
        token,
      );
      setRows(d.transactions || []);
      setLoadedFrom(from);
      setLoadedTo(to);
      setHasMore(Boolean(d.has_more));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat histori");
    } finally {
      setLoading(false);
    }
  }
  async function loadMore() {
    if (!hasMore || loading) return;
    if (from !== loadedFrom || to !== loadedTo) {
      setError("Rentang tanggal berubah. Klik Tampilkan sebelum memuat halaman berikutnya.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const d = await request(
        `/api/transactions/history?from=${from}&to=${to}&limit=500&offset=${rows.length}`,
        token,
      );
      setRows((prev) => [...prev, ...(d.transactions || [])]);
      setHasMore(Boolean(d.has_more));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat histori tambahan");
    } finally {
      setLoading(false);
    }
  }
  async function fetchAll(maxRows = 100000) {
    let all: any[] = [];
    let offset = 0,
      more = true;
    while (more && all.length < maxRows) {
      const limit = Math.min(500, maxRows - all.length);
      const d = await request(
        `/api/transactions/history?from=${from}&to=${to}&limit=${limit}&offset=${offset}`,
        token,
      );
      all = all.concat(d.transactions || []);
      more = Boolean(d.has_more);
      offset += Number(d.transactions?.length || 0);
      if (!d.transactions?.length) break;
    }
    return { rows: all, truncated: more };
  }
  useEffect(() => {
    load();
  }, []);
  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const all = await fetchAll();
      if (all.truncated)
        throw new Error(
          "Ekspor melebihi 100.000 transaksi. Persempit rentang tanggal agar semua baris dapat diekspor.",
        );
      const header = [
        "Tanggal",
        "Nomor",
        "Jenis",
        "Pihak",
        "Nominal",
        "Status",
        "Keterangan",
        "Source type",
        "Source ID",
      ];
      const lines = [
        [
          "HISTORI TRANSAKSI",
          from,
          to,
          "Dibuat",
          new Date().toLocaleString("id-ID"),
          "Total",
          all.rows.length,
        ],
        header,
        ...all.rows.map((r) => [
          r.transaction_date,
          r.transaction_code,
          r.transaction_type,
          r.party_name,
          r.amount,
          r.status,
          r.description || "",
          r.source_type || "",
          r.source_id || "",
        ]),
      ];
      downloadCsv(
        `histori-transaksi-${from}-${to}.csv`,
        lines.map((line) => line.map(csvCell).join(",")).join("\r\n"),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal ekspor histori transaksi");
    } finally {
      setExporting(false);
    }
  }
  async function exportPdf() {
    setExporting(true);
    setError("");
    try {
      const all = await fetchAll(5000);
      const dataRows = all.rows;
      const bodyRows = dataRows
        .map(
          (r) =>
            "<tr>" +
            [
              String(r.transaction_date).slice(0, 10),
              r.transaction_code,
              r.transaction_type,
              r.party_name || "—",
              money(Number(r.amount)),
              r.status,
              r.description || "—",
              r.source_type || "—",
              r.source_id || "—",
            ]
              .map((v) => "<td>" + escapeHtml(v) + "</td>")
              .join("") +
            "</tr>",
        )
        .join("");
      const note = all.truncated
        ? "PDF dibatasi 5.000 baris; ekspor CSV untuk semua transaksi."
        : "Semua transaksi pada rentang ditampilkan.";
      printHtml(
        "Histori Transaksi",
        `<h1>HISTORI TRANSAKSI</h1><p class="meta">Periode ${escapeHtml(from)} s.d. ${escapeHtml(to)} · Dibuat ${escapeHtml(new Date().toLocaleString("id-ID"))} · ${dataRows.length} baris</p><table><thead><tr><th>Tanggal</th><th>Nomor</th><th>Jenis</th><th>Pihak</th><th>Nominal</th><th>Status</th><th>Keterangan</th><th>Source type</th><th>Source ID</th></tr></thead><tbody>${bodyRows}</tbody></table><p class="note">${escapeHtml(note)}</p>`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencetak histori transaksi");
    } finally {
      setExporting(false);
    }
  }
  async function printRetailHistoryReceipt(row: any) {
    setError("");
    try {
      const d = await request("/api/retail/sales/" + row.source_id + "/print-request", token, {
        method: "POST",
      });
      const items = d.items || [];
      const rows = items
        .map(
          (item: any) =>
            "<tr><td>" +
            escapeHtml(item.product_name_snapshot) +
            "<small>" +
            escapeHtml(item.sku_snapshot || "") +
            "</small></td><td>" +
            Number(item.quantity).toLocaleString("id-ID") +
            "</td><td>" +
            money(item.unit_price) +
            "</td><td>" +
            money(item.line_total) +
            "</td></tr>",
        )
        .join("");
      const override = items
        .filter((item: any) => item.price_override_reason)
        .map(
          (item: any) =>
            '<p class="note">Override harga ' +
            escapeHtml(item.product_name_snapshot) +
            ": " +
            escapeHtml(item.price_override_reason) +
            "</p>",
        )
        .join("");
      const html =
        '<h1>NOTA PENJUALAN ECER</h1><p class="meta">Sparepart Management · ' +
        escapeHtml(String(d.sale.created_at || "")) +
        "</p><p><strong>No. transaksi:</strong> " +
        escapeHtml(d.sale.sale_code) +
        "<br/><strong>Tanggal:</strong> " +
        escapeHtml(String(d.sale.sale_date).slice(0, 10)) +
        "<br/><strong>Penerimaan:</strong> " +
        escapeHtml(d.sale.cash_account) +
        "<br/><strong>Cetak ke-" +
        d.print_count +
        ":</strong> " +
        escapeHtml(String(d.printed_at || "")) +
        "</p><table><thead><tr><th>Produk / Kode Barang</th><th>Qty</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>" +
        rows +
        '</tbody></table><p class="total">TOTAL: ' +
        money(d.sale.total) +
        "</p>" +
        override +
        "<p>Terima kasih atas pembelian Anda.</p>";
      printHtml("Nota Penjualan " + d.sale.sale_code, html);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencetak ulang nota retail");
    }
  }
  return (
    <section className="panel purchase-panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">BUKU TRANSAKSI</span>
          <h2>Histori transaksi</h2>
          <p>Pembelian, penjualan retail, retur, pembayaran pemasok, dan pengeluaran.</p>
        </div>
        <div className="review-actions">
          <button
            className="secondary-button"
            onClick={exportCsv}
            disabled={!rows.length || exporting}
          >
            <Download size={15} /> {exporting ? "Ekspor…" : "Ekspor CSV (seluruh periode)"}
          </button>
          <button
            className="primary-button"
            onClick={exportPdf}
            disabled={!rows.length || exporting}
          >
            <Download size={15} /> Cetak / PDF
          </button>
        </div>
      </div>
      <div className="form-grid">
        <label className="field">
          Dari tanggal
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          Sampai tanggal
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button className="primary-button" onClick={load} disabled={loading}>
          {loading ? "Memuat…" : "Tampilkan"}
        </button>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      <p>
        {rows.length} transaksi dimuat{hasMore ? " (masih ada halaman berikutnya)" : ""}.
      </p>
      <div className="table-wrap">
        <table className="product-table mobile-cards">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Nomor</th>
              <th>Jenis</th>
              <th>Pihak</th>
              <th>Nominal</th>
              <th>Status</th>
              <th>Nota</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.transaction_code + "-" + i}>
                <td data-label="Tanggal">{String(r.transaction_date).slice(0, 10)}</td>
                <td data-label="Nomor">{r.transaction_code}</td>
                <td data-label="Jenis">{r.transaction_type}</td>
                <td data-label="Pihak">{r.party_name || "-"}</td>
                <td data-label="Nominal">{money(Number(r.amount))}</td>
                <td data-label="Status">{formatDocStatus(r.status)}</td>
                <td data-label="Nota">
                  {r.source_type === "RETAIL_SALE" && r.status === "POSTED" ? (
                    <button
                      className="secondary-button"
                      onClick={() => printRetailHistoryReceipt(r)}
                    >
                      Cetak / cetak ulang
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasMore && (
        <div className="review-actions" style={{ marginTop: 12 }}>
          <button
            className="secondary-button"
            onClick={loadMore}
            disabled={loading || from !== loadedFrom || to !== loadedTo}
          >
            {loading ? "Memuat…" : "Muat 500 transaksi berikutnya"}
          </button>
        </div>
      )}
    </section>
  );
}
