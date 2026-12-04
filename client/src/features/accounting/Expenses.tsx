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

export function Expenses({ token }: { token: string }) {
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState("Operasional");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [cashId, setCashId] = useState("");
  const [cashAccounts, setCashAccounts] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    request("/api/cash-management", token)
      .then((d) => {
        setCashAccounts(d.accounts || []);
        if (!cashId && d.accounts?.length) {
          const preferred =
            d.accounts.find((a: any) => a.account_type === "CASH") ||
            d.accounts.find((a: any) => a.account_type === "BANK");
          if (preferred) {
            setCashId(String(preferred.id));
            setMethod(preferred.account_type);
          }
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat akun kas/bank"));
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await request("/api/expenses", token, {
        method: "POST",
        body: JSON.stringify({
          expense_date: date,
          category,
          description,
          amount: Number(amount),
          payment_method: method,
          cash_account_id: Number(cashId),
        }),
      });
      setMessage(`${d.message} Nomor: ${d.expense_code}`);
      setAmount("");
      setDescription("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencatat pengeluaran");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel purchase-panel">
      <div className="form-section-title">
        <span>01</span>
        <div>
          <h3>Catat pengeluaran usaha</h3>
          <p>Transaksi akan membentuk jurnal beban dan mengurangi kas/bank</p>
        </div>
      </div>
      {error && <div className="form-alert error-alert">{error}</div>}
      {message && <div className="form-alert success-alert">{message}</div>}
      <form onSubmit={submit} className="form-grid">
        <label className="field">
          Tanggal *
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="field">
          Kategori *
          <input value={category} onChange={(e) => setCategory(e.target.value)} required />
        </label>
        <label className="field">
          Nominal *
          <input
            type="number"
            min="1"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Sumber pembayaran
          <select
            value={method}
            onChange={(e) => {
              const next = e.target.value;
              setMethod(next);
              const match = cashAccounts.find((a) => a.account_type === next);
              setCashId(match ? String(match.id) : "");
            }}
          >
            <option value="CASH">Kas</option>
            <option value="BANK">Bank</option>
          </select>
        </label>
        <label className="field">
          Akun kas/bank
          <select value={cashId} onChange={(e) => setCashId(e.target.value)} required>
            {cashAccounts
              .filter((a) => a.account_type === method)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name}
                </option>
              ))}
          </select>
        </label>
        <label className="field full-field">
          Keterangan
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <p className="form-helper-note">Periksa tanggal, kategori, dan nominal. Setelah disimpan, saldo kas langsung diperbarui.</p>
        <button className="primary-button" disabled={busy || !cashId}>
          {busy ? "Menyimpan..." : "Simpan pengeluaran"}
        </button>
      </form>
    </section>
  );
}
