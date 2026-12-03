import { useEffect, useRef, type ReactNode } from "react";

type ActionModalProps = {
  open: boolean;
  title: string;
  description?: ReactNode;
  busy?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  tone?: "primary" | "danger";
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
};

export default function ActionModal({
  open,
  title,
  description,
  busy = false,
  confirmLabel = "Konfirmasi",
  cancelLabel = "Batal",
  confirmDisabled = false,
  tone = "primary",
  onConfirm,
  onClose,
  children,
}: ActionModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const focusTarget = panelRef.current?.querySelector<HTMLElement>(
      "[data-modal-autofocus], input, textarea, select, button",
    );
    focusTarget?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="action-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="action-modal-title"
        aria-describedby={description ? "action-modal-description" : undefined}
      >
        <div className="action-modal-header">
          <h2 id="action-modal-title">{title}</h2>
          {!busy && (
            <button
              type="button"
              className="modal-close-button"
              aria-label="Tutup"
              onClick={onClose}
            >
              ×
            </button>
          )}
        </div>
        {description && (
          <div id="action-modal-description" className="action-modal-description">
            {description}
          </div>
        )}
        {children && <div className="action-modal-body">{children}</div>}
        <div className="action-modal-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={onClose}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-modal-autofocus
            className={tone === "danger" ? "danger-button" : "primary-button"}
            disabled={busy || confirmDisabled}
            onClick={onConfirm}
          >
            {busy ? "Memproses..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
