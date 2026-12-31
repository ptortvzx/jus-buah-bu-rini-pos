import { useEffect, useRef } from 'react';
import { formatDateTimeWIB, formatRupiah } from '../lib/format';
import { BanIcon, PrinterIcon, XIcon } from './Icons';

export default function TransactionDetailModal({
  transaction,
  isAdmin,
  onRequestVoid,
  onRequestPrint,
  onClose,
}) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!transaction) return undefined;
    closeBtnRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [transaction, onClose]);

  if (!transaction) return null;

  const isVoided = transaction.status === 'batal';
  const items = transaction.transaction_items ?? [];
  const cashierLabel = transaction.cashier?.full_name
    ? `${transaction.cashier.full_name} (@${transaction.cashier.username})`
    : '-';
  const subtotalRp = transaction.subtotal_rp ?? transaction.total_rp;
  const discountPercent = transaction.discount_percent ?? 0;
  const discountRp = transaction.discount_rp ?? 0;

  return (
    <div
      className="print-hide fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-card border border-border-hairline bg-canvas shadow-elevation-2">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="tx-detail-title"
                className="text-[18px] font-semibold text-text-primary"
              >
                Detail Transaksi
              </h2>
              <span
                className={`rounded-pill px-2.5 py-0.5 text-[12px] font-medium ${
                  isVoided
                    ? 'bg-error-bg text-error-text'
                    : 'bg-success-bg text-success-text'
                }`}
              >
                {isVoided ? 'Batal' : 'Lunas'}
              </span>
            </div>
            <p className="money-tabular mt-1 text-[13px] font-medium text-text-secondary">
              {transaction.tx_number}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup detail transaksi"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-text-muted transition-[background-color,color] duration-150 hover:bg-canvas-soft hover:text-text-primary"
          >
            <XIcon size={18} />
          </button>
        </div>

        {/* Isi scrollable */}
        <div className="overflow-y-auto px-5 py-5 sm:px-6">
          {/* Metadata */}
          <dl className="grid grid-cols-1 gap-3 rounded-compact border border-border-hairline bg-canvas-soft px-4 py-3 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="text-text-muted-soft">Waktu</dt>
              <dd className="money-tabular mt-0.5 font-medium text-text-primary">
                {formatDateTimeWIB(transaction.created_at)}
              </dd>
            </div>
            {isAdmin && (
              <div>
                <dt className="text-text-muted-soft">Kasir</dt>
                <dd className="mt-0.5 truncate font-medium text-text-primary">
                  {cashierLabel}
                </dd>
              </div>
            )}
          </dl>

          {/* Info pembatalan jika batal */}
          {isVoided && (
            <div className="mt-4 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text">
              <p className="font-medium">Transaksi dibatalkan</p>
              <p className="mt-0.5">Alasan: {transaction.void_reason || '-'}</p>
              {transaction.voided_at && (
                <p className="money-tabular mt-0.5 text-[12px]">
                  Waktu batal: {formatDateTimeWIB(transaction.voided_at)}
                </p>
              )}
              {isAdmin && transaction.voider?.full_name && (
                <p className="mt-0.5 text-[12px]">
                  Oleh: {transaction.voider.full_name} (@{transaction.voider.username})
                </p>
              )}
            </div>
          )}

          {/* Tabel Snapshot Item */}
          <div className="mt-5">
            <h3 className="mb-2 text-[13px] font-medium text-text-secondary">
              Rincian Item
            </h3>
            <div className="overflow-x-auto rounded-compact border border-border-hairline">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border-hairline bg-canvas-soft text-[12px] font-medium text-text-muted-soft">
                    <th className="px-3.5 py-2">Produk &amp; Varian</th>
                    <th className="px-3.5 py-2 text-right">Harga</th>
                    <th className="px-3.5 py-2 text-right">Qty</th>
                    <th className="px-3.5 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3.5 py-4 text-center text-text-muted"
                      >
                        Tidak ada data item.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-text-primary">
                            {item.product_name_snapshot}
                          </p>
                          <p className="text-[12px] text-text-muted">
                            {item.variant_name_snapshot}
                          </p>
                        </td>
                        <td className="money-tabular px-3.5 py-2.5 text-right text-text-secondary">
                          {formatRupiah(item.unit_price_rp_snapshot)}
                        </td>
                        <td className="money-tabular px-3.5 py-2.5 text-right text-text-secondary">
                          {item.qty}
                        </td>
                        <td className="money-tabular px-3.5 py-2.5 text-right font-medium text-text-primary">
                          {formatRupiah(item.subtotal_rp)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ringkasan Pembayaran */}
          <dl className="mt-5 divide-y divide-border-hairline rounded-compact border border-border-hairline bg-canvas-soft px-4 text-[14px]">
            {discountRp > 0 && (
              <>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-text-muted-soft">Subtotal</dt>
                  <dd className="money-tabular text-text-secondary">
                    {formatRupiah(subtotalRp)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-success-text">
                    Diskon ({discountPercent}%)
                  </dt>
                  <dd className="money-tabular text-success-text">
                    -{formatRupiah(discountRp)}
                  </dd>
                </div>
              </>
            )}
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-medium text-text-secondary">Total</dt>
              <dd className="money-tabular text-[16px] font-semibold text-text-primary">
                {formatRupiah(transaction.total_rp)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-text-muted-soft">Uang diterima</dt>
              <dd className="money-tabular font-medium text-text-primary">
                {formatRupiah(transaction.cash_received_rp)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-text-muted-soft">Kembalian</dt>
              <dd className="money-tabular font-medium text-success-text">
                {formatRupiah(transaction.change_rp)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline bg-canvas px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && !isVoided && onRequestVoid && (
              <button
                type="button"
                onClick={() => onRequestVoid(transaction)}
                className="inline-flex h-11 items-center gap-2 rounded-pill border border-error-border bg-canvas px-4 text-[14px] font-medium text-error-text transition-[background-color] duration-150 hover:bg-error-bg"
              >
                <BanIcon size={16} />
                <span>Batalkan</span>
              </button>
            )}
            {onRequestPrint && (
              <button
                type="button"
                onClick={() => onRequestPrint(transaction)}
                className="inline-flex h-11 items-center gap-2 rounded-pill border border-border-input bg-canvas px-4 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
              >
                <PrinterIcon size={16} />
                <span>Cetak Struk</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
