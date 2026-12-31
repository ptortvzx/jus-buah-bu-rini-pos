import { supabase } from './supabase';

/**
 * Buat UUID v4 untuk idempotency_key transaksi.
 */
export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Terjemahkan error RPC create_sale menjadi pesan Bahasa Indonesia + flag refresh/network.
 */
export function mapSaleError(error) {
  if (!error) {
    return {
      message: 'Transaksi gagal disimpan. Silakan coba lagi.',
      shouldRefreshCatalog: false,
      isNetworkError: false,
    };
  }

  const raw = String(error.message || '');
  const lower = raw.toLowerCase();

  const knownPrefixes = [
    'OUT_OF_STOCK:',
    'PRICE_CHANGED:',
    'INACTIVE_ITEM:',
    'INSUFFICIENT_CASH:',
    'INVALID_DISCOUNT:',
    'EMPTY_CART:',
    'INVALID_QTY:',
    'INVALID_CASH:',
    'INVALID_INPUT:',
    'DUPLICATE_ITEM:',
    'INACTIVE_USER:',
    'UNAUTHENTICATED:',
    'FORBIDDEN:',
  ];

  for (const prefix of knownPrefixes) {
    if (raw.startsWith(prefix)) {
      const detail = raw.slice(prefix.length).trim();
      const shouldRefreshCatalog =
        prefix === 'OUT_OF_STOCK:' ||
        prefix === 'PRICE_CHANGED:' ||
        prefix === 'INACTIVE_ITEM:';
      return {
        message: detail || 'Transaksi ditolak oleh server.',
        shouldRefreshCatalog,
        isNetworkError: false,
      };
    }
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return {
      message: 'Koneksi bermasalah, transaksi belum dipastikan tersimpan.',
      shouldRefreshCatalog: false,
      isNetworkError: true,
    };
  }

  return {
    message: 'Transaksi gagal disimpan. Silakan coba lagi.',
    shouldRefreshCatalog: false,
    isNetworkError: false,
  };
}

/**
 * Panggil RPC atomik create_sale di Supabase.
 */
export async function submitSale({
  idempotencyKey,
  items,
  cashReceivedRp,
  expectedTotalRp,
  discountPercent = 0,
}) {
  const { data, error } = await supabase.rpc('create_sale', {
    p_idempotency_key: idempotencyKey,
    p_items: items.map((item) => ({
      variant_id: item.variantId,
      qty: item.qty,
    })),
    p_cash_received_rp: cashReceivedRp,
    p_expected_total_rp: expectedTotalRp,
    p_discount_percent: discountPercent,
  });

  if (error) {
    return { data: null, error: mapSaleError(error) };
  }
  return { data, error: null };
}

/**
 * Terjemahkan error RPC void_sale ke Bahasa Indonesia.
 */
export function mapVoidError(error) {
  if (!error) return 'Gagal membatalkan transaksi. Silakan coba lagi.';

  const raw = String(error.message || '');
  const lower = raw.toLowerCase();

  const knownPrefixes = [
    'FORBIDDEN:',
    'INACTIVE_USER:',
    'UNAUTHENTICATED:',
    'INVALID_REASON:',
    'INVALID_INPUT:',
    'NOT_FOUND:',
    'DUPLICATE_VOID:',
  ];

  for (const prefix of knownPrefixes) {
    if (raw.startsWith(prefix)) {
      return raw.slice(prefix.length).trim() || 'Pembatalan transaksi ditolak oleh server.';
    }
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return 'Koneksi bermasalah, pembatalan belum dipastikan tersimpan. Coba lagi.';
  }

  return 'Gagal membatalkan transaksi. Silakan coba lagi.';
}

/**
 * Panggil RPC atomik void_sale (khusus Admin aktif).
 */
export async function voidSale({ transactionId, reason }) {
  const { data, error } = await supabase.rpc('void_sale', {
    p_transaction_id: transactionId,
    p_reason: reason.trim(),
  });

  if (error) {
    return { data: null, error: mapVoidError(error) };
  }
  return { data, error: null };
}
