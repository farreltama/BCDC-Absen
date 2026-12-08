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
  Receipt,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { LoadingState } from './components/StateFeedback';
import { AuthProvider, useAuth } from './context/AuthContext';
import { dataService } from './services/dataService';
import { configurationError } from './lib/supabase';
import { phase2Service } from './utils/phase2Bridge';
import type { UserRole } from './types/domain';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AdminRecapPage = lazy(() => import('./pages/AdminRecapPage').then((m) => ({ default: m.AdminRecapPage })));
const AttendancePage = lazy(() => import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage })));
const AdminVerificationPage = lazy(() =>
  import('./pages/AdminVerificationPage').then((m) => ({ default: m.AdminVerificationPage })),
);
const AdminMasterDataPage = lazy(() =>
  import('./pages/AdminMasterDataPage').then((m) => ({ default: m.AdminMasterDataPage })),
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

type AdminRoute = 'rekap' | 'absensi' | 'verifikasi' | 'pendapatan' | 'spp' | 'database';
type TherapistRoute = 'input' | 'sesi' | 'notifikasi';
type FinanceRoute = 'pendapatan' | 'spp' | 'rekap';

const ROLE_ROUTES: Record<UserRole, readonly string[]> = {
  admin: ['rekap', 'absensi', 'verifikasi', 'pendapatan', 'spp', 'database'],
  terapis: ['input', 'sesi', 'notifikasi'],
  finance: ['pendapatan', 'spp', 'rekap'],
};

const DEFAULT_ROUTE: Record<UserRole, string> = {
  admin: 'rekap',
  terapis: 'input',
  finance: 'pendapatan',
};

function readHashRoute(role: UserRole): string {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const [hashRole, page] = hash.split('/');
  if (hashRole === role && page && ROLE_ROUTES[role].includes(page)) {
    return page;
  }
  return DEFAULT_ROUTE[role];
}

function writeHashRoute(role: UserRole, page: string) {
  const target = `#/${role}/${page}`;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

function AuthenticatedShell() {
  const { profile, loading, signOut } = useAuth();
  const [route, setRoute] = useState<string>('rekap');
  const [unreadCount, setUnreadCount] = useState(0);
  const [verificationMonthFilter, setVerificationMonthFilter] = useState<{
    year?: number;
    month?: number;
  }>({});

  const role = profile?.role;

  useEffect(() => {
    if (!role) return;
    const sync = () => {
      const next = readHashRoute(role);
      setRoute(next);
      writeHashRoute(role, next);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [role]);

  const refreshUnread = useCallback(async () => {
    if (role !== 'terapis') return;
    try {
      const count = await phase2Service.countUnreadNotifications();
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

  function navigate(nextPage: string) {
    if (!role) return;
    setRoute(nextPage);
    writeHashRoute(role, nextPage);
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
    navigate('verifikasi');
  }

  const navItems: { id: string; label: string; icon: typeof BarChart3; badge?: number }[] =
    profile.role === 'admin'
      ? [
          { id: 'rekap', label: 'Rekap', icon: BarChart3 },
          { id: 'absensi', label: 'Absensi Bulanan', icon: CalendarDays },
          { id: 'verifikasi', label: 'Verifikasi', icon: CheckSquare },
          { id: 'pendapatan', label: 'Pendapatan Jasa', icon: Receipt },
          { id: 'spp', label: 'SPP / Uang Masuk', icon: Wallet },
          { id: 'database', label: 'Database', icon: Database },
        ]
      : profile.role === 'finance'
        ? [
            { id: 'pendapatan', label: 'Pendapatan Jasa', icon: Receipt },
            { id: 'spp', label: 'SPP / Uang Masuk', icon: Wallet },
            { id: 'rekap', label: 'Rekap', icon: BarChart3 },
          ]
        : [
            { id: 'input', label: 'Input Sesi', icon: PlusCircle },
            { id: 'sesi', label: 'Sesi Saya', icon: ClipboardList },
            { id: 'notifikasi', label: 'Notifikasi', icon: Bell, badge: unreadCount },
          ];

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
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (item.id === 'verifikasi') setVerificationMonthFilter({});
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
          {profile.role === 'admin' && (
            <>
              {(route as AdminRoute) === 'rekap' && (
                <AdminRecapPage onOpenVerificationQueue={handleOpenVerificationQueue} />
              )}
              {(route as AdminRoute) === 'absensi' && <AttendancePage />}
              {(route as AdminRoute) === 'verifikasi' && (
                <AdminVerificationPage
                  initialYear={verificationMonthFilter.year}
                  initialMonth={verificationMonthFilter.month}
                />
              )}
              {(route as AdminRoute) === 'pendapatan' && <RevenuePage />}
              {(route as AdminRoute) === 'spp' && <PaymentsPage />}
              {(route as AdminRoute) === 'database' && <AdminMasterDataPage />}
            </>
          )}

          {profile.role === 'finance' && (
            <>
              {(route as FinanceRoute) === 'pendapatan' && <RevenuePage />}
              {(route as FinanceRoute) === 'spp' && <PaymentsPage />}
              {(route as FinanceRoute) === 'rekap' && <AdminRecapPage />}
            </>
          )}

          {profile.role === 'terapis' && (
            <>
              {(route as TherapistRoute) === 'input' && (
                <TherapistInputPage onGoToMySessions={() => navigate('sesi')} />
              )}
              {(route as TherapistRoute) === 'sesi' && <TherapistSessionsPage />}
              {(route as TherapistRoute) === 'notifikasi' && (
                <NotificationsPage onReadChange={() => void refreshUnread()} />
              )}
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
