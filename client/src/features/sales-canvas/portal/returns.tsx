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
export function ReturnsTab(props: Props) {
  const { token, user, activeTab, stock, deliveryHistory, salesHistory, paymentHistory, returnHistory, receivableNotes, allocationDetail, allocations, returnDate, returnNotes, returnItems, summary, lastNote, error, receivableError, message, loading, busy, saleDate, saleArea, saleItems, saleNotes, paymentDate, paymentAmount, paymentMethod, proof, paymentNotes, deliveryNotes, salesNotes, quantityByUnit, quantityLabel, totalValue, pending, openForPayment, custodyReconciliation, reportTotal, setStock, setDeliveryHistory, setSalesHistory, setPaymentHistory, setReturnHistory, setReceivableNotes, setAllocationDetail, setAllocations, setReturnDate, setReturnNotes, setReturnItems, setSummary, setLastNote, setError, setReceivableError, setMessage, setLoading, setBusy, setSaleDate, setSaleArea, setSaleItems, setSaleNotes, setPaymentDate, setPaymentAmount, setPaymentMethod, setProof, setPaymentNotes, load, printDeliveryNote, printSalesHistoryNote, submitReport, printSalesNote, submitPayment, showAllocations, submitReturn } = props;
  return <>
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
          {returnItems.map((it: any, i: number) => (
            <div className="item-fields" key={i}>
              <label className="field">
                Barang *
                <SearchableProductSelect
                  products={stock}
                  value={it.product_id}
                  onChange={(value) =>
                    setReturnItems((a: any) =>
                      a.map((x: any, j: number) => (j === i ? { ...x, product_id: value } : x)),
                    )
                  }
                  required
                  emptyLabel="Tidak ada stok yang bisa diretur"
                />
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
                    setReturnItems((a: any) =>
                      a.map((x: any, j: number) => (j === i ? { ...x, quantity: e.target.value } : x)),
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
                    setReturnItems((a: any) =>
                      a.map((x: any, j: number) => (j === i ? { ...x, item_condition: e.target.value } : x)),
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
                  setReturnItems((a: any) => (a.length === 1 ? a : a.filter((_: any, j: number) => j !== i)))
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
                setReturnItems((a: any) => [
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
<div className="portal-tab-panel" hidden={activeTab !== "returns"}>
        <section className="panel purchase-panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">INFORMASI OPERASIONAL</span>
              <h2>Pengajuan Klaim Kekurangan Belum Dibuka</h2>
              <p>Pengajuan klaim kekurangan sementara dinonaktifkan sampai perlakuan stok, piutang, kas, dan jurnal akuntansinya ditetapkan. Silakan hubungi pemilik untuk tindak lanjut. Pengajuan klaim tidak dapat dikirim dari portal ini.</p>
            </div>
          </div>
        </section>
      </div>
  </>;
}
