import { useEffect, useState } from "react";
import {
  BarChart3,
  ChevronRight,
  ClipboardCheck,
  Package,
  RefreshCw,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { request } from "../../services/api.js";
import { money } from "../../services/formatters.js";
import type { User } from "../../services/types.js";

type PendingCounts = { sales: number; payments: number; claims: number };

type DashboardSummary = {
  as_of?: string;
  retail_sales_today?: number | string;
  purchases_month?: number | string;
  supplier_credit_receivables?: number | string;
  distributor_receivables?: number | string;
  expenses_month?: number | string;
  net_profit_month?: number | string;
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

const amount = (value?: number | string) =>
  value == null ? "—" : money(Number(value));

export function Dashboard({ token, onNavigate, pendingCounts }: Props) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await request("/api/dashboard/summary", token);
      setSummary(data as DashboardSummary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ringkasan belum dapat dimuat");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [token]);

  const pendingActions = [
    { label: "Laporan penjualan menunggu", count: pendingCounts.sales, target: "Review & Setoran Sales" },
    { label: "Setoran menunggu verifikasi", count: pendingCounts.payments, target: "Review & Setoran Sales" },
    { label: "Klaim kekurangan menunggu", count: pendingCounts.claims, target: "Klaim Kekurangan" },
  ].filter((item) => item.count > 0);

  const quickLinks = [
    { label: "Kasir Retail", description: "Catat penjualan eceran", target: "Kasir Retail", Icon: ShoppingCart },
    { label: "Pembelian", description: "Catat pembelian barang", target: "Pembelian", Icon: Package },
    { label: "Gudang Sales", description: "Kelola stok titipan sales", target: "Gudang Sales", Icon: Truck },
    { label: "Kas & Pengeluaran", description: "Pantau arus kas usaha", target: "Kas & Pengeluaran", Icon: Wallet },
  ];

  return (
    <section className="dashboard-simple">
      <header className="dashboard-heading">
        <div className="dashboard-heading-copy">
          <span className="eyebrow">DASHBOARD</span>
          <h2>Ringkasan Operasional</h2>
          <p>{summary?.as_of ? `Data per ${summary.as_of}` : "Ringkasan transaksi usaha"}</p>
        </div>
        <div className="dashboard-heading-actions">
          <button className="secondary-button" type="button" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? "dashboard-refreshing" : ""} />
            Muat ulang
          </button>
          <button className="primary-button" type="button" onClick={() => onNavigate("Kasir Retail")}>
            <ShoppingCart size={16} />
            Catat Penjualan
          </button>
        </div>
      </header>

      {error && <div className="form-alert error-alert" role="alert">{error}</div>}

      <div className="dashboard-kpis">
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Kasir Retail")}>
          <span className="dashboard-kpi-icon blue"><ShoppingCart size={19} /></span>
          <span className="dashboard-kpi-label">Penjualan Retail Hari Ini</span>
          <strong>{loading && !summary ? "Memuat…" : amount(summary?.retail_sales_today)}</strong>
          <span className="dashboard-kpi-meta">Transaksi retail tercatat</span>
        </button>
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Aging Piutang")}>
          <span className="dashboard-kpi-icon orange"><Users size={19} /></span>
          <span className="dashboard-kpi-label">Piutang Sales</span>
          <strong>{loading && !summary ? "Memuat…" : amount(summary?.distributor_receivables)}</strong>
          <span className="dashboard-kpi-meta">Sisa piutang distributor</span>
        </button>
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Produk & Persediaan")}>
          <span className="dashboard-kpi-icon teal"><Package size={19} /></span>
          <span className="dashboard-kpi-label">Nilai Persediaan</span>
          <strong>{loading && !summary ? "Memuat…" : amount(summary?.inventory_value)}</strong>
          <span className="dashboard-kpi-meta">
            Gudang {amount(summary?.warehouse_inventory_value)} · Titipan sales {amount(summary?.consignment_inventory_value)}
          </span>
        </button>
        <button className="dashboard-kpi" type="button" onClick={() => onNavigate("Laporan")}>
          <span className="dashboard-kpi-icon green"><BarChart3 size={19} /></span>
          <span className="dashboard-kpi-label">Laba Bersih Bulan Ini</span>
          <strong>{loading && !summary ? "Memuat…" : amount(summary?.net_profit_month)}</strong>
          <span className="dashboard-kpi-meta">Pengeluaran {amount(summary?.expenses_month)}</span>
        </button>
      </div>

      <div className="dashboard-lower-grid">
        <section className="panel dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <h3>Perlu Tindakan Hari Ini</h3>
              <p>Antrean yang memerlukan pemeriksaan atau persetujuan</p>
            </div>
            <ClipboardCheck size={20} />
          </div>
          {pendingActions.length === 0 ? (
            <div className="dashboard-empty">
              <ClipboardCheck size={21} />
              <span>Tidak ada antrean tertunda. Semua proses sudah ditangani.</span>
            </div>
          ) : (
            <div className="dashboard-pending-list">
              {pendingActions.map((item) => (
                <button className="dashboard-pending-item" type="button" key={item.label} onClick={() => onNavigate(item.target)}>
                  <span>{item.label}</span>
                  <strong>{item.count.toLocaleString("id-ID")}</strong>
                  <ChevronRight size={17} />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="panel dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <h3>Akses Cepat</h3>
              <p>Menu operasional yang sering digunakan</p>
            </div>
            <ChevronRight size={20} />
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
          <div className="dashboard-purchase-summary">
            <div><span>Pembelian bulan ini</span><strong>{loading && !summary ? "Memuat…" : amount(summary?.purchases_month)}</strong></div>
            <div><span>Piutang retur pemasok</span><strong>{loading && !summary ? "Memuat…" : amount(summary?.supplier_credit_receivables)}</strong></div>
          </div>
        </section>
      </div>
    </section>
  );
}
