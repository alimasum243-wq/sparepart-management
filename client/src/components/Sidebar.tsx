import { useEffect } from 'react'
import { LayoutDashboard, Package, ShoppingCart, Truck, ReceiptText, Wallet, BarChart3, X, ShieldCheck, ChevronRight, ChevronDown, ClipboardList, History, RotateCcw, Users } from 'lucide-react'

const postV1Enabled = import.meta.env.VITE_ENABLE_POST_V1 === 'true'

const navGroups = [
  { label: 'Barang & Stok', items: [
    { label: 'Produk & Persediaan', icon: Package },
    { label: 'Kartu Stok', icon: ClipboardList },
    { label: 'Histori Harga', icon: History },
    { label: 'Stock Opname & Adjustment', icon: ClipboardList },
  ]},
  { label: 'Pembelian', items: [
    { label: 'Pembelian', icon: ShoppingCart },
    { label: 'Piutang Retur Pemasok', icon: Users },
  ]},
  { label: 'Sales', items: [
    { label: 'Gudang Sales', icon: Truck },
    { label: 'Review & Setoran Sales', icon: ReceiptText },
    { label: 'Aging Piutang', icon: BarChart3 },
    { label: 'Audit Kanal Penjualan', icon: BarChart3 },
  ]},
  { label: 'Retur', items: [
    { label: 'Retur Transaksi', icon: RotateCcw },
    { label: 'Pengembalian Stok Sales', icon: Truck },
  ]},
  { label: 'Penjualan Eceran', items: [{ label: 'Kasir Retail', icon: ReceiptText }]},
  { label: 'Keuangan', items: [
    { label: 'Kas & Pengeluaran', icon: Wallet },
    { label: 'Kas, Modal & Transfer', icon: Wallet },
    { label: 'Rekonsiliasi Kas', icon: ClipboardList },
    ...(postV1Enabled ? [{ label: 'Rekonsiliasi Bank', icon: Wallet }] : []),
  ]},
  { label: 'Laporan', items: [
    { label: 'Histori Transaksi', icon: History },
    { label: 'Laporan', icon: BarChart3 },
    { label: 'Neraca', icon: BarChart3 },
    ...(postV1Enabled ? [{ label: 'Kontribusi Investor', icon: BarChart3 }] : []),
  ]},
  { label: 'Administrasi', items: [{ label: 'COA & Jurnal', icon: ClipboardList }]},
]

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
}

export default function Sidebar({ active, setActive, menuOpen, setMenuOpen, expandedGroups, setExpandedGroups, pendingCounts, businessName, role }: Props) {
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
        <button className={`nav-item nav-dashboard ${active === 'Dashboard' ? 'selected' : ''}`} onClick={() => { setActive('Dashboard'); setMenuOpen(false) }}>
          <LayoutDashboard size={18} /><span>Dashboard</span>{active === 'Dashboard' && <ChevronRight size={16} className="nav-arrow" />}
        </button>
        {navGroups.map((group) => {
          const open = expandedGroups.includes(group.label)
          return <section className="nav-group" key={group.label}>
            <button className={`nav-group-toggle ${group.items.some((item) => item.label === active) ? 'group-active' : ''}`} aria-expanded={open} onClick={() => toggleGroup(group.label)}>
              <span>{group.label}</span><ChevronDown size={15} className={open ? 'group-chevron expanded' : 'group-chevron'} />
            </button>
            {open && <div className="nav-group-items">{group.items.map((item) => {
              const Icon = item.icon
              return <button key={item.label} className={`nav-item ${active === item.label ? 'selected' : ''}`} onClick={() => { setActive(item.label); setMenuOpen(false) }}>
                <Icon size={17} /><span>{item.label}</span>
                {item.label === 'Review & Setoran Sales' && pendingCounts.sales > 0 && <span className="nav-badge">{pendingCounts.sales}</span>}
                {item.label === 'Review & Setoran Sales' && pendingCounts.payments > 0 && <span className="nav-badge payment-badge">{pendingCounts.payments}</span>}
                {active === item.label && <ChevronRight size={15} className="nav-arrow" />}
              </button>
            })}</div>}
          </section>
        })}
      </nav>
      <div className="sidebar-bottom"><ShieldCheck size={16} /><div className="sidebar-account"><span>Masuk sebagai {role||"pengguna"}</span>{businessName&&<small title={businessName}>{businessName}</small>}</div></div>
    </aside>
    {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} aria-label="Tutup navigasi" />}
  </>
}
