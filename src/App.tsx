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
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { LoadingState } from './components/StateFeedback';
import { AuthProvider, useAuth } from './context/AuthContext';
import { dataService } from './services/dataService';
import { configurationError } from './lib/supabase';
import { Tabs } from './components/Tabs';
import { NAV, formatRoute, parseHash, type Route } from './utils/nav';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AdminRecapPage = lazy(() => import('./pages/AdminRecapPage').then((m) => ({ default: m.AdminRecapPage })));
const AttendancePage = lazy(() => import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage })));
const AdminVerificationPage = lazy(() =>
  import('./pages/AdminVerificationPage').then((m) => ({ default: m.AdminVerificationPage })),
);
const AdminMasterDataPage = lazy(() =>
  import('./pages/AdminMasterDataPage').then((m) => ({ default: m.AdminMasterDataPage })),
);
const ClientsPackagesPage = lazy(() =>
  import('./pages/ClientsPackagesPage').then((m) => ({ default: m.ClientsPackagesPage })),
);
const RevenuePage = lazy(() => import('./pages/FinancePages').then((m) => ({ default: m.RevenuePage })));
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
  const [verificationMonthFilter, setVerificationMonthFilter] = useState<{
    year?: number;
    month?: number;
  }>({});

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

  function handleOpenVerificationQueue(year: number, month: number) {
    setVerificationMonthFilter({ year, month });
    navigate('absensi', 'verifikasi');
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
      onChange={(tab) => {
        if (tab === 'verifikasi') setVerificationMonthFilter({});
        navigate(currentPage.id, tab);
      }}
    />
  ) : null;

  return (
    <div className="app-shell min-h-screen">
      <header className="app-header border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="brand-mark flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-slate-900">
                  BCDC <span className="font-medium text-teal-700">/ Absensi</span>
                </span>
                {dataService.mode === 'demo' ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    MODE DEMO
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-500">
                {profile.display_name} ·{' '}
                <span className="font-medium capitalize text-slate-700">{profile.role}</span>
              </p>
            </div>
          </div>

          <nav aria-label="Navigasi utama" className="app-nav flex w-full items-center gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = route.page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    navigate(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    active ? 'bg-teal-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      aria-label={`${item.badge} belum dibaca`}
                      className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        active ? 'bg-white text-teal-700' : 'bg-rose-600 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => void signOut()}
              className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </nav>
        </div>
      </header>

      <main className="page-wrap mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        <Suspense fallback={<LoadingState message="Memuat halaman..." />}>
          {tabBar}
          {profile.role !== 'terapis' && (
            <>
              {route.page === 'dashboard' && (
                <AdminRecapPage
                  onOpenVerificationQueue={profile.role === 'admin' ? handleOpenVerificationQueue : undefined}
                />
              )}
              {route.page === 'klien' && <ClientsPackagesPage canEdit={profile.role === 'admin'} />}
              {route.page === 'absensi' && route.tab !== 'verifikasi' && (
                <AttendancePage readOnly={profile.role !== 'admin'} />
              )}
              {profile.role === 'admin' && route.page === 'absensi' && route.tab === 'verifikasi' && (
                <AdminVerificationPage
                  initialYear={verificationMonthFilter.year}
                  initialMonth={verificationMonthFilter.month}
                />
              )}
              {route.page === 'keuangan' && route.tab !== 'spp' && <RevenuePage />}
              {route.page === 'keuangan' && route.tab === 'spp' && <PaymentsPage />}
              {profile.role === 'admin' && route.page === 'pengaturan' && <AdminMasterDataPage />}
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
