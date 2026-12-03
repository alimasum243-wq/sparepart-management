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
export function SalesTab(props: Props) {
  const { token, user, activeTab, stock, deliveryHistory, salesHistory, paymentHistory, returnHistory, receivableNotes, allocationDetail, allocations, returnDate, returnNotes, returnItems, summary, lastNote, error, receivableError, message, loading, busy, saleDate, saleArea, saleItems, saleNotes, paymentDate, paymentAmount, paymentMethod, proof, paymentNotes, deliveryNotes, salesNotes, quantityByUnit, quantityLabel, totalValue, pending, openForPayment, custodyReconciliation, reportTotal, setStock, setDeliveryHistory, setSalesHistory, setPaymentHistory, setReturnHistory, setReceivableNotes, setAllocationDetail, setAllocations, setReturnDate, setReturnNotes, setReturnItems, setSummary, setLastNote, setError, setReceivableError, setMessage, setLoading, setBusy, setSaleDate, setSaleArea, setSaleItems, setSaleNotes, setPaymentDate, setPaymentAmount, setPaymentMethod, setProof, setPaymentNotes, load, printDeliveryNote, printSalesHistoryNote, submitReport, printSalesNote, submitPayment, showAllocations, submitReturn } = props;
  return <>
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
          {saleItems.map((it: any, i: number) => (
            <div className="item-fields" key={i}>
              <label className="field">
                Barang *
                <SearchableProductSelect
                  products={stock}
                  value={it.product_id}
                  onChange={(value) =>
                    setSaleItems((a: any) =>
                      a.map((x: any, j: number) => (j === i ? { ...x, product_id: value } : x)),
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
                    setSaleItems((a: any) =>
                      a.map((x: any, j: number) => (j === i ? { ...x, quantity: e.target.value } : x)),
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
                        stock.find((p: any) => String(p.product_id) === it.product_id)
                          ?.distributor_price || 0,
                      ),
                  )}
                </strong>
              </div>
              <button
                type="button"
                className="remove-button"
                onClick={() =>
                  setSaleItems((a: any) => (a.length === 1 ? a : a.filter((_: any, j: number) => j !== i)))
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
              onClick={() => setSaleItems((a: any) => [...a, { product_id: "", quantity: "1" }])}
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
  </>;
}
