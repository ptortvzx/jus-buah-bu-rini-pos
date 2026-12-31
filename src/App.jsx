import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import {
  RedirectIfAuthenticated,
  RequireAdmin,
  RequireAuth,
} from './components/RouteGuards';
import { AuthProvider } from './contexts/AuthContext';
import CashierPage from './pages/CashierPage';
import HistoryPage from './pages/HistoryPage';
import LoginPage from './pages/LoginPage';
import ProductsPage from './pages/ProductsPage';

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
              <Route path="/kasir" element={<CashierPage />} />
              <Route path="/riwayat" element={<HistoryPage />} />

              <Route element={<RequireAdmin />}>
                <Route path="/produk" element={<ProductsPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/kasir" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
