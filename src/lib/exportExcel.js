import { formatDateTimeWIB, getWIBDateKey } from './format';

/**
 * Ekspor laporan transaksi & detail item ke file .xlsx (khusus Admin).
 * Library exceljs di-load secara dinamis agar tidak membebani bundel awal.
 */
export async function exportTransactionsToExcel({ transactions, dateFrom, dateTo }) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default ?? mod;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Jus buah bu rini POS';
  workbook.created = new Date();

  const headerFill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0D253D' },
  };
  const headerFont = {
    bold: true,
    color: { argb: 'FFFFFFFF' },
    size: 11,
  };
  const moneyFormat = '"Rp"#,##0';

  // Sheet 1: Ringkasan Transaksi
  const summarySheet = workbook.addWorksheet('Ringkasan Transaksi');
  summarySheet.columns = [
    { header: 'Nomor Transaksi', key: 'tx_number', width: 22 },
    { header: 'Waktu (WIB)', key: 'created_at', width: 22 },
    { header: 'Kasir', key: 'cashier', width: 22 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Jumlah Item', key: 'qty', width: 14 },
    { header: 'Subtotal (Rp)', key: 'subtotal_rp', width: 16 },
    { header: 'Diskon (%)', key: 'discount_percent', width: 12 },
    { header: 'Diskon (Rp)', key: 'discount_rp', width: 16 },
    { header: 'Total (Rp)', key: 'total_rp', width: 16 },
    { header: 'Uang Diterima (Rp)', key: 'cash_received_rp', width: 20 },
    { header: 'Kembalian (Rp)', key: 'change_rp', width: 16 },
    { header: 'Alasan Batal', key: 'void_reason', width: 28 },
    { header: 'Waktu Batal (WIB)', key: 'voided_at', width: 22 },
  ];

  const summaryHeader = summarySheet.getRow(1);
  summaryHeader.font = headerFont;
  summaryHeader.fill = headerFill;
  summaryHeader.alignment = { vertical: 'middle' };
  summaryHeader.height = 24;

  let paidCount = 0;
  let voidCount = 0;
  let netSalesRp = 0;

  for (const tx of transactions) {
    const cashierLabel = tx.cashier?.full_name
      ? `${tx.cashier.full_name} (@${tx.cashier.username})`
      : '-';
    const isVoided = tx.status === 'batal';

    if (isVoided) {
      voidCount += 1;
    } else {
      paidCount += 1;
      netSalesRp += tx.total_rp;
    }

    const row = summarySheet.addRow({
      tx_number: tx.tx_number,
      created_at: formatDateTimeWIB(tx.created_at),
      cashier: cashierLabel,
      status: isVoided ? 'Batal' : 'Lunas',
      qty: tx.totalItems,
      subtotal_rp: tx.subtotal_rp ?? tx.total_rp,
      discount_percent: tx.discount_percent ?? 0,
      discount_rp: tx.discount_rp ?? 0,
      total_rp: tx.total_rp,
      cash_received_rp: tx.cash_received_rp,
      change_rp: tx.change_rp,
      void_reason: isVoided ? tx.void_reason || '-' : '',
      voided_at: isVoided && tx.voided_at ? formatDateTimeWIB(tx.voided_at) : '',
    });

    row.getCell('subtotal_rp').numFmt = moneyFormat;
    row.getCell('discount_rp').numFmt = moneyFormat;
    row.getCell('total_rp').numFmt = moneyFormat;
    row.getCell('cash_received_rp').numFmt = moneyFormat;
    row.getCell('change_rp').numFmt = moneyFormat;
  }

  // Baris ringkasan bawah
  summarySheet.addRow({});
  const totalRow = summarySheet.addRow({
    tx_number: 'RINGKASAN OMZET BERSIH',
    status: `${paidCount} Lunas / ${voidCount} Batal`,
    total_rp: netSalesRp,
  });
  totalRow.font = { bold: true };
  totalRow.getCell('total_rp').numFmt = moneyFormat;

  summarySheet.views = [{ state: 'frozen', ySplit: 1 }];

  // Sheet 2: Detail Item Snapshot
  const itemsSheet = workbook.addWorksheet('Detail Item');
  itemsSheet.columns = [
    { header: 'Nomor Transaksi', key: 'tx_number', width: 22 },
    { header: 'Waktu (WIB)', key: 'created_at', width: 22 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Produk', key: 'product', width: 24 },
    { header: 'Varian', key: 'variant', width: 16 },
    { header: 'Harga Satuan (Rp)', key: 'price_rp', width: 18 },
    { header: 'Qty', key: 'qty', width: 10 },
    { header: 'Subtotal (Rp)', key: 'subtotal_rp', width: 16 },
  ];

  const itemsHeader = itemsSheet.getRow(1);
  itemsHeader.font = headerFont;
  itemsHeader.fill = headerFill;
  itemsHeader.alignment = { vertical: 'middle' };
  itemsHeader.height = 24;

  for (const tx of transactions) {
    const isVoided = tx.status === 'batal';
    for (const item of tx.transaction_items ?? []) {
      const row = itemsSheet.addRow({
        tx_number: tx.tx_number,
        created_at: formatDateTimeWIB(tx.created_at),
        status: isVoided ? 'Batal' : 'Lunas',
        product: item.product_name_snapshot,
        variant: item.variant_name_snapshot,
        price_rp: item.unit_price_rp_snapshot,
        qty: item.qty,
        subtotal_rp: item.subtotal_rp,
      });
      row.getCell('price_rp').numFmt = moneyFormat;
      row.getCell('subtotal_rp').numFmt = moneyFormat;
    }
  }

  itemsSheet.views = [{ state: 'frozen', ySplit: 1 }];

  // Buat nama file deskriptif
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

  const filename = `laporan-jus-buah-bu-rini-${labelRange}.xlsx`;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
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
