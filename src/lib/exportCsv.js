import { formatDateTimeWIB, getWIBDateKey } from './format';

/**
 * Lindungi sel CSV dari formula injection (=, +, -, @, tab, CR)
 * dan escape tanda kutip ganda sesuai RFC 4180.
 */
function escapeCsvCell(rawValue) {
  const str = String(rawValue ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Ekspor transaksi terfilter ke file CSV (UTF-8 BOM agar rapi dibuka di Excel).
 */
export function exportTransactionsToCsv({ transactions, dateFrom, dateTo }) {
  const headers = [
    'Nomor Transaksi',
    'Waktu (WIB)',
    'Kasir',
    'Status',
    'Jumlah Item',
    'Subtotal (Rp)',
    'Diskon (%)',
    'Diskon (Rp)',
    'Total (Rp)',
    'Uang Diterima (Rp)',
    'Kembalian (Rp)',
    'Alasan Batal',
    'Waktu Batal (WIB)',
    'Rincian Item',
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const tx of transactions) {
    const isVoided = tx.status === 'batal';
    const cashierLabel = tx.cashier?.full_name
      ? `${tx.cashier.full_name} (@${tx.cashier.username})`
      : '-';

    const itemsSummary = (tx.transaction_items ?? [])
      .map(
        (item) =>
          `${item.product_name_snapshot} (${item.variant_name_snapshot}) x${item.qty}`
      )
      .join('; ');

    const values = [
      tx.tx_number,
      formatDateTimeWIB(tx.created_at),
      cashierLabel,
      isVoided ? 'Batal' : 'Lunas',
      tx.totalItems ?? 0,
      tx.subtotal_rp ?? tx.total_rp,
      tx.discount_percent ?? 0,
      tx.discount_rp ?? 0,
      tx.total_rp,
      tx.cash_received_rp,
      tx.change_rp,
      isVoided ? tx.void_reason || '-' : '',
      isVoided && tx.voided_at ? formatDateTimeWIB(tx.voided_at) : '',
      itemsSummary,
    ];

    rows.push(values.map(escapeCsvCell).join(','));
  }

  const labelRange =
    dateFrom && dateTo
      ? dateFrom === dateTo
        ? dateFrom
        : `${dateFrom}_sd_${dateTo}`
      : dateFrom
        ? `mulai_${dateFrom}`
        : dateTo
          ? `sampai_${dateTo}`
          : getWIBDateKey(new Date());

  const filename = `laporan-jus-buah-bu-rini-${labelRange}.csv`;
  const csvContent = `\uFEFF${rows.join('\r\n')}`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return filename;
}
