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

export function BalanceSheet({ token }: { token: string }) {
  const [date, setDate] = useState(today()),
    [data, setData] = useState<any | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await request(`/api/balance-sheet?as_of=${date}`, token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat neraca");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [date]);
  const section = (title: string, rows: any[], total: number) => (
    <section>
      <h3>{title}</h3>
      <table className="product-table">
        <thead>
          <tr>
            <th>Kode</th>
            <th>Nama akun</th>
            <th>Saldo</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r: any) => (
            <tr key={r.id}>
              <td>{r.account_code}</td>
              <td>{r.account_name}</td>
              <td>{money(Number(r.balance))}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2}>
              <strong>Total {title}</strong>
            </td>
            <td>
              <strong>{money(total)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
  return (
    <section className="panel purchase-panel balance-sheet-print">
      <div className="section-head">
        <div>
          <span className="eyebrow">LAPORAN KEUANGAN</span>
          <h2>Neraca</h2>
          <p>
            Posisi aset, kewajiban, dan ekuitas per tanggal; laba berjalan ditampilkan di ekuitas
            tanpa jurnal penutup.
          </p>
        </div>
        <button className="secondary-button" disabled={!data} onClick={() => window.print()}>
          <Download size={15} /> Cetak / PDF
        </button>
      </div>
      <label className="field">
        Tanggal neraca
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {error && <div className="form-alert error-alert">{error}</div>}
      {loading ? (
        <p>Memuat neraca…</p>
      ) : (
        data && (
          <div>
            <div className="portal-stats">
              <article>
                <small>Total aset</small>
                <strong>{money(Number(data.totals.assets))}</strong>
              </article>
              <article>
                <small>Total kewajiban</small>
                <strong>{money(Number(data.totals.liabilities))}</strong>
              </article>
              <article>
                <small>Total ekuitas termasuk laba</small>
                <strong>{money(Number(data.totals.equity))}</strong>
              </article>
              <article>
                <small>Selisih neraca</small>
                <strong>{money(Number(data.totals.difference))}</strong>
              </article>
            </div>
            <p>
              <strong>Per tanggal:</strong> {data.as_of} · <strong>Laba berjalan kumulatif:</strong>{" "}
              {money(Number(data.net_income))}
            </p>
            {section("Aset", data.assets, Number(data.totals.assets))}
            {section("Kewajiban", data.liabilities, Number(data.totals.liabilities))}
            {section("Ekuitas", data.equity, Number(data.totals.equity) - Number(data.net_income))}
            <section>
              <h3>Laba berjalan (belum ditutup)</h3>
              <table className="product-table">
                <tbody>
                  <tr>
                    <td>Akumulasi pendapatan dikurangi beban sampai tanggal</td>
                    <td>{money(Number(data.net_income))}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Total ekuitas termasuk laba</strong>
                    </td>
                    <td>
                      <strong>{money(Number(data.totals.equity))}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
            <div
              className={
                Math.abs(Number(data.totals.difference)) < 0.01
                  ? "notice"
                  : "form-alert error-alert"
              }
            >
              {Math.abs(Number(data.totals.difference)) < 0.01
                ? "Neraca seimbang."
                : "Neraca tidak seimbang. Periksa jurnal, saldo awal, dan akun COA."}
            </div>
          </div>
        )
      )}
    </section>
  );
}
