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
  type LucideIcon,
} from "lucide-react";
import { API, request } from "../../services/api.js";
import SearchableProductSelect from "../../components/SearchableProductSelect.js";
import ActionModal from "../../components/ActionModal.js";
import { useToast } from "../../components/ToastProvider.js";
import { parseBankCsv } from "../../services/bank-csv.js";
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

export function Accounting({ token }: { token: string }) {
  const toast = useToast();
  const [from, setFrom] = useState(() =>
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA"),
  );
  const [to, setTo] = useState(today()),
    [data, setData] = useState<any | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [date, setDate] = useState(today()),
    [desc, setDesc] = useState(""),
    [lines, setLines] = useState([
      { account_id: "", debit: "", credit: "", description: "" },
      { account_id: "", debit: "", credit: "", description: "" },
    ]);
  const [closeStart, setCloseStart] = useState(() =>
      new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString("en-CA"),
    ),
    [closeEnd, setCloseEnd] = useState(today()),
    [closeNote, setCloseNote] = useState("");
  const [actionModal, setActionModal] = useState<"journal" | "close-period" | null>(null);
  async function load() {
    setLoading(true);
    setError("");
    try {
      const d = await request(`/api/accounting/overview?from=${from}&to=${to}`, token);
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan akuntansi");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [from, to]);
  const debitTotal = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0),
    creditTotal = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  async function postJournal(e: FormEvent) {
    e.preventDefault();
    if (
      !desc.trim() ||
      lines.some((l) => !l.account_id) ||
      debitTotal <= 0 ||
      Math.abs(debitTotal - creditTotal) > 0.009
    ) {
      setError("Jurnal wajib memiliki keterangan, akun lengkap, dan debit/kredit seimbang.");
      return;
    }
    setActionModal("journal");
  }
  async function confirmJournal() {
    setActionModal(null);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/manual-journals", token, {
        method: "POST",
        body: JSON.stringify({
          journal_date: date,
          description: desc,
          lines: lines.map((l) => ({
            account_id: Number(l.account_id),
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            description: l.description || desc,
          })),
        }),
      });
      setMessage(`${d.message} Nomor ${d.journal_code}`); toast.success(`${d.message} Nomor ${d.journal_code}`);
      setDesc("");
      setLines([
        { account_id: "", debit: "", credit: "", description: "" },
        { account_id: "", debit: "", credit: "", description: "" },
      ]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memposting jurnal"); toast.error(e instanceof Error ? e.message : "Gagal memposting jurnal");
    }
  }
  async function closePeriod(e: FormEvent) {
    e.preventDefault();
    setActionModal("close-period");
  }
  async function confirmClosePeriod() {
    setActionModal(null);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/accounting-periods/close", token, {
        method: "POST",
        body: JSON.stringify({ period_start: closeStart, period_end: closeEnd, note: closeNote }),
      });
      setMessage(d.message); toast.success(d.message);
      setCloseNote("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menutup periode");
    }
  }
  return (
    <section className="panel purchase-panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">PEMBUKUAN & AUDIT</span>
          <h2>Daftar akun (COA) dan jurnal umum</h2>
          <p>Saldo akun per tanggal, jurnal posted, jurnal manual, dan penguncian periode.</p>
        </div>
        <button className="secondary-button" onClick={load}>
          <RefreshCw size={15} /> Muat ulang
        </button>
      </div>
      <div className="form-grid">
        <label className="field">
          Jurnal mulai
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          Jurnal sampai
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && <div className="form-alert success-alert">{message}</div>}
      <h3>Daftar akun dan neraca saldo (sampai tanggal)</h3>
      {loading ? (
        <p>Memuat…</p>
      ) : (
        data && (
          <div className="table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Nama akun</th>
                  <th>Jenis</th>
                  <th>Debit</th>
                  <th>Kredit</th>
                  <th>Saldo debit/kredit</th>
                </tr>
              </thead>
              <tbody>
                {data.balances.map((a: any) => (
                  <tr key={a.id}>
                    <td>{a.account_code}</td>
                    <td>{a.account_name}</td>
                    <td>{a.account_type}</td>
                    <td>{money(Number(a.debit_total))}</td>
                    <td>{money(Number(a.credit_total))}</td>
                    <td>{money(Number(a.net_debit))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      <h3>Jurnal umum</h3>
      {data?.journals?.length ? (
        <div className="table-wrap">
          <table className="product-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nomor jurnal</th>
                <th>Sumber</th>
                <th>Keterangan / akun</th>
                <th>Debit</th>
                <th>Kredit</th>
              </tr>
            </thead>
            <tbody>
              {data.journals.flatMap((j: any) =>
                j.lines.map((l: any, i: number) => (
                  <tr key={`${j.id}-${l.account_id}-${i}`}>
                    <td>{i === 0 ? String(j.journal_date).slice(0, 10) : ""}</td>
                    <td>{i === 0 ? j.journal_code : ""}</td>
                    <td>{i === 0 ? j.source_type : ""}</td>
                    <td>
                      {l.account_code} — {l.account_name}
                      <small>{l.description || j.description}</small>
                    </td>
                    <td>{Number(l.debit) > 0 ? money(Number(l.debit)) : ""}</td>
                    <td>{Number(l.credit) > 0 ? money(Number(l.credit)) : ""}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Belum ada jurnal pada rentang tanggal ini.</p>
      )}
      <h3>Jurnal manual / penyesuaian</h3>
      <div className="notice">
        Akun kas/bank, persediaan, piutang, dan utang tidak tersedia di jurnal manual. Gunakan modul
        transaksi terkait agar saldo subledger dan buku besar tetap cocok.
      </div>
      <form onSubmit={postJournal}>
        <label className="field">
          Tanggal jurnal
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="field">
          Keterangan
          <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1000} required />
        </label>
        {lines.map((l, i) => (
          <div className="item-fields" key={i}>
            <label className="field">
              Akun
              <select
                value={l.account_id}
                onChange={(e) =>
                  setLines((a) =>
                    a.map((x, j) => (j === i ? { ...x, account_id: e.target.value } : x)),
                  )
                }
                required
              >
                <option value="">Pilih akun</option>
                {data?.accounts
                  ?.filter(
                    (a: any) =>
                      Number(a.is_active) === 1 &&
                      !(
                        /^(?:110|111)\d$/.test(String(a.account_code)) ||
                        ["1200", "1300", "2100", "2200"].includes(String(a.account_code))
                      ),
                  )
                  .map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.account_code} — {a.account_name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Debit
              <input
                type="number"
                min="0"
                step="0.01"
                value={l.debit}
                onChange={(e) =>
                  setLines((a) =>
                    a.map((x, j) =>
                      j === i
                        ? { ...x, debit: e.target.value, credit: e.target.value ? "0" : "" }
                        : x,
                    ),
                  )
                }
              />
            </label>
            <label className="field">
              Kredit
              <input
                type="number"
                min="0"
                step="0.01"
                value={l.credit}
                onChange={(e) =>
                  setLines((a) =>
                    a.map((x, j) =>
                      j === i
                        ? { ...x, credit: e.target.value, debit: e.target.value ? "0" : "" }
                        : x,
                    ),
                  )
                }
              />
            </label>
            <button
              type="button"
              className="remove-button"
              onClick={() => setLines((a) => (a.length <= 2 ? a : a.filter((_, j) => j !== i)))}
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
              setLines((a) => [...a, { account_id: "", debit: "", credit: "", description: "" }])
            }
          >
            Tambah baris
          </button>
          <strong>
            Debit {money(debitTotal)} · Kredit {money(creditTotal)}
          </strong>
        </div>
        <button className="primary-button" disabled={!data}>
          Posting jurnal manual
        </button>
      </form>
      <h3>Penguncian periode akuntansi</h3>
      <form onSubmit={closePeriod} className="form-grid">
        <label className="field">
          Mulai
          <input
            type="date"
            value={closeStart}
            onChange={(e) => setCloseStart(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Sampai
          <input
            type="date"
            value={closeEnd}
            onChange={(e) => setCloseEnd(e.target.value)}
            required
          />
        </label>
        <label className="field full-field">
          Catatan
          <input
            value={closeNote}
            onChange={(e) => setCloseNote(e.target.value)}
            maxLength={1000}
          />
        </label>
        <button className="primary-button">Kunci periode</button>
      </form>
      {data?.periods?.length > 0 && (
        <div className="table-wrap">
          <table className="product-table">
            <thead>
              <tr>
                <th>Mulai</th>
                <th>Sampai</th>
                <th>Status</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {data.periods.map((p: any, i: number) => (
                <tr key={i}>
                  <td>{String(p.period_start).slice(0, 10)}</td>
                  <td>{String(p.period_end).slice(0, 10)}</td>
                  <td>{p.status}</td>
                  <td>{p.note || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="notice">
        Penguncian periode ini mencegah posting transaksi baru ke tanggal yang sudah ditutup. Ini
        belum membuat jurnal penutup laba-rugi atau rekonsiliasi bank.
      </div>
  <ActionModal open={actionModal!==null} title={actionModal==="journal"?"Posting jurnal manual":"Kunci periode akuntansi"} description={actionModal==="journal"?<>Jurnal sebesar <strong>{money(debitTotal)}</strong> akan langsung masuk pembukuan.</>:<>Periode <strong>{closeStart} s.d. {closeEnd}</strong> akan dikunci. Transaksi dan jurnal baru pada rentang tersebut akan ditolak.</>} busy={false} confirmLabel={actionModal==="journal"?"Posting jurnal":"Kunci periode"} onClose={()=>setActionModal(null)} onConfirm={actionModal==="journal"?confirmJournal:confirmClosePeriod}/>
    </section>
  );
}

export { Dashboard } from "./Dashboard.js";
