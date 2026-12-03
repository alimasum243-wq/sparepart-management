import { Package, RefreshCw } from "lucide-react";
import SearchableProductSelect from "../../../components/SearchableProductSelect.js";
import { today, money } from "../../../services/formatters.js";
type Props = Record<string, any> & {
  stock: any[];
  deliveryHistory: any[];
  salesHistory: any[];
  paymentHistory: any[];
  returnHistory: any[];
  receivableNotes: any[];
  allocations: any[];
  returnItems: any[];
  saleItems: any[];
  deliveryNotes: any[];
  salesNotes: any[];
  custodyReconciliation: any[];
};
export function PaymentsTab(props: Props) {
  const { token, user, activeTab, stock, deliveryHistory, salesHistory, paymentHistory, returnHistory, receivableNotes, allocationDetail, allocations, returnDate, returnNotes, returnItems, summary, lastNote, error, receivableError, message, loading, busy, saleDate, saleArea, saleItems, saleNotes, paymentDate, paymentAmount, paymentMethod, proof, paymentNotes, deliveryNotes, salesNotes, quantityByUnit, quantityLabel, totalValue, pending, openForPayment, custodyReconciliation, reportTotal, setStock, setDeliveryHistory, setSalesHistory, setPaymentHistory, setReturnHistory, setReceivableNotes, setAllocationDetail, setAllocations, setReturnDate, setReturnNotes, setReturnItems, setSummary, setLastNote, setError, setReceivableError, setMessage, setLoading, setBusy, setSaleDate, setSaleArea, setSaleItems, setSaleNotes, setPaymentDate, setPaymentAmount, setPaymentMethod, setProof, setPaymentNotes, load, printDeliveryNote, printSalesHistoryNote, submitReport, printSalesNote, submitPayment, showAllocations, submitReturn } = props;
  return <>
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
  </>;
}
