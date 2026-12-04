
export const money = (n:number) => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n)||0)
export const csvCell = (v:unknown) => { const s=String(v??''); const safe=typeof v==='string'&&/^[=+\-@\t\r]/.test(s.trimStart())?`'${s}`:s; return `"${safe.replaceAll('"','""')}"`; }
export const downloadCsv = (filename:string,csv:string) => { const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8;'})); const a=document.createElement('a'); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url); }
export const escapeHtml = (value:unknown) => String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const printHtml = (title: string, body: string) => {
  document.querySelector(".print-document")?.remove();
  const previousTitle = document.title;
  const printRoot = document.createElement("main");
  printRoot.className = "print-document";
  printRoot.innerHTML = `<div class="print-brand"><img src="/brand/sparepart-enzonic.png" alt="Sparepart Enzonic" /></div>${body}`;
  const cleanup = () => {
    printRoot.remove();
    document.body.classList.remove("is-printing");
    document.title = previousTitle;
    window.removeEventListener("afterprint", cleanup);
  };
  document.body.appendChild(printRoot);
  document.body.classList.add("is-printing");
  document.title = title;
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
};
export const today = () => new Date().toLocaleDateString('en-CA')
export const datetimeLocalNow=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
export const datetimeLocalToUtcSql=(value:string)=>new Date(value).toISOString().slice(0,19).replace('T',' ')
export const displayUtcSqlDateTime=(value:any)=>{if(!value)return '—';const raw=value instanceof Date?value.toISOString():String(value);const normalized=/([zZ]|[+-]\d{2}:?\d{2})$/.test(raw)?raw:raw.replace(' ','T')+'Z';const parsed=new Date(normalized);return Number.isNaN(parsed.getTime())?'—':parsed.toLocaleString('id-ID')};


export const splitMoneyParts = (value:number|string) => {
  const formatted = money(Number(value) || 0);
  const match = formatted.match(/^(.*?)([\d.]+)$/u);
  return { prefix: (match?.[1] || 'Rp').trim(), amount: match?.[2] || '0' };
};

export const formatDateIndonesia = (value:string|Date) => {
  const parsed = value instanceof Date ? value : new Date(`${value.slice(0,10)}T12:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return 'Tanggal tidak tersedia';
  const formatted = new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(parsed);
  return `Per ${formatted.charAt(0).toUpperCase()}${formatted.slice(1)}`;
};

const DOC_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Konsep", POSTED: "Tercatat", CANCELLED: "Dibatalkan",
  SUBMITTED: "Menunggu Diperiksa", PENDING: "Menunggu Verifikasi",
  APPROVED: "Disetujui", REJECTED: "Ditolak", OPEN: "Belum Lunas",
  SETTLED: "Lunas", CLOSED: "Lunas",
};
const ADJUSTMENT_TYPE_LABELS: Record<string, string> = {
  OPNAME: "Hitung Stok Fisik (Opname)", OPENING: "Saldo Awal Stok",
  LOSS: "Barang Hilang", DAMAGE: "Pindah ke Barang Rusak",
  WRITE_OFF: "Hapus Stok Rusak",
};
export const formatDocStatus = (status: unknown) => {
  const value = String(status ?? "").trim().toUpperCase();
  return DOC_STATUS_LABELS[value] ?? (value ? value.replaceAll("_", " ") : "—");
};
export const formatAdjustmentType = (type: unknown) => {
  const value = String(type ?? "").trim().toUpperCase();
  return ADJUSTMENT_TYPE_LABELS[value] ?? (value ? value.replaceAll("_", " ") : "—");
};
