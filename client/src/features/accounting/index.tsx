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

export function Accounting({ token }: { token: string }) {
  const [from, setFrom] = useState(() =>
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA"),
  );
  const [to, setTo] = useState(today()),
    [data, setData] = useState<any | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [date, setDate] = useState(today()),
    [desc, setDesc] = useState(""),
    [lines, setLines] = useState([
      { account_id: "", debit: "", credit: "", description: "" },
      { account_id: "", debit: "", credit: "", description: "" },
    ]);
  const [closeStart, setCloseStart] = useState(() =>
      new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA"),
    ),
    [closeEnd, setCloseEnd] = useState(today()),
    [closeNote, setCloseNote] = useState("");
  async function load() {
    setLoading(true);
    setError("");
    try {
      const d = await request(`/api/accounting/overview?from=${from}&to=${to}`, token);
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan akuntansi");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [from, to]);
  const debitTotal = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0),
    creditTotal = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  async function postJournal(e: FormEvent) {
    e.preventDefault();
    if (
      !desc.trim() ||
      lines.some((l) => !l.account_id) ||
      debitTotal <= 0 ||
      Math.abs(debitTotal - creditTotal) > 0.009
    ) {
      setError("Jurnal wajib memiliki keterangan, akun lengkap, dan debit/kredit seimbang.");
      return;
    }
    if (
      !window.confirm(
        `Posting jurnal manual ${money(debitTotal)}? Data akan langsung masuk pembukuan.`,
      )
    )
      return;
    setError("");
    setMessage("");
    try {
      const d = await request("/api/manual-journals", token, {
        method: "POST",
        body: JSON.stringify({
          journal_date: date,
          description: desc,
          lines: lines.map((l) => ({
            account_id: Number(l.account_id),
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            description: l.description || desc,
          })),
        }),
      });
      setMessage(`${d.message} Nomor ${d.journal_code}`);
      setDesc("");
      setLines([
        { account_id: "", debit: "", credit: "", description: "" },
        { account_id: "", debit: "", credit: "", description: "" },
      ]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memposting jurnal");
    }
  }
  async function closePeriod(e: FormEvent) {
    e.preventDefault();
    if (
      !window.confirm(
        `Kunci periode ${closeStart} s.d. ${closeEnd}? Transaksi dan jurnal baru pada rentang tersebut akan ditolak.`,
      )
    )
      return;
    setError("");
    setMessage("");
    try {
      const d = await request("/api/accounting-periods/close", token, {
        method: "POST",
        body: JSON.stringify({ period_start: closeStart, period_end: closeEnd, note: closeNote }),
      });
      setMessage(d.message);
      setCloseNote("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menutup periode");
    }
  }
  return (
    <section className="panel purchase-panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">PEMBUKUAN & AUDIT</span>
          <h2>Daftar akun (COA) dan jurnal umum</h2>
          <p>Saldo akun per tanggal, jurnal posted, jurnal manual, dan penguncian periode.</p>
        </div>
        <button className="secondary-button" onClick={load}>
          <RefreshCw size={15} /> Muat ulang
        </button>
      </div>
      <div className="form-grid">
        <label className="field">
          Jurnal mulai
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          Jurnal sampai
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && <div className="form-alert success-alert">{message}</div>}
      <h3>Daftar akun dan neraca saldo (sampai tanggal)</h3>
      {loading ? (
        <p>Memuat…</p>
      ) : (
        data && (
          <div className="table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Nama akun</th>
                  <th>Jenis</th>
                  <th>Debit</th>
                  <th>Kredit</th>
                  <th>Saldo debit/kredit</th>
                </tr>
              </thead>
              <tbody>
                {data.balances.map((a: any) => (
                  <tr key={a.id}>
                    <td>{a.account_code}</td>
                    <td>{a.account_name}</td>
                    <td>{a.account_type}</td>
                    <td>{money(Number(a.debit_total))}</td>
                    <td>{money(Number(a.credit_total))}</td>
                    <td>{money(Number(a.net_debit))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      <h3>Jurnal umum</h3>
      {data?.journals?.length ? (
        <div className="table-wrap">
          <table className="product-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nomor jurnal</th>
                <th>Sumber</th>
                <th>Keterangan / akun</th>
                <th>Debit</th>
                <th>Kredit</th>
              </tr>
            </thead>
            <tbody>
              {data.journals.flatMap((j: any) =>
                j.lines.map((l: any, i: number) => (
                  <tr key={`${j.id}-${l.account_id}-${i}`}>
                    <td>{i === 0 ? String(j.journal_date).slice(0, 10) : ""}</td>
                    <td>{i === 0 ? j.journal_code : ""}</td>
                    <td>{i === 0 ? j.source_type : ""}</td>
                    <td>
                      {l.account_code} — {l.account_name}
                      <small>{l.description || j.description}</small>
                    </td>
                    <td>{Number(l.debit) > 0 ? money(Number(l.debit)) : ""}</td>
                    <td>{Number(l.credit) > 0 ? money(Number(l.credit)) : ""}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Belum ada jurnal pada rentang tanggal ini.</p>
      )}
      <h3>Jurnal manual / penyesuaian</h3>
      <div className="notice">
        Akun kas/bank, persediaan, piutang, dan utang tidak tersedia di jurnal manual. Gunakan modul
        transaksi terkait agar saldo subledger dan buku besar tetap cocok.
      </div>
      <form onSubmit={postJournal}>
        <label className="field">
          Tanggal jurnal
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="field">
          Keterangan
          <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1000} required />
        </label>
        {lines.map((l, i) => (
          <div className="item-fields" key={i}>
            <label className="field">
              Akun
              <select
                value={l.account_id}
                onChange={(e) =>
                  setLines((a) =>
                    a.map((x, j) => (j === i ? { ...x, account_id: e.target.value } : x)),
                  )
                }
                required
              >
                <option value="">Pilih akun</option>
                {data?.accounts
                  ?.filter(
                    (a: any) =>
                      Number(a.is_active) === 1 &&
                      !(
                        /^(?:110|111)\d$/.test(String(a.account_code)) ||
                        ["1200", "1300", "2100", "2200"].includes(String(a.account_code))
                      ),
                  )
                  .map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.account_code} — {a.account_name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Debit
              <input
                type="number"
                min="0"
                step="0.01"
                value={l.debit}
                onChange={(e) =>
                  setLines((a) =>
                    a.map((x, j) =>
                      j === i
                        ? { ...x, debit: e.target.value, credit: e.target.value ? "0" : "" }
                        : x,
                    ),
                  )
                }
              />
            </label>
            <label className="field">
              Kredit
              <input
                type="number"
                min="0"
                step="0.01"
                value={l.credit}
                onChange={(e) =>
                  setLines((a) =>
                    a.map((x, j) =>
                      j === i
                        ? { ...x, credit: e.target.value, debit: e.target.value ? "0" : "" }
                        : x,
                    ),
                  )
                }
              />
            </label>
            <button
              type="button"
              className="remove-button"
              onClick={() => setLines((a) => (a.length <= 2 ? a : a.filter((_, j) => j !== i)))}
            >
              Hapus
            </button>
          </div>
        ))}
        <div className="form-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              setLines((a) => [...a, { account_id: "", debit: "", credit: "", description: "" }])
            }
          >
            Tambah baris
          </button>
          <strong>
            Debit {money(debitTotal)} · Kredit {money(creditTotal)}
          </strong>
        </div>
        <button className="primary-button" disabled={!data}>
          Posting jurnal manual
        </button>
      </form>
      <h3>Penguncian periode akuntansi</h3>
      <form onSubmit={closePeriod} className="form-grid">
        <label className="field">
          Mulai
          <input
            type="date"
            value={closeStart}
            onChange={(e) => setCloseStart(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Sampai
          <input
            type="date"
            value={closeEnd}
            onChange={(e) => setCloseEnd(e.target.value)}
            required
          />
        </label>
        <label className="field full-field">
          Catatan
          <input
            value={closeNote}
            onChange={(e) => setCloseNote(e.target.value)}
            maxLength={1000}
          />
        </label>
        <button className="primary-button">Kunci periode</button>
      </form>
      {data?.periods?.length > 0 && (
        <div className="table-wrap">
          <table className="product-table">
            <thead>
              <tr>
                <th>Mulai</th>
                <th>Sampai</th>
                <th>Status</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {data.periods.map((p: any, i: number) => (
                <tr key={i}>
                  <td>{String(p.period_start).slice(0, 10)}</td>
                  <td>{String(p.period_end).slice(0, 10)}</td>
                  <td>{p.status}</td>
                  <td>{p.note || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="notice">
        Penguncian periode ini mencegah posting transaksi baru ke tanggal yang sudah ditutup. Ini
        belum membuat jurnal penutup laba-rugi atau rekonsiliasi bank.
      </div>
    </section>
  );
}

export function Dashboard({
  apiStatus,
  user,
  token,
  onNavigate,
  pendingCounts,
}: {
  apiStatus: string;
  user: User;
  token: string;
  onNavigate: (page: string) => void;
  pendingCounts: { sales: number; payments: number; claims: number };
}) {
  const [summary, setSummary] = useState<any | null>(null);
  const [error, setError] = useState("");
  async function load() {
    try {
      const d = await request("/api/dashboard/summary", token);
      setSummary(d);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ringkasan belum dapat dimuat");
    }
  }
  useEffect(() => {
    load();
  }, []);
  const pendingActions = [
    {
      label: "Laporan penjualan menunggu",
      count: pendingCounts.sales,
      target: "Review & Setoran Sales",
    },
    {
      label: "Setoran menunggu verifikasi",
      count: pendingCounts.payments,
      target: "Review & Setoran Sales",
    },
    { label: "Klaim kekurangan menunggu", count: pendingCounts.claims, target: "Klaim Kekurangan" },
  ].filter((item) => item.count > 0);
  const cards: Array<{
    label: string;
    value: any;
    target: string;
    Icon: LucideIcon;
    tone: string;
  }> = [
    {
      label: "Penjualan retail hari ini",
      value: summary?.retail_sales_today,
      target: "Kasir Retail",
      Icon: ReceiptText,
      tone: "blue",
    },
    {
      label: "Pembelian bulan ini",
      value: summary?.purchases_month,
      target: "Pembelian",
      Icon: ShoppingCart,
      tone: "violet",
    },
    {
      label: "Piutang retur pemasok",
      value: summary?.supplier_credit_receivables,
      target: "Piutang Retur Pemasok",
      Icon: RotateCcw,
      tone: "amber",
    },
    {
      label: "Piutang distributor tersisa",
      value: summary?.distributor_receivables,
      target: "Aging Piutang",
      Icon: Users,
      tone: "orange",
    },
    {
      label: "Pengeluaran bulan ini",
      value: summary?.expenses_month,
      target: "Kas & Pengeluaran",
      Icon: Wallet,
      tone: "rose",
    },
    {
      label: "Laba bersih bulan ini",
      value: summary?.net_profit_month,
      target: "Laporan",
      Icon: BarChart3,
      tone: "green",
    },
    {
      label: "Nilai persediaan total",
      value: summary?.inventory_value,
      target: "Produk & Persediaan",
      Icon: Package,
      tone: "teal",
    },
    {
      label: "Persediaan gudang",
      value: summary?.warehouse_inventory_value,
      target: "Produk & Persediaan",
      Icon: Package,
      tone: "blue",
    },
    {
      label: "Persediaan titipan sales",
      value: summary?.consignment_inventory_value,
      target: "Gudang Sales",
      Icon: Truck,
      tone: "violet",
    },
    {
      label: "Persediaan barang rusak",
      value: summary?.damaged_inventory_value,
      target: "Stock Opname & Adjustment",
      Icon: AlertTriangle,
      tone: "amber",
    },
  ];
  return (
    <>
      <section className="welcome">
        <div>
          <span className="eyebrow light">RINGKASAN USAHA</span>
          <h2>Selamat datang, {user.full_name || user.username}</h2>
          <p>Pantau persediaan, transaksi, dan pencatatan keuangan usaha.</p>
        </div>
        <div className="welcome-icon">
          <LayoutDashboard size={34} />
        </div>
      </section>
      <div className="notice">
        <ShieldCheck size={19} />
        <div>
          <strong>Kontrol transaksi aktif</strong>
          <p>
            Penjualan distributor baru dibukukan setelah disetujui. Pembayaran baru masuk kas
            setelah diverifikasi.
          </p>
        </div>
      </div>
      <section className="section-head">
        <div>
          <h2>Ringkasan keuangan</h2>
          <p>{summary?.as_of ? `Data per ${summary.as_of}` : "Mengambil data transaksi"}</p>
        </div>
        <button className="secondary-button" onClick={load}>
          <RefreshCw size={15} /> Muat ulang
        </button>
      </section>
      {error && <div className="form-alert error-alert">{error}</div>}
      <div className="status-grid dashboard-card-grid">
        {cards.map(({ label, value, target, Icon, tone }) => (
          <button
            type="button"
            className="status-card dashboard-card"
            key={label}
            onClick={() => onNavigate(target)}
            aria-label={`Buka ${label}`}
          >
            <div className={`status-icon ${tone}`}>
              <Icon size={20} />
            </div>
            <div className="dashboard-card-copy">
              <span>{label}</span>
              <strong>{value === undefined ? "Memuat…" : money(Number(value))}</strong>
              <small>
                Lihat detail <ChevronRight size={12} />
              </small>
            </div>
          </button>
        ))}
      </div>
      <section className="panel pending-actions">
        <div className="section-head">
          <div>
            <h2>Perlu Tindakan Hari Ini</h2>
            <p>Proses yang masih menunggu pemeriksaan atau persetujuan.</p>
          </div>
        </div>
        {pendingActions.length === 0 ? (
          <p className="muted">Tidak ada proses tertunda yang perlu ditindaklanjuti.</p>
        ) : (
          <div className="pending-actions-list">
            {pendingActions.map((item) => (
              <button
                type="button"
                className="pending-action"
                key={item.label}
                onClick={() => onNavigate(item.target)}
              >
                <span>{item.label}</span>
                <strong>{item.count}</strong>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="panel next-panel">
        <div>
          <span className="eyebrow">STATUS SISTEM</span>
          <h2>Backend {apiStatus === "ok" ? "terhubung" : "perlu diperiksa"}</h2>
          <p>
            Angka ringkasan berasal dari transaksi yang sudah tercatat. Cocokkan dengan laporan
            sebelum tutup buku.
          </p>
        </div>
        <div className="step-number">{apiStatus === "ok" ? "✓" : "!"}</div>
      </section>
    </>
  );
}

export function RetailSales({ token }: { token: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [cashId, setCashId] = useState("");
  const [date, setDate] = useState(today());
  const [items, setItems] = useState([
    { product_id: "", quantity: "1", unit_price: "", price_override_reason: "" },
  ]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<any | null>(null);
  async function load() {
    setError("");
    try {
      const d = await request("/api/retail/options", token);
      setProducts(d.products || []);
      setAccounts(d.accounts || []);
      if (!cashId && d.accounts?.length) setCashId(String(d.accounts[0].id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data kasir");
    }
  }
  useEffect(() => {
    load();
  }, []);
  const total = items.reduce(
    (sum, it) =>
      sum + Math.max(0, Number(it.quantity) || 0) * Math.max(0, Number(it.unit_price) || 0),
    0,
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const receiptItems = items.map((it) => {
        const p = products.find((x) => String(x.id) === it.product_id);
        return {
          product_name: p?.product_name || "Produk",
          sku: p?.sku || "",
          unit: p?.unit || "pcs",
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price),
          subtotal: Number(it.quantity) * Number(it.unit_price),
        };
      });
      const d = await request("/api/retail/sales", token, {
        method: "POST",
        body: JSON.stringify({
          sale_date: date,
          cash_account_id: Number(cashId),
          items: items.map((it) => ({
            product_id: Number(it.product_id),
            quantity: Number(it.quantity),
            unit_price: Number(it.unit_price),
            price_override_reason: it.price_override_reason,
          })),
        }),
      });
      setLastReceipt({
        sale: d.sale,
        sale_date: date,
        items: receiptItems,
        cash_account: accounts.find((a) => String(a.id) === cashId)?.account_name || "Kas/Bank",
        created_at: new Date().toLocaleString("id-ID"),
      });
      setMessage(
        `Transaksi ${d.sale.sale_code} tersimpan. Total ${money(d.sale.total)}; laba kotor ${money(d.sale.gross_profit)}.`,
      );
      setItems([{ product_id: "", quantity: "1", unit_price: "", price_override_reason: "" }]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan penjualan");
    } finally {
      setBusy(false);
    }
  }
  function printRetailReceipt() {
    if (!lastReceipt) return;
    const r = lastReceipt;
    const rows = r.items
      .map(
        (i: any) =>
          `<tr><td>${escapeHtml(i.product_name)}<small>${escapeHtml(i.sku)}</small></td><td>${Number(i.quantity).toLocaleString("id-ID")}</td><td>${money(i.unit_price)}</td><td>${money(i.subtotal)}</td></tr>`,
      )
      .join("");
    printHtml(
      "Nota Penjualan Retail",
      `<h1>NOTA PENJUALAN ECER</h1><p class="meta">Sparepart Management · ${escapeHtml(r.created_at)}</p><p><strong>No. transaksi:</strong> ${escapeHtml(r.sale.sale_code)}<br><strong>Tanggal:</strong> ${escapeHtml(r.sale_date)}<br><strong>Penerimaan:</strong> ${escapeHtml(r.cash_account)}</p><table><thead><tr><th>Produk / SKU</th><th>Qty</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>${rows}</tbody></table><p class="total">TOTAL: ${money(r.sale.total)}</p><p>Terima kasih atas pembelian Anda.</p>`,
    );
  }
  return (
    <section className="purchase-page">
      <div className="purchase-intro">
        <div>
          <span className="eyebrow">KASIR RETAIL</span>
          <h2>Penjualan eceran</h2>
          <p>
            Harga otomatis mengikuti harga retail master produk. Harga di bawah harga retail hanya
            boleh dengan alasan override yang tercatat.
          </p>
        </div>
        <button className="secondary-button" onClick={load}>
          <RefreshCw size={15} /> Muat ulang
        </button>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && (
        <div className="form-alert success-alert">
          <CheckCircle2 size={17} />
          {message}
        </div>
      )}
      <form className="panel purchase-panel" onSubmit={submit}>
        <div className="form-grid">
          <label className="field">
            Tanggal penjualan *
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="field">
            Kas / Bank penerimaan *
            <select value={cashId} onChange={(e) => setCashId(e.target.value)} required>
              <option value="">Pilih akun</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-section-title">
          <span>01</span>
          <div>
            <h3>Rincian barang</h3>
            <p>
              Harga ecer diisi saat transaksi. Harga master hanya acuan; harga di bawah acuan wajib
              alasan.
            </p>
          </div>
        </div>
        {items.map((it, i) => (
          <div className="item-fields" key={i}>
            <label className="field">
              Produk *
              <SearchableProductSelect
                products={products.filter((product) => Number(product.stock_qty || 0) > 0)}
                value={it.product_id}
                onChange={(pid) => {
                  const product = products.find((p) => String(p.id) === pid);
                  setItems((a) =>
                    a.map((x, j) =>
                      j === i
                        ? {
                            ...x,
                            product_id: pid,
                            unit_price:
                              Number(product?.retail_price || 0) > 0
                                ? String(product?.retail_price)
                                : "",
                            price_override_reason: "",
                          }
                        : x,
                    ),
                  );
                }}
                required
                emptyLabel="Tidak ada produk dengan stok tersedia"
              />
            </label>
            <label className="field">
              Jumlah *
              <input
                type="number"
                min="0.001"
                step="0.001"
                value={it.quantity}
                onChange={(e) =>
                  setItems((a) =>
                    a.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)),
                  )
                }
                required
              />
            </label>
            <label className="field">
              Harga ecer satuan (Rp) *
              <input
                type="number"
                min="1"
                step="1"
                placeholder="Harga retail master"
                value={it.unit_price}
                onChange={(e) =>
                  setItems((a) =>
                    a.map((x, j) => (j === i ? { ...x, unit_price: e.target.value } : x)),
                  )
                }
                required
              />
              <small>
                {Number(products.find((p) => String(p.id) === it.product_id)?.retail_price || 0) > 0
                  ? `Harga master/acuan: ${money(Number(products.find((p) => String(p.id) === it.product_id)?.retail_price || 0))}`
                  : "Harga ditentukan manual untuk transaksi ini."}
              </small>
            </label>
            {it.product_id &&
              Number(it.unit_price) > 0 &&
              Number(it.unit_price) <
                Number(products.find((p) => String(p.id) === it.product_id)?.retail_price || 0) && (
                <label className="field full-field">
                  Alasan override harga (wajib, minimal 10 karakter)
                  <input
                    maxLength={500}
                    value={it.price_override_reason}
                    onChange={(e) =>
                      setItems((a) =>
                        a.map((x, j) =>
                          j === i ? { ...x, price_override_reason: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Jelaskan alasan harga retail diturunkan"
                    required
                  />
                  <small>Harga di bawah harga retail standar akan masuk audit pengecualian.</small>
                </label>
              )}
            <div className="field">
              <span>Subtotal</span>
              <strong>{money((Number(it.quantity) || 0) * (Number(it.unit_price) || 0))}</strong>
            </div>
            <button
              type="button"
              className="remove-button"
              onClick={() => setItems((a) => (a.length === 1 ? a : a.filter((_, j) => j !== i)))}
            >
              Hapus
            </button>
          </div>
        ))}
        <button
          type="button"
          className="add-item-button"
          onClick={() =>
            setItems((a) => [
              ...a,
              { product_id: "", quantity: "1", unit_price: "", price_override_reason: "" },
            ])
          }
        >
          <Plus size={15} /> Tambah barang
        </button>
        <div className="review-row">
          <strong>Total penjualan</strong>
          <strong>{money(total)}</strong>
        </div>
        <button
          className="primary-button"
          disabled={busy || !cashId || !products.length || total <= 0}
        >
          {busy ? "Menyimpan transaksi..." : "Simpan penjualan retail"}
        </button>
      </form>
      {lastReceipt && (
        <section className="panel">
          <div className="section-head">
            <div>
              <h3>Nota transaksi terakhir</h3>
              <p>
                {lastReceipt.sale.sale_code} · {lastReceipt.sale_date} ·{" "}
                {money(Number(lastReceipt.sale.total))}
              </p>
              <small>Nota dapat dicetak ulang. Simpan PDF dari dialog cetak.</small>
            </div>
            <button type="button" className="primary-button" onClick={printRetailReceipt}>
              <Download size={15} /> Cetak nota / PDF
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Barang</th>
                  <th>Qty</th>
                  <th>Harga</th>
                  <th>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {lastReceipt.items.map((it: any, i: number) => (
                  <tr key={i}>
                    <td>
                      {it.product_name} <small>{it.sku}</small>
                    </td>
                    <td>{it.quantity}</td>
                    <td>{money(it.unit_price)}</td>
                    <td>{money(it.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <strong>Total: {money(Number(lastReceipt.sale.total))}</strong>
        </section>
      )}
    </section>
  );
}

export function Expenses({ token }: { token: string }) {
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState("Operasional");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [cashId, setCashId] = useState("");
  const [cashAccounts, setCashAccounts] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    request("/api/cash-management", token)
      .then((d) => {
        setCashAccounts(d.accounts || []);
        if (!cashId && d.accounts?.length) {
          const preferred =
            d.accounts.find((a: any) => a.account_type === "CASH") ||
            d.accounts.find((a: any) => a.account_type === "BANK");
          if (preferred) {
            setCashId(String(preferred.id));
            setMethod(preferred.account_type);
          }
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat akun kas/bank"));
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/expenses", token, {
        method: "POST",
        body: JSON.stringify({
          expense_date: date,
          category,
          description,
          amount: Number(amount),
          payment_method: method,
          cash_account_id: Number(cashId),
        }),
      });
      setMessage(`${d.message} Nomor: ${d.expense_code}`);
      setAmount("");
      setDescription("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencatat pengeluaran");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel purchase-panel">
      <div className="form-section-title">
        <span>01</span>
        <div>
          <h3>Catat pengeluaran usaha</h3>
          <p>Transaksi akan membentuk jurnal beban dan mengurangi kas/bank</p>
        </div>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && <div className="form-alert success-alert">{message}</div>}
      <form onSubmit={submit} className="form-grid">
        <label className="field">
          Tanggal *
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="field">
          Kategori *
          <input value={category} onChange={(e) => setCategory(e.target.value)} required />
        </label>
        <label className="field">
          Nominal *
          <input
            type="number"
            min="1"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Sumber pembayaran
          <select
            value={method}
            onChange={(e) => {
              const next = e.target.value;
              setMethod(next);
              const match = cashAccounts.find((a) => a.account_type === next);
              setCashId(match ? String(match.id) : "");
            }}
          >
            <option value="CASH">Kas</option>
            <option value="BANK">Bank</option>
          </select>
        </label>
        <label className="field">
          Akun kas/bank
          <select value={cashId} onChange={(e) => setCashId(e.target.value)} required>
            {cashAccounts
              .filter((a) => a.account_type === method)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name}
                </option>
              ))}
          </select>
        </label>
        <label className="field full-field">
          Keterangan
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <button className="primary-button" disabled={busy || !cashId}>
          {busy ? "Menyimpan..." : "Simpan pengeluaran"}
        </button>
      </form>
    </section>
  );
}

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
        "</p><table><thead><tr><th>Produk / SKU</th><th>Qty</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>" +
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
        <table>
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
                <td>{String(r.transaction_date).slice(0, 10)}</td>
                <td>{r.transaction_code}</td>
                <td>{r.transaction_type}</td>
                <td>{r.party_name || "-"}</td>
                <td>{money(Number(r.amount))}</td>
                <td>{r.status}</td>
                <td>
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
  async function cancelSession(id: number) {
    const reason = window.prompt("Alasan pembatalan sesi (minimal 10 karakter):");
    if (!reason || reason.trim().length < 10) {
      setError("Pembatalan tidak dilakukan; alasan minimal 10 karakter.");
      return;
    }
    if (!window.confirm("Batalkan sesi yang masih terbuka? Tidak ada jurnal yang akan dibuat."))
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/cash-reconciliation/sessions/" + id + "/cancel", token, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setMessage(d.message || "Sesi dibatalkan");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membatalkan sesi");
    } finally {
      setBusy(false);
    }
  }
  async function closeSession(id: number) {
    const amount = Number(closing[id]);
    if (!Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) !== amount * 100) {
      setError("Saldo tutup harus positif atau nol dan maksimal dua desimal.");
      return;
    }
    if (
      !window.confirm(
        "Tutup sesi? Sistem menghitung pergerakan GL selama sesi; selisih hanya dicatat, tidak membuat jurnal.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/cash-reconciliation/sessions/" + id + "/close", token, {
        method: "POST",
        body: JSON.stringify({ closing_count: amount }),
      });
      setMessage(d.message || "Sesi ditutup");
      setClosing({ ...closing, [id]: "" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menutup sesi");
    } finally {
      setBusy(false);
    }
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
    </section>
  );
}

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
    if (
      !window.confirm(
        `Catat saldo awal ${account?.account_name || "kas/bank"} sebesar ${money(n)}? Jurnal Dr Kas/Bank dan Cr Ekuitas Saldo Awal akan dibuat. Ini bukan setoran modal pemilik.`,
      )
    )
      return;
    setBusy(true);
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
    if (
      !window.confirm(
        `${type === "CAPITAL" ? "Catat setoran modal" : type === "DRAW" ? "Catat prive pemilik" : "Transfer kas/bank"} ${money(n)}? Jurnal akan langsung dibukukan.`,
      )
    )
      return;
    setBusy(true);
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
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        {error && <div className="form-alert error-alert">{error}</div>}
        {message && <div className="form-alert success-alert">{message}</div>}
        <div className="product-table-wrap">
          <table className="product-table">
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
                  <td>
                    <strong>{a.account_name}</strong>
                  </td>
                  <td>{a.account_type}</td>
                  <td>{a.source_type || "GENERAL"}</td>
                  <td>{a.ledger_code}</td>
                  <td>
                    <strong>{money(Number(a.balance))}</strong>
                  </td>
                  <td>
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
            <table className="product-table">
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
                    <td>{String(b.balance_date).slice(0, 10)}</td>
                    <td>{b.account_name}</td>
                    <td>{money(Number(b.amount))}</td>
                    <td>{b.batch_code}</td>
                    <td>{b.journal_code || "—"}</td>
                    <td>{b.notes || "—"}</td>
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
            {busy ? "Mencatat..." : "Catat & posting jurnal"}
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
            <table className="product-table">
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
                    <td>{h.transaction_code}</td>
                    <td>{String(h.transaction_date).slice(0, 10)}</td>
                    <td>{h.transaction_type}</td>
                    <td>{h.from_account_name || "—"}</td>
                    <td>{h.from_source_type || "—"}</td>
                    <td>{h.to_account_name || "—"}</td>
                    <td>{h.to_source_type || "—"}</td>
                    <td>{money(Number(h.amount))}</td>
                    <td>{h.status}</td>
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
