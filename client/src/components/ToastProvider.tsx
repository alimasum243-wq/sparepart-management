import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, X, XCircle } from "lucide-react";
type ToastKind = "success" | "error";
type Toast = { id: number; kind: ToastKind; message: string };
type ToastApi = { success: (message: string) => void; error: (message: string) => void };
const ToastContext = createContext<ToastApi | null>(null);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const remove = useCallback((id: number) => { setToasts((current) => current.filter((toast) => toast.id !== id)); }, []);
  const push = useCallback((kind: ToastKind, message: string) => {
    const id = ++nextId.current;
    setToasts((current) => [...current.slice(-3), { id, kind, message }]);
    if (kind === "success") window.setTimeout(() => remove(id), 4200);
  }, [remove]);
  const api = useMemo<ToastApi>(() => ({ success: (message) => push("success", message), error: (message) => push("error", message) }), [push]);
  return <ToastContext.Provider value={api}>
    {children}
    <div className="toast-viewport" aria-label="Notifikasi" aria-live="polite">
      {toasts.map((toast) => <div key={toast.id} className={"toast toast-" + toast.kind} role="status">
        {toast.kind === "success" ? <CheckCircle2 size={18} aria-hidden="true" /> : <XCircle size={18} aria-hidden="true" />}
        <span>{toast.message}</span>
        <button type="button" onClick={() => remove(toast.id)} aria-label="Tutup notifikasi" title="Tutup"><X size={16} /></button>
      </div>)}
    </div>
  </ToastContext.Provider>;
}
export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast harus digunakan di dalam ToastProvider.");
  return context;
}