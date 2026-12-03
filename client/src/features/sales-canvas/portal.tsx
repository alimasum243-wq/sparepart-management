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
import { StockTab } from "./portal/stock.js";
import { SalesTab } from "./portal/sales.js";
import { PaymentsTab } from "./portal/payments.js";
import { ReturnsTab } from "./portal/returns.js";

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
  const portalContext = { token, user, activeTab, stock, deliveryHistory, salesHistory, paymentHistory, returnHistory, receivableNotes, allocationDetail, allocations, returnDate, returnNotes, returnItems, summary, lastNote, error, receivableError, message, loading, busy, saleDate, saleArea, saleItems, saleNotes, paymentDate, paymentAmount, paymentMethod, proof, paymentNotes, deliveryNotes, salesNotes, quantityByUnit, quantityLabel, totalValue, pending, openForPayment, custodyReconciliation, reportTotal, setStock, setDeliveryHistory, setSalesHistory, setPaymentHistory, setReturnHistory, setReceivableNotes, setAllocationDetail, setAllocations, setReturnDate, setReturnNotes, setReturnItems, setSummary, setLastNote, setError, setReceivableError, setMessage, setLoading, setBusy, setSaleDate, setSaleArea, setSaleItems, setSaleNotes, setPaymentDate, setPaymentAmount, setPaymentMethod, setProof, setPaymentNotes, load, printDeliveryNote, printSalesHistoryNote, submitReport, printSalesNote, submitPayment, showAllocations, submitReturn };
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
      <StockTab {...portalContext} />
      <SalesTab {...portalContext} />
      <PaymentsTab {...portalContext} />
      <ReturnsTab {...portalContext} />
      
      
      
      
      
      
      
      
      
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
      
    </div>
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
