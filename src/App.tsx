import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Database,
  LogOut,
  PlusCircle,
  Wallet,
} from 'lucide-react';
import { LoadingState } from './components/StateFeedback';
import { AuthProvider, useAuth } from './context/AuthContext';
import { dataService } from './services/dataService';
import { configurationError } from './lib/supabase';
import { Tabs } from './components/Tabs';
import { BcdcLogo } from './components/Brand';
import type { AttendanceView } from './pages/AttendancePage';
import { NAV, formatRoute, parseHash, type Route } from './utils/nav';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AttendancePage = lazy(() => import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage })));
const ClientsPackagesPage = lazy(() => import('./pages/ClientsPackagesPage').then((m) => ({ default: m.ClientsPackagesPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const FinanceReportPage = lazy(() => import('./pages/FinancePages').then((m) => ({ default: m.FinanceReportPage })));
const PaymentsPage = lazy(() => import('./pages/FinancePages').then((m) => ({ default: m.PaymentsPage })));
const TherapistInputPage = lazy(() =>
  import('./pages/TherapistInputPage').then((m) => ({ default: m.TherapistInputPage })),
);
const TherapistSessionsPage = lazy(() =>
  import('./pages/TherapistSessionsPage').then((m) => ({ default: m.TherapistSessionsPage })),
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);

function AuthenticatedShell() {
  const { profile, loading, signOut } = useAuth();
  const [route, setRoute] = useState<Route>({ page: '' });
  const [unreadCount, setUnreadCount] = useState(0);

  const role = profile?.role;

  useEffect(() => {
    if (!role) return;
    const sync = () => {
      const next = parseHash(role, window.location.hash);
      setRoute(next);
      const target = formatRoute(role, next);
      if (window.location.hash !== target) window.location.replace(target);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [role]);

  const refreshUnread = useCallback(async () => {
    if (role !== 'terapis') return;
    try {
      const count = await dataService.countUnreadNotifications();
      setUnreadCount(count);
    } catch {
      // ignore transient polling failure
    }
  }, [role]);

  useEffect(() => {
    if (role !== 'terapis') return;
    void refreshUnread();
    const onFocus = () => void refreshUnread();
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => void refreshUnread(), 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [role, refreshUnread]);

  function navigate(page: string, tab?: string) {
    if (!role) return;
    const def = NAV[role].find((p) => p.id === page);
    const next: Route = { page, tab: tab ?? def?.tabs?.[0]?.id };
    setRoute(next);
    const target = formatRoute(role, next);
    if (window.location.hash !== target) window.location.hash = target;
  }

  if (configurationError) {
    return (
      <main className="mx-auto max-w-lg p-8" role="alert">
        <h1 className="text-xl font-bold">Konfigurasi diperlukan</h1>
        <p className="mt-3">{configurationError}</p>
      </main>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-sm">
          <LoadingState message="Memeriksa sesi masuk..." />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <Suspense fallback={<LoadingState message="Memuat halaman masuk..." />}>
        <LoginPage />
      </Suspense>
    );
  }

  const ICONS: Record<string, typeof BarChart3> = {
    dashboard: BarChart3,
    klien: ClipboardList,
    absensi: CalendarDays,
    keuangan: Wallet,
    pengaturan: Database,
    input: PlusCircle,
    sesi: ClipboardList,
    notifikasi: Bell,
  };
  const navItems = NAV[profile.role].map((p) => ({
    id: p.id,
    label: p.label,
    icon: ICONS[p.id] ?? CheckSquare,
    badge: p.id === 'notifikasi' ? unreadCount : undefined,
  }));
  const currentPage = NAV[profile.role].find((p) => p.id === route.page) ?? NAV[profile.role][0];
  const tabBar = currentPage.tabs ? (
    <Tabs
      label={`Bagian ${currentPage.label}`}
      tabs={currentPage.tabs}
      active={route.tab ?? currentPage.tabs[0].id}
      onChange={(tab) => navigate(currentPage.id, tab)}
    />
  ) : null;

  const initials = profile.display_name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  const roleLabel = { admin: 'Admin', finance: 'Finance', terapis: 'Terapis' }[profile.role] ?? profile.role;

  const navButtons = (variant: 'top' | 'bottom') =>
    navItems.map((item) => {
      const Icon = item.icon;
      const active = route.page === item.id;
      return (
        <button
          key={item.id}
          type="button"
          aria-current={active ? 'page' : undefined}
          onClick={() => navigate(item.id)}
          className={variant === 'top' ? 'topnav-item' : 'bottomnav-item'}
        >
          <span className="relative inline-flex">
            <Icon className={variant === 'top' ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden />
            {variant === 'bottom' && item.badge !== undefined && item.badge > 0 && <span className="nav-dot" aria-hidden />}
          </span>
          <span>{item.label}</span>
          {variant === 'top' && item.badge !== undefined && item.badge > 0 && (
            <span aria-label={`${item.badge} belum dibaca`} className="count-pill">
              {item.badge}
            </span>
          )}
          {variant === 'bottom' && item.badge !== undefined && item.badge > 0 && (
            <span className="sr-only">{item.badge} belum dibaca</span>
          )}
        </button>
      );
    });

  return (
    <div className="app-shell min-h-screen">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="flex min-w-0 items-center gap-2.5">
            <BcdcLogo size={34} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-[15px] font-bold text-[var(--bcdc-ink)]">BCDC Absensi</span>
                {dataService.mode === 'demo' ? <span className="badge badge-warning">Mode demo</span> : null}
              </div>
              <p className="truncate text-xs text-[var(--bcdc-muted)]">Klinik terapi anak</p>
            </div>
          </div>

          <nav aria-label="Navigasi utama" className="topnav">
            {navButtons('top')}
          </nav>

          <div className="flex items-center gap-2.5">
            <span className="avatar" aria-hidden>
              {initials}
            </span>
            <div className="hidden min-w-0 leading-tight sm:block">
              <p className="truncate text-sm font-semibold text-[var(--bcdc-ink)]">{profile.display_name}</p>
              <p className="text-xs text-[var(--bcdc-muted)]">{roleLabel}</p>
            </div>
            <button type="button" onClick={() => void signOut()} className="icon-button" aria-label="Keluar" title="Keluar">
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Navigasi utama (HP)" className="bottomnav">
        {navButtons('bottom')}
      </nav>

      <main className="page-wrap">
        <Suspense fallback={<LoadingState message="Memuat halaman..." />}>
          {tabBar}
          {profile.role !== 'terapis' && (
            <>
              {route.page === 'dashboard' && <DashboardPage />}
              {route.page === 'klien' && <ClientsPackagesPage canEdit={profile.role === 'admin'} />}
              {route.page === 'absensi' && (
                <AttendancePage readOnly={profile.role !== 'admin'} view={route.tab as AttendanceView | undefined} />
              )}
              {route.page === 'keuangan' && route.tab !== 'pembayaran' && (
                <FinanceReportPage canClose={profile.role === 'admin'} canExport={profile.role === 'admin'} />
              )}
              {route.page === 'keuangan' && route.tab === 'pembayaran' && <PaymentsPage />}
              {profile.role === 'admin' && route.page === 'pengaturan' && <SettingsPage />}
            </>
          )}

          {profile.role === 'terapis' && (
            <>
              {route.page === 'input' && <TherapistInputPage onGoToMySessions={() => navigate('sesi')} />}
              {route.page === 'sesi' && <TherapistSessionsPage />}
              {route.page === 'notifikasi' && <NotificationsPage onReadChange={() => void refreshUnread()} />}
            </>
          )}
        </Suspense>
      </main>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AuthenticatedShell />
    </AuthProvider>
  );
}

export default App;
