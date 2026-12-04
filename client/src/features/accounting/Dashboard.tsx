import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  Package,
  RefreshCw,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { request } from "../../services/api.js";
import { formatDateIndonesia, money, splitMoneyParts } from "../../services/formatters.js";
import type { User } from "../../services/types.js";

type PendingCounts = { sales: number; payments: number };
type DailySales = { date: string; total: number };

type DashboardSummary = {
  as_of?: string;
  retail_sales_today?: number | string;
  retail_sales_yesterday?: number | string;
  retail_sales_month?: number | string;
  retail_sales_7d?: DailySales[];
  purchases_month?: number | string;
  supplier_credit_receivables?: number | string;
  distributor_receivables?: number | string;
  expenses_month?: number | string;
  net_profit_month?: number | string;
  net_profit_prev_month?: number | string;
  warehouse_inventory_value?: number | string;
  consignment_inventory_value?: number | string;
  inventory_value?: number | string;
};

type Props = {
  apiStatus: string;
  user: User;
  token: string;
  onNavigate: (page: string) => void;
  pendingCounts: PendingCounts;
};

const numeric = (value?: number | string) => Number(value ?? 0) || 0;
const compactMoney = (value: number) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  notation: "compact",
  maximumFractionDigits: 1,
}).format(value);
const percent = (value: number) => `${Math.abs(value).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

function MoneyValue({ value, hidden = false, compact = false, className = "" }: { value: number; hidden?: boolean; compact?: boolean; className?: string }) {
  if (hidden) return <span className={`money-hidden ${className}`}><span>Rp</span> •••••••</span>;
  if (compact) return <span className={`money-compact ${className}`}>{compactMoney(value)}</span>;
  const parts = splitMoneyParts(value);
  return <span className={`money-value ${className}`}><span className="money-prefix">{parts.prefix}</span><span className="money-digits">{parts.amount}</span></span>;
}

function Sparkline({ data }: { data: DailySales[] }) {
  const values = data.map((item) => numeric(item.total));
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const spread = max - min || 1;
  const points = values.map((value, index) => {
    const x = values.length <= 1 ? 0 : (index / (values.length - 1)) * 132;
    const y = 33 - ((value - min) / spread) * 27;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg className="dashboard-sparkline" viewBox="0 0 132 38" role="img" aria-label="Grafik tren penjualan eceran tujuh hari terakhir">
      <polyline points={points} fill="none" stroke="rgba(160, 205, 255, .95)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={values.length > 1 ? 132 : 0} cy={values.length ? 33 - ((values[values.length - 1] - min) / spread) * 27 : 33} r="3" fill="#fff" />
    </svg>
  );
}

export function Dashboard({ token, onNavigate, pendingCounts }: Props) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAmounts, setShowAmounts] = useState(() => {
    try { return window.localStorage.getItem("sparepart-dashboard-amounts-visible") !== "false"; }
    catch { return true; }
  });
  const [animatedProfit, setAnimatedProfit] = useState(0);
  const [quickStartDismissed, setQuickStartDismissed] = useState(() => {
    try { return window.localStorage.getItem("sparepart-dashboard-quick-start-dismissed") === "true"; }
    catch { return false; }
  });
  const lastProfit = useRef(0);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await request("/api/dashboard/summary", token);
      setSummary(data as DashboardSummary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ringkasan belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [token]);

  useEffect(() => {
    if (summary?.net_profit_month == null) return;
    const start = lastProfit.current;
    const target = numeric(summary.net_profit_month);
    const startedAt = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / 450, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = start + (target - start) * eased;
      setAnimatedProfit(next);
      if (progress < 1) frame = window.requestAnimationFrame(animate);
      else lastProfit.current = target;
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [summary?.net_profit_month]);

  function toggleAmounts() {
    setShowAmounts((current) => {
      const next = !current;
      try { window.localStorage.setItem("sparepart-dashboard-amounts-visible", String(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
  }

  const pendingActions = [
    { label: "Laporan penjualan menunggu", count: pendingCounts.sales, target: "Verifikasi & Setoran Sales" },
    { label: "Setoran menunggu verifikasi", count: pendingCounts.payments, target: "Verifikasi & Setoran Sales" },
  ].filter((item) => item.count > 0);

  const quickLinks = [
    { label: "Kasir Eceran", description: "Catat penjualan eceran", target: "Kasir Eceran", Icon: ShoppingCart },
    { label: "Pembelian", description: "Catat barang masuk", target: "Pembelian", Icon: Package },
    { label: "Gudang Sales", description: "Pantau stok titipan sales", target: "Gudang Sales", Icon: Truck },
    { label: "Kas & Pengeluaran", description: "Pantau arus kas usaha", target: "Kas & Pengeluaran", Icon: Wallet },
  ];

  const todaySales = numeric(summary?.retail_sales_today);
  const yesterdaySales = numeric(summary?.retail_sales_yesterday);
  const salesDelta = todaySales - yesterdaySales;
  const salesWeek = summary?.retail_sales_7d ?? [];
  const averageSales = salesWeek.reduce((total, item) => total + numeric(item.total), 0) / 7;
  const salesProgress = averageSales > 0 ? Math.min(100, Math.round((todaySales / averageSales) * 100)) : 0;
  const profit = numeric(summary?.net_profit_month);
  const previousProfit = numeric(summary?.net_profit_prev_month);
  const profitDelta = previousProfit !== 0 ? ((profit - previousProfit) / Math.abs(previousProfit)) * 100 : null;
  const dateLabel = summary?.as_of ? formatDateIndonesia(summary.as_of) : "Ringkasan transaksi usaha";
  const isNewBusiness = !loading && !!summary
    && numeric(summary.inventory_value) === 0
    && numeric(summary.retail_sales_today) === 0
    && numeric(summary.retail_sales_month) === 0
    && numeric(summary.purchases_month) === 0;
  function dismissQuickStart() {
    setQuickStartDismissed(true);
    try { window.localStorage.setItem("sparepart-dashboard-quick-start-dismissed", "true"); } catch { /* Storage may be unavailable. */ }
  }

  return (
    <section className="dashboard-simple">
      <header className="dashboard-heading">
        <div className="dashboard-heading-copy">
          <h2>Ringkasan Keuangan Usaha</h2>
          <p>{dateLabel}</p>
        </div>
        <div className="dashboard-heading-actions">
          <button className="dashboard-refresh-button" type="button" onClick={() => void load()} disabled={loading} aria-label="Muat ulang ringkasan" title="Muat ulang">
            <RefreshCw size={16} className={loading ? "dashboard-refreshing" : ""} />
          </button>
          <button className="primary-button dashboard-record-sale" type="button" onClick={() => onNavigate("Kasir Eceran")}>
            <ShoppingCart size={16} /> Catat Penjualan
          </button>
        </div>
      </header>

      {error && <div className="form-alert error-alert" role="alert">{error}</div>}

      <section className="dashboard-finance-hero" aria-label="Ringkasan laba bersih bulan ini">
        <div className="dashboard-hero-top">
          <div className="dashboard-hero-title">
            <span className="dashboard-hero-kicker">Laba Bersih Bulan Ini</span>
            <strong className="dashboard-hero-amount" aria-live="polite">
              <MoneyValue value={animatedProfit} hidden={!showAmounts} />
            </strong>
            {profitDelta !== null && profitDelta > 0 && (
              <span className="dashboard-profit-delta positive">▲ +{percent(profitDelta)} dr bulan lalu</span>
            )}
            {profitDelta !== null && profitDelta < 0 && (
              <span className="dashboard-profit-delta negative">▼ −{percent(profitDelta)} dr bulan lalu</span>
            )}
            {profitDelta === 0 && (
              <span className="dashboard-profit-delta neutral">Sama dengan bulan lalu</span>
            )}
            {profitDelta === null && summary?.net_profit_prev_month != null && (
              <span className="dashboard-profit-delta neutral">Belum ada pembanding bulan lalu</span>
            )}
          </div>
          <button className="dashboard-privacy-toggle" type="button" onClick={toggleAmounts} aria-label={showAmounts ? "Sembunyikan nominal Rupiah" : "Tampilkan nominal Rupiah"} aria-pressed={!showAmounts} title={showAmounts ? "Sembunyikan nominal" : "Tampilkan nominal"}>
            {showAmounts ? <Eye size={19} /> : <EyeOff size={19} />}
          </button>
        </div>
        <div className="dashboard-hero-trend">
          <div><span>Tren penjualan eceran</span><small>7 hari terakhir</small></div>
          <Sparkline data={salesWeek} />
        </div>
        <div className="dashboard-hero-metrics">
          <div><span>Penjualan Eceran Bulan Ini</span><strong><MoneyValue value={numeric(summary?.retail_sales_month)} hidden={!showAmounts} /></strong></div>
          <div><span>Pengeluaran Bulan Ini</span><strong><MoneyValue value={numeric(summary?.expenses_month)} hidden={!showAmounts} /></strong></div>
        </div>
      </section>

      {isNewBusiness && !quickStartDismissed && (
        <section className="dashboard-quick-start" aria-labelledby="dashboard-quick-start-title">
          <div className="dashboard-quick-start-heading">
            <div><span className="dashboard-quick-start-kicker">PANDUAN AWAL</span><h3 id="dashboard-quick-start-title">Mulai Cepat dalam 3 Langkah</h3><p>Siapkan hal dasar usaha. Anda bisa mulai dari langkah yang paling mudah.</p></div>
            <button type="button" className="dashboard-quick-start-dismiss" onClick={dismissQuickStart} aria-label="Tutup panduan mulai cepat">×</button>
          </div>
          <div className="dashboard-quick-start-steps">
            <button type="button" onClick={() => onNavigate("Kas, Modal & Transfer")}><span className="dashboard-quick-start-number">1</span><span><strong>Isi Saldo Kas Awal</strong><small>Catat uang kas atau saldo bank awal usaha Anda.</small></span><ChevronRight size={17}/></button>
            <button type="button" onClick={() => onNavigate("Produk & Persediaan")}><span className="dashboard-quick-start-number">2</span><span><strong>Tambah Daftar Barang</strong><small>Masukkan nama barang, harga modal, dan harga jual.</small></span><ChevronRight size={17}/></button>
            <button type="button" onClick={() => onNavigate("Pembelian")}><span className="dashboard-quick-start-number">3</span><span><strong>Catat Pembelian / Penjualan Pertama</strong><small>Mulai catat stok masuk atau penjualan toko hari ini.</small></span><ChevronRight size={17}/></button>
          </div>
        </section>
      )}
      <div className="dashboard-kpis">
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Kasir Eceran")}>
          <span className="dashboard-kpi-icon blue"><ShoppingCart size={18} /></span>
          <span className="dashboard-kpi-label">Penjualan Eceran Hari Ini</span>
          <strong><MoneyValue value={todaySales} hidden={!showAmounts} compact /></strong>
          <span className="dashboard-kpi-meta">
            <span className={`dashboard-sales-delta ${salesDelta >= 0 ? "positive" : "negative"}`}>{salesDelta === 0 ? "Sama dengan kemarin" : <>{salesDelta > 0 ? "Naik " : "Turun "}<MoneyValue value={Math.abs(salesDelta)} hidden={!showAmounts} compact /> dari kemarin</>}</span>
            <span className="dashboard-progress-track"><span style={{ width: `${salesProgress}%` }} /></span>
            <small>{averageSales > 0 ? `${salesProgress}% dari rata-rata 7 hari` : "Belum ada transaksi pembanding"}</small>
          </span>
        </button>
        <button className={`dashboard-kpi receivable-card ${numeric(summary?.distributor_receivables) === 0 ? "is-safe" : "has-balance"}`} type="button" onClick={() => onNavigate("Umur Piutang")}>
          <span className="dashboard-kpi-icon orange"><Users size={18} /></span>
          <span className="dashboard-kpi-label">Piutang Sales</span>
          <strong><MoneyValue value={numeric(summary?.distributor_receivables)} hidden={!showAmounts} compact /></strong>
          <span className="dashboard-kpi-meta">{numeric(summary?.distributor_receivables) === 0 ? "Tidak ada piutang terbuka" : "Sisa piutang sales"}</span>
        </button>
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Produk & Persediaan")}>
          <span className="dashboard-kpi-icon teal"><Package size={18} /></span>
          <span className="dashboard-kpi-label">Nilai Persediaan</span>
          <strong><MoneyValue value={numeric(summary?.inventory_value)} hidden={!showAmounts} compact /></strong>
          <span className="dashboard-kpi-meta">Gudang <MoneyValue value={numeric(summary?.warehouse_inventory_value)} hidden={!showAmounts} compact /> · Titipan sales <MoneyValue value={numeric(summary?.consignment_inventory_value)} hidden={!showAmounts} compact /></span>
        </button>
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Pembelian")}>
          <span className="dashboard-kpi-icon green"><BarChart3 size={18} /></span>
          <span className="dashboard-kpi-label">Pembelian Bulan Ini</span>
          <strong><MoneyValue value={numeric(summary?.purchases_month)} hidden={!showAmounts} compact /></strong>
          <span className="dashboard-kpi-meta">Piutang retur pemasok <MoneyValue value={numeric(summary?.supplier_credit_receivables)} hidden={!showAmounts} compact /></span>
        </button>
      </div>

      <div className="dashboard-lower-grid">
        {pendingActions.length === 0 ? (
          <div className="dashboard-empty dashboard-empty-compact">
            <CheckCircle2 size={18} />
            <span>Semua beres — belum ada laporan atau setoran sales yang perlu diperiksa.</span>
          </div>
        ) : (
          <section className="panel dashboard-section dashboard-actions-section">
            <div className="dashboard-section-heading">
              <div><h3>Perlu Tindakan Hari Ini</h3><p>Hal yang perlu diperiksa atau disetujui</p></div>
              <ClipboardCheck size={19} />
            </div>
            <div className="dashboard-pending-list">
              {pendingActions.map((item) => (
                <button className="dashboard-pending-item" type="button" key={item.label} onClick={() => onNavigate(item.target)}>
                  <span>{item.label}</span><strong>{item.count.toLocaleString("id-ID")}</strong><ChevronRight size={17} />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="panel dashboard-section">
          <div className="dashboard-section-heading">
            <div><h3>Akses Cepat</h3><p>Menu yang sering digunakan</p></div>
          </div>
          <div className="dashboard-quick-links">
            {quickLinks.map(({ label, description, target, Icon }) => (
              <button type="button" className="dashboard-quick-link" key={target} onClick={() => onNavigate(target)}>
                <span className="dashboard-quick-icon"><Icon size={17} /></span>
                <span><strong>{label}</strong><small>{description}</small></span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
