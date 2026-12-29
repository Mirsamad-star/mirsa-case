import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Box } from 'lucide-react';
import { useApp } from './store/app';
import { AppLayout, GuestLayout } from './components/Layout';
import { AdvertisementPopup } from './components/AdvertisementPopup';

const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })));
const CreditsPage = lazy(() => import('./pages/Credits').then((m) => ({ default: m.CreditsPage })));
const NotFoundPage = lazy(() => import('./pages/NotFound').then((m) => ({ default: m.NotFoundPage })));
const LoginPage = lazy(() => import('./pages/Auth').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/Auth').then((m) => ({ default: m.RegisterPage })));
const ForgotPage = lazy(() => import('./pages/Auth').then((m) => ({ default: m.ForgotPage })));
const ResetPage = lazy(() => import('./pages/Auth').then((m) => ({ default: m.ResetPage })));
const VerifyPage = lazy(() => import('./pages/Auth').then((m) => ({ default: m.VerifyPage })));
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const CasesPage = lazy(() => import('./pages/Cases').then((m) => ({ default: m.CasesPage })));
const CaseDetailPage = lazy(() => import('./pages/CaseDetail').then((m) => ({ default: m.CaseDetailPage })));
const InventoryPage = lazy(() => import('./pages/Inventory').then((m) => ({ default: m.InventoryPage })));
const MarketPage = lazy(() => import('./pages/Market').then((m) => ({ default: m.MarketPage })));
const BotPage = lazy(() => import('./pages/Bot').then((m) => ({ default: m.BotPage })));
const TradesPage = lazy(() => import('./pages/Trades').then((m) => ({ default: m.TradesPage })));
const TradeRoomPage = lazy(() => import('./pages/TradeRoom').then((m) => ({ default: m.TradeRoomPage })));
const ChatPage = lazy(() => import('./pages/Chat').then((m) => ({ default: m.ChatPage })));
const LeaderboardPage = lazy(() => import('./pages/Leaderboard').then((m) => ({ default: m.LeaderboardPage })));
const NotificationsPage = lazy(() => import('./pages/Notifications').then((m) => ({ default: m.NotificationsPage })));
const ProfilePage = lazy(() => import('./pages/Profile').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsPage })));

const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview').then((m) => ({ default: m.AdminOverview })));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers').then((m) => ({ default: m.AdminUsers })));
const AdminCases = lazy(() => import('./pages/admin/AdminCases').then((m) => ({ default: m.AdminCases })));
const AdminItems = lazy(() => import('./pages/admin/AdminItems').then((m) => ({ default: m.AdminItems })));
const AdminCatalog = lazy(() => import('./pages/admin/AdminCatalog').then((m) => ({ default: m.AdminCatalog })));
const AdminMarket = lazy(() => import('./pages/admin/AdminMarket').then((m) => ({ default: m.AdminMarket })));
const AdminReports = lazy(() => import('./pages/admin/AdminMarket').then((m) => ({ default: m.AdminReports })));
const AdminAdvertisements = lazy(() => import('./pages/admin/AdminAdvertisements').then((m) => ({ default: m.AdminAdvertisements })));
const AdminAnnouncements = lazy(() => import('./pages/admin/AdminSystem').then((m) => ({ default: m.AdminAnnouncements })));
const AdminSettings = lazy(() => import('./pages/admin/AdminSystem').then((m) => ({ default: m.AdminSettings })));
const AdminLogs = lazy(() => import('./pages/admin/AdminSystem').then((m) => ({ default: m.AdminLogs })));
const AdminSecurity = lazy(() => import('./pages/admin/AdminSystem').then((m) => ({ default: m.AdminSecurity })));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [pathname]);
  return null;
}

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-2xl border-2 border-gold-400/20 border-t-gold-400" />
        <Box size={24} className="text-gold-300" />
      </div>
      <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">MIRSA CASE</span>
    </div>
  );
}

function RequireAuth() {
  const user = useApp((s) => s.user);
  const ready = useApp((s) => s.ready);
  const loc = useLocation();
  // Wait for the session check (/api/auth/me) before redirecting, otherwise a
  // hard refresh on a protected page would bounce a logged-in user to /login.
  if (!ready) return <RouteFallback />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public pages with the guest header */}
          <Route element={<GuestLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/credits" element={<CreditsPage />} />
          </Route>

          {/* Auth pages (own layout) */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot" element={<ForgotPage />} />
          <Route path="/reset" element={<ResetPage />} />
          <Route path="/verify" element={<VerifyPage />} />

          {/* Protected app */}
          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/cases" element={<CasesPage />} />
              <Route path="/cases/:slug" element={<CaseDetailPage />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/market" element={<MarketPage />} />
              <Route path="/bot" element={<BotPage />} />
              <Route path="/trades" element={<TradesPage />} />
              <Route path="/trades/:id" element={<TradeRoomPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile/:id" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />

              {/* Admin panel (admin-only API; layout shows a guard message for non-admins) */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminOverview />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="cases" element={<AdminCases />} />
                <Route path="items" element={<AdminItems />} />
                <Route path="catalog" element={<AdminCatalog />} />
                <Route path="market" element={<AdminMarket />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="advertisements" element={<AdminAdvertisements />} />
                <Route path="announcements" element={<AdminAnnouncements />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="logs" element={<AdminLogs />} />
                <Route path="security" element={<AdminSecurity />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <AdvertisementPopup />
    </>
  );
}
