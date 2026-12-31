import { useEffect, useState } from 'react';
import { formatRupiah } from '../lib/format';
import { AlertCircleIcon, XIcon } from './Icons';

export default function VoidTransactionModal({
  open,
  transaction,
  submitting = false,
  serverError = '',
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason('');
    setValidationError('');
  }, [open, transaction?.id]);

  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onCancel]);

  if (!open || !transaction) return null;

  const errorMessage = validationError || serverError;

  function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const cleaned = reason.trim();
    if (!cleaned) {
      setValidationError('Alasan pembatalan wajib diisi.');
      return;
    }

    setValidationError('');
    onConfirm(cleaned);
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--scrim)] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="void-tx-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
    >
      <div className="w-full max-w-[460px] rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-2 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="void-tx-title"
              className="text-[18px] font-semibold text-text-primary"
            >
              Batalkan Transaksi?
            </h2>
            <p className="money-tabular mt-0.5 text-[13px] font-medium text-text-secondary">
              {transaction.tx_number} · {formatRupiah(transaction.total_rp)}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Tutup konfirmasi batal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-text-muted transition-[background-color,color] duration-150 hover:bg-canvas-soft hover:text-text-primary disabled:opacity-50"
          >
            <XIcon size={18} />
          </button>
        </div>

        <div className="mt-4 rounded-compact border border-warning-border bg-warning-bg px-4 py-3 text-[13px] leading-relaxed text-warning-text">
          Stok dari <strong>{transaction.totalItems} item</strong> pada transaksi
          ini akan dikembalikan otomatis ke produk terkait. Transaksi yang sudah
          dibatalkan tidak dapat diaktifkan kembali.
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="void-reason"
              className="text-[14px] font-medium text-text-secondary"
            >
              Alasan Pembatalan <span className="text-error-text">*</span>
            </label>
            <textarea
              id="void-reason"
              rows={3}
              autoFocus
              disabled={submitting}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError('');
              }}
              placeholder="contoh: Salah input pesanan atau pembeli membatalkan"
              className="w-full rounded-input border border-border-input bg-canvas px-3.5 py-2.5 text-[14px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
            >
              <AlertCircleIcon size={16} className="mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:opacity-60"
            >
              Kembali
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center rounded-pill bg-error-border px-5 text-[14px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-error-text disabled:bg-disabled-bg disabled:text-disabled-text"
            >
              {submitting ? 'Membatalkan…' : 'Ya, Batalkan Transaksi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
