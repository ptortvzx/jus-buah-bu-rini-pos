import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  MinusIcon,
  PlusIcon,
  PrinterIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  XIcon,
} from '../components/Icons';
import ReceiptPrintModal from '../components/ReceiptPrintModal';
import { useAuth } from '../contexts/AuthContext';
import { formatRupiah, mapProductError } from '../lib/format';
import { generateIdempotencyKey, submitSale } from '../lib/sale';
import { supabase } from '../lib/supabase';

const QUICK_AMOUNTS = [
  { label: '10rb', value: 10000 },
  { label: '20rb', value: 20000 },
  { label: '50rb', value: 50000 },
  { label: '100rb', value: 100000 },
];

export default function CashierPage() {
  const { isAdmin, profile } = useAuth();
  const searchInputRef = useRef(null);
  const newTxBtnRef = useRef(null);

  const [catalog, setCatalog] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Keranjang: [{ variantId, productName, variantName, priceRp, stock, qty }]
  const [cart, setCart] = useState([]);
  const [discountInput, setDiscountInput] = useState('');
  const [cashInput, setCashInput] = useState('');
  const [cartNotice, setCartNotice] = useState('');

  // State penyimpanan & idempotency key per kombinasi payload
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null); // { message, isNetworkError }
  const idempotencyRef = useRef({ signature: '', key: '' });

  // Modal sukses transaksi & pratinjau struk
  const [successTx, setSuccessTx] = useState(null);
  const [receiptData, setReceiptData] = useState(null);

  const fetchCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError('');

    const { data, error } = await supabase
      .from('products')
      .select(
        'id, name, is_active, product_variants ( id, variant_name, price_rp, stock, is_active )'
      )
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) {
      setCatalogError(mapProductError(error, 'Gagal memuat daftar menu aktif.'));
      setLoadingCatalog(false);
      return;
    }

    const items = [];
    for (const product of data ?? []) {
      const variants = [...(product.product_variants ?? [])]
        .filter((v) => v.is_active)
        .sort((a, b) => {
          if (a.price_rp !== b.price_rp) return a.price_rp - b.price_rp;
          return a.variant_name.localeCompare(b.variant_name, 'id');
        });

      for (const variant of variants) {
        items.push({
          variantId: variant.id,
          productId: product.id,
          productName: product.name,
          variantName: variant.variant_name,
          priceRp: variant.price_rp,
          stock: variant.stock,
        });
      }
    }

    setCatalog(items);
    setLoadingCatalog(false);

    setCart((prevCart) => {
      if (prevCart.length === 0) return prevCart;
      const byId = new Map(items.map((item) => [item.variantId, item]));
      return prevCart.map((cartItem) => {
        const latest = byId.get(cartItem.variantId);
        if (!latest) return { ...cartItem, inactive: true };
        return {
          ...cartItem,
          productName: latest.productName,
          variantName: latest.variantName,
          priceRp: latest.priceRp,
          stock: latest.stock,
          inactive: false,
        };
      });
    });
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    if (!successTx || receiptData) return undefined;
    newTxBtnRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        handleCloseSuccessModal();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.productName.toLowerCase().includes(q) ||
        item.variantName.toLowerCase().includes(q) ||
        `${item.productName} ${item.variantName}`.toLowerCase().includes(q)
    );
  }, [catalog, searchQuery]);

  const subtotalRp = useMemo(
    () => cart.reduce((sum, item) => sum + item.priceRp * item.qty, 0),
    [cart]
  );

  // Diskon persen bulat (0–100%), perhitungan integer persis sama dengan Postgres
  const trimmedDiscount = discountInput.trim();
  const isDiscountFormatValid =
    trimmedDiscount === '' || /^\d+$/.test(trimmedDiscount);
  const discountPercent = isDiscountFormatValid
    ? trimmedDiscount === ''
      ? 0
      : Number(trimmedDiscount)
    : 0;
  const isDiscountValid =
    isDiscountFormatValid &&
    Number.isSafeInteger(discountPercent) &&
    discountPercent >= 0 &&
    discountPercent <= 100;

  const discountRp = isDiscountValid
    ? Math.floor((subtotalRp * discountPercent) / 100)
    : 0;
  const totalRp = Math.max(0, subtotalRp - discountRp);

  const totalQty = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const cartQtyByVariant = useMemo(() => {
    const map = new Map();
    for (const item of cart) {
      map.set(item.variantId, item.qty);
    }
    return map;
  }, [cart]);

  const trimmedCash = cashInput.trim();
  const isCashFormatValid = trimmedCash !== '' && /^\d+$/.test(trimmedCash);
  const cashReceivedRp = isCashFormatValid ? Number(trimmedCash) : null;
  const isCashSafeInt =
    cashReceivedRp !== null &&
    Number.isSafeInteger(cashReceivedRp) &&
    cashReceivedRp >= 0 &&
    cashReceivedRp <= 2147483647;

  const cashShortfallRp =
    cart.length > 0 && isDiscountValid && isCashSafeInt && cashReceivedRp < totalRp
      ? totalRp - cashReceivedRp
      : 0;

  const changeRp =
    cart.length > 0 && isDiscountValid && isCashSafeInt && cashReceivedRp >= totalRp
      ? cashReceivedRp - totalRp
      : 0;

  const hasCartStockProblem = cart.some(
    (item) => item.inactive || item.stock <= 0 || item.qty > item.stock
  );

  const canSave =
    cart.length > 0 &&
    !hasCartStockProblem &&
    isDiscountValid &&
    isCashSafeInt &&
    cashReceivedRp >= totalRp &&
    !saving;

  function clearFeedback() {
    if (submitError) setSubmitError(null);
    if (cartNotice) setCartNotice('');
  }

  function handleAddToCart(item) {
    if (saving || item.stock <= 0) return;
    clearFeedback();

    setCart((prev) => {
      const idx = prev.findIndex((entry) => entry.variantId === item.variantId);
      if (idx === -1) {
        return [
          ...prev,
          {
            variantId: item.variantId,
            productName: item.productName,
            variantName: item.variantName,
            priceRp: item.priceRp,
            stock: item.stock,
            qty: 1,
            inactive: false,
          },
        ];
      }

      const existing = prev[idx];
      if (existing.qty >= item.stock) {
        setCartNotice(
          `Jumlah ${item.productName} (${item.variantName}) sudah mencapai stok maksimal (${item.stock}).`
        );
        return prev;
      }

      const next = [...prev];
      next[idx] = {
        ...existing,
        priceRp: item.priceRp,
        stock: item.stock,
        qty: existing.qty + 1,
        inactive: false,
      };
      return next;
    });
  }

  function handleDecreaseQty(variantId) {
    if (saving) return;
    clearFeedback();

    setCart((prev) =>
      prev
        .map((item) =>
          item.variantId === variantId ? { ...item, qty: item.qty - 1 } : item
        )
        .filter((item) => item.qty > 0)
    );
  }

  function handleIncreaseQty(variantId) {
    if (saving) return;
    clearFeedback();

    setCart((prev) =>
      prev.map((item) => {
        if (item.variantId !== variantId) return item;
        if (item.qty >= item.stock) {
          setCartNotice(
            `Jumlah ${item.productName} (${item.variantName}) sudah mencapai stok maksimal (${item.stock}).`
          );
          return item;
        }
        return { ...item, qty: item.qty + 1 };
      })
    );
  }

  function handleRemoveItem(variantId) {
    if (saving) return;
    clearFeedback();
    setCart((prev) => prev.filter((item) => item.variantId !== variantId));
  }

  function handleDiscountChange(event) {
    clearFeedback();
    const raw = event.target.value;
    if (raw === '' || /^\d+$/.test(raw)) {
      setDiscountInput(raw);
    }
  }

  function handleCashChange(event) {
    clearFeedback();
    const raw = event.target.value;
    if (raw === '' || /^\d+$/.test(raw)) {
      setCashInput(raw);
    }
  }

  function handleQuickAmount(amount) {
    if (saving) return;
    clearFeedback();
    setCashInput(String(amount));
  }

  function getOrCreateIdempotencyKey() {
    const signature = JSON.stringify({
      items: cart.map((i) => [i.variantId, i.qty, i.priceRp]).sort(),
      discountPercent,
      cashReceivedRp,
      totalRp,
    });
    if (idempotencyRef.current.signature !== signature || !idempotencyRef.current.key) {
      idempotencyRef.current = {
        signature,
        key: generateIdempotencyKey(),
      };
    }
    return idempotencyRef.current.key;
  }

  async function handleSaveTransaction() {
    if (!canSave) return;

    setSaving(true);
    setSubmitError(null);
    setCartNotice('');

    const idempotencyKey = getOrCreateIdempotencyKey();
    const receiptItemsSnapshot = cart.map((item) => ({
      id: item.variantId,
      product_name_snapshot: item.productName,
      variant_name_snapshot: item.variantName,
      unit_price_rp_snapshot: item.priceRp,
      qty: item.qty,
      subtotal_rp: item.priceRp * item.qty,
    }));

    const { data, error } = await submitSale({
      idempotencyKey,
      items: cart,
      cashReceivedRp,
      expectedTotalRp: totalRp,
      discountPercent,
    });

    setSaving(false);

    if (error) {
      setSubmitError(error);
      if (error.shouldRefreshCatalog) {
        await fetchCatalog();
      }
      return;
    }

    // Simpan snapshot struk sebelum mengosongkan keranjang
    const txWithReceipt = {
      ...data,
      cashier_name: profile?.full_name || profile?.username || '',
      items: receiptItemsSnapshot,
    };

    idempotencyRef.current = { signature: '', key: '' };
    setCart([]);
    setDiscountInput('');
    setCashInput('');
    setSubmitError(null);
    setCartNotice('');
    setSuccessTx(txWithReceipt);
    await fetchCatalog();
  }

  function handleCloseSuccessModal() {
    setReceiptData(null);
    setSuccessTx(null);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  }

  return (
    <section className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-light leading-tight tracking-[-0.26px] text-text-primary">
            Kasir
          </h1>
          <p className="mt-1.5 text-[14px] text-text-muted-soft">
            Pilih produk aktif, atur keranjang &amp; diskon (opsional), lalu simpan pembayaran tunai.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchCatalog}
          disabled={loadingCatalog}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:opacity-50 sm:w-auto"
        >
          <RefreshIcon size={15} />
          <span>Muat Ulang Menu</span>
        </button>
      </div>

      {/* Layout 2 kolom desktop */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_430px]">
        {/* Kolom Kiri: Pencarian & Daftar Produk/Varian Aktif */}
        <div className="min-w-0">
          <div className="relative mb-4">
            <SearchIcon
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama jus atau varian..."
              aria-label="Cari produk aktif"
              className="h-11 w-full rounded-input border border-border-input bg-canvas pl-11 pr-4 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus"
            />
          </div>

          {loadingCatalog ? (
            <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
              <div className="inline-flex items-center gap-2.5 text-[14px] text-text-secondary">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-pill border-2 border-border-hairline border-t-primary"
                />
                <span>Memuat...</span>
              </div>
            </div>
          ) : catalogError ? (
            <div
              role="alert"
              className="rounded-card border border-error-border bg-error-bg p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-2.5 text-error-text">
                  <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[15px] font-medium">Gagal memuat menu</p>
                    <p className="mt-0.5 text-[13px]">{catalogError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={fetchCatalog}
                  className="inline-flex h-11 items-center gap-1.5 rounded-pill border border-error-border bg-canvas px-4 text-[13px] font-medium text-error-text transition-[background-color] duration-150 hover:bg-error-bg"
                >
                  <RefreshIcon size={15} />
                  <span>Coba Lagi</span>
                </button>
              </div>
            </div>
          ) : catalog.length === 0 ? (
            <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
              <p className="text-[16px] font-medium text-text-primary">
                Belum ada menu aktif.
              </p>
              <p className="mt-1.5 text-[14px] text-text-muted">
                {isAdmin
                  ? 'Tambahkan atau aktifkan produk terlebih dahulu di halaman Produk.'
                  : 'Minta Admin menambahkan atau mengaktifkan produk.'}
              </p>
              {isAdmin && (
                <Link
                  to="/produk"
                  className="mt-5 inline-flex h-11 items-center justify-center rounded-pill bg-primary px-5 text-[14px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press"
                >
                  Ke Halaman Produk
                </Link>
              )}
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
              <p className="text-[15px] font-medium text-text-primary">
                Menu tidak ditemukan.
              </p>
              <p className="mt-1 text-[14px] text-text-muted">
                Tidak ada produk aktif yang cocok dengan &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-4 inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredCatalog.map((item) => {
                const inCartQty = cartQtyByVariant.get(item.variantId) || 0;
                const isOutOfStock = item.stock <= 0;
                const isAtMaxStock = inCartQty >= item.stock && item.stock > 0;
                const locked = isOutOfStock || saving;

                return (
                  <button
                    key={item.variantId}
                    type="button"
                    disabled={locked}
                    onClick={() => handleAddToCart(item)}
                    className={[
                      'flex flex-col justify-between rounded-card border bg-canvas p-4 text-left shadow-elevation-1 transition-[border-color,background-color] duration-150',
                      isOutOfStock
                        ? 'border-border-hairline bg-canvas-soft/60 opacity-75'
                        : inCartQty > 0
                          ? 'border-primary hover:bg-secondary-hover-bg/40'
                          : 'border-border-hairline hover:border-primary hover:bg-canvas-soft/60',
                    ].join(' ')}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-[15px] font-semibold leading-snug text-text-primary">
                          {item.productName}
                        </h2>
                        {inCartQty > 0 && (
                          <span className="money-tabular shrink-0 rounded-pill bg-primary px-2.5 py-0.5 text-[12px] font-medium text-on-primary">
                            {inCartQty}x
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[13px] text-text-muted-soft">
                        Varian: {item.variantName}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <span className="money-tabular text-[16px] font-semibold text-text-primary">
                        {formatRupiah(item.priceRp)}
                      </span>
                      {isOutOfStock ? (
                        <span className="rounded-pill bg-error-bg px-2.5 py-0.5 text-[12px] font-medium text-error-text">
                          Habis
                        </span>
                      ) : (
                        <span
                          className={`money-tabular rounded-pill px-2.5 py-0.5 text-[12px] font-medium ${
                            isAtMaxStock
                              ? 'bg-warning-bg text-warning-text'
                              : 'bg-canvas-soft text-text-secondary'
                          }`}
                        >
                          Stok {item.stock}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Kolom Kanan: Keranjang & Pembayaran Tunai */}
        <aside
          aria-label="Keranjang dan pembayaran"
          className="flex flex-col rounded-card border border-border-hairline bg-canvas shadow-elevation-2 lg:sticky lg:top-6"
        >
          <div className="flex items-center justify-between border-b border-border-hairline px-5 py-4">
            <h2 className="text-[16px] font-semibold text-text-primary">
              Keranjang
            </h2>
            <span className="money-tabular rounded-pill bg-canvas-soft px-2.5 py-0.5 text-[12px] font-medium text-text-secondary">
              {totalQty} item
            </span>
          </div>

          {/* Daftar item keranjang */}
          <div className="max-h-[300px] overflow-y-auto px-5 py-3">
            {cart.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-[14px] font-medium text-text-secondary">
                  Keranjang masih kosong
                </p>
                <p className="mt-1 text-[13px] text-text-muted">
                  Klik menu di sebelah kiri untuk menambahkan item.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border-hairline">
                {cart.map((item) => {
                  const exceedsStock = item.qty > item.stock || item.stock <= 0;
                  const atMaxStock = item.qty >= item.stock;
                  const lineSubtotal = item.priceRp * item.qty;

                  return (
                    <li key={item.variantId} className="py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-text-primary">
                            {item.productName}
                          </p>
                          <p className="text-[12px] text-text-muted">
                            {item.variantName} ·{' '}
                            <span className="money-tabular">
                              {formatRupiah(item.priceRp)}
                            </span>
                          </p>
                        </div>
                        <span className="money-tabular shrink-0 text-[14px] font-semibold text-text-primary">
                          {formatRupiah(lineSubtotal)}
                        </span>
                      </div>

                      {(item.inactive || exceedsStock) && (
                        <p className="mt-1.5 text-[12px] font-medium text-error-text">
                          {item.inactive
                            ? 'Varian ini sudah nonaktif. Hapus dari keranjang.'
                            : `Stok berubah, sisa stok saat ini ${item.stock}.`}
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDecreaseQty(item.variantId)}
                            aria-label={`Kurangi jumlah ${item.productName} ${item.variantName}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-border-input bg-canvas text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:opacity-50"
                          >
                            <MinusIcon size={18} />
                          </button>

                          <span
                            aria-live="polite"
                            className="money-tabular min-w-[28px] text-center text-[15px] font-semibold text-text-primary"
                          >
                            {item.qty}
                          </span>

                          <button
                            type="button"
                            disabled={saving || atMaxStock || item.inactive}
                            onClick={() => handleIncreaseQty(item.variantId)}
                            aria-label={`Tambah jumlah ${item.productName} ${item.variantName}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-border-input bg-canvas text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:border-border-disabled disabled:bg-disabled-bg disabled:text-disabled-text"
                          >
                            <PlusIcon size={18} />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {atMaxStock && !item.inactive && item.stock > 0 && (
                            <span className="text-[11px] font-medium text-warning-text">
                              Maks {item.stock}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleRemoveItem(item.variantId)}
                            aria-label={`Hapus ${item.productName} ${item.variantName} dari keranjang`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-border-hairline bg-canvas text-text-muted transition-[background-color,color,border-color] duration-150 hover:border-error-border hover:bg-error-bg hover:text-error-text disabled:opacity-50"
                          >
                            <TrashIcon size={18} />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {cartNotice && (
            <div className="mx-5 mb-2 flex items-center justify-between gap-2.5 rounded-compact border border-warning-border bg-warning-bg px-4 py-3 text-[12px] text-warning-text">
              <span>{cartNotice}</span>
              <button
                type="button"
                onClick={() => setCartNotice('')}
                aria-label="Tutup peringatan"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill hover:bg-canvas/50"
              >
                <XIcon size={16} />
              </button>
            </div>
          )}

          {/* Ringkasan Diskon, Total & Pembayaran */}
          <div className="border-t border-border-hairline px-5 py-4">
            {/* Diskon Persen (Kasir & Admin) */}
            <div className="mb-3 flex items-center justify-between gap-3">
              <label
                htmlFor="discount-percent"
                className="text-[13px] font-medium text-text-secondary"
              >
                Diskon (%)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="discount-percent"
                  type="text"
                  inputMode="numeric"
                  disabled={saving || cart.length === 0}
                  value={discountInput}
                  onChange={handleDiscountChange}
                  placeholder="0"
                  aria-label="Diskon dalam persen (0 sampai 100)"
                  className="money-tabular h-11 w-24 rounded-input border border-border-input bg-canvas px-3 text-right text-[14px] text-text-primary placeholder:text-text-muted hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
                />
                <span className="text-[13px] text-text-muted">%</span>
              </div>
            </div>

            {!isDiscountValid && (
              <p className="mb-3 text-[12px] font-medium text-error-text">
                Diskon harus berupa angka bulat 0% sampai 100%.
              </p>
            )}

            {discountRp > 0 && isDiscountValid && (
              <div className="money-tabular mb-2 space-y-1 border-b border-border-hairline pb-2 text-[13px]">
                <div className="flex items-center justify-between text-text-muted-soft">
                  <span>Subtotal</span>
                  <span>{formatRupiah(subtotalRp)}</span>
                </div>
                <div className="flex items-center justify-between text-success-text">
                  <span>Diskon ({discountPercent}%)</span>
                  <span>-{formatRupiah(discountRp)}</span>
                </div>
              </div>
            )}

            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[14px] font-medium text-text-secondary">
                Total
              </span>
              <span className="money-tabular text-[26px] font-semibold leading-tight tracking-[-0.26px] text-text-primary">
                {formatRupiah(totalRp)}
              </span>
            </div>

            {/* Input Uang Diterima */}
            <div className="mt-4 flex flex-col gap-1.5">
              <label
                htmlFor="cash-received"
                className="text-[13px] font-medium text-text-secondary"
              >
                Uang diterima (Rp)
              </label>
              <input
                id="cash-received"
                type="text"
                inputMode="numeric"
                disabled={saving}
                value={cashInput}
                onChange={handleCashChange}
                placeholder="contoh: 50000"
                className="money-tabular h-11 w-full rounded-input border border-border-input bg-canvas px-3.5 text-[16px] font-medium text-text-primary placeholder:font-normal placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
              />
              {isCashSafeInt && cashReceivedRp > 0 && (
                <span className="money-tabular text-[12px] text-text-muted">
                  Nominal: {formatRupiah(cashReceivedRp)}
                </span>
              )}
              {trimmedCash !== '' && !isCashSafeInt && (
                <span className="text-[12px] text-error-text">
                  Nominal harus angka bulat yang valid.
                </span>
              )}
            </div>

            {/* Tombol Nominal Cepat */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving || cart.length === 0 || !isDiscountValid}
                onClick={() => handleQuickAmount(totalRp)}
                className="inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-primary hover:bg-secondary-hover-bg hover:text-primary disabled:border-border-disabled disabled:bg-disabled-bg disabled:text-disabled-text"
              >
                Uang pas
              </button>
              {QUICK_AMOUNTS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={saving}
                  onClick={() => handleQuickAmount(opt.value)}
                  className="money-tabular inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-3.5 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-primary hover:bg-secondary-hover-bg hover:text-primary disabled:border-border-disabled disabled:bg-disabled-bg disabled:text-disabled-text"
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Status Kembalian / Uang Kurang */}
            {cart.length > 0 && isDiscountValid && isCashSafeInt && cashShortfallRp > 0 && (
              <div
                role="alert"
                className="mt-4 flex items-center justify-between gap-2 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[14px] font-medium text-error-text"
              >
                <span className="money-tabular">
                  Uang kurang {formatRupiah(cashShortfallRp)}
                </span>
              </div>
            )}

            {cart.length > 0 && isDiscountValid && isCashSafeInt && cashShortfallRp === 0 && (
              <div className="mt-4 flex items-center justify-between gap-2 rounded-compact border border-success-border bg-success-bg px-4 py-3 text-success-text">
                <span className="text-[13px] font-medium">Kembalian</span>
                <span className="money-tabular text-[18px] font-semibold">
                  {formatRupiah(changeRp)}
                </span>
              </div>
            )}

            {/* Pesan Error Simpan */}
            {submitError && (
              <div
                role="alert"
                className="mt-4 flex flex-col gap-2.5 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircleIcon size={16} className="mt-0.5 shrink-0" />
                  <span>{submitError.message}</span>
                </div>
                {submitError.isNetworkError && (
                  <button
                    type="button"
                    disabled={saving || !canSave}
                    onClick={handleSaveTransaction}
                    className="inline-flex h-11 items-center justify-center self-start rounded-pill border border-error-border bg-canvas px-4 text-[13px] font-medium text-error-text transition-[background-color] duration-150 hover:bg-error-bg"
                  >
                    Coba Lagi
                  </button>
                )}
              </div>
            )}

            {/* Tombol Simpan */}
            <button
              type="button"
              disabled={!canSave}
              onClick={handleSaveTransaction}
              className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-pill bg-primary px-5 text-[15px] font-semibold text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press disabled:bg-disabled-bg disabled:text-disabled-text"
            >
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </aside>
      </div>

      {/* Modal Ringkas Transaksi Berhasil (2A) */}
      {successTx && (
        <div
          className="print-hide fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-success-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseSuccessModal();
          }}
        >
          <div className="w-full max-w-[420px] rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-2 sm:p-6">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-success-bg text-success-text">
                <CheckCircleIcon size={26} />
              </div>
              <h2
                id="tx-success-title"
                className="mt-3 text-[20px] font-semibold text-text-primary"
              >
                Transaksi Tersimpan
              </h2>
              <p className="money-tabular mt-1 rounded-pill bg-canvas-soft px-3 py-1 text-[13px] font-medium text-text-secondary">
                {successTx.tx_number}
              </p>
            </div>

            <dl className="mt-5 divide-y divide-border-hairline rounded-compact border border-border-hairline bg-canvas-soft px-4 text-[14px]">
              {successTx.discount_rp > 0 && (
                <>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-text-muted-soft">Subtotal</dt>
                    <dd className="money-tabular text-text-secondary">
                      {formatRupiah(successTx.subtotal_rp)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-success-text">
                      Diskon ({successTx.discount_percent}%)
                    </dt>
                    <dd className="money-tabular text-success-text">
                      -{formatRupiah(successTx.discount_rp)}
                    </dd>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-text-muted-soft">Total</dt>
                <dd className="money-tabular font-semibold text-text-primary">
                  {formatRupiah(successTx.total_rp)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-text-muted-soft">Uang diterima</dt>
                <dd className="money-tabular font-medium text-text-primary">
                  {formatRupiah(successTx.cash_received_rp)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="font-medium text-text-secondary">Kembalian</dt>
                <dd className="money-tabular text-[18px] font-semibold text-success-text">
                  {formatRupiah(successTx.change_rp)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setReceiptData(successTx)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-pill border border-border-input bg-canvas px-5 text-[14px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
              >
                <PrinterIcon size={16} />
                <span>Cetak Struk</span>
              </button>
              <button
                ref={newTxBtnRef}
                type="button"
                onClick={handleCloseSuccessModal}
                className="inline-flex h-11 w-full items-center justify-center rounded-pill bg-primary px-5 text-[15px] font-semibold text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press"
              >
                Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptPrintModal
        receipt={receiptData}
        onClose={() => setReceiptData(null)}
      />
    </section>
  );
}
