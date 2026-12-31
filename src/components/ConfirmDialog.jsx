import { useEffect, useRef } from 'react';
import { AlertCircleIcon, XIcon } from './Icons';

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  tone = 'danger',
  loading = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelBtnRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !loading) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const confirmClasses =
    tone === 'danger'
      ? 'bg-error-border text-on-primary hover:bg-error-text'
      : 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-press';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="w-full max-w-[440px] rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-2 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2
            id="confirm-dialog-title"
            className="text-[18px] font-medium leading-snug text-text-primary"
          >
            {title}
          </h2>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-text-muted transition-[background-color,color] duration-150 hover:bg-canvas-soft hover:text-text-primary disabled:opacity-50"
          >
            <XIcon size={18} />
          </button>
        </div>

        <p className="mt-2.5 text-[14px] leading-relaxed text-text-secondary">
          {description}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
          >
            <AlertCircleIcon size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex h-11 items-center justify-center rounded-pill px-5 text-[14px] font-medium transition-[background-color] duration-150 disabled:bg-disabled-bg disabled:text-disabled-text ${confirmClasses}`}
          >
            {loading ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
