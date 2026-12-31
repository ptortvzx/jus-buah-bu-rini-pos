import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BoxIcon,
  BrandMarkIcon,
  HistoryIcon,
  LogOutIcon,
  MenuIcon,
  RegisterIcon,
  XIcon,
} from './Icons';
import ThemeToggle from './ThemeToggle';
import { useAuth } from '../contexts/AuthContext';

const NAV_ITEMS = [
  { to: '/kasir', label: 'Kasir', icon: RegisterIcon, adminOnly: false },
  { to: '/riwayat', label: 'Riwayat', icon: HistoryIcon, adminOnly: false },
  { to: '/produk', label: 'Produk', icon: BoxIcon, adminOnly: true },
];

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, isAdmin, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  // Tutup drawer mobile saat pindah route
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Tutup drawer dengan tombol Escape
  useEffect(() => {
    if (!drawerOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') setDrawerOpen(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  async function handleLogout() {
    setDrawerOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  }

  function renderSidebarContent(isMobileDrawer = false) {
    return (
      <>
        <div className="flex items-center justify-between gap-3 border-b border-border-hairline px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-compact bg-primary text-on-primary">
              <BrandMarkIcon size={20} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight text-text-primary">
                Jus buah bu rini
              </p>
              <p className="truncate text-[12px] leading-tight text-text-muted">
                Sistem Kasir (POS)
              </p>
            </div>
          </div>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-text-secondary transition-[background-color,color] duration-150 hover:bg-canvas-soft hover:text-text-primary"
            >
              <XIcon size={20} />
            </button>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-1.5 px-3 py-4">
          {visibleItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                [
                  'flex min-h-11 items-center gap-3 rounded-pill px-4 py-2.5 text-[14px] font-medium transition-[background-color,color] duration-150',
                  isActive
                    ? 'bg-secondary-hover-bg text-primary'
                    : 'text-text-secondary hover:bg-canvas-soft hover:text-text-primary',
                ].join(' ')
              }
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border-hairline px-3 py-4">
          {profile && (
            <div className="mb-3 rounded-card border border-border-hairline bg-canvas-soft px-3.5 py-3">
              <p className="truncate text-[13px] font-medium text-text-primary">
                {profile.full_name}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="truncate text-[12px] text-text-muted-soft">
                  @{profile.username}
                </span>
                <span className="rounded-pill bg-pill-tag-bg px-2.5 py-0.5 text-[11px] font-medium text-pill-tag-text">
                  {isAdmin ? 'Admin' : 'Kasir'}
                </span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-pill px-4 py-2.5 text-[14px] font-medium text-text-secondary transition-[background-color,color] duration-150 hover:bg-error-bg hover:text-error-text"
          >
            <LogOutIcon size={18} />
            <span>Keluar</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-dvh bg-canvas-soft text-text-primary">
      {/* Sidebar desktop (tetap tampil di >= 1024px) */}
      <aside
        aria-label="Navigasi utama"
        className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border-hairline bg-canvas lg:flex"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Drawer mobile/tablet (< 1024px) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[var(--scrim)] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="flex h-dvh w-72 max-w-[85vw] flex-col border-r border-border-hairline bg-canvas shadow-elevation-2">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 shrink-0 items-center justify-between gap-2.5 border-b border-border-hairline bg-canvas px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-border-input bg-canvas text-text-primary transition-[background-color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft lg:hidden"
            >
              <MenuIcon size={20} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-text-primary lg:hidden">
                Jus buah bu rini
              </p>
              <p className="hidden text-[13px] text-text-muted sm:block">
                Zona waktu laporan:{' '}
                <span className="font-medium text-text-secondary">
                  Asia/Jakarta (WIB)
                </span>
              </p>
              <p className="text-[11px] text-text-muted sm:hidden">WIB</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <ThemeToggle />
            {profile && (
              <span className="hidden rounded-pill border border-border-hairline bg-canvas-soft px-3 py-1.5 text-[12px] font-medium text-text-secondary sm:inline-flex">
                {isAdmin ? 'Akses Admin' : 'Akses Kasir'}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
