import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BoxIcon,
  BrandMarkIcon,
  HistoryIcon,
  LogOutIcon,
  RegisterIcon,
  UsersIcon,
} from './Icons';
import { useAuth } from '../contexts/AuthContext';

const NAV_ITEMS = [
  { to: '/kasir', label: 'Kasir', icon: RegisterIcon, adminOnly: false },
  { to: '/riwayat', label: 'Riwayat', icon: HistoryIcon, adminOnly: false },
  { to: '/produk', label: 'Produk', icon: BoxIcon, adminOnly: true },
  { to: '/pengguna', label: 'Pengguna', icon: UsersIcon, adminOnly: true },
];

export default function AppLayout() {
  const navigate = useNavigate();
  const { profile, isAdmin, signOut } = useAuth();

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  async function handleLogout() {
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-dvh bg-canvas-soft text-text-primary">
      <aside
        aria-label="Navigasi utama"
        className="sticky top-0 flex h-dvh w-64 shrink-0 flex-col border-r border-border-hairline bg-canvas"
      >
        <div className="flex items-center gap-3 border-b border-border-hairline px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-compact bg-primary text-on-primary">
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

        <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
          {visibleItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                [
                  'flex items-center gap-2.5 rounded-pill px-3.5 py-2.5 text-[14px] font-medium transition-[background-color,color] duration-150',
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
            <div className="mb-3 rounded-card border border-border-hairline bg-canvas-soft px-3 py-2.5">
              <p className="truncate text-[13px] font-medium text-text-primary">
                {profile.full_name}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="truncate text-[12px] text-text-muted-soft">
                  @{profile.username}
                </span>
                <span className="rounded-pill bg-pill-tag-bg px-2 py-0.5 text-[11px] font-medium text-pill-tag-text">
                  {isAdmin ? 'Admin' : 'Kasir'}
                </span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-pill px-3.5 py-2.5 text-[14px] font-medium text-text-secondary transition-[background-color,color] duration-150 hover:bg-error-bg hover:text-error-text"
          >
            <LogOutIcon size={18} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-border-hairline bg-canvas px-6">
          <p className="text-[13px] text-text-muted">
            Zona waktu laporan:{' '}
            <span className="font-medium text-text-secondary">
              Asia/Jakarta (WIB)
            </span>
          </p>
          {profile && (
            <span className="rounded-pill border border-border-hairline bg-canvas-soft px-3 py-1 text-[12px] font-medium text-text-secondary">
              {isAdmin ? 'Akses Admin' : 'Akses Kasir'}
            </span>
          )}
        </header>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
