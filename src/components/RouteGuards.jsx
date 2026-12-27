import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function FullPageLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas-soft px-4">
      <div className="flex items-center gap-3 rounded-card border border-border-hairline bg-canvas px-5 py-4 shadow-elevation-1">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-pill border-2 border-border-hairline border-t-primary"
        />
        <span className="text-[14px] text-text-secondary">Memeriksa sesi...</span>
      </div>
    </div>
  );
}

export function RequireAuth() {
  const { session, profile, loading } = useAuth();

  if (loading) return <FullPageLoader />;
  if (!session || !profile) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { profile, loading } = useAuth();

  if (loading) return <FullPageLoader />;
  if (!profile || profile.role !== 'admin') {
    return <Navigate to="/kasir" replace />;
  }
  return <Outlet />;
}

export function RedirectIfAuthenticated() {
  const { session, profile, loading } = useAuth();

  if (loading) return <FullPageLoader />;
  if (session && profile) return <Navigate to="/kasir" replace />;
  return <Outlet />;
}
