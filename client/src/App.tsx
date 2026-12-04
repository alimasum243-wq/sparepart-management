import { useEffect, useState } from 'react'
import { Home, Menu, Package, ShoppingCart } from 'lucide-react'
import Login from './features/auth/Login.js'
import Sidebar from './components/Sidebar.js'
import { API, request } from './services/api.js'
import type { User } from './services/types.js'
import { StockCard, Products, PriceHistory, InventoryAdjustments } from './features/inventory/index.js'
import { Purchases } from './features/purchasing/Purchases.js'
import { Returns, SupplierCredits } from './features/purchasing/Returns.js'
import { AdminConsignments, AdminConsignmentReturns } from './features/sales-canvas/admin.js'
import { DistributorPortal } from './features/sales-canvas/portal.js'
import { ChannelAudit, ReviewCenter } from './features/sales-canvas/reports.js'
import { BalanceSheet, Accounting, Dashboard, RetailSales, Expenses, TransactionHistory, ProfitLoss, ReceivablesAging, CashReconciliation, CashManagement, BankReconciliation, InvestorContribution } from './features/accounting/index.js'

const postV1Enabled = import.meta.env.VITE_ENABLE_POST_V1 === 'true'

const roleLabels: Record<string, string> = { OWNER: 'Pemilik Usaha', DISTRIBUTOR: 'Sales', ADMIN: 'Administrator', MANAGER: 'Pengelola' }
const roleLabel = (role?: string) => roleLabels[role || ''] || 'Pengguna'

export default function App() {
  const [token,setToken]=useState('cookie')
  const [user,setUser]=useState<User|null>(null)
  const [locationPath,setLocationPath]=useState(window.location.pathname)
  const [ambiguousLogin,setAmbiguousLogin]=useState(false)
  // Keep page state synchronized with browser history so Back and Refresh preserve navigation.
  const routePaths:Record<string,string>={'Beranda':'/dashboard','Produk & Persediaan':'/persediaan','Kartu Stok':'/kartu-stok','Histori Harga':'/histori-harga','Stok Opname & Penyesuaian':'/stock-opname','Pembelian':'/pembelian','Retur Transaksi':'/retur-pembelian','Piutang Retur Pemasok':'/retur-pemasok','Gudang Sales':'/sales/gudang','Pengembalian Stok Sales':'/sales/retur-titipan','Verifikasi & Setoran Sales':'/sales/review','Umur Piutang':'/sales/piutang','Klaim Kekurangan':'/sales/klaim','Audit Kanal Penjualan':'/sales/audit','Kasir Eceran':'/kasir-retail','Kas & Pengeluaran':'/keuangan/pengeluaran','Kas, Modal & Transfer':'/keuangan/kas','Rekonsiliasi Kas':'/keuangan/rekonsiliasi-kas','Rekonsiliasi Bank':'/keuangan/rekonsiliasi-bank','Histori Transaksi':'/histori-transaksi','Laporan':'/laporan','Neraca':'/neraca','Kontribusi Investor':'/kontribusi-investor','Daftar Akun & Jurnal':'/coa-jurnal'};const routeLabels=Object.fromEntries(Object.entries(routePaths).map(([label,path])=>[path,label]));const [active,setActive]=useState(()=>routeLabels[window.location.pathname]||'Beranda');const setActivePage=(label:string)=>{setActive(label);const path=routePaths[label]||'/dashboard';if(window.location.pathname!==path)window.history.pushState({},'',path);setLocationPath(path)}
  const [menuOpen,setMenuOpen]=useState(false)
  const [expandedGroups,setExpandedGroups]=useState<string[]>(['Sales'])
  const [apiConnection,setApiConnection]=useState<'checking'|'ok'|'error'>('checking')
  const [databaseStatus,setDatabaseStatus]=useState<'checking'|'ok'|'error'>('checking')
  const apiStatus=apiConnection==='ok'&&databaseStatus==='ok'?'ok':apiConnection==='error'||databaseStatus==='error'?'error':'checking'
  const [authLoading,setAuthLoading]=useState(Boolean(token))
  const [authError,setAuthError]=useState('')
  const [pendingCounts,setPendingCounts]=useState({sales:0,payments:0})

  useEffect(()=>{const syncRoute=()=>{const path=window.location.pathname;setLocationPath(path);if(routeLabels[path])setActive(routeLabels[path])};window.addEventListener('popstate',syncRoute);return()=>window.removeEventListener('popstate',syncRoute)},[])
  useEffect(()=>{if(authLoading)return;const path=window.location.pathname;const publicRegistration=path==='/daftar-usaha'||path==='/register';const publicForgot=path==='/lupa-kata-sandi';if(token&&user){if(path==='/'||path==='/login'||publicRegistration||publicForgot||!routeLabels[path]){window.history.replaceState({},'','/dashboard');setLocationPath('/dashboard');setActive('Beranda')}else setLocationPath(path)}else if(!publicRegistration&&!publicForgot&&path!=='/login'){window.history.replaceState({},'','/login');setLocationPath('/login')}},[authLoading,token,user,locationPath])
  useEffect(()=>{let active=true;fetch(`${API}/api/health`,{credentials:'include'}).then(response=>{if(!response.ok)throw new Error();if(active)setApiConnection('ok')}).catch(()=>{if(active)setApiConnection('error')});fetch(`${API}/api/health/db`,{credentials:'include'}).then(async response=>{if(!response.ok)throw new Error();const data=await response.json();if(data.ok!==true||data.database!=='connected')throw new Error();if(active)setDatabaseStatus('ok')}).catch(()=>{if(active)setDatabaseStatus('error')});return()=>{active=false}},[])
  useEffect(()=>{if(!token){setAuthLoading(false);return} request('/api/auth/me',token).then(d=>setUser(d.user)).catch(()=>{setToken('');setUser(null)}).finally(()=>setAuthLoading(false))},[token])
  useEffect(()=>{if(!user||user.role==='DISTRIBUTOR'||!token)return;let alive=true;const load=()=>Promise.all([request('/api/admin/sales-reports',token),request('/api/admin/payments',token)]).then(([r,p])=>{if(alive)setPendingCounts({sales:(r.reports||[]).filter((x:any)=>x.status==='SUBMITTED').length,payments:(p.payments||[]).filter((x:any)=>x.status==='PENDING').length})}).catch(()=>{});load();const timer=setInterval(load,60000);return()=>{alive=false;clearInterval(timer)}},[token,user])

  async function login(identifier:string,password:string,tenantCode:string){setAuthError('');setAmbiguousLogin(false);try{const r=await fetch(`${API}/api/auth/login`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier,password,...(tenantCode?{tenant_code:tenantCode}:{})})});const d=await r.json();if(!r.ok||!d.ok){setAmbiguousLogin(d.ambiguous===true||Boolean(tenantCode));throw new Error(d.message||'Login gagal.')}setToken('cookie');setUser(d.user);setAmbiguousLogin(false);window.history.replaceState({},'','/dashboard');setLocationPath('/dashboard');setActive('Beranda')}catch(e){setAuthError(e instanceof Error?e.message:'Login gagal.')}}
  async function logout(){try{await fetch(`${API}/api/auth/logout`,{method:'POST',credentials:'include'})}finally{setToken('');setUser(null);setAmbiguousLogin(false);setActive('Beranda');window.history.replaceState({},'','/login');setLocationPath('/login')}}

  if(authLoading)return <div className="panel loading-panel">Memeriksa sesi masuk...</div>
  const registrationPath=locationPath==='/daftar-usaha'||locationPath==='/register'
  const authPublicPath=locationPath==='/login'||registrationPath||locationPath==='/lupa-kata-sandi'
  if(!token||!user){if(!authPublicPath)return <div className="panel loading-panel">Mengarahkan ke halaman login...</div>;return <Login key={locationPath} onLogin={login} error={authError} ambiguous={ambiguousLogin} initialMode={registrationPath?'signup':locationPath==='/lupa-kata-sandi'?'forgot':'login'} apiStatus={apiConnection} databaseStatus={databaseStatus}/>}
  if(locationPath==='/'||locationPath==='/login'||registrationPath||!routeLabels[locationPath])return <div className="panel loading-panel">Membuka dashboard...</div>
  if(user.role==='DISTRIBUTOR')return <DistributorPortal token={token} user={user} onLogout={logout}/>

  return <div className="shell">
    <Sidebar active={active} setActive={setActivePage} menuOpen={menuOpen} setMenuOpen={setMenuOpen} expandedGroups={expandedGroups} setExpandedGroups={setExpandedGroups} pendingCounts={pendingCounts} businessName={user.businessName} role={user.role} onLogout={logout}/>
    <main className="main"><header className="topbar"><button className="menu-toggle" onClick={()=>setMenuOpen(true)} aria-label="Buka menu"><Menu/></button><div className="topbar-heading"><span className="eyebrow">SISTEM MANAJEMEN USAHA</span><h1>{active==='Beranda'?'Beranda':active}</h1></div><div className="topbar-meta">{user.businessName&&<span className="topbar-tenant-badge" title={user.businessName}>{user.businessName}</span>}<span className="topbar-role">{roleLabel(user.role)}</span>{apiStatus==='error'&&<div className="connection connection-warning"><span className="dot error"/><span>Koneksi server terganggu</span></div>}</div></header>
      {active==='Beranda'?<Dashboard apiStatus={apiStatus} user={user} token={token} onNavigate={setActivePage} pendingCounts={pendingCounts}/>:
       active==='Audit Kanal Penjualan'?<ChannelAudit token={token}/>:
       active==='Produk & Persediaan'?<Products token={token}/>:
       active==='Kartu Stok'?<StockCard token={token}/>:
       active==='Histori Harga'?<PriceHistory token={token}/>:
       active==='Pembelian'?<Purchases token={token} onNavigate={setActivePage}/>:
       active==='Gudang Sales'?<AdminConsignments token={token}/>:active==='Pengembalian Stok Sales'?<AdminConsignmentReturns token={token}/>:
       active==='Kasir Eceran'?<RetailSales token={token}/>:
       active==='Kas & Pengeluaran'?<Expenses token={token}/>:
       active==='Rekonsiliasi Kas'?<CashReconciliation token={token}/>:active==='Kas, Modal & Transfer'?<CashManagement token={token}/>:
       active==='Stok Opname & Penyesuaian'?<InventoryAdjustments token={token}/>:
       active==='Retur Transaksi'?<Returns token={token}/>:
       active==='Histori Transaksi'?<TransactionHistory token={token}/>:
       active==='Daftar Akun & Jurnal'?<Accounting token={token}/>:
       active==='Neraca'?<BalanceSheet token={token}/>:
       active==='Laporan'?<ProfitLoss token={token}/>:
       active==='Verifikasi & Setoran Sales'?<ReviewCenter token={token}/>:
       active==='Umur Piutang'?<ReceivablesAging token={token}/>:
       active==='Piutang Retur Pemasok'?<SupplierCredits token={token}/>:
       active==='Klaim Kekurangan'?<section className="panel purchase-panel"><div className="section-head"><div><h2>Klaim Kekurangan Dinonaktifkan</h2><p>Fitur klaim kekurangan belum dibuka untuk operasional karena perlakuan stok, piutang, kas, dan jurnal akuntansinya belum ditetapkan. Pengajuan, persetujuan, dan penyelesaian tidak tersedia.</p></div></div></section>:
       active==='Rekonsiliasi Bank'&&!postV1Enabled?<section className="panel coming"><h2>Fitur belum tersedia</h2></section>:active==='Rekonsiliasi Bank'?<BankReconciliation token={token}/>:
       active==='Kontribusi Investor'&&!postV1Enabled?<section className="panel coming"><h2>Fitur Post-V1 disembunyikan</h2></section>:active==='Kontribusi Investor'?<InvestorContribution token={token}/>:
       <section className="panel coming"><div className="panel-icon"><Package size={24}/></div><h2>{active}</h2><p>Modul ini masih dalam tahap implementasi. Data transaksi tidak diubah dari halaman ini.</p><span className="tag">Dalam pembangunan</span></section>}
      <nav className="mobile-bottom-nav" aria-label="Navigasi utama"><button type="button" className={active==='Beranda'?'active':''} aria-current={active==='Beranda'?'page':undefined} onClick={()=>setActivePage('Beranda')}><Home size={19}/><span>Beranda</span></button><button type="button" className={active==='Kasir Eceran'?'active':''} aria-current={active==='Kasir Eceran'?'page':undefined} onClick={()=>setActivePage('Kasir Eceran')}><ShoppingCart size={19}/><span>Kasir</span></button><button type="button" className={active==='Produk & Persediaan'?'active':''} aria-current={active==='Produk & Persediaan'?'page':undefined} onClick={()=>setActivePage('Produk & Persediaan')}><Package size={19}/><span>Stok</span></button><button type="button" onClick={()=>setMenuOpen(true)}><Menu size={19}/><span>Menu</span></button></nav><footer>Sparepart Enzonic <span>•</span> Sistem Keuangan &amp; Stok</footer></main></div>
}
