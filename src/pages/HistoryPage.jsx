import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircleIcon,
  DownloadIcon,
  FileTextIcon,
  RefreshIcon,
  XIcon,
} from '../components/Icons';
import ReceiptPrintModal from '../components/ReceiptPrintModal';
import TransactionDetailModal from '../components/TransactionDetailModal';
import VoidTransactionModal from '../components/VoidTransactionModal';
import { useAuth } from '../contexts/AuthContext';
import { exportTransactionsToCsv } from '../lib/exportCsv';
import { exportTransactionsToExcel } from '../lib/exportExcel';
import {
  formatDateTimeWIB,
  formatRupiah,
  getWIBDateKey,
  getWIBMonthStartKey,
  getWIBWeekStartKey,
  getWIBYearStartKey,
  mapHistoryError,
} from '../lib/format';
import { voidSale } from '../lib/sale';
import { supabase } from '../lib/supabase';

function computeTopVariants(rows, limit = 5) {
  const totals = new Map();

  for (const tx of rows ?? []) {
    if (tx.status !== 'lunas') continue;
    for (const item of tx.transaction_items ?? []) {
      const key = `${item.product_name_snapshot} — ${item.variant_name_snapshot}`;
      const existing = totals.get(key) ?? {
        label: key,
        qty: 0,
        revenueRp: 0,
      };
      existing.qty += item.qty;
      existing.revenueRp += item.subtotal_rp;
      totals.set(key, existing);
    }
  }

  return [...totals.values()]
    .sort((a, b) => {
      if (b.qty !== a.qty) return b.qty - a.qty;
      return b.revenueRp - a.revenueRp;
    })
    .slice(0, limit);
}

function computePeriodReport(rows) {
  let paidCount = 0;
  let voidCount = 0;
  let totalSalesRp = 0;

  for (const tx of rows ?? []) {
    if (tx.status === 'batal') {
      voidCount += 1;
      continue;
    }
    if (tx.status !== 'lunas') continue;
    paidCount += 1;
    totalSalesRp += tx.total_rp;
  }

  const topList = computeTopVariants(rows, 1);
  return {
    paidCount,
    voidCount,
    totalSalesRp,
    topVariant: topList[0] ?? null,
  };
}

function formatDateKeyID(dateKey) {
  if (!dateKey) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export default function HistoryPage() {
  const { isAdmin } = useAuth();
  const initialTodayWIB = getWIBDateKey(new Date());

  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filter tanggal (khusus Admin) — default langsung "Hari Ini" (WIB)
  const [dateFrom, setDateFrom] = useState(() => (isAdmin ? initialTodayWIB : ''));
  const [dateTo, setDateTo] = useState(() => (isAdmin ? initialTodayWIB : ''));

  // Ekspor & notifikasi
  const [exportingExcel, setExportingExcel] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // Detail, Struk & Void modal
  const [selectedTx, setSelectedTx] = useState(null);
  const [receiptData, setReceiptData] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidSubmitting, setVoidSubmitting] = useState(false);
  const [voidError, setVoidError] = useState('');

  const now = new Date();
  const todayWIB = getWIBDateKey(now);
  const weekStartWIB = getWIBWeekStartKey(now);
  const monthStartWIB = getWIBMonthStartKey(now);
  const yearStartWIB = getWIBYearStartKey(now);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setLoadError('');

    if (isAdmin && dateFrom && dateTo && dateFrom > dateTo) {
      setLoadError('Tanggal awal tidak boleh melebihi tanggal akhir.');
      setLoading(false);
      return;
    }

    let query = supabase
      .from('transactions')
      .select(
        `
        id,
        tx_number,
        status,
        subtotal_rp,
        discount_percent,
        discount_rp,
        total_rp,
        cash_received_rp,
        change_rp,
        void_reason,
        voided_at,
        created_at,
        cashier:profiles!transactions_cashier_id_fkey (
          full_name,
          username
        ),
        voider:profiles!transactions_voided_by_fkey (
          full_name,
          username
        ),
        transaction_items (
          id,
          product_name_snapshot,
          variant_name_snapshot,
          unit_price_rp_snapshot,
          qty,
          subtotal_rp
        )
      `
      )
      .order('created_at', { ascending: false });

    if (isAdmin && dateFrom) {
      query = query.gte('created_at', `${dateFrom}T00:00:00+07:00`);
    }
    if (isAdmin && dateTo) {
      query = query.lte('created_at', `${dateTo}T23:59:59.999+07:00`);
    }

    const { data, error } = await query;

    if (error) {
      setLoadError(mapHistoryError(error));
      setLoading(false);
      return;
    }

    const normalized = (data ?? []).map((tx) => {
      const items = [...(tx.transaction_items ?? [])].sort((a, b) =>
        a.product_name_snapshot.localeCompare(b.product_name_snapshot, 'id')
      );
      const totalItems = items.reduce((sum, item) => sum + item.qty, 0);
      return {
        ...tx,
        transaction_items: items,
        totalItems,
      };
    });

    setTransactions(normalized);
    setLoading(false);

    setSelectedTx((prev) => {
      if (!prev) return null;
      return normalized.find((tx) => tx.id === prev.id) ?? null;
    });
  }, [isAdmin, dateFrom, dateTo]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const periodReport = useMemo(
    () => (isAdmin ? computePeriodReport(transactions) : null),
    [isAdmin, transactions]
  );

  const topFiveProducts = useMemo(
    () => (isAdmin ? computeTopVariants(transactions, 5) : []),
    [isAdmin, transactions]
  );

  const isAllSelected = dateFrom === '' && dateTo === '';
  const isTodaySelected = dateFrom === todayWIB && dateTo === todayWIB;
  const isThisWeekSelected = dateFrom === weekStartWIB && dateTo === todayWIB;
  const isThisMonthSelected = dateFrom === monthStartWIB && dateTo === todayWIB;
  const isThisYearSelected = dateFrom === yearStartWIB && dateTo === todayWIB;

  const periodMeta = useMemo(() => {
    if (isTodaySelected) {
      return {
        suffix: 'Hari Ini',
        subtitle: `${formatDateKeyID(todayWIB)} (WIB)`,
        emptyTitle: 'Belum ada transaksi hari ini.',
      };
    }
    if (isThisWeekSelected) {
      return {
        suffix: 'Minggu Ini',
        subtitle: `${formatDateKeyID(weekStartWIB)} – ${formatDateKeyID(todayWIB)} (WIB)`,
        emptyTitle: 'Belum ada transaksi minggu ini.',
      };
    }
    if (isThisMonthSelected) {
      return {
        suffix: 'Bulan Ini',
        subtitle: `${formatDateKeyID(monthStartWIB)} – ${formatDateKeyID(todayWIB)} (WIB)`,
        emptyTitle: 'Belum ada transaksi bulan ini.',
      };
    }
    if (isThisYearSelected) {
      return {
        suffix: 'Tahun Ini',
        subtitle: `${formatDateKeyID(yearStartWIB)} – ${formatDateKeyID(todayWIB)} (WIB)`,
        emptyTitle: 'Belum ada transaksi tahun ini.',
      };
    }
    if (isAllSelected) {
      return {
        suffix: '(Semua)',
        subtitle: 'Seluruh transaksi (WIB)',
        emptyTitle: 'Belum ada transaksi.',
      };
    }
    const rangeText =
      dateFrom && dateTo
        ? dateFrom === dateTo
          ? formatDateKeyID(dateFrom)
          : `${formatDateKeyID(dateFrom)} – ${formatDateKeyID(dateTo)}`
        : dateFrom
          ? `Mulai ${formatDateKeyID(dateFrom)}`
          : `Sampai ${formatDateKeyID(dateTo)}`;
    return {
      suffix: '',
      subtitle: `${rangeText} (WIB)`,
      emptyTitle: 'Belum ada transaksi pada rentang tanggal ini.',
    };
  }, [
    isAllSelected,
    isTodaySelected,
    isThisWeekSelected,
    isThisMonthSelected,
    isThisYearSelected,
    dateFrom,
    dateTo,
    todayWIB,
    weekStartWIB,
    monthStartWIB,
    yearStartWIB,
  ]);

  const cardSuffix = periodMeta.suffix ? ` ${periodMeta.suffix}` : '';

  async function handleReloadAll() {
    setActionNotice('');
    setActionError('');
    await fetchTransactions();
  }

  function handlePresetToday() {
    const key = getWIBDateKey(new Date());
    setDateFrom(key);
    setDateTo(key);
  }

  function handlePresetThisWeek() {
    const current = new Date();
    setDateFrom(getWIBWeekStartKey(current));
    setDateTo(getWIBDateKey(current));
  }

  function handlePresetThisMonth() {
    const current = new Date();
    setDateFrom(getWIBMonthStartKey(current));
    setDateTo(getWIBDateKey(current));
  }

  function handlePresetThisYear() {
    const current = new Date();
    setDateFrom(getWIBYearStartKey(current));
    setDateTo(getWIBDateKey(current));
  }

  function handlePresetAll() {
    setDateFrom('');
    setDateTo('');
  }

  function handleOpenVoid(tx) {
    setVoidError('');
    setActionNotice('');
    setActionError('');
    setVoidTarget(tx);
  }

  function handleCloseVoid() {
    if (voidSubmitting) return;
    setVoidTarget(null);
    setVoidError('');
  }

  async function handleConfirmVoid(reason) {
    if (!voidTarget) return;
    setVoidSubmitting(true);
    setVoidError('');

    const { error } = await voidSale({
      transactionId: voidTarget.id,
      reason,
    });

    setVoidSubmitting(false);

    if (error) {
      setVoidError(error);
      return;
    }

    const txNum = voidTarget.tx_number;
    setVoidTarget(null);
    setActionNotice(
      `Transaksi ${txNum} berhasil dibatalkan dan stok sudah dikembalikan.`
    );
    await fetchTransactions();
  }

  function handleOpenPrint(tx) {
    setReceiptData({
      tx_number: tx.tx_number,
      created_at: tx.created_at,
      status: tx.status,
      cashier_name: tx.cashier?.full_name || tx.cashier?.username || '',
      subtotal_rp: tx.subtotal_rp ?? tx.total_rp,
      discount_percent: tx.discount_percent ?? 0,
      discount_rp: tx.discount_rp ?? 0,
      total_rp: tx.total_rp,
      cash_received_rp: tx.cash_received_rp,
      change_rp: tx.change_rp,
      void_reason: tx.void_reason,
      items: tx.transaction_items ?? [],
    });
  }

  async function handleExportExcel() {
    if (!isAdmin || exportingExcel || transactions.length === 0) return;
    setExportingExcel(true);
    setActionError('');
    setActionNotice('');

    try {
      const filename = await exportTransactionsToExcel({
        transactions,
        dateFrom,
        dateTo,
      });
      setActionNotice(`Laporan Excel berhasil diunduh: ${filename}`);
    } catch {
      setActionError('Gagal membuat file Excel. Silakan coba lagi.');
    } finally {
      setExportingExcel(false);
    }
  }

  function handleExportCsv() {
    if (!isAdmin || transactions.length === 0) return;
    setActionError('');
    setActionNotice('');

    try {
      const filename = exportTransactionsToCsv({
        transactions,
        dateFrom,
        dateTo,
      });
      setActionNotice(`Laporan CSV berhasil diunduh: ${filename}`);
    } catch {
      setActionError('Gagal membuat file CSV. Silakan coba lagi.');
    }
  }

  const disableExports = loading || Boolean(loadError) || transactions.length === 0;

  return (
    <section className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-light leading-tight tracking-[-0.26px] text-text-primary">
            Riwayat
          </h1>
          <p className="mt-1.5 text-[14px] text-text-muted-soft">
            {isAdmin
              ? 'Laporan penjualan, produk terlaris, filter tanggal, batal transaksi, serta ekspor Excel & CSV.'
              : 'Daftar transaksi Anda hari ini (WIB). Klik baris untuk melihat detail atau cetak struk.'}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={disableExports}
                onClick={handleExportCsv}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:border-border-disabled disabled:bg-disabled-bg disabled:text-disabled-text sm:flex-none"
              >
                <FileTextIcon size={16} />
                <span>Ekspor CSV</span>
              </button>
              <button
                type="button"
                disabled={exportingExcel || disableExports}
                onClick={handleExportExcel}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-primary px-5 text-[13px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press disabled:bg-disabled-bg disabled:text-disabled-text sm:flex-none"
              >
                <DownloadIcon size={16} />
                <span>{exportingExcel ? 'Menyiapkan…' : 'Ekspor Excel'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleReloadAll}
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft disabled:opacity-50 sm:w-auto"
          >
            <RefreshIcon size={16} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Laporan (dinamis mengikuti filter aktif) — khusus Admin saja */}
      {isAdmin && (
        <section
          aria-label={`Laporan${cardSuffix || ' periode'}`}
          className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <div className="rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-1">
            <p className="text-[13px] font-medium text-text-muted">
              Jumlah Transaksi{cardSuffix}
            </p>
            <p className="money-tabular mt-2 text-[32px] font-light leading-tight tracking-[-0.64px] text-text-primary">
              {loading || loadError ? '—' : periodReport.paidCount}
            </p>
            {!loading && !loadError && (
              <p className="money-tabular mt-1 text-[12px] text-text-muted">
                {periodReport.voidCount > 0
                  ? `Status lunas · ${periodReport.voidCount} batal`
                  : periodMeta.subtitle}
              </p>
            )}
          </div>

          <div className="rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-1">
            <p className="text-[13px] font-medium text-text-muted">
              Total Penjualan{cardSuffix}
            </p>
            <p className="money-tabular mt-2 text-[32px] font-light leading-tight tracking-[-0.64px] text-text-primary">
              {loading || loadError ? '—' : formatRupiah(periodReport.totalSalesRp)}
            </p>
            {!loading && !loadError && (
              <p className="mt-1 text-[12px] text-text-muted">
                Omzet bersih · {periodMeta.subtitle}
              </p>
            )}
          </div>

          <div className="rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-1">
            <p className="text-[13px] font-medium text-text-muted">
              Varian Terlaris{cardSuffix}
            </p>
            <p className="mt-2 truncate text-[20px] font-medium leading-snug text-text-primary">
              {loading || loadError
                ? '—'
                : periodReport.topVariant
                  ? periodReport.topVariant.label
                  : 'Belum ada'}
            </p>
            {!loading && !loadError && (
              <p className="money-tabular mt-1 text-[12px] text-text-muted">
                {periodReport.topVariant
                  ? `${periodReport.topVariant.qty} cup terjual`
                  : 'Berdasarkan transaksi lunas'}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Filter Tanggal — khusus Admin */}
      {isAdmin && (
        <div className="mb-6 flex flex-col gap-4 rounded-card border border-border-hairline bg-canvas p-4 shadow-elevation-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePresetAll}
              className={`inline-flex h-11 items-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ${
                isAllSelected
                  ? 'bg-secondary-hover-bg text-primary'
                  : 'border border-border-hairline bg-canvas text-text-secondary hover:bg-canvas-soft hover:text-text-primary'
              }`}
            >
              Semua Tanggal
            </button>
            <button
              type="button"
              onClick={handlePresetToday}
              className={`inline-flex h-11 items-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ${
                isTodaySelected
                  ? 'bg-secondary-hover-bg text-primary'
                  : 'border border-border-hairline bg-canvas text-text-secondary hover:bg-canvas-soft hover:text-text-primary'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={handlePresetThisWeek}
              className={`inline-flex h-11 items-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ${
                isThisWeekSelected
                  ? 'bg-secondary-hover-bg text-primary'
                  : 'border border-border-hairline bg-canvas text-text-secondary hover:bg-canvas-soft hover:text-text-primary'
              }`}
            >
              Minggu Ini
            </button>
            <button
              type="button"
              onClick={handlePresetThisMonth}
              className={`inline-flex h-11 items-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ${
                isThisMonthSelected
                  ? 'bg-secondary-hover-bg text-primary'
                  : 'border border-border-hairline bg-canvas text-text-secondary hover:bg-canvas-soft hover:text-text-primary'
              }`}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={handlePresetThisYear}
              className={`inline-flex h-11 items-center rounded-pill px-4 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ${
                isThisYearSelected
                  ? 'bg-secondary-hover-bg text-primary'
                  : 'border border-border-hairline bg-canvas text-text-secondary hover:bg-canvas-soft hover:text-text-primary'
              }`}
            >
              Tahun Ini
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="filter-date-from"
                className="text-[12px] font-medium text-text-muted-soft"
              >
                Dari Tanggal (WIB)
              </label>
              <input
                id="filter-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="money-tabular h-11 w-full rounded-input border border-border-input bg-canvas px-3 text-[13px] text-text-primary hover:border-border-input-hover focus:border-border-focus sm:w-auto"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="filter-date-to"
                className="text-[12px] font-medium text-text-muted-soft"
              >
                Sampai Tanggal (WIB)
              </label>
              <input
                id="filter-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="money-tabular h-11 w-full rounded-input border border-border-input bg-canvas px-3 text-[13px] text-text-primary hover:border-border-input-hover focus:border-border-focus sm:w-auto"
              />
            </div>
          </div>
        </div>
      )}

      {/* Top 5 Produk Terlaris — khusus Admin (mengikuti filter tanggal aktif) */}
      {isAdmin && !loading && !loadError && topFiveProducts.length > 0 && (
        <section
          aria-label="Produk terlaris"
          className="mb-6 overflow-hidden rounded-card border border-border-hairline bg-canvas shadow-elevation-1"
        >
          <div className="flex items-center justify-between border-b border-border-hairline bg-canvas-soft px-5 py-3">
            <h2 className="text-[14px] font-semibold text-text-primary">
              Top {topFiveProducts.length} Produk / Varian Terlaris{cardSuffix}
            </h2>
            <span className="text-[12px] text-text-muted-soft">
              {periodMeta.subtitle}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-border-hairline text-[12px] font-medium text-text-muted">
                  <th className="w-12 px-5 py-2.5">#</th>
                  <th className="px-5 py-2.5">Produk &amp; Varian</th>
                  <th className="px-5 py-2.5 text-right">Terjual</th>
                  <th className="px-5 py-2.5 text-right">Subtotal Penjualan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {topFiveProducts.map((item, idx) => (
                  <tr key={item.label}>
                    <td className="money-tabular px-5 py-2.5 font-medium text-text-muted">
                      {idx + 1}
                    </td>
                    <td className="px-5 py-2.5 font-medium text-text-primary">
                      {item.label}
                    </td>
                    <td className="money-tabular px-5 py-2.5 text-right text-text-secondary">
                      {item.qty} cup
                    </td>
                    <td className="money-tabular px-5 py-2.5 text-right font-semibold text-text-primary">
                      {formatRupiah(item.revenueRp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Notifikasi aksi */}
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

      {actionError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
        >
          <span className="flex items-center gap-2.5">
            <AlertCircleIcon size={16} className="shrink-0" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError('')}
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
                <p className="text-[15px] font-medium">Gagal memuat riwayat</p>
                <p className="mt-0.5 text-[13px]">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReloadAll}
              className="inline-flex h-11 items-center gap-1.5 rounded-pill border border-error-border bg-canvas px-4 text-[13px] font-medium text-error-text transition-[background-color] duration-150 hover:bg-error-bg"
            >
              <RefreshIcon size={15} />
              <span>Coba Lagi</span>
            </button>
          </div>
        </div>
      ) : transactions.length === 0 ? (
        <div className="rounded-card border border-border-hairline bg-canvas p-10 text-center shadow-elevation-1">
          <p className="text-[16px] font-medium text-text-primary">
            {isAdmin ? periodMeta.emptyTitle : 'Belum ada transaksi Anda hari ini.'}
          </p>
          <p className="mt-1.5 text-[14px] text-text-muted">
            {isAdmin && !isAllSelected
              ? 'Coba pilih "Semua Tanggal" atau ubah rentang filter.'
              : 'Transaksi yang sudah disimpan di halaman Kasir akan muncul di sini.'}
          </p>
          {isAdmin && !isAllSelected && (
            <button
              type="button"
              onClick={handlePresetAll}
              className="mt-4 inline-flex h-11 items-center justify-center rounded-pill border border-border-input bg-canvas px-5 text-[13px] font-medium text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft"
            >
              Tampilkan Semua Tanggal
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-card border border-border-hairline bg-canvas shadow-elevation-1">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border-hairline bg-canvas-soft text-[12px] font-medium text-text-muted-soft">
                  <th className="px-3 py-3 sm:px-5">Nomor</th>
                  <th className="px-3 py-3 sm:px-5">Waktu</th>
                  {isAdmin && <th className="px-3 py-3 sm:px-5">Kasir</th>}
                  <th className="px-3 py-3 text-right sm:px-5">Jumlah Item</th>
                  <th className="px-3 py-3 text-right sm:px-5">Total</th>
                  <th className="px-3 py-3 sm:px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline text-[14px]">
                {transactions.map((tx) => {
                  const isVoided = tx.status === 'batal';

                  return (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTx(tx)}
                      className="cursor-pointer transition-[background-color] duration-150 hover:bg-canvas-soft"
                    >
                      <td className="px-3 py-3 sm:px-5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTx(tx);
                          }}
                          className="money-tabular inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
                        >
                          {tx.tx_number}
                        </button>
                      </td>
                      <td className="money-tabular whitespace-nowrap px-3 py-3 text-text-secondary sm:px-5">
                        {formatDateTimeWIB(tx.created_at)}
                      </td>
                      {isAdmin && (
                        <td className="whitespace-nowrap px-3 py-3 text-text-secondary sm:px-5">
                          {tx.cashier?.full_name || '-'}
                        </td>
                      )}
                      <td className="money-tabular whitespace-nowrap px-3 py-3 text-right text-text-secondary sm:px-5">
                        {tx.totalItems} item
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right sm:px-5">
                        <span
                          className={`money-tabular font-semibold ${
                            isVoided ? 'text-text-muted line-through' : 'text-text-primary'
                          }`}
                        >
                          {formatRupiah(tx.total_rp)}
                        </span>
                        {tx.discount_percent > 0 && (
                          <span className="money-tabular ml-2 rounded-pill bg-success-bg px-2 py-0.5 text-[11px] font-medium text-success-text">
                            -{tx.discount_percent}%
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 sm:px-5">
                        <span
                          className={`inline-flex rounded-pill px-2.5 py-0.5 text-[12px] font-medium ${
                            isVoided
                              ? 'bg-error-bg text-error-text'
                              : 'bg-success-bg text-success-text'
                          }`}
                        >
                          {isVoided ? 'Batal' : 'Lunas'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TransactionDetailModal
        transaction={selectedTx}
        isAdmin={isAdmin}
        onRequestVoid={handleOpenVoid}
        onRequestPrint={handleOpenPrint}
        onClose={() => setSelectedTx(null)}
      />

      <VoidTransactionModal
        open={Boolean(voidTarget)}
        transaction={voidTarget}
        submitting={voidSubmitting}
        serverError={voidError}
        onConfirm={handleConfirmVoid}
        onCancel={handleCloseVoid}
      />

      <ReceiptPrintModal
        receipt={receiptData}
        onClose={() => setReceiptData(null)}
      />
    </section>
  );
}
