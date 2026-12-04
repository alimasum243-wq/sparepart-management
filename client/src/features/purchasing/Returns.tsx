import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  LayoutDashboard, Package, ShoppingCart, Truck, ReceiptText, Wallet, Users, BarChart3,
  Menu, X, ShieldCheck, Database, ChevronRight, ChevronDown, ClipboardList, Plus, Trash2,
  Muat UlangCw, Save, AlertCircle, CheckCircle2, LogOut, Pencil, Power, RotateCcw, History,
  Download, Eye, EyeOff, Search, Printer, FileText, Check, XCircle, Calendar, ArrowDown,
  ArrowUp, Banknote, CircleDollarSign, Clock, UserRound, Settings, AlertTriangle
} from 'lucide-react'
import { API, request } from '../../services/api.js'
import SearchableProductSelect from '../../components/SearchableProductSelect.js'
import { today, money, csvCell, downloadCsv, escapeHtml, printHtml, datetimeLocalNow, datetimeLocalToUtcSql, displayUtcSqlDateTime } from '../../services/formatters.js'
import type { User, Supplier, Product, Location, Item, Options } from '../../services/types.js'

export function Returns({token}:{token:string}){
 const [data,setData]=useState<any>({purchase_items:[],sale_items:[],distributor_sale_items:[],purchase_returns_ready:false,purchase_returns_missing:[]});
 const [mode,setMode]=useState<'PURCHASE'|'SALE'|'DISTRIBUTOR'>('PURCHASE');
 const [sourceId,setSourceId]=useState('');const [lines,setLines]=useState([{item_id:'',quantity:'1'}]);
 const [date,setDate]=useState(today());const [notes,setNotes]=useState('');
 const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 async function load(){try{const d=await request('/api/returns/options',token);setData(d);setError('')}catch(e){setError(e instanceof Error?e.message:'Gagal memuat data retur')}}
 useEffect(()=>{load()},[]);
 const rows=mode==='PURCHASE'?data.purchase_items:mode==='SALE'?data.sale_items:data.distributor_sale_items;
 const sources=Array.from(new Map(rows.map((r:any)=>[Number(mode==='PURCHASE'?r.id:mode==='SALE'?r.sale_id:r.report_id),{id:Number(mode==='PURCHASE'?r.id:mode==='SALE'?r.sale_id:r.report_id),label:mode==='PURCHASE'?r.purchase_code:mode==='SALE'?r.sale_code:(r.report_code+' — '+r.distributor_name)}])).values());
 const selected=rows.filter((r:any)=>String(mode==='PURCHASE'?r.id:mode==='SALE'?r.sale_id:r.report_id)===sourceId);
 const getItemId=(r:any)=>String(mode==='PURCHASE'?r.purchase_item_id:mode==='SALE'?r.sale_item_id:r.report_item_id);
 const lineDetails=lines.map(line=>({line,chosen:selected.find((r:any)=>getItemId(r)===line.item_id)}));
 const total=lineDetails.reduce((sum,x)=>sum+(Number(x.line.quantity)||0)*Number((mode==='PURCHASE'?x.chosen?.unit_cost:x.chosen?.unit_price)||0),0);
 async function submit(e:FormEvent){e.preventDefault();if(mode==='PURCHASE'&&!data.purchase_returns_ready){setError('Retur pembelian belum aktif. Pastikan migration 027 sudah diterapkan pada TiDB.');return}const valid=lineDetails.filter(x=>x.chosen&&Number(x.line.quantity)>0);if(!valid.length||valid.length!==lines.length)return;setBusy(true);setError('');setMessage('');try{
  const path=mode==='PURCHASE'?'/api/returns/purchase':mode==='SALE'?'/api/returns/retail-sale':'/api/returns/distributor-sale';
  const items=valid.map(x=>mode==='PURCHASE'?{purchase_item_id:Number(x.line.item_id),quantity:Number(x.line.quantity)}:mode==='SALE'?{retail_sale_item_id:Number(x.line.item_id),quantity:Number(x.line.quantity)}:{sales_report_item_id:Number(x.line.item_id),quantity:Number(x.line.quantity)});
  const payload=mode==='PURCHASE'?{purchase_id:Number(sourceId),return_date:date,notes,items}:mode==='SALE'?{sale_id:Number(sourceId),return_date:date,notes,items}:{sales_report_id:Number(sourceId),return_date:date,notes,items};
  const d=await request(path,token,{method:'POST',body:JSON.stringify(payload)});
  setMessage(mode==='PURCHASE'?d.message+' Nilai retur '+money(Number(d.return.total)):d.message+' Nilai retur '+money(Number(d.return.refund_total)));
  setLines([{item_id:'',quantity:'1'}]);setNotes('');await load();
 }catch(e){setError(e instanceof Error?e.message:'Retur gagal dicatat')}finally{setBusy(false)}}
 return <section className="purchase-page"><div className="purchase-intro"><div><span className="eyebrow">RETUR BARANG</span><h2>Retur pembelian dan penjualan</h2><p>Retur memperbarui stok gudang atau stok distributor, saldo piutang/utang, dan jurnal secara bersamaan. Satu retur dapat memuat beberapa jenis barang.</p></div><button className="secondary-button" onClick={load}><Muat UlangCw size={15}/> Muat ulang</button></div>
 {error&&<div className="form-alert error-alert">{error}</div>}{message&&<div className="form-alert success-alert"><CheckCircle2 size={17}/>{message}</div>}{mode==='PURCHASE'&&!data.purchase_returns_ready&&<div className="form-alert error-alert"><AlertCircle size={17}/><span>Retur pembelian dinonaktifkan. Migration 027 belum lengkap: {(data.purchase_returns_missing||[]).join('; ')||'status skema belum dapat diverifikasi'}. Retur retail dan distributor tetap dapat digunakan.</span></div>}
 <form className="panel purchase-panel" onSubmit={submit}><div className="form-grid">
 <label className="field">Jenis retur<select value={mode} onChange={e=>{setMode(e.target.value as any);setSourceId('');setLines([{item_id:'',quantity:'1'}])}}><option value="PURCHASE">Retur pembelian ke pemasok</option><option value="SALE">Retur penjualan retail dari pelanggan</option><option value="DISTRIBUTOR">Retur penjualan distributor</option></select></label>
 <label className="field">Nomor transaksi asal *<select value={sourceId} onChange={e=>{setSourceId(e.target.value);setLines([{item_id:'',quantity:'1'}])}} required><option value="">Pilih transaksi</option>{sources.map((x:any)=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
 <label className="field">Tanggal retur *<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label></div>
 <h3>Barang yang diretur</h3>
 {lineDetails.map(({line,chosen},i)=><div className="item-fields" key={i}><label className="field">Produk *<SearchableProductSelect products={selected.map((product:any)=>({id:getItemId(product),product_name:product.product_name_snapshot,sku:product.sku_snapshot,stock_qty:product.remaining_qty,unit:product.unit||'pcs'})).filter((product:any)=>!lines.some((line,j)=>j!==i&&line.item_id===String(product.id)))} value={line.item_id} onChange={value=>setLines(a=>a.map((x,j)=>j===i?{...x,item_id:value}:x))} required emptyLabel="Tidak ada barang tersisa pada transaksi ini" /></label>
 <label className="field">Jumlah *<input type="number" min="0.001" max={chosen?Number(chosen.remaining_qty):undefined} step="0.001" value={line.quantity} onChange={e=>setLines(a=>a.map((x,j)=>j===i?{...x,quantity:e.target.value}:x))} required/></label>
 <div className="field"><span>Nilai</span><strong>{chosen?money(Number(line.quantity||0)*Number(mode==='PURCHASE'?chosen.unit_cost:chosen.unit_price)):money(0)}</strong></div>
 <button type="button" className="remove-button" onClick={()=>setLines(a=>a.length===1?a:a.filter((_,j)=>j!==i))}>Hapus</button></div>)}
 <button type="button" className="add-item-button" onClick={()=>setLines(a=>[...a,{item_id:'',quantity:'1'}])}><Plus size={15}/> Tambah barang</button>
 <label className="field">Catatan<input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Alasan/kondisi barang"/></label>
 <div className="review-row"><strong>Total nilai retur</strong><strong>{money(total)}</strong></div>
 <button className="primary-button" disabled={busy||(mode==='PURCHASE'&&!data.purchase_returns_ready)||!sourceId||!lineDetails.every(x=>x.chosen&&Number(x.line.quantity)>0&&Number(x.line.quantity)<=Number(x.chosen.remaining_qty))||total<=0}>{busy?'Menyimpan retur...':'Simpan retur'}</button></form></section>
}

export function SupplierCredits({token}:{token:string}){
 const [credits,setCredits]=useState<any[]>([]),[accounts,setAccounts]=useState<any[]>([]);
 const [date,setDate]=useState(today()),[cashIds,setCashIds]=useState<Record<number,string>>({}),[amounts,setAmounts]=useState<Record<number,string>>({});
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setError('');try{const [c,a]=await Promise.all([request('/api/supplier-credits',token),request('/api/admin/cash-accounts',token)]);setCredits(c.credits||[]);setAccounts(a.accounts||[]);}catch(e){setError(e instanceof Error?e.message:'Gagal memuat piutang retur pemasok.');}}
 useEffect(()=>{load()},[]);
 async function receiveRefund(credit:any){const id=Number(credit.id),amount=Number(amounts[id]??credit.remaining_amount),cashAccountId=Number(cashIds[id]||0);if(!Number.isFinite(amount)||amount<=0||amount>Number(credit.remaining_amount)+0.009){setError('Nominal refund tidak valid atau melebihi sisa piutang.');return;}if(!cashAccountId){setError('Pilih akun kas/bank penerima dana.');return;}setBusy(true);setError('');setMessage('');try{const d=await request('/api/supplier-credits/'+id+'/settle',token,{method:'POST',body:JSON.stringify({settlement_date:date,settlement_type:'REFUND',amount,cash_account_id:cashAccountId})});setMessage(d.message||'Pengembalian dana pemasok berhasil dicatat.');await load();}catch(e){setError(e instanceof Error?e.message:'Gagal mencatat refund pemasok.')}finally{setBusy(false)}}
 const open=credits.filter(c=>c.status==='OPEN'&&Number(c.remaining_amount)>0);
 const total=open.reduce((sum,c)=>sum+Number(c.remaining_amount||0),0);
 return <section className="purchase-page">
  <div className="purchase-intro"><div><span className="eyebrow">PIUTANG RETUR PEMASOK</span><h2>Pengembalian dana dari pemasok</h2><p>Retur pembelian selalu menjadi piutang pada akun 1210. Saat dana benar-benar diterima, catat penerimaan ke kas/bank. Retur tidak mengurangi utang usaha.</p></div><button className="secondary-button" onClick={load}><Muat UlangCw size={15}/> Muat ulang</button></div>
  {error&&<div className="form-alert error-alert">{error}</div>}{message&&<div className="form-alert success-alert"><CheckCircle2 size={17}/>{message}</div>}
  <section className="panel purchase-panel"><div className="total-row"><span>Total piutang retur belum diterima</span><strong>{money(total)}</strong></div><div className="form-grid"><label className="field">Tanggal penerimaan *<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label></div>
  {open.length===0?<p className="muted">Tidak ada piutang retur pemasok yang terbuka.</p>:open.map(c=>{const id=Number(c.id);return <div className="review-row" key={id}><div><strong>{c.credit_code} — {c.supplier_name}</strong><small>Asal retur {c.return_code} · Faktur {c.purchase_code} · Piutang awal {money(Number(c.original_amount))} · Belum diterima {money(Number(c.remaining_amount))}</small></div><div className="form-grid"><label className="field">Nominal diterima (Rp)<input type="number" min="0.01" max={Number(c.remaining_amount)} step="0.01" value={amounts[id]??String(c.remaining_amount)} onChange={e=>setAmounts(v=>({...v,[id]:e.target.value}))}/></label><label className="field">Masuk ke akun kas/bank<select value={cashIds[id]||''} onChange={e=>setCashIds(v=>({...v,[id]:e.target.value}))}><option value="">Pilih akun penerima</option>{accounts.map(x=><option key={x.id} value={x.id}>{x.account_name}</option>)}</select></label></div><button type="button" className="primary-button" disabled={busy} onClick={()=>receiveRefund(c)}>Catat dana diterima</button></div>})}
  </section>
 </section>
}
