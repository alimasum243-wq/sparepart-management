import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  LayoutDashboard, Package, ShoppingCart, Truck, ReceiptText, Wallet, Users, BarChart3,
  Menu, X, ShieldCheck, Database, ChevronRight, ChevronDown, ClipboardList, Plus, Trash2,
  RefreshCw, Save, AlertCircle, CheckCircle2, LogOut, Pencil, Power, RotateCcw, History,
  Download, Eye, EyeOff, Search, Printer, FileText, Check, XCircle, Calendar, ArrowDown,
  ArrowUp, Banknote, CircleDollarSign, Clock, UserRound, Settings, AlertTriangle
} from 'lucide-react'
import { API, request } from '../../services/api.js'
import SearchableProductSelect from '../../components/SearchableProductSelect.js'
import { useToast } from '../../components/ToastProvider.js'
import { today, money, csvCell, downloadCsv, escapeHtml, printHtml, datetimeLocalNow, datetimeLocalToUtcSql, displayUtcSqlDateTime } from '../../services/formatters.js'
import type { User, Supplier, Product, Location, Item, Options } from '../../services/types.js'

export function Purchases({token,onNavigate}:{token:string;onNavigate?:(page:string)=>void}) {
  const toast = useToast();
  const [options, setOptions] = useState<Options>({ suppliers: [], products: [], locations: [], cash_accounts: [] })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(today())
  const [invoice, setInvoice] = useState('')
  const [notes, setNotes] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'CASH'|'BANK'>('CASH')
  const [cashAccountId,setCashAccountId]=useState('')
  const [supplierModalOpen, setSupplierModalOpen] = useState(false)
  const [supplierName, setSupplierName] = useState('')
  const [supplierCode, setSupplierCode] = useState('')
  const [savingSupplier, setSavingSupplier] = useState(false)
  const [items, setItems] = useState<Item[]>([{ product_id: '', quantity: '1', unit_cost: '' }])

  async function loadOptions() {
    setLoading(true); setError('')
    try {
      const response = await fetch(`${API}/api/purchases/options`, { credentials:'include', headers: { ...(token&&token!=='cookie'?{Authorization:`Bearer ${token}`}:{}) } })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.message || 'Gagal mengambil data pemasok dan produk.')
      setOptions({ suppliers: data.suppliers || [], products: data.products || [], locations: data.locations || [], cash_accounts: data.cash_accounts || [], purchase_schema_missing: data.purchase_schema_missing || [] }); if(!cashAccountId&&data.cash_accounts?.length){const preferred=data.cash_accounts.find((a:any)=>a.account_type==='CASH')||data.cash_accounts.find((a:any)=>a.account_type==='BANK');if(preferred){setCashAccountId(String(preferred.id));setPaymentMethod(preferred.account_type)}}
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tidak dapat terhubung ke server.')
    } finally { setLoading(false) }
  }

  useEffect(() => { loadOptions() }, [])

  const total = useMemo(() => items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_cost) || 0), 0), [items])
  const warehouse = options.locations.find(l => l.location_type === 'WAREHOUSE') || options.locations[0]

  function updateItem(index: number, key: keyof Item, value: string) {
    setItems(current => current.map((item, i) => {
      if (i !== index) return item
      if (key === 'product_id') {
        const product = options.products.find(p => String(p.id) === value)
        return { ...item, product_id: value, unit_cost: product ? String(product.purchase_cost ?? '') : item.unit_cost }
      }
      return { ...item, [key]: value }
    }))
  }

  function addItem() { setItems(current => [...current, { product_id: '', quantity: '1', unit_cost: '' }]) }
  function removeItem(index: number) { setItems(current => current.length === 1 ? current : current.filter((_, i) => i !== index)) }

  async function createSupplier() {
    const name = supplierName.trim()
    const code = supplierCode.trim()

    if (!name) {
      setError('Nama pemasok wajib diisi.')
      return
    }

    setSavingSupplier(true)
    setError('')

    try {
      const response = await fetch(`${API}/api/suppliers`, {
        method: 'POST', credentials:'include',
        headers: { 'Content-Type': 'application/json', ...(token&&token!=='cookie'?{Authorization:`Bearer ${token}`}:{}) },
        body: JSON.stringify({
          supplier_name: name,
          supplier_code: code || undefined
        })
      })

      const data = await response.json()

      if (!response.ok || !data.ok) {
        throw new Error(data.message || 'Gagal menambahkan pemasok.')
      }

      await loadOptions()
      setSupplierId(String(data.supplier.id))
      setSupplierName('')
      setSupplierCode('')
      setSupplierModalOpen(false)
      setSuccess(`Pemasok "${data.supplier.supplier_name}" berhasil ditambahkan.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Terjadi kesalahan saat menambahkan pemasok.')
    } finally {
      setSavingSupplier(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setSuccess('')
    if ((options.purchase_schema_missing||[]).length) { setError('Pembelian belum dapat disimpan karena skema database belum lengkap: '+(options.purchase_schema_missing||[]).join(', ')+'.'); return }
    if (!supplierId) { setError('Pilih pemasok terlebih dahulu.'); return }
    const validItems = items.filter(i => i.product_id && Number(i.quantity) > 0 && Number(i.unit_cost) >= 0)
    if (!validItems.length) { setError('Tambahkan minimal satu barang dengan jumlah dan harga yang benar.'); return }
    setSaving(true)
    try {
      const response = await fetch(`${API}/api/purchases`, {
        method: 'POST', credentials:'include', headers: { 'Content-Type': 'application/json', ...(token&&token!=='cookie'?{Authorization:`Bearer ${token}`}:{}) },
        body: JSON.stringify({
          supplier_id: Number(supplierId), purchase_date: purchaseDate,
          supplier_invoice_no: invoice || undefined,
          notes: notes || undefined, payment_method: paymentMethod,
          cash_account_id: Number(cashAccountId),
          items: validItems.map(i => ({ product_id: Number(i.product_id), quantity: Number(i.quantity), unit_cost: Number(i.unit_cost) }))
        })
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.message || data.error || 'Transaksi gagal disimpan.')
      setSuccess(`Pembelian berhasil disimpan${data.purchase?.purchase_code ? ` dengan nomor ${data.purchase.purchase_code}` : ''}. Stok masuk ke ${warehouse?.location_name || 'gudang'}.`); toast.success(`Pembelian berhasil disimpan${data.purchase?.purchase_code ? ` — ${data.purchase.purchase_code}` : ''}.`); toast.success(`Pembelian berhasil disimpan${data.purchase?.purchase_code ? ` — ${data.purchase.purchase_code}` : ''}.`)
      setInvoice(''); setNotes('')
      setItems([{ product_id: '', quantity: '1', unit_cost: '' }])
      await loadOptions()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Terjadi kesalahan saat menyimpan transaksi.'); toast.error(e instanceof Error ? e.message : 'Terjadi kesalahan saat menyimpan transaksi.'); toast.error(e instanceof Error ? e.message : 'Terjadi kesalahan saat menyimpan transaksi.')
    } finally { setSaving(false) }
  }

  return <section className="purchase-page">
    <div className="purchase-intro">
      <div><span className="eyebrow">BARANG MASUK</span><h2>Catat pembelian dari pemasok</h2><p>Barang yang diterima akan menambah stok {warehouse?.location_name || 'Gudang Utama'} dan memperbarui harga modal rata-rata.</p></div>
      <div className="purchase-header-actions"><button className="secondary-button" type="button" onClick={loadOptions} disabled={loading}><RefreshCw size={15}/> Muat ulang</button></div>
    </div>

    {error && <div className="form-alert error-alert"><AlertCircle size={18}/><span>{error}</span></div>}
    {success && <div className="form-alert success-alert"><CheckCircle2 size={18}/><span>{success}</span></div>}
    {(options.purchase_schema_missing||[]).length>0 && <div className="form-alert error-alert"><AlertCircle size={18}/><span>Form pembelian dinonaktifkan sampai kolom database tersedia: {(options.purchase_schema_missing||[]).join(', ')}. Setelah perubahan skema TiDB dilakukan, tekan Muat ulang.</span></div>}

    {loading ? <div className="panel loading-panel">Memuat data pemasok dan produk...</div> :
    options.products.length === 0 ?
      <div className="panel empty-state">
        <Package size={30}/>
        <h3>Produk belum tersedia</h3>
        <p>Belum ada data produk. Tambahkan produk terlebih dahulu di menu Produk & Persediaan, lalu kembali ke sini untuk mencatat pembelian.</p>
        <div className="empty-state-actions">
          <button className="primary-button" type="button" onClick={() => onNavigate?.('Produk & Persediaan')}>Produk &amp; Persediaan</button>
          <button className="secondary-button" type="button" onClick={loadOptions} disabled={loading}><RefreshCw size={16}/> Muat ulang</button>
        </div>
      </div> : options.suppliers.length === 0 ?
      <div className="panel empty-state">
        <Package size={30}/>
        <h3>Pemasok belum tersedia</h3>
        <p>Belum ada data pemasok. Tambahkan pemasok pertama Anda untuk mulai mencatat pembelian.</p>
        <button className="primary-button" type="button" onClick={() => { setError(''); setSupplierModalOpen(true) }}><Plus size={16}/> Tambah Pemasok</button>
      </div> :
      <form onSubmit={submit}>
        <div className="panel purchase-panel">
          <div className="form-section-title"><span>01</span><div><h3>Informasi pembelian</h3><p>Data pemasok dan dokumen pembelian</p></div></div>
          <div className="form-grid">
            <div className="field full-field">
              <div className="supplier-field-head">
                <span>Pemasok *</span>
                <button type="button" className="inline-add-button" onClick={() => { setError(''); setSupplierModalOpen(true) }}>
                  <Plus size={14}/> Tambah Pemasok
                </button>
              </div>
              <select value={supplierId} onChange={e => setSupplierId(e.target.value)} required>
                <option value="">Pilih pemasok</option>
                {options.suppliers.map(s => <option key={s.id} value={s.id}>{s.supplier_name}{s.supplier_code ? ` (${s.supplier_code})` : ''}</option>)}
              </select>
            </div>
            <label className="field">Tanggal pembelian *
              <input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} required/>
            </label>
            <label className="field">No. faktur pemasok
              <input value={invoice} onChange={e => setInvoice(e.target.value)} placeholder="Opsional"/>
            </label>
            <label className="field">Catatan
              <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Opsional"/>
            </label>
          </div>
          <div className="warehouse-note"><Database size={17}/><div><strong>Lokasi penerimaan: {warehouse?.location_name || 'Gudang Utama'}</strong><small>Stok pembelian otomatis masuk ke gudang utama.</small></div></div>
          <label className="field" style={{marginTop:16}}>Metode pembayaran *
            <select value={paymentMethod} onChange={e=>{const next=e.target.value as 'CASH'|'BANK';setPaymentMethod(next);const match=options.cash_accounts.find(a=>a.account_type===next);setCashAccountId(match?String(match.id):'')}}>
              <option value="CASH">Lunas — kas</option><option value="BANK">Lunas — bank</option>
            </select>
          </label>
          <label className="field">Akun kas/bank *<select value={cashAccountId} onChange={e=>setCashAccountId(e.target.value)} required>{options.cash_accounts.filter(a=>a.account_type===paymentMethod).map(a=><option key={a.id} value={a.id}>{a.account_name}</option>)}</select></label>
          <div className="cash-note"><CheckCircle2 size={17}/><div><strong>Pembayaran langsung dicatat</strong><small>Pembelian wajib dilunasi saat dicatat. Saldo akun {paymentMethod==='BANK'?'bank':'kas'} berkurang dan stok langsung bertambah.</small></div></div>
        </div>

        <div className="panel purchase-panel items-panel">
          <div className="form-section-title"><span>02</span><div><h3>Rincian barang</h3><p>Jumlah dan harga beli dapat diubah sebelum disimpan</p></div></div>
          <div className="purchase-items">
            {items.map((item, index) => {
              const product = options.products.find(p => String(p.id) === item.product_id)
              const lineTotal = (Number(item.quantity) || 0) * (Number(item.unit_cost) || 0)
              return <div className="purchase-item" key={index}>
                <div className="item-topline"><strong>Barang {index + 1}</strong><button type="button" className="remove-button" onClick={() => removeItem(index)} disabled={items.length === 1}><Trash2 size={15}/> Hapus</button></div>
                <label className="field">Nama barang *
                  <SearchableProductSelect products={options.products} value={item.product_id}
                    onChange={value => updateItem(index, 'product_id', value)} required />
                </label>
                <div className="item-fields">
                  <label className="field">Jumlah *
                    <input type="number" min="0.001" step="0.001" value={item.quantity} onChange={e => updateItem(index, 'quantity', e.target.value)} required/>
                  </label>
                  <label className="field">Harga beli / pcs *
                    <input type="number" min="0" step="1" value={item.unit_cost} onChange={e => updateItem(index, 'unit_cost', e.target.value)} required/>
                  </label>
                </div>
                {product && <div className="item-total"><span>Subtotal barang</span><strong>{money(lineTotal)}</strong></div>}
              </div>
            })}
          </div>
          <button type="button" className="add-item-button" onClick={addItem}><Plus size={16}/> Tambah barang</button>
          <div className="purchase-total"><span>Total pembelian</span><strong>{money(total)}</strong></div>
        </div>
        <div className="submit-row"><span>Periksa kembali pemasok, jumlah, dan harga. Setelah disimpan, stok dan saldo utang diperbarui.</span><button className="primary-button" type="submit" disabled={saving || !supplierId || !cashAccountId || !options.products.length || (options.purchase_schema_missing||[]).length>0}><Save size={17}/>{saving ? 'Menyimpan...' : 'Simpan pembelian'}</button></div>
      </form>}
    {supplierModalOpen && (
      <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSupplierModalOpen(false) }}>
        <section className="action-modal" role="dialog" aria-modal="true" aria-labelledby="supplier-modal-title">
          <header className="action-modal-header">
            <h2 id="supplier-modal-title">Tambah Pemasok</h2>
            <button className="modal-close-button" type="button" aria-label="Tutup" onClick={() => setSupplierModalOpen(false)}><X size={18}/></button>
          </header>
          <p className="action-modal-description">Masukkan nama pemasok yang akan digunakan pada pencatatan pembelian.</p>
          <div className="action-modal-body">
            <label className="field">Nama pemasok *
              <input autoFocus value={supplierName} onChange={event => setSupplierName(event.target.value)} maxLength={150} placeholder="Nama pemasok" />
            </label>
            <label className="field">Kode pemasok
              <input value={supplierCode} onChange={event => setSupplierCode(event.target.value)} maxLength={50} placeholder="Opsional" />
            </label>
            {error && <div className="modal-error" role="alert">{error}</div>}
          </div>
          <footer className="action-modal-actions">
            <button className="secondary-button" type="button" onClick={() => setSupplierModalOpen(false)}>Batal</button>
            <button className="primary-button" type="button" onClick={createSupplier} disabled={savingSupplier || !supplierName.trim()}>{savingSupplier ? 'Menyimpan...' : 'Simpan Pemasok'}</button>
          </footer>
        </section>
      </div>
    )}
  </section>
}
