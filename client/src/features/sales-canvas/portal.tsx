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
} from "lucide-react";
import { API, request } from "../../services/api.js";
import SearchableProductSelect from "../../components/SearchableProductSelect.js";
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

export function DistributorPortal({
  token,
  user,
  onLogout,
}: {
  token: string;
  user: User;
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"stock" | "sales" | "payments" | "returns">("stock");
  const [stock, setStock] = useState<any[]>([]);
  const [deliveryHistory, setDeliveryHistory] = useState<any[]>([]);
  const [salesHistory, setSalesHistory] = useState<any[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [returnHistory, setReturnHistory] = useState<any[]>([]);
  const [receivableNotes, setReceivableNotes] = useState<any[]>([]);
  const [allocationDetail, setAllocationDetail] = useState<any | null>(null);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [returnDate, setReturnDate] = useState(today());
  const [returnNotes, setReturnNotes] = useState("");
  const [returnItems, setReturnItems] = useState([
    { product_id: "", quantity: "1", item_condition: "GOOD" },
  ]);
  const [summary, setSummary] = useState<any>({});
  const [lastNote, setLastNote] = useState<any | null>(null);
  const [error, setError] = useState("");
  const [receivableError, setReceivableError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saleDate, setSaleDate] = useState(today());
  const [saleArea, setSaleArea] = useState("");
  const [saleItems, setSaleItems] = useState([{ product_id: "", quantity: "1" }]);
  const [saleNotes, setSaleNotes] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("TRANSFER");
  const [proof, setProof] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  async function load() {
    setLoading(true);
    setError("");
    try {
      const [s, r, d, h, p, t] = await Promise.all([
        request("/api/distributor/stock", token),
        request("/api/distributor/summary", token),
        request("/api/distributor/delivery-history", token),
        request("/api/distributor/sales-history", token),
        request("/api/distributor/payment-history", token),
        request("/api/distributor/return-history", token),
      ]);
      setStock(s.items || []);
      setSummary(r);
      setDeliveryHistory(d.items || []);
      setSalesHistory(h.items || []);
      setPaymentHistory(p.items || []);
      setReturnHistory(t.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data portal");
    } finally {
      setLoading(false);
    }
    try {
      const notes = await request("/api/distributor/receivable-notes", token);
      setReceivableNotes(notes.notes || []);
      setReceivableError("");
    } catch (e) {
      setReceivableNotes([]);
      setReceivableError(
        e instanceof Error ? e.message : "Rincian piutang sementara tidak tersedia.",
      );
    }
  }
  useEffect(() => {
    load();
  }, []);
  const deliveryNotes = Object.values(
    deliveryHistory.reduce((acc: any, x: any) => {
      if (!acc[x.id])
        acc[x.id] = {
          id: x.id,
          delivery_code: x.delivery_code,
          delivery_date: x.delivery_date,
          notes: x.notes,
          print_count: Number(x.print_count || 0),
          last_printed_at: x.last_printed_at,
          items: [],
          total: 0,
        };
      acc[x.id].items.push(x);
      acc[x.id].total += Number(x.line_total || 0);
      return acc;
    }, {}),
  ).sort((a: any, b: any) => String(b.delivery_date).localeCompare(String(a.delivery_date)));
  async function printDeliveryNote(note: any) {
    setError("");
    try {
      const log = await request(
        "/api/distributor/deliveries/" + note.id + "/print-request",
        token,
        { method: "POST" },
      );
      const rows = note.items
        .map(
          (x: any) =>
            "<tr><td>" +
            escapeHtml(x.product_name) +
            "</td><td>" +
            Number(x.quantity).toLocaleString("id-ID") +
            "</td><td>" +
            money(Number(x.unit_price)) +
            "</td><td>" +
            money(Number(x.line_total)) +
            "</td></tr>",
        )
        .join("");
      const html =
        '<div class="print-brand" style="text-align:center;margin:0 0 16px"><img src="/brand/sparepart-enzonic.png" alt="Sparepart Enzonic" style="display:block;width:240px;max-width:70%;height:auto;margin:0 auto"/></div><h1>Nota Titipan Barang (Konsinyasi)</h1><p class="meta">NOT A SALE — STOCK CUSTODY TRANSFER</p><div class="meta">Nomor: ' +
        escapeHtml(note.delivery_code) +
        "<br/>Tanggal: " +
        escapeHtml(String(note.delivery_date).slice(0, 10)) +
        "<br/>Distributor: " +
        escapeHtml(user.full_name || user.username) +
        "<br/>Cetak ke-" +
        log.print_count +
        " · " +
        escapeHtml(String(log.printed_at || "")) +
        "</div><table><thead><tr><th>Barang</th><th>Qty</th><th>Harga distributor</th><th>Nilai</th></tr></thead><tbody>" +
        rows +
        '</tbody></table><p class="total">Total nilai titipan: ' +
        money(note.total) +
        '</p><p class="note">Barang merupakan titipan dan bukan penjualan. Piutang timbul setelah penjualan dilaporkan dan disetujui pemilik.</p>' +
        (note.notes ? "<p>Catatan: " + escapeHtml(note.notes) + "</p>" : "") +
        '<p style="margin-top:40px">Distributor: ____________________ &nbsp;&nbsp; Pemilik: ____________________</p>';
      printHtml("Nota Titipan " + note.delivery_code, html);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencetak nota titipan");
    }
  }
  const salesNotes = Object.values(
    salesHistory.reduce((acc: any, x: any) => {
      if (!acc[x.id])
        acc[x.id] = {
          id: x.id,
          report_code: x.report_code,
          report_date: x.report_date,
          status: x.status,
          notes: x.notes,
          rejection_reason: x.rejection_reason,
          print_request_count: Number(x.print_request_count || 0),
          print_requested_at: x.print_requested_at,
          items: [],
          total: 0,
          area: x.sales_area_label,
        };
      if (x.product_name) {
        acc[x.id].items.push(x);
        acc[x.id].total += Number(x.line_total || 0);
      }
      return acc;
    }, {}),
  ).sort((a: any, b: any) => String(b.report_date).localeCompare(String(a.report_date)));
  async function printSalesHistoryNote(note: any) {
    setError("");
    if (note.status === "REJECTED") {
      setError("Laporan ditolak; cetak nota pengajuan ditolak tidak tersedia.");
      return;
    }
    try {
      const log = await request(
        "/api/distributor/sales-reports/" + note.id + "/print-request",
        token,
        { method: "POST" },
      );
      const rows = note.items
        .map(
          (x: any) =>
            "<tr><td>" +
            escapeHtml(x.product_name) +
            "</td><td>" +
            Number(x.quantity).toLocaleString("id-ID") +
            "</td><td>" +
            money(Number(x.unit_price)) +
            "</td><td>" +
            money(Number(x.line_total)) +
            "</td></tr>",
        )
        .join("");
      const html =
        '<h1>Nota Laporan Penjualan Distributor</h1><div class="meta">Nomor: ' +
        escapeHtml(note.report_code) +
        "<br/>Tanggal laporan: " +
        escapeHtml(String(note.report_date).slice(0, 10)) +
        "<br/>Distributor: " +
        escapeHtml(user.full_name || user.username) +
        "<br/>Status verifikasi: " +
        escapeHtml(note.status) +
        "<br/>Cetak ke-" +
        log.print_request_count +
        " · " +
        escapeHtml(String(log.print_requested_at || "")) +
        "</div><table><thead><tr><th>Barang</th><th>Qty</th><th>Harga distributor</th><th>Subtotal</th></tr></thead><tbody>" +
        rows +
        '</tbody></table><p class="total">Total laporan: ' +
        money(note.total) +
        '</p><p class="note">Laporan penjualan yang dikirim menunggu verifikasi pemilik. Hanya laporan disetujui yang menjadi penjualan/piutang final.</p>' +
        (note.notes ? "<p>Catatan: " + escapeHtml(note.notes) + "</p>" : "") +
        '<p style="margin-top:40px">Distributor: ____________________ &nbsp;&nbsp; Pemilik: ____________________</p>';
      printHtml("Nota Laporan Penjualan " + note.report_code, html);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencetak nota laporan penjualan");
    }
  }
  const quantityByUnit = stock.reduce(
    (a, s) => {
      const u = String(s.unit || "pcs");
      a[u] = (a[u] || 0) + Number(s.stock_qty || 0);
      return a;
    },
    {} as Record<string, number>,
  );
  const quantityLabel =
    Object.entries(quantityByUnit)
      .map(([u, n]) => `${Number(n).toLocaleString("id-ID")} ${u}`)
      .join(", ") || "0";
  const totalValue = stock.reduce((n, s) => n + Number(s.stock_value || 0), 0);
  const pending = Number(summary.pending_payment || 0),
    openForPayment = Math.max(0, Number(summary.receivable || 0) - pending);
  const custodyReconciliation = Object.values(
    [...deliveryHistory, ...salesHistory, ...returnHistory, ...stock].reduce((acc: any, x: any) => {
      const pid = Number(x.product_id);
      if (!pid) return acc;
      if (!acc[pid])
        acc[pid] = {
          product_id: pid,
          product_name: x.product_name || x.product_name_snapshot || "Barang",
          unit: x.unit || "pcs",
          delivered: 0,
          sold_approved: 0,
          sold_pending: 0,
          returned_approved: 0,
          return_pending: 0,
          ledger: 0,
        };
      const row = acc[pid];
      if (x.delivery_code) row.delivered += Number(x.quantity || 0);
      if (x.report_code) {
        if (x.status === "APPROVED") row.sold_approved += Number(x.quantity || 0);
        else if (x.status === "SUBMITTED") row.sold_pending += Number(x.quantity || 0);
      }
      if (x.request_code) {
        if (x.status === "APPROVED") row.returned_approved += Number(x.quantity || 0);
        else if (x.status === "PENDING") row.return_pending += Number(x.quantity || 0);
      }
      if (x.stock_qty != null) {
        row.ledger = Number(x.stock_qty || 0);
        row.product_name = x.product_name || row.product_name;
        row.unit = x.unit || row.unit;
      }
      return acc;
    }, {}),
  ).map((r: any) => ({
    ...r,
    expected: r.delivered - r.sold_approved - r.returned_approved,
    variance: r.ledger - (r.delivered - r.sold_approved - r.returned_approved),
  }));
  const reportTotal = saleItems.reduce((sum, it) => {
    const p = stock.find((x) => String(x.product_id) === it.product_id);
    return sum + (Number(it.quantity) || 0) * Number(p?.distributor_price || 0);
  }, 0);
  async function submitReport(e: FormEvent) {
    e.preventDefault();
    const selected = saleItems.filter((x) => x.product_id && Number(x.quantity) > 0);
    if (!selected.length || selected.length !== saleItems.length) return;
    const seen = new Set(selected.map((x) => x.product_id));
    if (seen.size !== selected.length) {
      setError("Produk yang sama tidak boleh dimasukkan dua kali.");
      return;
    }
    for (const it of selected) {
      const p = stock.find((x) => String(x.product_id) === it.product_id);
      if (!p || Number(it.quantity) > Number(p.stock_qty)) {
        setError(`Jumlah ${p?.product_name || "barang"} melebihi stok tersedia.`);
        return;
      }
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/distributor/sales-reports", token, {
        method: "POST",
        body: JSON.stringify({
          report_date: saleDate,
          sales_area_label: saleArea.trim() || null,
          notes: saleNotes,
          items: selected.map((x) => ({
            product_id: Number(x.product_id),
            quantity_sold: Number(x.quantity),
          })),
        }),
      });
      setMessage(
        `Laporan ${d.report?.report_code || "penjualan"} terkirim dan menunggu verifikasi pemilik.`,
      );
      setLastNote(d.report || null);
      setSaleItems([{ product_id: "", quantity: "1" }]);
      setSaleArea("");
      setSaleNotes("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengirim laporan penjualan");
    } finally {
      setBusy(false);
    }
  }
  async function printSalesNote() {
    if (!lastNote) return;
    setError("");
    try {
      const d = await request(
        `/api/distributor/sales-reports/${lastNote.id}/print-request`,
        token,
        { method: "POST" },
      );
      setLastNote({
        ...lastNote,
        print_requested_at: d.print_requested_at,
        print_request_count: d.print_request_count,
      });
      window.print();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencatat permintaan cetak nota");
    }
  }
  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    const amount = Number(paymentAmount);
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1000000000000 ||
      Math.round(amount * 100) !== amount * 100
    ) {
      setError("Nominal harus positif, maksimal 1 triliun, dan dua desimal.");
      return;
    }
    if (amount > openForPayment + 0.009) {
      setError(
        "Nominal setoran melebihi sisa piutang yang belum dibayar. Setoran sebagian diperbolehkan.",
      );
      return;
    }
    if (openForPayment <= 0) {
      setError("Tidak ada piutang terbuka yang dapat disetori saat ini.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/distributor/payments", token, {
        method: "POST",
        body: JSON.stringify({
          payment_date: paymentDate,
          amount,
          payment_method: paymentMethod,
          proof_reference: proof,
          notes: paymentNotes,
        }),
      });
      setMessage(d.message || "Pembayaran dikirim untuk verifikasi.");
      setPaymentAmount("");
      setProof("");
      setPaymentNotes("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengirim pembayaran");
    } finally {
      setBusy(false);
    }
  }
  async function showAllocations(note: any) {
    setError("");
    try {
      const d = await request(
        "/api/distributor/receivable-notes/" + note.id + "/allocations",
        token,
      );
      setAllocationDetail(d.report);
      setAllocations(d.allocations || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat alokasi pembayaran");
    }
  }
  async function submitReturn(e: FormEvent) {
    e.preventDefault();
    const selected = returnItems.filter((x) => x.product_id && Number(x.quantity) > 0);
    if (!selected.length || selected.length !== returnItems.length) {
      setError("Lengkapi seluruh barang retur.");
      return;
    }
    if (selected.some((x) => !["GOOD", "DAMAGED"].includes(x.item_condition))) {
      setError("Kondisi barang tidak valid.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/distributor/consignment-returns", token, {
        method: "POST",
        body: JSON.stringify({
          request_date: returnDate,
          notes: returnNotes,
          items: selected.map((x) => ({
            product_id: Number(x.product_id),
            quantity: Number(x.quantity),
            item_condition: x.item_condition,
          })),
        }),
      });
      setMessage(d.message || "Permohonan retur dikirim untuk persetujuan.");
      setReturnItems([{ product_id: "", quantity: "1", item_condition: "GOOD" }]);
      setReturnNotes("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengajukan retur");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="distributor-screen">
      <header className="topbar">
        <div className="portal-brand">
          <img
            className="portal-brand-logo"
            src="/brand/sparepart-enzonic.png"
            alt="Sparepart Enzonic"
          />
          <div>
            <span className="eyebrow">PORTAL STOK SALES</span>
            <h1>{user.full_name || user.username}</h1>
          </div>
        </div>
        <button className="secondary-button" onClick={onLogout}>
          <LogOut size={15} /> Keluar
        </button>
      </header>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && <div className="form-alert success-alert">{message}</div>}
      {lastNote && (
        <section className="panel sales-note-print">
          <div className="sales-note-head">
            <img
              className="sales-print-logo"
              src="/brand/sparepart-enzonic.png"
              alt="Sparepart Enzonic"
            />
            <h2>Nota Penjualan Sales</h2>
            <p>Sparepart Enzonic</p>
          </div>
          <div className="sales-note-meta">
            <p>
              <strong>Nomor:</strong> {lastNote.report_code}
            </p>
            <p>
              <strong>Tanggal:</strong> {String(lastNote.report_date || saleDate).slice(0, 10)}
            </p>
            <p>
              <strong>Sales:</strong> {user.full_name || user.username}
            </p>
            <p>
              <strong>Area:</strong> {lastNote.sales_area_label || "—"}
            </p>
          </div>
          <table className="product-table">
            <thead>
              <tr>
                <th>Barang</th>
                <th>Qty</th>
                <th>Harga</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {(lastNote.items || []).map((x: any, i: number) => (
                <tr key={i}>
                  <td>{x.product_name}</td>
                  <td>{Number(x.quantity).toLocaleString("id-ID")}</td>
                  <td>{money(Number(x.unit_price))}</td>
                  <td>{money(Number(x.line_total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="sales-note-total">
            <strong>Total</strong>
            <strong>{money(Number(lastNote.total || 0))}</strong>
          </div>
          <small>Nota ini berasal dari laporan penjualan yang menunggu verifikasi pemilik.</small>
          {lastNote.print_requested_at && (
            <small>
              Permintaan cetak terakhir tercatat: {String(lastNote.print_requested_at).slice(0, 19)}
            </small>
          )}
          <div className="sales-note-print-actions">
            <button className="primary-button" type="button" onClick={printSalesNote}>
              Cetak nota & catat waktu
            </button>
          </div>
        </section>
      )}
      <section className="welcome portal-welcome">
        <div>
          <span className="eyebrow light">INFORMASI PERSEDIAAN</span>
          <h2 style={{ color: "#ffffff" }}>Stok Tanggung Jawab Anda</h2>
          <p>
            Laporkan penjualan dan kirim pembayaran setoran. Semua laporan menunggu verifikasi
            pemilik.
          </p>
        </div>
        <div className="welcome-icon">
          <Package size={30} />
        </div>
      </section>
      <div className="portal-stats">
        <article>
          <small>Jumlah jenis barang</small>
          <strong>{stock.length}</strong>
        </article>
        <article>
          <small>Jumlah stok</small>
          <strong>{quantityLabel}</strong>
        </article>
        <article>
          <small>Nilai stok tersedia</small>
          <strong>{money(totalValue)}</strong>
        </article>
        <article>
          <small>Sisa piutang</small>
          <strong>{money(Number(summary.receivable || 0))}</strong>
        </article>
      </div>
      <div className="portal-activity-summary">
        <span>
          Setoran menunggu: <strong>{money(pending)}</strong>
        </span>
        <span>
          Laporan pending: <strong>{Number(summary.pending_sales_count || 0)}</strong>
        </span>
        <span>
          Retur pending: <strong>{Number(summary.pending_return_count || 0)}</strong>
        </span>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "stock"}>
        <nav className="portal-tabs" role="tablist" aria-label="Menu portal sales">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "stock"}
            className={activeTab === "stock" ? "active" : ""}
            onClick={() => setActiveTab("stock")}
          >
            Stok & Histori
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sales"}
            className={activeTab === "sales" ? "active" : ""}
            onClick={() => setActiveTab("sales")}
          >
            Laporan Penjualan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "payments"}
            className={activeTab === "payments" ? "active" : ""}
            onClick={() => setActiveTab("payments")}
          >
            Setoran
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "returns"}
            className={activeTab === "returns" ? "active" : ""}
            onClick={() => setActiveTab("returns")}
          >
            Retur & Klaim
          </button>
        </nav>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Rincian stok saya</h2>
              <p>Nilai stok memakai harga distributor.</p>
            </div>
            <button className="secondary-button" onClick={load} disabled={loading}>
              <RefreshCw size={15} /> Muat ulang
            </button>
          </div>
          {loading ? (
            <p className="muted">Memuat stok...</p>
          ) : stock.length === 0 ? (
            <div className="empty-state">
              <Package size={28} />
              <h3>Belum ada stok tersedia</h3>
              <p>Hubungi admin jika barang titipan belum muncul.</p>
            </div>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table stock-mobile-table">
                <thead>
                  <tr>
                    <th>Nama barang</th>
                    <th>SKU</th>
                    <th>Jumlah tersedia</th>
                    <th>Harga distributor</th>
                    <th>Nilai stok</th>
                  </tr>
                </thead>
                <tbody>
                  {stock.map((s) => (
                    <tr key={s.product_id}>
                      <td>
                        <strong>{s.product_name}</strong>
                      </td>
                      <td>{s.sku}</td>
                      <td>
                        <strong>
                          {Number(s.stock_qty)} {s.unit || "pcs"}
                        </strong>
                      </td>
                      <td>{money(Number(s.distributor_price || 0))}</td>
                      <td>
                        <strong>{money(Number(s.stock_value || 0))}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "sales"}>
        <form className="panel purchase-panel" onSubmit={submitReport}>
          <div className="form-section-title">
            <span>01</span>
            <div>
              <h3>Laporan penjualan</h3>
              <p>Penjualan mengurangi stok titipan setelah pemilik menyetujui laporan.</p>
            </div>
          </div>
          <div className="form-grid">
            <label className="field">
              Tanggal penjualan *
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Area penjualan (label zona, opsional)
              <input
                value={saleArea}
                maxLength={120}
                onChange={(e) => setSaleArea(e.target.value)}
                placeholder="Contoh: sekitar Pasar / wilayah utara"
              />
              <small>
                Label area dicatat transparan untuk analisis wilayah. Tidak memakai GPS rahasia.
              </small>
            </label>
          </div>
          {saleItems.map((it, i) => (
            <div className="item-fields" key={i}>
              <label className="field">
                Barang *
                <SearchableProductSelect
                  products={stock}
                  value={it.product_id}
                  onChange={(value) =>
                    setSaleItems((a) =>
                      a.map((x, j) => (j === i ? { ...x, product_id: value } : x)),
                    )
                  }
                  required
                  emptyLabel="Stok produk tidak ditemukan"
                />
              </label>
              <label className="field">
                Jumlah terjual *
                <input
                  type="number"
                  min="0.001"
                  max="1000000"
                  step="0.001"
                  value={it.quantity}
                  onChange={(e) =>
                    setSaleItems((a) =>
                      a.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)),
                    )
                  }
                  required
                />
              </label>
              <div className="field">
                <span>Subtotal estimasi</span>
                <strong>
                  {money(
                    (Number(it.quantity) || 0) *
                      Number(
                        stock.find((p) => String(p.product_id) === it.product_id)
                          ?.distributor_price || 0,
                      ),
                  )}
                </strong>
              </div>
              <button
                type="button"
                className="remove-button"
                onClick={() =>
                  setSaleItems((a) => (a.length === 1 ? a : a.filter((_, j) => j !== i)))
                }
              >
                Hapus
              </button>
            </div>
          ))}
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setSaleItems((a) => [...a, { product_id: "", quantity: "1" }])}
            >
              Tambah barang
            </button>
            <strong>Total estimasi: {money(reportTotal)}</strong>
          </div>
          <label className="field full-field">
            Catatan
            <input
              value={saleNotes}
              maxLength={1000}
              onChange={(e) => setSaleNotes(e.target.value)}
            />
          </label>
          <button className="primary-button" disabled={busy || loading || !stock.length}>
            {busy ? "Mengirim..." : "Kirim laporan penjualan"}
          </button>
        </form>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "payments"}>
        <form className="panel purchase-panel" onSubmit={submitPayment}>
          <div className="form-section-title">
            <span>02</span>
            <div>
              <h3>Setoran pembayaran</h3>
              <p>Verifikasi pemilik diperlukan sebelum saldo piutang berkurang.</p>
            </div>
          </div>
          <div className="form-grid">
            <label className="field">
              Tanggal pembayaran *
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Nominal setoran *
              <input
                type="number"
                min="0.01"
                max={openForPayment}
                step="0.01"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Metode *
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="TRANSFER">Transfer</option>
                <option value="CASH">Tunai</option>
                <option value="BANK">Bank</option>
              </select>
            </label>
            <label className="field">
              Referensi bukti
              <input
                value={proof}
                maxLength={500}
                onChange={(e) => setProof(e.target.value)}
                placeholder="Nomor transaksi / tautan"
              />
            </label>
            <label className="field full-field">
              Catatan
              <input
                value={paymentNotes}
                maxLength={1000}
                onChange={(e) => setPaymentNotes(e.target.value)}
              />
            </label>
          </div>
          <div className="notice">
            Batas setoran saat ini: <strong>{money(openForPayment)}</strong>. Pembayaran sebagian
            diperbolehkan; sisanya tetap menjadi piutang. Nominal di atas batas ini akan ditolak.
          </div>
          <button className="primary-button" disabled={busy || openForPayment <= 0}>
            {busy ? "Mengirim..." : "Kirim pembayaran untuk verifikasi"}
          </button>
        </form>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "stock"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Rekonsiliasi stok titipan</h2>
              <p>
                Rumus stok harapan: titipan − penjualan disetujui − retur titipan disetujui. Laporan
                dan permohonan pending belum mengubah stok.
              </p>
            </div>
          </div>
          {custodyReconciliation.length === 0 ? (
            <p className="muted">Belum ada data titipan.</p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Barang</th>
                    <th>Titipan</th>
                    <th>Terjual disetujui</th>
                    <th>Penjualan pending</th>
                    <th>Retur titipan disetujui</th>
                    <th>Retur pending</th>
                    <th>Stok harapan</th>
                    <th>Stok ledger</th>
                    <th>Selisih</th>
                  </tr>
                </thead>
                <tbody>
                  {custodyReconciliation.map((x: any) => (
                    <tr key={x.product_id}>
                      <td>
                        {x.product_name} ({x.unit})
                      </td>
                      <td>{Number(x.delivered).toLocaleString("id-ID")}</td>
                      <td>{Number(x.sold_approved).toLocaleString("id-ID")}</td>
                      <td>{Number(x.sold_pending).toLocaleString("id-ID")}</td>
                      <td>{Number(x.returned_approved).toLocaleString("id-ID")}</td>
                      <td>{Number(x.return_pending).toLocaleString("id-ID")}</td>
                      <td>{Number(x.expected).toLocaleString("id-ID")}</td>
                      <td>{Number(x.ledger).toLocaleString("id-ID")}</td>
                      <td>
                        <strong>{Number(x.variance).toLocaleString("id-ID")}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="notice">
            Selisih adalah sinyal rekonsiliasi, bukan otomatis utang distributor. Penjualan pending,
            retur pending, penjualan retur pelanggan, dan adjustment perlu pemeriksaan terpisah
            sebelum tindakan.
          </div>
        </section>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "stock"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Histori nota titipan</h2>
              <p>Nota dikelompokkan; titipan bukan penjualan. Cetak ulang tercatat.</p>
            </div>
          </div>
          {deliveryNotes.length === 0 ? (
            <p className="muted">Belum ada nota titipan.</p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nomor nota</th>
                    <th>Item</th>
                    <th>Total qty</th>
                    <th>Nilai nota</th>
                    <th>Jumlah cetak</th>
                    <th>Terakhir dicetak</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryNotes.map((n: any) => (
                    <tr key={n.id}>
                      <td>{String(n.delivery_date || "").slice(0, 10)}</td>
                      <td>{n.delivery_code}</td>
                      <td>{n.items.length}</td>
                      <td>
                        {n.items
                          .reduce((q: number, x: any) => q + Number(x.quantity || 0), 0)
                          .toLocaleString("id-ID")}
                      </td>
                      <td>{money(n.total)}</td>
                      <td>{Number(n.print_count || 0)}</td>
                      <td>{n.last_printed_at ? String(n.last_printed_at).slice(0, 19) : "—"}</td>
                      <td>
                        <button className="secondary-button" onClick={() => printDeliveryNote(n)}>
                          {Number(n.print_count || 0) > 0 ? "Cetak ulang" : "Cetak nota"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Rincian item nota</h3>
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Nomor nota</th>
                  <th>Barang</th>
                  <th>Qty</th>
                  <th>Harga distributor</th>
                  <th>Nilai</th>
                </tr>
              </thead>
              <tbody>
                {deliveryHistory.map((x: any, i: number) => (
                  <tr key={x.id + "-" + i}>
                    <td>{String(x.delivery_date || "").slice(0, 10)}</td>
                    <td>{x.delivery_code}</td>
                    <td>{x.product_name}</td>
                    <td>{Number(x.quantity).toLocaleString("id-ID")}</td>
                    <td>{money(x.unit_price)}</td>
                    <td>{money(x.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "sales"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Histori laporan penjualan</h2>
              <p>
                Nota per laporan, status verifikasi, rejection reason, cetak ulang dan audit count.
              </p>
            </div>
          </div>
          {salesNotes.length === 0 ? (
            <p className="muted">Belum ada laporan penjualan.</p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nomor laporan</th>
                    <th>Status</th>
                    <th>Item</th>
                    <th>Total</th>
                    <th>Jumlah cetak</th>
                    <th>Terakhir dicetak</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {salesNotes.map((n: any) => (
                    <tr key={n.id}>
                      <td>{String(n.report_date || "").slice(0, 10)}</td>
                      <td>{n.report_code}</td>
                      <td>{n.status}</td>
                      <td>{n.items.length}</td>
                      <td>{money(n.total)}</td>
                      <td>{n.print_request_count}</td>
                      <td>
                        {n.print_requested_at ? String(n.print_requested_at).slice(0, 19) : "—"}
                      </td>
                      <td>
                        <button
                          className="secondary-button"
                          disabled={n.status === "REJECTED"}
                          onClick={() => printSalesHistoryNote(n)}
                        >
                          {n.print_request_count > 0 ? "Cetak ulang" : "Cetak nota"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Rincian item laporan</h3>
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Nomor laporan</th>
                  <th>Status</th>
                  <th>Barang</th>
                  <th>Qty</th>
                  <th>Harga</th>
                  <th>Total</th>
                  <th>Catatan penolakan</th>
                </tr>
              </thead>
              <tbody>
                {salesHistory.map((x: any, i: number) => (
                  <tr key={x.id + "-" + i}>
                    <td>{String(x.report_date || "").slice(0, 10)}</td>
                    <td>{x.report_code}</td>
                    <td>{x.status}</td>
                    <td>{x.product_name || "—"}</td>
                    <td>{x.quantity == null ? "—" : Number(x.quantity).toLocaleString("id-ID")}</td>
                    <td>{x.unit_price == null ? "—" : money(x.unit_price)}</td>
                    <td>{x.line_total == null ? "—" : money(x.line_total)}</td>
                    <td>{x.rejection_reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "payments"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Histori setoran</h2>
              <p>Nominal, status verifikasi, dan alokasi piutang.</p>
            </div>
          </div>
          {paymentHistory.length === 0 ? (
            <p className="muted">Belum ada setoran.</p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nomor</th>
                    <th>Nominal</th>
                    <th>Metode</th>
                    <th>Status</th>
                    <th>Teralokasi</th>
                    <th>Catatan penolakan</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentHistory.map((x: any) => (
                    <tr key={x.id}>
                      <td>{String(x.payment_date || "").slice(0, 10)}</td>
                      <td>{x.submission_code}</td>
                      <td>{money(x.amount)}</td>
                      <td>{x.payment_method}</td>
                      <td>{x.status}</td>
                      <td>{money(x.allocated_total)}</td>
                      <td>{x.rejection_reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "payments"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Rincian piutang per nota penjualan</h2>
              <p>Status pembayaran berdasarkan alokasi setoran yang telah diverifikasi.</p>
            </div>
          </div>
          {receivableError ? (
            <div className="form-alert error-alert">
              Rincian piutang belum dapat dimuat. {receivableError}
            </div>
          ) : receivableNotes.length === 0 ? (
            <p className="muted">
              Belum ada nota penjualan yang disetujui. Piutang per nota akan muncul setelah laporan
              penjualan disetujui pemilik.
            </p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nota laporan</th>
                    <th>Invoice</th>
                    <th>Jatuh tempo</th>
                    <th>Penjualan</th>
                    <th>Retur jual</th>
                    <th>Teralokasi</th>
                    <th>Sisa</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {receivableNotes.map((n: any) => (
                    <tr key={n.id}>
                      <td>{String(n.report_date || "").slice(0, 10)}</td>
                      <td>{n.report_code}</td>
                      <td>{n.invoice_code || "—"}</td>
                      <td>{n.due_date ? String(n.due_date).slice(0, 10) : "—"}</td>
                      <td>{money(n.sales_total)}</td>
                      <td>{money(n.return_total)}</td>
                      <td>{money(n.paid_total)}</td>
                      <td>{money(n.outstanding)}</td>
                      <td>
                        {n.payment_status === "PAID"
                          ? "Lunas"
                          : n.due_date && String(n.due_date).slice(0, 10) < today()
                            ? n.payment_status === "PARTIAL"
                              ? "Terlambat · Sebagian"
                              : "Terlambat · Belum lunas"
                            : n.payment_status === "PARTIAL"
                              ? "Sebagian"
                              : "Belum lunas"}
                      </td>
                      <td>
                        <button className="secondary-button" onClick={() => showAllocations(n)}>
                          Rincian setoran
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {allocationDetail && (
            <div className="panel">
              <div className="section-head">
                <div>
                  <h3>
                    Alokasi setoran: {allocationDetail.invoice_code || allocationDetail.report_code}
                  </h3>
                  <p>Hanya pembayaran terverifikasi yang ditampilkan.</p>
                </div>
                <button
                  className="secondary-button"
                  onClick={() => {
                    setAllocationDetail(null);
                    setAllocations([]);
                  }}
                >
                  Tutup
                </button>
              </div>
              {allocations.length === 0 ? (
                <p>Belum ada alokasi terverifikasi.</p>
              ) : (
                <div className="product-table-wrap">
                  <table className="product-table">
                    <thead>
                      <tr>
                        <th>Tanggal</th>
                        <th>Kode setoran</th>
                        <th>Nominal setoran</th>
                        <th>Metode</th>
                        <th>Dialokasikan ke nota</th>
                        <th>Bukti</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allocations.map((a: any) => (
                        <tr key={a.id}>
                          <td>{String(a.payment_date || "").slice(0, 10)}</td>
                          <td>{a.submission_code}</td>
                          <td>{money(a.amount)}</td>
                          <td>{a.payment_method}</td>
                          <td>{money(a.allocated_amount)}</td>
                          <td>{a.proof_reference || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "returns"}>
        <form className="panel purchase-panel" onSubmit={submitReturn}>
          <div className="form-section-title">
            <span>03</span>
            <div>
              <h3>Pengembalian barang titipan / stok belum terjual</h3>
              <p>
                Ajukan retur; stok baru berpindah setelah disetujui pemilik. Barang baik kembali ke
                gudang, barang rusak ke lokasi rusak.
              </p>
            </div>
          </div>
          <label className="field">
            Tanggal permohonan *
            <input
              type="date"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              required
            />
          </label>
          {returnItems.map((it, i) => (
            <div className="item-fields" key={i}>
              <label className="field">
                Barang *
                <select
                  value={it.product_id}
                  onChange={(e) =>
                    setReturnItems((a) =>
                      a.map((x, j) => (j === i ? { ...x, product_id: e.target.value } : x)),
                    )
                  }
                  required
                >
                  <option value="">Pilih barang</option>
                  {stock.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_name} — stok {Number(p.stock_qty)} {p.unit || "pcs"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Qty *
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  max="1000000"
                  value={it.quantity}
                  onChange={(e) =>
                    setReturnItems((a) =>
                      a.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)),
                    )
                  }
                  required
                />
              </label>
              <label className="field">
                Kondisi *
                <select
                  value={it.item_condition}
                  onChange={(e) =>
                    setReturnItems((a) =>
                      a.map((x, j) => (j === i ? { ...x, item_condition: e.target.value } : x)),
                    )
                  }
                >
                  <option value="GOOD">Baik</option>
                  <option value="DAMAGED">Rusak</option>
                </select>
              </label>
              <button
                type="button"
                className="remove-button"
                onClick={() =>
                  setReturnItems((a) => (a.length === 1 ? a : a.filter((_, j) => j !== i)))
                }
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
                setReturnItems((a) => [
                  ...a,
                  { product_id: "", quantity: "1", item_condition: "GOOD" },
                ])
              }
            >
              Tambah barang
            </button>
          </div>
          <label className="field full-field">
            Catatan / alasan
            <input
              maxLength={1000}
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
            />
          </label>
          <button className="primary-button" disabled={busy}>
            {busy ? "Mengirim..." : "Ajukan retur untuk persetujuan"}
          </button>
        </form>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "returns"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <h2>Histori permohonan retur titipan</h2>
              <p>Status dan keputusan pemilik.</p>
            </div>
          </div>
          {returnHistory.length === 0 ? (
            <p className="muted">Belum ada permohonan retur.</p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Nomor</th>
                    <th>Status</th>
                    <th>Barang</th>
                    <th>Qty</th>
                    <th>Kondisi</th>
                    <th>Alasan penolakan</th>
                  </tr>
                </thead>
                <tbody>
                  {returnHistory.map((x: any, i: number) => (
                    <tr key={x.id + "-" + i}>
                      <td>{String(x.request_date || "").slice(0, 10)}</td>
                      <td>{x.request_code}</td>
                      <td>{x.status}</td>
                      <td>{x.product_name || "—"}</td>
                      <td>
                        {x.quantity == null ? "—" : Number(x.quantity).toLocaleString("id-ID")}
                      </td>
                      <td>
                        {x.item_condition === "GOOD"
                          ? "Baik"
                          : x.item_condition === "DAMAGED"
                            ? "Rusak"
                            : "—"}
                      </td>
                      <td>{x.rejection_reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <div className="notice">
        <ShieldCheck size={18} />
        <div>
          <strong>Informasi stok</strong>
          <p>
            Perubahan stok hanya dilakukan melalui pencatatan resmi oleh admin. Jika stok fisik
            berbeda, hubungi admin.
          </p>
        </div>
      </div>
      <div className="portal-tab-panel" hidden={activeTab !== "returns"}>
        <DistributorShortageClaims token={token} stock={stock} deliveries={deliveryNotes} />
      </div>
    </div>
  );
}

export function DistributorShortageClaims({
  token,
  stock,
  deliveries,
}: {
  token: string;
  stock: any[];
  deliveries: any[];
}) {
  const [claims, setClaims] = useState<any[]>([]),
    [claimDate, setClaimDate] = useState(today()),
    [deliveryId, setDeliveryId] = useState(""),
    [notes, setNotes] = useState(""),
    [evidence, setEvidence] = useState(""),
    [items, setItems] = useState([{ product_id: "", quantity: "1", note: "" }]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function load() {
    try {
      const d = await request("/api/distributor/shortage-claims", token);
      setClaims(d.claims || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Histori klaim gagal dimuat");
    }
  }
  useEffect(() => {
    load();
  }, []);
  const delivery = deliveries.find((d: any) => String(d.id) === deliveryId);
  function availableQty(productId: string) {
    if (!deliveryId) return undefined;
    const item = delivery?.items?.find((x: any) => String(x.product_id) === productId);
    return item ? Number(item.quantity) : 0;
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        claim_date: claimDate,
        delivery_id: Number(deliveryId),
        notes,
        evidence_reference: evidence,
        items: items.map((x) => ({
          product_id: Number(x.product_id),
          quantity: Number(x.quantity),
          note: x.note,
        })),
      };
      const d = await request("/api/distributor/shortage-claims", token, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setMessage("Klaim " + d.claim.claim_code + " terkirim. Menunggu owner memeriksa.");
      setItems([{ product_id: "", quantity: "1", note: "" }]);
      setNotes("");
      setEvidence("");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pengajuan klaim gagal");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel purchase-panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">KLAIM STOK</span>
            <h2>Laporkan barang kurang / hilang</h2>
            <p>Ajukan klaim untuk diperiksa owner. Klaim belum mengubah stok atau tagihan.</p>
          </div>
        </div>
        {error && <div className="form-alert error-alert">{error}</div>}
        {message && <div className="form-alert success-alert">{message}</div>}
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field">
              Tanggal klaim *
              <input
                type="date"
                value={claimDate}
                onChange={(e) => setClaimDate(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Nota titipan *
              <select
                value={deliveryId}
                onChange={(e) => {
                  setDeliveryId(e.target.value);
                  setItems([{ product_id: "", quantity: "1", note: "" }]);
                }}
                required
              >
                <option value="">Pilih nota titipan</option>
                {deliveries.map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.delivery_code} · {String(d.delivery_date).slice(0, 10)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field full-field">
              Referensi bukti foto / dokumen (URL atau keterangan)
              <input
                maxLength={1000}
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="Link foto atau lokasi bukti"
              />
            </label>
            <label className="field full-field">
              Catatan
              <input
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Jelaskan barang yang kurang"
              />
            </label>
          </div>
          {items.map((it: any, i: number) => (
            <div className="purchase-item" key={i}>
              <div className="item-topline">
                <strong>Item klaim {i + 1}</strong>
                <button
                  type="button"
                  className="remove-button"
                  disabled={items.length === 1}
                  onClick={() => setItems((a) => a.filter((_, j) => j !== i))}
                >
                  Hapus
                </button>
              </div>
              <div className="form-grid">
                <label className="field">
                  Barang *
                  <SearchableProductSelect
                    products={(delivery?.items || []).map((product: any) => ({
                      ...product,
                      product_name: product.product_name || product.product_name_snapshot,
                    }))}
                    value={it.product_id}
                    onChange={(value) =>
                      setItems((a) => a.map((x, j) => (j === i ? { ...x, product_id: value } : x)))
                    }
                    required
                  />
                </label>
                <label className="field">
                  Jumlah kurang *
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    max={availableQty(it.product_id) || 1000000}
                    value={it.quantity}
                    onChange={(e) =>
                      setItems((a) =>
                        a.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)),
                      )
                    }
                    required
                  />
                </label>
                <label className="field full-field">
                  Catatan item
                  <input
                    maxLength={500}
                    value={it.note}
                    onChange={(e) =>
                      setItems((a) =>
                        a.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)),
                      )
                    }
                  />
                </label>
              </div>
            </div>
          ))}
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setItems((a) => [...a, { product_id: "", quantity: "1", note: "" }])}
            >
              Tambah item
            </button>
            <button className="primary-button" disabled={busy}>
              {busy ? "Mengirim..." : "Ajukan klaim"}
            </button>
          </div>
        </form>
        <h3>Histori klaim</h3>
        {claims.length === 0 ? (
          <p className="muted">Belum ada klaim.</p>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Nomor</th>
                  <th>Barang</th>
                  <th>Qty klaim</th>
                  <th>Status</th>
                  <th>Qty disetujui</th>
                  <th>Charge</th>
                  <th>Alasan</th>
                </tr>
              </thead>
              <tbody>
                {claims.map((x: any, i: number) => (
                  <tr key={x.id + "-" + i}>
                    <td>{String(x.claim_date).slice(0, 10)}</td>
                    <td>{x.claim_code}</td>
                    <td>{x.product_name_snapshot}</td>
                    <td>{Number(x.quantity_claimed)}</td>
                    <td>{x.status}</td>
                    <td>{x.quantity_approved || 0}</td>
                    <td>{money(x.charge_amount || 0)}</td>
                    <td>{x.rejection_reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </section>
  );
}

function parseBankCsv(text: string) {
  const first = text.split(/\r?\n/)[0] || "",
    delimiter = first.split(";").length > first.split(",").length ? ";" : ",";
  const records: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim())) records.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) records.push(row);
  if (records.length < 2)
    throw new Error("CSV harus memiliki header dan setidaknya satu baris transaksi.");
  const norm = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[ _-]+/g, "");
  const headers = records[0].map(norm);
  const find = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const dateIdx = find(["tanggal", "date", "transactiondate", "tanggaltransaksi"]);
  const descIdx = find([
    "keterangan",
    "description",
    "deskripsi",
    "transactiondescription",
    "memo",
  ]);
  const refIdx = find(["referensi", "reference", "externalreference", "ref", "nomorreferensi"]);
  const debitIdx = find(["debit", "keluar", "withdrawal"]);
  const creditIdx = find(["credit", "kredit", "masuk", "deposit"]);
  const balanceIdx = find(["saldo", "balance", "runningbalance"]);
  if (dateIdx < 0 || descIdx < 0 || debitIdx < 0 || creditIdx < 0)
    throw new Error(
      "Header CSV perlu: tanggal, keterangan, debit, kredit. Referensi dan saldo opsional.",
    );
  const num = (v: string) => {
    let s = v
      .trim()
      .replace(/[Rp\s]/g, "")
      .replace(/[()]/g, "");
    if (!s) return 0;
    if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.includes(",")) s = s.replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    const n = Number(s);
    if (!Number.isFinite(n)) throw new Error("Nominal CSV tidak terbaca: " + v);
    return n;
  };
  const date = (v: string) => {
    const s = v.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
    throw new Error("Tanggal CSV tidak terbaca: " + s);
  };
  return records.slice(1).map((r) => ({
    transaction_date: date(r[dateIdx] || ""),
    external_reference: refIdx < 0 ? "" : (r[refIdx] || "").trim(),
    description: (r[descIdx] || "").trim(),
    debit: num(r[debitIdx] || ""),
    credit: num(r[creditIdx] || ""),
    running_balance: balanceIdx < 0 || !(r[balanceIdx] || "").trim() ? null : num(r[balanceIdx]),
  }));
}
