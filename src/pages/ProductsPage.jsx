import { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  AlertCircleIcon,
  CheckIcon,
  EditIcon,
  PlusIcon,
  PowerIcon,
  RefreshIcon,
  SearchIcon,
  XIcon,
} from '../components/Icons';
import ProductFormModal from '../components/ProductFormModal';
import { formatRupiah, mapProductError, parseNonNegativeInt } from '../lib/format';
import { supabase } from '../lib/supabase';

const STATUS_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'active', label: 'Aktif' },
  { id: 'inactive', label: 'Nonaktif' },
];

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Form tambah / ubah produk & varian
  const [formState, setFormState] = useState({
    open: false,
    mode: 'create-product',
    product: null,
    variant: null,
  });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Dialog konfirmasi nonaktifkan / aktifkan
  const [confirmState, setConfirmState] = useState({
    open: false,
    targetType: null, // 'product' | 'variant'
    item: null,
    nextActive: false,
  });
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState('');

  // Edit stok cepat inline per varian
  const [editingStockId, setEditingStockId] = useState(null);
  const [editingStockValue, setEditingStockValue] = useState('');
  const [stockSavingId, setStockSavingId] = useState(null);
  const [inlineStockError, setInlineStockError] = useState('');

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setLoadError('');

    const { data, error } = await supabase
      .from('products')
      .select(
        'id, name, is_active, created_at, updated_at, product_variants ( id, product_id, variant_name, price_rp, stock, is_active, updated_at )'
      )
      .order('name', { ascending: true });

    if (error) {
      setLoadError(mapProductError(error, 'Gagal memuat daftar produk.'));
      setLoading(false);
      return;
    }

    const normalized = (data ?? []).map((product) => ({
      ...product,
      product_variants: [...(product.product_variants ?? [])].sort((a, b) => {
        if (a.price_rp !== b.price_rp) return a.price_rp - b.price_rp;
        return a.variant_name.localeCompare(b.variant_name, 'id');
      }),
    }));

    setProducts(normalized);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return products
      .filter((product) => {
        if (statusFilter === 'active' && !product.is_active) return false;
        if (statusFilter === 'inactive' && product.is_active) return false;
        if (!q) return true;
        if (product.name.toLowerCase().includes(q)) return true;
        return product.product_variants.some((v) =>
          v.variant_name.toLowerCase().includes(q)
        );
      })
      .map((product) => ({
        ...product,
        product_variants: product.product_variants.filter((v) => {
          if (statusFilter === 'active') return v.is_active;
          return true;
        }),
      }));
  }, [products, searchQuery, statusFilter]);

  function openForm(mode, product = null, variant = null) {
    setFormError('');
    setActionNotice('');
    setFormState({ open: true, mode, product, variant });
  }

  function closeForm() {
    if (formSubmitting) return;
    setFormState((prev) => ({ ...prev, open: false }));
    setFormError('');
  }

  async function handleFormSubmit(payload) {
    setFormSubmitting(true);
    setFormError('');

    try {
      if (formState.mode === 'create-product') {
        const { data: createdProduct, error: productErr } = await supabase
          .from('products')
          .insert({ name: payload.productName, is_active: true })
          .select('id')
          .single();

        if (productErr || !createdProduct) {
          setFormError(mapProductError(productErr, 'Gagal menambahkan produk.'));
          setFormSubmitting(false);
          return;
        }

        const { error: variantErr } = await supabase
          .from('product_variants')
          .insert({
            product_id: createdProduct.id,
            variant_name: payload.variantName,
            price_rp: payload.priceRp,
            stock: payload.stock,
            is_active: true,
          });

        if (variantErr) {
          setFormError(
            mapProductError(
              variantErr,
              'Produk dibuat, tetapi varian awal gagal disimpan. Coba tambah varian lewat tombol Tambah Varian.'
            )
          );
          await fetchProducts();
          setFormSubmitting(false);
          return;
        }

        setActionNotice(`Produk "${payload.productName}" berhasil ditambahkan.`);
      } else if (formState.mode === 'edit-product') {
        const { error } = await supabase
          .from('products')
          .update({ name: payload.productName })
          .eq('id', formState.product.id);

        if (error) {
          setFormError(mapProductError(error, 'Gagal mengubah nama produk.'));
          setFormSubmitting(false);
          return;
        }

        setActionNotice(`Nama produk diperbarui menjadi "${payload.productName}".`);
      } else if (formState.mode === 'create-variant') {
        const { error } = await supabase.from('product_variants').insert({
          product_id: formState.product.id,
          variant_name: payload.variantName,
          price_rp: payload.priceRp,
          stock: payload.stock,
          is_active: true,
        });

        if (error) {
          setFormError(mapProductError(error, 'Gagal menambahkan varian.'));
          setFormSubmitting(false);
          return;
        }

        setActionNotice(
          `Varian "${payload.variantName}" ditambahkan ke "${formState.product.name}".`
        );
      } else if (formState.mode === 'edit-variant') {
        const { error } = await supabase
          .from('product_variants')
          .update({
            variant_name: payload.variantName,
            price_rp: payload.priceRp,
            stock: payload.stock,
          })
          .eq('id', formState.variant.id);

        if (error) {
          setFormError(mapProductError(error, 'Gagal mengubah varian.'));
          setFormSubmitting(false);
          return;
        }

        setActionNotice(
          `Varian "${payload.variantName}" pada "${formState.product.name}" berhasil diperbarui.`
        );
      }

      setFormState((prev) => ({ ...prev, open: false }));
      await fetchProducts();
    } finally {
      setFormSubmitting(false);
    }
  }

  function requestToggleActive(targetType, item, nextActive, parentName = '') {
    setConfirmError('');
    setActionNotice('');
    setConfirmState({
      open: true,
      targetType,
      item: { ...item, parentName },
      nextActive,
    });
  }

  function closeConfirm() {
    if (confirmSubmitting) return;
    setConfirmState((prev) => ({ ...prev, open: false }));
    setConfirmError('');
  }

  async function handleConfirmToggle() {
    if (!confirmState.item) return;
    setConfirmSubmitting(true);
    setConfirmError('');

    const table =
      confirmState.targetType === 'product' ? 'products' : 'product_variants';

    const { error } = await supabase
      .from(table)
      .update({ is_active: confirmState.nextActive })
      .eq('id', confirmState.item.id);

    setConfirmSubmitting(false);

    if (error) {
      setConfirmError(
        mapProductError(error, 'Gagal memperbarui status. Coba lagi.')
      );
      return;
    }

    const label =
      confirmState.targetType === 'product'
        ? confirmState.item.name
        : `${confirmState.item.parentName} — ${confirmState.item.variant_name}`;

    setActionNotice(
      confirmState.nextActive
        ? `"${label}" diaktifkan kembali.`
        : `"${label}" dinonaktifkan.`
    );
    setConfirmState((prev) => ({ ...prev, open: false }));
    await fetchProducts();
  }

  function startInlineStockEdit(variant) {
    setInlineStockError('');
    setEditingStockId(variant.id);
    setEditingStockValue(String(variant.stock));
  }

  function cancelInlineStockEdit() {
    setInlineStockError('');
    setEditingStockId(null);
    setEditingStockValue('');
  }

  async function saveInlineStock(variant) {
    const parsed = parseNonNegativeInt(editingStockValue, 'Stok');
    if (parsed.error) {
      setInlineStockError(parsed.error);
      return;
    }

    setStockSavingId(variant.id);
    setInlineStockError('');

    const { error } = await supabase
      .from('product_variants')
      .update({ stock: parsed.value })
      .eq('id', variant.id);

    setStockSavingId(null);

    if (error) {
      setInlineStockError(mapProductError(error, 'Gagal memperbarui stok.'));
      return;
    }

    setEditingStockId(null);
    setEditingStockValue('');
    setActionNotice(`Stok "${variant.variant_name}" diperbarui menjadi ${parsed.value}.`);
    await fetchProducts();
  }

  const totalVariants = products.reduce(
    (sum, p) => sum + p.product_variants.length,
    0
  );

  return (
    <section className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-light leading-tight tracking-[-0.26px] text-text-primary">
            Produk &amp; Stok
          </h1>
          <p className="mt-1.5 text-[14px] text-text-muted-soft">
            Kelola menu, varian ukuran, harga rupiah bulat, stok, dan status
            aktif/nonaktif. Data lama tidak dihapus permanen.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm('create-product')}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-pill bg-primary px-5 text-[14px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press sm:w-auto"
        >
          <PlusIcon size={17} />
          <span>Tambah Produk</span>
        </button>
      </div>

      {/* Bar Pencarian & Filter Status */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <SearchIcon
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama produk atau varian..."
            aria-label="Cari nama produk atau varian"
            className="h-11 w-full rounded-input border border-border-input bg-canvas pl-10 pr-3.5 text-[14px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus"
          />
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-start">
          <div
            role="tablist"
            aria-label="Filter status produk"
            className="inline-flex rounded-pill border border-border-hairline bg-canvas p-1"
          >
            {STATUS_FILTERS.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex min-h-11 items-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color] duration-150 ${
                    active
                      ? 'bg-secondary-hover-bg text-primary'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={fetchProducts}
            disabled={loading}
            aria-label="Muat ulang daftar produk"
            className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-border-input bg-canvas text-text-secondary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft hover:text-text-primary disabled:opacity-50"
          >
            <RefreshIcon size={16} />
          </button>
        </div>
      </div>

      {/* Notifikasi sukses / error stok inline */}
      {actionNotice && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-compact border border-success-border bg-success-bg px-4 py-3 text-[13px] text-success-text"
        >
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            aria-label="Tutup pemberitahuan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill hover:bg-canvas/50"
          >
            <XIcon size={16} />
          </button>
        </div>
      )}

      {inlineStockError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
        >
          <span className="flex items-center gap-2.5">
            <AlertCircleIcon size={16} className="shrink-0" />
            {inlineStockError}
          </span>
          <button
            type="button"
            onClick={() => setInlineStockError('')}
            aria-label="Tutup pesan error"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill hover:bg-canvas/50"
          >
            <XIcon size={16} />
          </button>
        </div>
      )}

      {/* State: Memuat / Gagal / Kosong / Tabel */}
      {loading ? (
        <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
          <div className="inline-flex items-center gap-2.5 text-[14px] text-text-secondary">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-pill border-2 border-border-hairline border-t-primary"
            />
            <span>Memuat...</span>
          </div>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-card border border-error-border bg-error-bg p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-error-text">
              <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-[15px] font-medium">Gagal memuat produk</p>
                <p className="mt-0.5 text-[13px]">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchProducts}
              className="inline-flex h-11 items-center gap-1.5 rounded-pill border border-error-border bg-canvas px-4 text-[13px] font-medium text-error-text transition-[background-color] duration-150 hover:bg-error-bg"
            >
              <RefreshIcon size={15} />
              <span>Coba Lagi</span>
            </button>
          </div>
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
          <p className="text-[16px] font-medium text-text-primary">
            Belum ada produk
          </p>
          <p className="mt-1.5 text-[14px] text-text-muted">
            Tambahkan produk dan varian pertamanya agar bisa dipilih di halaman
            Kasir.
          </p>
          <button
            type="button"
            onClick={() => openForm('create-product')}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-pill bg-primary px-5 text-[14px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press"
          >
            <PlusIcon size={17} />
            <span>Tambah Produk</span>
          </button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
          <p className="text-[15px] font-medium text-text-primary">
            Produk tidak ditemukan
          </p>
          <p className="mt-1.5 text-[14px] text-text-muted">
            Ubah kata kunci pencarian atau filter status untuk melihat produk lain.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="mt-4 inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="money-tabular text-[13px] text-text-muted-soft">
            Menampilkan {filteredProducts.length} produk · {totalVariants} total varian
          </p>

          {filteredProducts.map((product) => (
            <article
              key={product.id}
              className="overflow-hidden rounded-card border border-border-hairline bg-canvas shadow-elevation-1"
            >
              {/* Header Kartu Produk */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline bg-canvas-soft px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-[16px] font-semibold text-text-primary">
                    {product.name}
                  </h2>
                  <span
                    className={`rounded-pill px-2.5 py-0.5 text-[12px] font-medium ${
                      product.is_active
                        ? 'bg-success-bg text-success-text'
                        : 'bg-disabled-bg text-disabled-text'
                    }`}
                  >
                    {product.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openForm('create-variant', product)}
                    className="inline-flex h-11 items-center gap-1.5 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
                  >
                    <PlusIcon size={15} />
                    <span>Varian</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openForm('edit-product', product)}
                    className="inline-flex h-11 items-center gap-1.5 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
                  >
                    <EditIcon size={15} />
                    <span>Ubah Nama</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestToggleActive(
                        'product',
                        product,
                        !product.is_active
                      )
                    }
                    className={`inline-flex h-11 items-center gap-1.5 rounded-pill border px-4 text-[13px] font-medium transition-[background-color,border-color] duration-150 ${
                      product.is_active
                        ? 'border-error-border bg-canvas text-error-text hover:bg-error-bg'
                        : 'border-success-border bg-canvas text-success-text hover:bg-success-bg'
                    }`}
                  >
                    <PowerIcon size={15} />
                    <span>{product.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                  </button>
                </div>
              </div>

              {/* Tabel Varian */}
              {product.product_variants.length === 0 ? (
                <div className="px-4 py-4 text-[13px] text-text-muted sm:px-5">
                  Belum ada varian{statusFilter === 'active' ? ' aktif' : ''} untuk produk ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border-hairline text-[12px] font-medium text-text-muted">
                        <th className="px-3 py-2.5 sm:px-5">Varian</th>
                        <th className="px-3 py-2.5 text-right sm:px-5">Harga</th>
                        <th className="px-3 py-2.5 text-right sm:px-5">Stok</th>
                        <th className="px-3 py-2.5 sm:px-5">Status</th>
                        <th className="px-3 py-2.5 text-right sm:px-5">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline text-[14px]">
                      {product.product_variants.map((variant) => {
                        const isEditingStock = editingStockId === variant.id;
                        const isSavingStock = stockSavingId === variant.id;
                        const effectivelyActive =
                          product.is_active && variant.is_active;

                        return (
                          <tr
                            key={variant.id}
                            className="transition-[background-color] duration-150 hover:bg-canvas-soft/60"
                          >
                            <td className="px-3 py-3 font-medium text-text-primary sm:px-5">
                              {variant.variant_name}
                            </td>
                            <td className="money-tabular whitespace-nowrap px-3 py-3 text-right text-text-primary sm:px-5">
                              {formatRupiah(variant.price_rp)}
                            </td>
                            <td className="px-3 py-3 text-right sm:px-5">
                              {isEditingStock ? (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    autoFocus
                                    disabled={isSavingStock}
                                    value={editingStockValue}
                                    aria-label={`Stok baru untuk ${product.name} ${variant.variant_name}`}
                                    onChange={(e) => {
                                      setEditingStockValue(e.target.value);
                                      if (inlineStockError) setInlineStockError('');
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveInlineStock(variant);
                                      if (e.key === 'Escape') cancelInlineStockEdit();
                                    }}
                                    className="money-tabular h-11 w-20 rounded-input border border-border-focus bg-canvas px-2.5 text-right text-[14px] text-text-primary"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSavingStock}
                                    onClick={() => saveInlineStock(variant)}
                                    aria-label="Simpan stok"
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-pill bg-primary text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover disabled:opacity-50"
                                  >
                                    <CheckIcon size={16} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingStock}
                                    onClick={cancelInlineStockEdit}
                                    aria-label="Batal ubah stok"
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-border-input bg-canvas text-text-secondary hover:bg-canvas-soft disabled:opacity-50"
                                  >
                                    <XIcon size={16} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => startInlineStockEdit(variant)}
                                  title="Klik untuk ubah stok cepat"
                                  className={`money-tabular inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3.5 text-[13px] font-medium transition-[background-color] duration-150 hover:bg-secondary-hover-bg ${
                                    variant.stock === 0
                                      ? 'bg-error-bg text-error-text'
                                      : 'text-text-primary'
                                  }`}
                                >
                                  <span>{variant.stock === 0 ? '0 (Habis)' : variant.stock}</span>
                                </button>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 sm:px-5">
                              <span
                                className={`inline-flex rounded-pill px-2.5 py-0.5 text-[12px] font-medium ${
                                  effectivelyActive
                                    ? 'bg-success-bg text-success-text'
                                    : 'bg-disabled-bg text-disabled-text'
                                }`}
                              >
                                {variant.is_active ? (product.is_active ? 'Aktif' : 'Produk Nonaktif') : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right sm:px-5">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openForm('edit-variant', product, variant)
                                  }
                                  className="inline-flex h-11 items-center gap-1.5 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
                                >
                                  <EditIcon size={14} />
                                  <span>Ubah</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    requestToggleActive(
                                      'variant',
                                      variant,
                                      !variant.is_active,
                                      product.name
                                    )
                                  }
                                  className={`inline-flex h-11 items-center gap-1.5 rounded-pill border px-4 text-[13px] font-medium transition-[background-color,border-color] duration-150 ${
                                    variant.is_active
                                      ? 'border-error-border bg-canvas text-error-text hover:bg-error-bg'
                                      : 'border-success-border bg-canvas text-success-text hover:bg-success-bg'
                                  }`}
                                >
                                  <PowerIcon size={14} />
                                  <span>
                                    {variant.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <ProductFormModal
        open={formState.open}
        mode={formState.mode}
        product={formState.product}
        variant={formState.variant}
        submitting={formSubmitting}
        serverError={formError}
        onSubmit={handleFormSubmit}
        onClose={closeForm}
      />

      <ConfirmDialog
        open={confirmState.open}
        tone={confirmState.nextActive ? 'primary' : 'danger'}
        title={
          confirmState.nextActive
            ? `Aktifkan ${confirmState.targetType === 'product' ? 'produk' : 'varian'} ini?`
            : `Nonaktifkan ${confirmState.targetType === 'product' ? 'produk' : 'varian'} ini?`
        }
        description={
          confirmState.nextActive
            ? `"${
                confirmState.targetType === 'product'
                  ? confirmState.item?.name
                  : `${confirmState.item?.parentName} — ${confirmState.item?.variant_name}`
              }" akan kembali tersedia untuk dipilih di halaman Kasir.`
            : `"${
                confirmState.targetType === 'product'
                  ? confirmState.item?.name
                  : `${confirmState.item?.parentName} — ${confirmState.item?.variant_name}`
              }" tidak akan muncul lagi di halaman Kasir. Data tidak dihapus permanen sehingga riwayat transaksi lama tetap utuh.`
        }
        confirmLabel={confirmState.nextActive ? 'Ya, Aktifkan' : 'Ya, Nonaktifkan'}
        loading={confirmSubmitting}
        error={confirmError}
        onConfirm={handleConfirmToggle}
        onCancel={closeConfirm}
      />
    </section>
  );
}
