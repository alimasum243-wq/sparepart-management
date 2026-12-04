import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const dashboard = read("../src/features/accounting/Dashboard.tsx");
const app = read("../src/App.tsx");
const sidebar = read("../src/components/Sidebar.tsx");
const formatters = read("../src/services/formatters.ts");
const css = read("../src/style.css");

test("dashboard has a privacy-aware Rupiah hero with count-up and seven-day trend", () => {
  for (const token of ["dashboard-finance-hero", "Laba Bersih Bulan Ini", "dashboard-profit-delta", "dashboard-sparkline", "retail_sales_7d", "requestAnimationFrame", "450", "localStorage", "EyeOff", "splitMoneyParts"]) {
    assert.ok(dashboard.includes(token) || formatters.includes(token), `Missing financial hero behavior: ${token}`);
  }
  assert.ok(dashboard.includes("Penjualan Eceran Bulan Ini"));
  assert.ok(dashboard.includes("Pengeluaran Bulan Ini"));
});

test("dashboard KPI cards use yesterday comparisons, seven-day progress and compact purchasing debt", () => {
  for (const token of ["Penjualan Eceran Hari Ini", "retail_sales_yesterday", "dashboard-progress-track", "Piutang Sales", "Nilai Persediaan", "Gudang", "Titipan sales", "Pembelian Bulan Ini", "Piutang retur pemasok"]) {
    assert.ok(dashboard.includes(token), `Missing dashboard KPI element: ${token}`);
  }
  assert.ok(!dashboard.includes("dashboard-purchase-summary"));
  assert.ok(dashboard.includes("Semua beres — belum ada laporan atau setoran sales yang perlu diperiksa."));
});

test("navigation labels are synchronized between routes, sidebar and dashboard actions", () => {
  for (const label of ["Kasir Eceran", "Stok Opname & Penyesuaian", "Verifikasi & Setoran Sales", "Umur Piutang", "Daftar Akun & Jurnal"]) {
    assert.ok(app.includes(label), `App route is missing ${label}`);
    assert.ok(sidebar.includes(label), `Sidebar is missing ${label}`);
  }
  assert.ok(dashboard.includes('onNavigate("Kasir Eceran")'));
  assert.ok(dashboard.includes('onNavigate("Umur Piutang")'));
  assert.ok(app.includes("Koneksi server terganggu"));
  assert.ok(!app.includes("API + database terhubung"));
  assert.ok(app.includes("roleLabel(user.role)"));
  assert.ok(app.includes("Sparepart Enzonic"));
  assert.ok(app.includes("Sistem Keuangan &amp; Stok"));
  assert.ok(app.includes("mobile-bottom-nav"));
  assert.ok(sidebar.includes("activeGroup = navGroups.find"));
  assert.ok(sidebar.includes("sidebar-logout"));
});

test("Indonesian date and split Rupiah helpers are present", () => {
  assert.ok(formatters.includes("formatDateIndonesia"));
  assert.ok(formatters.includes("Per ${formatted.charAt(0).toUpperCase()}"));
  assert.ok(formatters.includes("splitMoneyParts"));
  assert.ok(formatters.includes("amount: match?.[2]"));
});

test("dashboard stays two columns at narrow phone widths and provides thumb navigation", () => {
  const narrowRules = css.slice(css.lastIndexOf("@media (max-width: 420px)"));
  assert.match(narrowRules, /\.dashboard-kpis\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media \(max-width: 767px\)[\s\S]*?\.mobile-bottom-nav\s*\{/);
  assert.match(css, /\.dashboard-finance-hero\s*\{/);
  assert.match(css, /\.money-digits[^}]*font-variant-numeric:\s*tabular-nums/);
  assert.match(css, /\.sidebar nav\.nav-groups\s*\{[^}]*overflow-y:\s*auto/);
});

test("new businesses get a dismissible three-step onboarding checklist", () => {
  for (const token of ["Mulai Cepat dalam 3 Langkah", "Isi Saldo Kas Awal", "Tambah Daftar Barang", "Catat Pembelian / Penjualan Pertama", "sparepart-dashboard-quick-start-dismissed", "isNewBusiness", "Kas, Modal & Transfer", "Produk & Persediaan", "onNavigate(\"Pembelian\")"]) {
    assert.ok(dashboard.includes(token), "Missing quick-start behavior: " + token);
  }
  for (const metric of ["inventory_value", "retail_sales_today", "retail_sales_month", "purchases_month"]) {
    assert.ok(dashboard.includes(`numeric(summary.${metric}) === 0`));
  }
});
