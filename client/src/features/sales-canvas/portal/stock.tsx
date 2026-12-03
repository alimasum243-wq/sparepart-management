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
export function StockTab(props: Props) {
  const { token, user, activeTab, stock, deliveryHistory, salesHistory, paymentHistory, returnHistory, receivableNotes, allocationDetail, allocations, returnDate, returnNotes, returnItems, summary, lastNote, error, receivableError, message, loading, busy, saleDate, saleArea, saleItems, saleNotes, paymentDate, paymentAmount, paymentMethod, proof, paymentNotes, deliveryNotes, salesNotes, quantityByUnit, quantityLabel, totalValue, pending, openForPayment, custodyReconciliation, reportTotal, setStock, setDeliveryHistory, setSalesHistory, setPaymentHistory, setReturnHistory, setReceivableNotes, setAllocationDetail, setAllocations, setReturnDate, setReturnNotes, setReturnItems, setSummary, setLastNote, setError, setReceivableError, setMessage, setLoading, setBusy, setSaleDate, setSaleArea, setSaleItems, setSaleNotes, setPaymentDate, setPaymentAmount, setPaymentMethod, setProof, setPaymentNotes, load, printDeliveryNote, printSalesHistoryNote, submitReport, printSalesNote, submitPayment, showAllocations, submitReturn } = props;
  return <>
<div className="portal-tab-panel" hidden={activeTab !== "stock"}>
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
  </>;
}
