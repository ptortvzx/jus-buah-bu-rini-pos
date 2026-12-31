/**
 * Format angka bulat rupiah ke "Rp12.000" tanpa desimal.
 */
export function formatRupiah(amount) {
  const value = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.abs(value));
  return value < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

/**
 * Validasi input string harus berupa bilangan bulat >= 0 (tanpa titik/koma/minus).
 * Mengembalikan { value, error }.
 */
export function parseNonNegativeInt(raw, fieldLabel) {
  const cleaned = String(raw ?? '').trim();
  if (cleaned === '') {
    return { value: null, error: `${fieldLabel} wajib diisi.` };
  }
  if (!/^\d+$/.test(cleaned)) {
    return {
      value: null,
      error: `${fieldLabel} harus berupa angka bulat 0 atau lebih (tanpa desimal atau tanda minus).`,
    };
  }
  const parsed = Number(cleaned);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2147483647) {
    return {
      value: null,
      error: `${fieldLabel} di luar batas yang didukung.`,
    };
  }
  return { value: parsed, error: null };
}

/**
 * Terjemahkan error Supabase/Postgres ke pesan Bahasa Indonesia yang ringkas.
 */
export function mapProductError(error, fallback = 'Gagal menyimpan data produk.') {
  if (!error) return fallback;

  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();

  if (code === '42501' || msg.includes('row-level security') || msg.includes('permission denied')) {
    return 'Akses ditolak. Hanya Admin aktif yang dapat mengubah data produk.';
  }
  if (code === '23505' || msg.includes('duplicate key')) {
    return 'Nama varian sudah ada pada produk ini. Gunakan nama varian lain.';
  }
  if (code === '23514' || msg.includes('check constraint')) {
    return 'Nilai harga atau stok tidak valid (harus angka bulat 0 atau lebih).';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Koneksi bermasalah. Periksa internet Anda lalu coba lagi.';
  }
  return fallback;
}

/**
 * Kunci tanggal YYYY-MM-DD dalam zona waktu Asia/Jakarta (WIB).
 */
export function getWIBDateKey(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Kunci tanggal Senin awal minggu berjalan (YYYY-MM-DD) dalam zona waktu WIB.
 */
export function getWIBWeekStartKey(dateInput = new Date()) {
  const todayKey = getWIBDateKey(dateInput);
  if (!todayKey) return '';
  const [y, m, d] = todayKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const day = utc.getUTCDay(); // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  const diffToMonday = day === 0 ? 6 : day - 1;
  utc.setUTCDate(utc.getUTCDate() - diffToMonday);
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Kunci tanggal 1 bulan berjalan (YYYY-MM-DD) dalam zona waktu WIB.
 */
export function getWIBMonthStartKey(dateInput = new Date()) {
  const todayKey = getWIBDateKey(dateInput);
  if (!todayKey) return '';
  const [y, m] = todayKey.split('-');
  return `${y}-${m}-01`;
}

/**
 * Kunci tanggal 1 Januari tahun berjalan (YYYY-MM-DD) dalam zona waktu WIB.
 */
export function getWIBYearStartKey(dateInput = new Date()) {
  const todayKey = getWIBDateKey(dateInput);
  if (!todayKey) return '';
  const [y] = todayKey.split('-');
  return `${y}-01-01`;
}

/**
 * Format timestamp ISO menjadi tampilan waktu WIB ringkas (contoh: "31 Des 2026, 05.30 WIB").
 */
export function formatDateTimeWIB(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${formatted} WIB`;
}

/**
 * Terjemahkan error pembacaan riwayat transaksi ke Bahasa Indonesia.
 */
export function mapHistoryError(error, fallback = 'Gagal memuat riwayat transaksi.') {
  if (!error) return fallback;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();

  if (code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
    return 'Akses ditolak. Pastikan akun Anda aktif dan sudah masuk.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Koneksi bermasalah. Periksa internet Anda lalu coba lagi.';
  }
  return fallback;
}
