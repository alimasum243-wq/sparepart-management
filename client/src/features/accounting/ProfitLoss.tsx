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

export function ProfitLoss({ token }: { token: string }) {
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [to, setTo] = useState(today());
  const [data, setData] = useState<any>(null);
  const [ops, setOps] = useState<any>(null);
  const [channel, setChannel] = useState<any>(null);
  const [error, setError] = useState("");
  async function load() {
    setError("");
    try {
      const [pl, op, ch] = await Promise.all([
        request(`/api/admin/reports/profit-loss?from=${from}&to=${to}`, token),
        request(`/api/reports/operational?from=${from}&to=${to}`, token),
        request(`/api/admin/audit/channel-performance?from=${from}&to=${to}`, token),
      ]);
      setData(pl);
      setOps(op);
      setChannel(ch);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengambil laporan");
    }
  }
  useEffect(() => {
    load();
  }, []);
  function exportCsv() {
    if (!data || !ops || !channel) return;
    const c = channel.current || {};
    const lines: any[] = [
      [
        "LAPORAN INVESTOR SPAREPART MANAGEMENT",
        from,
        to,
        "Dibuat",
        new Date().toLocaleString("id-ID"),
      ],
      [],
      ["LABA RUGI"],
      ["Akun", "Nilai"],
      ["Pendapatan", data.revenue],
      ["Beban dan HPP", data.expenses],
      ["Laba / Rugi", data.net_profit],
      [],
      ["KONTRIBUSI KANAL"],
      [
        "Kanal",
        "Unit",
        "Omzet",
        "HPP",
        "Laba kotor",
        "Biaya alokasi",
        "Kontribusi bersih",
        "Porsi kontribusi (%)",
      ],
      [
        "Ecer",
        c.retail?.units,
        c.retail?.revenue,
        c.retail?.cost,
        c.retail?.gross_profit,
        c.channel_costs?.retail_cost,
        c.retail_net_contribution,
        c.retail_net_share,
      ],
      [
        "Sales",
        c.sales?.units,
        c.sales?.revenue,
        c.sales?.cost,
        c.sales?.gross_profit,
        c.channel_costs?.sales_cost,
        c.sales_net_contribution,
        c.sales_net_share,
      ],
      [
        "Total",
        c.total_units,
        c.total_revenue,
        c.total_cost,
        c.total_gross_profit,
        c.channel_costs?.allocated_total,
        c.total_net_contribution,
        "",
      ],
      ["Biaya belum dialokasikan", c.channel_costs?.unallocated_cost],
      [],
      ["RINGKASAN TRANSAKSI"],
      ["Jenis", "Jumlah transaksi", "Total nominal"],
      ...(ops.transactions || []).map((r: any) => [
        r.transaction_type,
        r.transaction_count,
        r.total_amount,
      ]),
      [],
      ["BUKU BESAR"],
      ["Kode akun", "Nama akun", "Debit", "Kredit", "Saldo bersih (Debit-Kredit)"],
      ...(ops.ledger || []).map((r: any) => [
        r.account_code,
        r.account_name,
        r.debit_total,
        r.credit_total,
        r.net_debit,
      ]),
    ];
    downloadCsv(
      `laporan-investor-${from}-${to}.csv`,
      lines.map((line) => line.map(csvCell).join(",")).join("\\r\\n"),
    );
  }
  function exportPdf() {
    if (!data || !ops || !channel) return;
    const c = channel.current || {};
    const rowsTable = (rows: any[][]) =>
      "<table><tbody>" +
      rows
        .map(
          (r, i) =>
            "<tr>" +
            r
              .map((v) =>
                i === 0
                  ? "<th>" + escapeHtml(v) + "</th>"
                  : "<td>" + escapeHtml(v ?? "—") + "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>";
    const chRows = [
      [
        "Kanal",
        "Unit",
        "Omzet",
        "HPP",
        "Laba kotor",
        "Biaya alokasi",
        "Kontribusi bersih",
        "Porsi",
      ],
      [
        "Ecer",
        c.retail?.units,
        money(Number(c.retail?.revenue || 0)),
        money(Number(c.retail?.cost || 0)),
        money(Number(c.retail?.gross_profit || 0)),
        money(Number(c.channel_costs?.retail_cost || 0)),
        money(Number(c.retail_net_contribution || 0)),
        c.retail_net_share == null ? "—" : c.retail_net_share + "%",
      ],
      [
        "Sales",
        c.sales?.units,
        money(Number(c.sales?.revenue || 0)),
        money(Number(c.sales?.cost || 0)),
        money(Number(c.sales?.gross_profit || 0)),
        money(Number(c.channel_costs?.sales_cost || 0)),
        money(Number(c.sales_net_contribution || 0)),
        c.sales_net_share == null ? "—" : c.sales_net_share + "%",
      ],
    ];
    const tx = [
      ["Jenis transaksi", "Jumlah", "Nominal"],
      ...(ops.transactions || []).map((r: any) => [
        r.transaction_type,
        r.transaction_count,
        money(Number(r.total_amount)),
      ]),
    ];
    const led = [
      ["Kode", "Akun", "Debit", "Kredit", "Saldo D-K"],
      ...(ops.ledger || []).map((r: any) => [
        r.account_code,
        r.account_name,
        money(Number(r.debit_total)),
        money(Number(r.credit_total)),
        money(Number(r.net_debit)),
      ]),
    ];
    printHtml(
      "Laporan Investor",
      `<h1>LAPORAN INVESTOR / PEMODAL</h1><p class="meta">Periode ${escapeHtml(from)} s.d. ${escapeHtml(to)} · Dibuat ${escapeHtml(new Date().toLocaleString("id-ID"))}</p><h2>Laba rugi</h2>${rowsTable(
        [
          ["Akun", "Nilai"],
          ["Pendapatan", money(Number(data.revenue))],
          ["Beban dan HPP", money(Number(data.expenses))],
          ["Laba / (rugi)", money(Number(data.net_profit))],
        ],
      )}<h2>Kontribusi kanal Ecer vs Sales</h2>${rowsTable(chRows)}<p><strong>Biaya belum dialokasikan:</strong> ${money(Number(c.channel_costs?.unallocated_cost || 0))}</p><h2>Ringkasan transaksi</h2>${rowsTable(tx)}<h2>Buku besar per akun</h2>${rowsTable(led)}<div class="note">Laporan ini berisi data sesuai sumber pada periode yang dipilih. Biaya belum dialokasikan, transaksi pending, atau rekonsiliasi yang belum lengkap dapat memengaruhi kesimpulan. Analisis kontribusi kanal bukan pengganti laporan laba rugi akuntansi.</div>`,
    );
  }
  return (
    <section className="panel purchase-panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">LAPORAN USAHA / INVESTOR</span>
          <h2>Laba-rugi dan laporan operasional</h2>
          <p>Periode kustom, transaksi, buku besar, kontribusi Ecer vs Sales.</p>
        </div>
        <div className="review-actions">
          <button
            className="secondary-button"
            onClick={exportCsv}
            disabled={!data || !ops || !channel}
          >
            <Download size={15} /> Ekspor CSV
          </button>
          <button
            className="primary-button"
            onClick={exportPdf}
            disabled={!data || !ops || !channel}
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
        <button className="primary-button" onClick={load}>
          Tampilkan laporan
        </button>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {data && ops && channel && (
        <>
          <h3>Laba-rugi</h3>
          <div className="status-grid">
            <article className="status-card">
              <div>
                <span>Pendapatan</span>
                <strong>{money(Number(data.revenue))}</strong>
              </div>
            </article>
            <article className="status-card">
              <div>
                <span>Beban dan HPP</span>
                <strong>{money(Number(data.expenses))}</strong>
              </div>
            </article>
            <article className="status-card">
              <div>
                <span>Laba / (rugi)</span>
                <strong>{money(Number(data.net_profit))}</strong>
              </div>
            </article>
          </div>
          <h3>Kontribusi kanal untuk investor</h3>
          <div className="portal-stats">
            <article>
              <small>ECER · unit / omzet</small>
              <strong>{Number(channel.current?.retail?.units || 0).toLocaleString("id-ID")}</strong>
              <small>{money(Number(channel.current?.retail?.revenue || 0))}</small>
              <small>
                Kontribusi bersih: {money(Number(channel.current?.retail_net_contribution || 0))}
              </small>
              <small>
                Porsi kontribusi:{" "}
                {channel.current?.retail_net_share == null
                  ? "—"
                  : channel.current.retail_net_share + "%"}
              </small>
            </article>
            <article>
              <small>SALES · unit / omzet</small>
              <strong>{Number(channel.current?.sales?.units || 0).toLocaleString("id-ID")}</strong>
              <small>{money(Number(channel.current?.sales?.revenue || 0))}</small>
              <small>
                Kontribusi bersih: {money(Number(channel.current?.sales_net_contribution || 0))}
              </small>
              <small>
                Porsi kontribusi:{" "}
                {channel.current?.sales_net_share == null
                  ? "—"
                  : channel.current.sales_net_share + "%"}
              </small>
            </article>
            <article>
              <small>Total kontribusi bersih kanal</small>
              <strong>{money(Number(channel.current?.total_net_contribution || 0))}</strong>
              <small>
                Biaya belum dialokasikan:{" "}
                {money(Number(channel.current?.channel_costs?.unallocated_cost || 0))}
              </small>
            </article>
          </div>
          <h3>Ringkasan transaksi</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Jenis transaksi</th>
                  <th>Jumlah</th>
                  <th>Total nominal</th>
                </tr>
              </thead>
              <tbody>
                {(ops.transactions || []).map((r: any) => (
                  <tr key={r.transaction_type}>
                    <td>{r.transaction_type}</td>
                    <td>{Number(r.transaction_count).toLocaleString("id-ID")}</td>
                    <td>{money(Number(r.total_amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Buku besar per akun</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Nama akun</th>
                  <th>Debit</th>
                  <th>Kredit</th>
                  <th>Saldo bersih (D-K)</th>
                </tr>
              </thead>
              <tbody>
                {(ops.ledger || []).map((r: any) => (
                  <tr key={r.account_code}>
                    <td>{r.account_code}</td>
                    <td>{r.account_name}</td>
                    <td>{money(Number(r.debit_total))}</td>
                    <td>{money(Number(r.credit_total))}</td>
                    <td>{money(Number(r.net_debit))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="notice">
            Laporan untuk investor: data periode terpilih. Biaya yang belum dialokasikan dan
            transaksi pending harus diperiksa; kontribusi kanal adalah analisis manajemen, bukan
            pengganti laba-rugi akuntansi.
          </div>
        </>
      )}
    </section>
  );
}
