import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const INTERNAL_EMAIL_DOMAIN = 'jusburini.internal';
export const USERNAME_PATTERN = /^[a-z0-9_]{3,32}$/;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function usernameToInternalEmail(username) {
  return `${username.trim().toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function mapAuthError(error) {
  if (!error) return 'Terjadi kesalahan saat masuk. Coba lagi.';

  const msg = String(error.message || '').toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return 'Username atau password salah.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Akun belum diaktifkan. Hubungi Admin.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Koneksi bermasalah. Periksa internet Anda lalu coba lagi.';
  }
  return 'Gagal masuk. Periksa username dan password Anda.';
}
