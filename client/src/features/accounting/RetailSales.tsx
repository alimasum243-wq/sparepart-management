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
      `<h1>NOTA PENJUALAN ECER</h1><p class="meta">Sparepart Management · ${escapeHtml(r.created_at)}</p><p><strong>No. transaksi:</strong> ${escapeHtml(r.sale.sale_code)}<br><strong>Tanggal:</strong> ${escapeHtml(r.sale_date)}<br><strong>Penerimaan:</strong> ${escapeHtml(r.cash_account)}</p><table><thead><tr><th>Produk / Kode Barang</th><th>Qty</th><th>Harga</th><th>Subtotal</th></tr></thead><tbody>${rows}</tbody></table><p class="total">TOTAL: ${money(r.sale.total)}</p><p>Terima kasih atas pembelian Anda.</p>`,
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
        <p className="form-helper-note">Periksa barang, jumlah, dan pembayaran. Setelah disimpan, stok dan saldo kas langsung diperbarui.</p>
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
            <table className="product-table mobile-cards">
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
                    <td data-label="Barang">
                      {it.product_name} <small>{it.sku}</small>
                    </td>
                    <td data-label="Qty">{it.quantity}</td>
                    <td data-label="Harga">{money(it.unit_price)}</td>
                    <td data-label="Subtotal">{money(it.subtotal)}</td>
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
