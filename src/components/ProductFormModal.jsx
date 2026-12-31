import { useEffect, useState } from 'react';
import { formatRupiah, parseNonNegativeInt } from '../lib/format';
import { AlertCircleIcon, XIcon } from './Icons';

const MODE_TITLES = {
  'create-product': 'Tambah Produk Baru',
  'edit-product': 'Ubah Nama Produk',
  'create-variant': 'Tambah Varian Baru',
  'edit-variant': 'Ubah Varian',
};

/**
 * Modal serbaguna untuk tambah/ubah produk & varian.
 * mode: 'create-product' | 'edit-product' | 'create-variant' | 'edit-variant'
 */
export default function ProductFormModal({
  open,
  mode,
  product = null,
  variant = null,
  submitting = false,
  serverError = '',
  onSubmit,
  onClose,
}) {
  const [productName, setProductName] = useState('');
  const [variantName, setVariantName] = useState('Regular');
  const [priceInput, setPriceInput] = useState('');
  const [stockInput, setStockInput] = useState('0');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!open) return;
    setValidationError('');

    if (mode === 'create-product') {
      setProductName('');
      setVariantName('Regular');
      setPriceInput('');
      setStockInput('0');
    } else if (mode === 'edit-product') {
      setProductName(product?.name ?? '');
    } else if (mode === 'create-variant') {
      setProductName(product?.name ?? '');
      setVariantName('');
      setPriceInput('');
      setStockInput('0');
    } else if (mode === 'edit-variant') {
      setProductName(product?.name ?? '');
      setVariantName(variant?.variant_name ?? '');
      setPriceInput(variant ? String(variant.price_rp) : '');
      setStockInput(variant ? String(variant.stock) : '0');
    }
  }, [open, mode, product, variant]);

  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const showProductNameInput = mode === 'create-product' || mode === 'edit-product';
  const showVariantFields =
    mode === 'create-product' || mode === 'create-variant' || mode === 'edit-variant';

  const parsedPricePreview = /^\d+$/.test(priceInput.trim())
    ? formatRupiah(Number(priceInput.trim()))
    : null;

  const errorMessage = validationError || serverError;

  function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const payload = {};

    if (showProductNameInput) {
      const cleanedName = productName.trim();
      if (!cleanedName) {
        setValidationError('Nama produk wajib diisi.');
        return;
      }
      payload.productName = cleanedName;
    }

    if (showVariantFields) {
      const cleanedVariant = variantName.trim();
      if (!cleanedVariant) {
        setValidationError('Nama varian wajib diisi (contoh: Regular atau Large).');
        return;
      }
      const priceResult = parseNonNegativeInt(priceInput, 'Harga');
      if (priceResult.error) {
        setValidationError(priceResult.error);
        return;
      }
      const stockResult = parseNonNegativeInt(stockInput, 'Stok');
      if (stockResult.error) {
        setValidationError(stockResult.error);
        return;
      }
      payload.variantName = cleanedVariant;
      payload.priceRp = priceResult.value;
      payload.stock = stockResult.value;
    }

    setValidationError('');
    onSubmit(payload);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-[460px] rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-2 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="product-form-title"
              className="text-[18px] font-medium leading-snug text-text-primary"
            >
              {MODE_TITLES[mode] || 'Form Produk'}
            </h2>
            {(mode === 'create-variant' || mode === 'edit-variant') && product?.name && (
              <p className="mt-0.5 text-[13px] text-text-muted">
                Produk: <span className="font-medium text-text-secondary">{product.name}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup form"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-text-muted transition-[background-color,color] duration-150 hover:bg-canvas-soft hover:text-text-primary disabled:opacity-50"
          >
            <XIcon size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
          {showProductNameInput && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="product-name"
                className="text-[14px] font-medium text-text-secondary"
              >
                Nama Produk
              </label>
              <input
                id="product-name"
                type="text"
                autoFocus
                disabled={submitting}
                value={productName}
                onChange={(e) => {
                  setProductName(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder="contoh: Jus Mangga"
                className="h-11 w-full rounded-input border border-border-input bg-canvas px-3.5 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
              />
            </div>
          )}

          {showVariantFields && (
            <>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="variant-name"
                  className="text-[14px] font-medium text-text-secondary"
                >
                  Nama Varian
                </label>
                <input
                  id="variant-name"
                  type="text"
                  autoFocus={!showProductNameInput}
                  disabled={submitting}
                  value={variantName}
                  onChange={(e) => {
                    setVariantName(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                  placeholder="contoh: Regular atau Large"
                  className="h-11 w-full rounded-input border border-border-input bg-canvas px-3.5 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="variant-price"
                    className="text-[14px] font-medium text-text-secondary"
                  >
                    Harga (Rp)
                  </label>
                  <input
                    id="variant-price"
                    type="text"
                    inputMode="numeric"
                    disabled={submitting}
                    value={priceInput}
                    onChange={(e) => {
                      setPriceInput(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder="contoh: 12000"
                    className="money-tabular h-11 w-full rounded-input border border-border-input bg-canvas px-3.5 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
                  />
                  <span className="money-tabular text-[12px] text-text-muted">
                    {parsedPricePreview ? `Tampilan: ${parsedPricePreview}` : 'Rupiah bulat, tanpa titik/koma'}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="variant-stock"
                    className="text-[14px] font-medium text-text-secondary"
                  >
                    Stok
                  </label>
                  <input
                    id="variant-stock"
                    type="text"
                    inputMode="numeric"
                    disabled={submitting}
                    value={stockInput}
                    onChange={(e) => {
                      setStockInput(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder="contoh: 20"
                    className="money-tabular h-11 w-full rounded-input border border-border-input bg-canvas px-3.5 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
                  />
                  <span className="text-[12px] text-text-muted">
                    Angka bulat 0 atau lebih
                  </span>
                </div>
              </div>
            </>
          )}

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
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center rounded-pill bg-primary px-5 text-[14px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press disabled:bg-disabled-bg disabled:text-disabled-text"
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
