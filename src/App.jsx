import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import {
  RedirectIfAuthenticated,
  RequireAdmin,
  RequireAuth,
} from './components/RouteGuards';
import { AuthProvider } from './contexts/AuthContext';
import LoginPage from './pages/LoginPage';
import PlaceholderPage from './pages/PlaceholderPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/kasir" replace />} />

          <Route element={<RedirectIfAuthenticated />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route
                path="/kasir"
                element={
                  <PlaceholderPage
                    title="Kasir"
                    accessLabel="Admin & Kasir"
                    description="Pencarian produk/varian aktif, keranjang belanja, dan pembayaran tunai."
                    route="/kasir"
                  />
                }
              />
              <Route
                path="/riwayat"
                element={
                  <PlaceholderPage
                    title="Riwayat & Laporan"
                    accessLabel="Admin & Kasir (terbatas)"
                    description="Ringkasan laporan hari ini, daftar transaksi, pembatalan (Admin), dan ekspor Excel (Admin)."
                    route="/riwayat"
                  />
                }
              />

              <Route element={<RequireAdmin />}>
                <Route
                  path="/produk"
                  element={
                    <PlaceholderPage
                      title="Produk & Stok"
                      accessLabel="Khusus Admin"
                      description="Kelola daftar produk, varian, harga rupiah bulat, stok, dan status aktif/nonaktif."
                      route="/produk"
                    />
                  }
                />
                <Route
                  path="/pengguna"
                  element={
                    <PlaceholderPage
                      title="Pengguna"
                      accessLabel="Khusus Admin"
                      description="Kelola akun Kasir: buat akun baru, aktif/nonaktifkan, dan reset password."
                      route="/pengguna"
                    />
                  }
                />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/kasir" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
