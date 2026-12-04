import { useEffect } from 'react'
import { LayoutDashboard, Package, ShoppingCart, Truck, ReceiptText, Wallet, BarChart3, X, ShieldCheck, ChevronRight, ChevronDown, ClipboardList, History, RotateCcw, Users, Boxes, Store, RefreshCcw, Settings, LogOut } from 'lucide-react'

const postV1Enabled = import.meta.env.VITE_ENABLE_POST_V1 === 'true'
const roleLabels: Record<string, string> = { OWNER: 'Pemilik Usaha', DISTRIBUTOR: 'Sales', ADMIN: 'Administrator', MANAGER: 'Pengelola' }

const navGroups = [
  { label: 'Barang & Stok', icon: Boxes, items: [
    { label: 'Produk & Persediaan', icon: Package },
    { label: 'Kartu Stok', icon: ClipboardList },
    { label: 'Histori Harga', icon: History },
    { label: 'Stok Opname & Penyesuaian', icon: ClipboardList },
  ]},
  { label: 'Pembelian', icon: ShoppingCart, items: [
    { label: 'Pembelian', icon: ShoppingCart },
    { label: 'Piutang Retur Pemasok', icon: Users },
  ]},
  { label: 'Sales', icon: Store, items: [
    { label: 'Gudang Sales', icon: Truck },
    { label: 'Verifikasi & Setoran Sales', icon: ReceiptText },
    { label: 'Umur Piutang', icon: BarChart3 },
    { label: 'Audit Kanal Penjualan', icon: BarChart3 },
  ]},
  { label: 'Retur', icon: RefreshCcw, items: [
    { label: 'Retur Transaksi', icon: RotateCcw },
    { label: 'Pengembalian Stok Sales', icon: Truck },
  ]},
  { label: 'Penjualan Eceran', icon: ReceiptText, items: [{ label: 'Kasir Eceran', icon: ReceiptText }]},
  { label: 'Keuangan', icon: Wallet, items: [
    { label: 'Kas & Pengeluaran', icon: Wallet },
    { label: 'Kas, Modal & Transfer', icon: Wallet },
    { label: 'Rekonsiliasi Kas', icon: ClipboardList },
    ...(postV1Enabled ? [{ label: 'Rekonsiliasi Bank', icon: Wallet }] : []),
  ]},
  { label: 'Laporan', icon: BarChart3, items: [
    { label: 'Histori Transaksi', icon: History },
    { label: 'Laporan', icon: BarChart3 },
    { label: 'Neraca', icon: BarChart3 },
    ...(postV1Enabled ? [{ label: 'Kontribusi Investor', icon: BarChart3 }] : []),
  ]},
  { label: 'Administrasi', icon: Settings, items: [{ label: 'Daftar Akun & Jurnal', icon: ClipboardList }]},
]

const displayNavGroups = [navGroups[4], navGroups[0], navGroups[1], navGroups[2], navGroups[3], navGroups[5], navGroups[6], navGroups[7]]

type Props = {
  active: string
  setActive: (value: string) => void
  menuOpen: boolean
  setMenuOpen: (value: boolean) => void
  expandedGroups: string[]
  setExpandedGroups: (value: string[]) => void
  pendingCounts: { sales: number; payments: number }
  businessName?: string
  role?: string
  onLogout: () => void
}

export default function Sidebar({ active, setActive, menuOpen, setMenuOpen, expandedGroups, setExpandedGroups, pendingCounts, businessName, role, onLogout }: Props) {
  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen, setMenuOpen])

  useEffect(() => { const activeGroup = navGroups.find((group) => group.items.some((item) => item.label === active)); if (activeGroup && !expandedGroups.includes(activeGroup.label)) setExpandedGroups([...expandedGroups, activeGroup.label]); }, [active, expandedGroups, setExpandedGroups]);

  const toggleGroup = (label: string) => setExpandedGroups(
    expandedGroups.includes(label) ? expandedGroups.filter((item) => item !== label) : [...expandedGroups, label],
  )
  return <>
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="brand">
        <img className="sidebar-brand-logo" src="/brand/sparepart-enzonic.png" alt="Sparepart Enzonic" />
        <button className="mobile-close" onClick={() => setMenuOpen(false)} aria-label="Tutup menu"><X size={20} /></button>
      </div>
      <div className="nav-caption">MENU UTAMA</div>
      <nav className="nav-groups">
        <div className="nav-section-caption">OPERASIONAL HARIAN</div>
        <button className={`nav-item nav-dashboard ${active === 'Beranda' ? 'selected' : ''}`} onClick={() => { setActive('Beranda'); setMenuOpen(false) }}>
          <LayoutDashboard size={18} /><span>Beranda</span>{active === 'Beranda' && <ChevronRight size={16} className="nav-arrow" />}
        </button>
        {displayNavGroups.map((group, index) => {
          const open = expandedGroups.includes(group.label)
          return <div className="nav-group-slot" key={group.label}>
            {index === 5 && <div className="nav-section-caption nav-section-caption-finance">KEUANGAN &amp; PEMBUKUAN</div>}
            <section className="nav-group">
            <button className={`nav-group-toggle ${group.items.some((item) => item.label === active) ? 'group-active' : ''}`} aria-expanded={open} onClick={() => toggleGroup(group.label)}>
              <span className="nav-group-title"><group.icon size={15} /><span>{group.label}</span></span><ChevronDown size={15} className={open ? 'group-chevron expanded' : 'group-chevron'} />
            </button>
            {open && <div className="nav-group-items">{group.items.map((item) => {
              const Icon = item.icon
              return <button key={item.label} className={`nav-item ${active === item.label ? 'selected' : ''}`} onClick={() => { setActive(item.label); setMenuOpen(false) }}>
                <Icon size={17} /><span>{item.label}</span>
                {item.label === 'Verifikasi & Setoran Sales' && pendingCounts.sales > 0 && <span className="nav-badge">{pendingCounts.sales}</span>}
                {item.label === 'Verifikasi & Setoran Sales' && pendingCounts.payments > 0 && <span className="nav-badge payment-badge">{pendingCounts.payments}</span>}
                {active === item.label && <ChevronRight size={15} className="nav-arrow" />}
              </button>
            })}</div>}
            </section>
          </div>
        })}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-identity"><ShieldCheck size={16} /><div className="sidebar-account"><span>Masuk sebagai {roleLabels[role || ''] || 'Pengguna'}</span>{businessName&&<small title={businessName}>{businessName}</small>}</div></div><button className="sidebar-logout" type="button" onClick={onLogout}><LogOut size={16}/><span>Keluar</span></button></div>
    </aside>
    {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} aria-label="Tutup navigasi" />}
  </>
}
