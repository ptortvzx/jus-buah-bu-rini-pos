import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  USERNAME_PATTERN,
  isSupabaseConfigured,
  mapAuthError,
  supabase,
  usernameToInternalEmail,
} from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [authNotice, setAuthNotice] = useState(
    isSupabaseConfigured
      ? ''
      : 'Konfigurasi Supabase belum lengkap. Pastikan file .env.local berisi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY.'
  );

  const loadActiveProfile = useCallback(async (activeSession) => {
    if (!supabase || !activeSession?.user?.id) {
      setProfile(null);
      setLoading(false);
      return null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, role, is_active')
      .eq('id', activeSession.user.id)
      .maybeSingle();

    if (error) {
      setProfile(null);
      setAuthNotice('Gagal memuat profil akun. Coba muat ulang halaman.');
      setLoading(false);
      return null;
    }

    if (!data || !data.is_active) {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setAuthNotice(
        data && !data.is_active
          ? 'Akun Anda sedang dinonaktifkan. Hubungi Admin.'
          : 'Profil akun belum terdaftar di sistem. Hubungi Admin.'
      );
      setLoading(false);
      return null;
    }

    setProfile(data);
    setAuthNotice('');
    setLoading(false);
    return data;
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;

    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error || !data.session) {
        setSession(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setSession(data.session);
      loadActiveProfile(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);

      if (!nextSession) {
        setProfile(null);
        setLoading(false);
        return;
      }

      // Jadwalkan di luar callback agar tidak deadlock saat refresh token.
      setTimeout(() => {
        if (mounted) {
          loadActiveProfile(nextSession);
        }
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadActiveProfile]);

  const signIn = useCallback(async (rawUsername, password) => {
    if (!supabase) {
      return {
        error:
          'Konfigurasi Supabase belum lengkap. Hubungi pengelola sistem.',
      };
    }

    const username = rawUsername.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username)) {
      return {
        error:
          'Format username tidak valid (3–32 karakter, huruf kecil, angka, atau garis bawah).',
      };
    }

    setAuthNotice('');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: usernameToInternalEmail(username),
      password,
    });

    if (error || !data.session) {
      return { error: mapAuthError(error) };
    }

    setLoading(true);
    setSession(data.session);
    const loadedProfile = await loadActiveProfile(data.session);
    if (!loadedProfile) {
      return {
        error:
          'Akun tidak aktif atau profil belum tersedia. Hubungi Admin.',
      };
    }

    return { error: null, profile: loadedProfile };
  }, [loadActiveProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setAuthNotice('');
  }, []);

  const value = {
    session,
    profile,
    loading,
    authNotice,
    clearAuthNotice: () => setAuthNotice(''),
    isAdmin: profile?.role === 'admin',
    signIn,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
