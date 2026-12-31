import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircleIcon,
  BrandMarkIcon,
  EyeIcon,
  EyeOffIcon,
} from '../components/Icons';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { signIn, authNotice, clearAuthNotice } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const displayedError = error || authNotice;

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const trimmedUsername = username.trim();
    if (!trimmedUsername && !password) {
      setError('Masukkan username dan password.');
      return;
    }
    if (!trimmedUsername) {
      setError('Username wajib diisi.');
      return;
    }
    if (!password) {
      setError('Password wajib diisi.');
      return;
    }

    setError('');
    clearAuthNotice();
    setSubmitting(true);

    const result = await signIn(trimmedUsername, password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    navigate('/kasir', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas-soft px-4 py-6 sm:py-10">
      <div className="mb-6 flex justify-end">
        <ThemeToggle />
      </div>
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-card bg-primary text-on-primary shadow-elevation-1">
            <BrandMarkIcon size={24} />
          </div>
          <h1 className="text-[26px] font-light leading-tight tracking-[-0.26px] text-text-primary">
            Jus buah bu rini
          </h1>
          <p className="mt-1.5 text-[15px] text-text-muted-soft">
            Masuk ke sistem kasir (POS)
          </p>
        </div>

        <section
          aria-labelledby="login-heading"
          className="rounded-card border border-border-hairline bg-canvas p-5 shadow-elevation-2 sm:p-6"
        >
          <h2
            id="login-heading"
            className="text-[18px] font-medium leading-snug text-text-primary"
          >
            Masuk ke akun Anda
          </h2>
          <p className="mt-1 text-[13px] text-text-muted">
            Gunakan username dan password yang diberikan Admin.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="username"
                className="text-[14px] font-medium text-text-secondary"
              >
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck="false"
                disabled={submitting}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                  if (authNotice) clearAuthNotice();
                }}
                placeholder="contoh: kasir1"
                className="h-11 w-full rounded-input border border-border-input bg-canvas px-3.5 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="password"
                className="text-[14px] font-medium text-text-secondary"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={submitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                    if (authNotice) clearAuthNotice();
                  }}
                  placeholder="Masukkan password"
                  className="h-11 w-full rounded-input border border-border-input bg-canvas pl-3.5 pr-11 text-[15px] text-text-primary placeholder:text-text-muted transition-[border-color] duration-150 hover:border-border-input-hover focus:border-border-focus disabled:bg-disabled-bg disabled:text-disabled-text"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-input text-text-muted transition-[color,background-color] duration-150 hover:bg-canvas-soft hover:text-text-primary disabled:hover:bg-transparent"
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
            </div>

            {displayedError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-compact border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
              >
                <AlertCircleIcon size={16} className="mt-0.5 shrink-0" />
                <span>{displayedError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-pill bg-primary px-5 text-[15px] font-medium text-on-primary transition-[background-color] duration-150 hover:bg-primary-hover active:bg-primary-press disabled:bg-disabled-bg disabled:text-disabled-text"
            >
              {submitting ? 'Memproses...' : 'Masuk'}
            </button>
          </form>
        </section>

        <p className="mt-6 text-center text-[12px] text-text-muted-soft">
          Akun kasir dibuat oleh Admin. Tidak ada pendaftaran mandiri.
        </p>
      </div>
    </div>
  );
}
