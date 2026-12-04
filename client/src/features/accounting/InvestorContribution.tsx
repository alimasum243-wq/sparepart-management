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

export function InvestorContribution({ token }: { token: string }) {
  const [from, setFrom] = useState(
      new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA"),
    ),
    [to, setTo] = useState(today()),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(
        await request("/api/admin/reports/investor-contribution?from=" + from + "&to=" + to, token),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Laporan gagal dimuat");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const channel = (name: string, v: any) => (
    <div className="panel stat-card">
      <span>{name}</span>
      <strong>{money(v?.contribution)}</strong>
      <small>
        Net revenue {money(v?.net_revenue)} · HPP {money(v?.cogs_net)} · alokasi biaya{" "}
        {money(v?.allocated_costs)} · margin {v?.margin_percent || 0}%
      </small>
    </div>
  );
  return (
    <section className="purchase-page">
      <div className="purchase-intro">
        <div>
          <span className="eyebrow">ANALISIS KONTRIBUSI INVESTOR</span>
          <h2>Kontribusi laba Ecer vs Sales</h2>
          <p>
            Gross dikurangi retur, HPP snapshot, dan biaya yang dialokasikan. Ini bukan laba bersih
            final atau laporan pajak.
          </p>
        </div>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      <section className="panel purchase-panel">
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
        <button className="primary-button" disabled={loading || from > to} onClick={load}>
          {loading ? "Memuat..." : "Hitung ulang"}
        </button>
      </section>
      {data && (
        <>
          <div className="dashboard-grid">
            {channel("Ecer / Retail", data.channels.RETAIL)}
            {channel("Distributor / Sales", data.channels.SALES)}
            <div className="panel stat-card">
              <span>Kontribusi gabungan</span>
              <strong>{money(data.combined_contribution)}</strong>
              <small>Kontribusi analitik sebelum biaya yang tidak dialokasikan</small>
            </div>
          </div>
          <section className="panel purchase-panel">
            <h3>Penjualan Retail — transaksi</h3>
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nomor</th>
                    <th>Omzet</th>
                    <th>Retur</th>
                    <th>HPP</th>
                    <th>Jurnal</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.retail.map((r: any) => (
                    <tr key={r.id}>
                      <td>{String(r.sale_date).slice(0, 10)}</td>
                      <td>{r.sale_code}</td>
                      <td>{money(r.total)}</td>
                      <td>{money(r.return_total)}</td>
                      <td>{money(r.cogs_total)}</td>
                      <td>{r.journal_entry_id || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Detail item Retail</h3>
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>ID penjualan</th>
                    <th>Barang</th>
                    <th>Qty</th>
                    <th>Harga</th>
                    <th>HPP/unit</th>
                    <th>Omzet item</th>
                    <th>HPP item</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.retail_items.map((i: any) => (
                    <tr key={i.sale_id + "-" + i.product_id}>
                      <td>{i.sale_id}</td>
                      <td>{i.product_name_snapshot}</td>
                      <td>{Number(i.quantity)}</td>
                      <td>{money(i.unit_price)}</td>
                      <td>{money(i.unit_cost)}</td>
                      <td>{money(i.line_total)}</td>
                      <td>{money(i.cost_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Penjualan Distributor — transaksi</h3>
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nomor</th>
                    <th>Distributor</th>
                    <th>Omzet</th>
                    <th>Retur</th>
                    <th>HPP</th>
                    <th>Jurnal</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.distributor.map((r: any) => (
                    <tr key={r.id}>
                      <td>{String(r.report_date).slice(0, 10)}</td>
                      <td>{r.report_code}</td>
                      <td>{r.distributor_name}</td>
                      <td>{money(r.sales_total)}</td>
                      <td>{money(r.return_total)}</td>
                      <td>{money(r.cogs_total)}</td>
                      <td>{r.journal_entry_id || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Detail item Distributor</h3>
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>ID laporan</th>
                    <th>Barang</th>
                    <th>Qty terjual</th>
                    <th>Harga snapshot</th>
                    <th>HPP/unit</th>
                    <th>Omzet item</th>
                    <th>HPP item</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.distributor_items.map((i: any) => (
                    <tr key={i.report_id + "-" + i.product_id}>
                      <td>{i.report_id}</td>
                      <td>{i.product_name_snapshot}</td>
                      <td>{Number(i.quantity_sold)}</td>
                      <td>{money(i.unit_price_snapshot)}</td>
                      <td>{money(i.unit_cost_snapshot)}</td>
                      <td>{money(i.line_total)}</td>
                      <td>{money(i.cost_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="notice">
              {(data.limitations || []).map((x: string) => (
                <p key={x}>{x}</p>
              ))}
            </div>
          </section>
        </>
      )}
    </section>
  );
}
