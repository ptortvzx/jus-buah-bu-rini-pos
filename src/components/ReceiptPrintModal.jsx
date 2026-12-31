import { useEffect, useRef } from 'react';
import { formatDateTimeWIB, formatRupiah } from '../lib/format';
import { PrinterIcon, XIcon } from './Icons';

/**
 * Preview & cetak struk via browser (window.print()).
 * Elemen #receipt-print-area diisolasi melalui @media print di index.css
 * dan memakai token primitive Light agar selalu rapi hitam-putih saat dicetak.
 */
export default function ReceiptPrintModal({ receipt, onClose }) {
  const printBtnRef = useRef(null);

  useEffect(() => {
    if (!receipt) return undefined;
    printBtnRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const subtotalRp = receipt.subtotal_rp ?? receipt.total_rp;
  const discountPercent = receipt.discount_percent ?? 0;
  const discountRp = receipt.discount_rp ?? 0;
  const items = receipt.items ?? [];

  return (
    <div
      className="receipt-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-[var(--scrim)] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="receipt-modal-shell flex max-h-[92dvh] w-full max-w-[380px] flex-col overflow-hidden rounded-card border border-border-hairline bg-canvas shadow-elevation-2">
        <div className="print-hide flex items-center justify-between border-b border-border-hairline px-5 py-3.5">
          <h2
            id="receipt-modal-title"
            className="text-[16px] font-semibold text-text-primary"
          >
            Pratinjau Struk
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau struk"
            className="flex h-11 w-11 items-center justify-center rounded-pill text-text-muted transition-[background-color,color] duration-150 hover:bg-canvas-soft hover:text-text-primary"
          >
            <XIcon size={18} />
          </button>
        </div>

        {/* Area kertas struk: memakai token primitive agar tetap hitam-putih di Mode Gelap & saat cetak */}
        <div className="overflow-y-auto bg-canvas-soft p-4">
          <article
            id="receipt-print-area"
            className="mx-auto w-full max-w-[300px] rounded-compact border border-border-hairline bg-[var(--prim-base-white)] p-4 font-mono text-[12px] leading-relaxed text-[var(--prim-gray-light-950)]"
          >
            <div className="text-center">
              <p className="text-[14px] font-bold tracking-tight">
                Jus buah bu rini
              </p>
              <p className="text-[11px] text-[var(--prim-gray-light-600)]">
                Struk Pembayaran
              </p>
            </div>

            <div className="my-3 border-t border-dashed border-[var(--prim-gray-light-400)]" />

            <div className="space-y-0.5 text-[11px]">
              <div className="flex justify-between gap-2">
                <span>No.</span>
                <span className="money-tabular font-semibold">{receipt.tx_number}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Waktu</span>
                <span className="money-tabular text-right">
                  {formatDateTimeWIB(receipt.created_at)}
                </span>
              </div>
              {receipt.cashier_name && (
                <div className="flex justify-between gap-2">
                  <span>Kasir</span>
                  <span className="truncate text-right">{receipt.cashier_name}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span>Status</span>
                <span className="font-semibold">
                  {receipt.status === 'batal' ? 'BATAL' : 'LUNAS'}
                </span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-[var(--prim-gray-light-400)]" />

            <ul className="space-y-2">
              {items.map((item, idx) => (
                <li key={item.id ?? idx}>
                  <div className="font-medium">
                    {item.product_name_snapshot} ({item.variant_name_snapshot})
                  </div>
                  <div className="money-tabular flex justify-between text-[11px] text-[var(--prim-gray-light-800)]">
                    <span>
                      {item.qty} x {formatRupiah(item.unit_price_rp_snapshot)}
                    </span>
                    <span>{formatRupiah(item.subtotal_rp)}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="my-3 border-t border-dashed border-[var(--prim-gray-light-400)]" />

            <div className="money-tabular space-y-1">
              {discountRp > 0 && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span>Subtotal</span>
                    <span>{formatRupiah(subtotalRp)}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Diskon ({discountPercent}%)</span>
                    <span>-{formatRupiah(discountRp)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-[13px] font-bold">
                <span>Total</span>
                <span>{formatRupiah(receipt.total_rp)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Tunai</span>
                <span>{formatRupiah(receipt.cash_received_rp)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Kembalian</span>
                <span>{formatRupiah(receipt.change_rp)}</span>
              </div>
            </div>

            {receipt.status === 'batal' && receipt.void_reason && (
              <>
                <div className="my-3 border-t border-dashed border-[var(--prim-gray-light-400)]" />
                <p className="text-[11px]">Alasan batal: {receipt.void_reason}</p>
              </>
            )}

            <div className="my-3 border-t border-dashed border-[var(--prim-gray-light-400)]" />
            <p className="text-center text-[11px] text-[var(--prim-gray-light-600)]">
              Terima kasih telah berbelanja!
            </p>
          </article>
        </div>

        <div className="print-hide flex flex-wrap items-center justify-end gap-2.5 border-t border-border-hairline bg-canvas px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
          >
            Tutup
          </button>
          <button
            ref={printBtnRef}
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-11 items-center gap-2 rounded-pill bg-primary px-5 text-[14px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press"
          >
            <PrinterIcon size={16} />
            <span>Cetak Struk</span>
          </button>
        </div>
      </div>
    </div>
  );
}
