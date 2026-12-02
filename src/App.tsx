import { useState } from 'react';
import { BarChart3, CheckSquare, ClipboardList, Database, LogOut, PlusCircle, ShieldCheck } from 'lucide-react';
import { LoadingState } from './components/StateFeedback';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminMasterDataPage } from './pages/AdminMasterDataPage';
import { AdminRecapPage } from './pages/AdminRecapPage';
import { AdminVerificationPage } from './pages/AdminVerificationPage';
import { LoginPage } from './pages/LoginPage';
import { TherapistInputPage } from './pages/TherapistInputPage';
import { TherapistSessionsPage } from './pages/TherapistSessionsPage';
import { dataService } from './services/dataService';
import { configurationError } from './lib/supabase';

type AdminPage = 'recap' | 'verification' | 'master';
type TherapistPage = 'input' | 'sessions';

function AuthenticatedShell() {
  const { profile, loading, signOut } = useAuth();
  const [adminPage, setAdminPage] = useState<AdminPage>('recap');
  const [therapistPage, setTherapistPage] = useState<TherapistPage>('input');
  const [verificationMonthFilter, setVerificationMonthFilter] = useState<{
    year?: number;
    month?: number;
  }>({});

  if (configurationError) {
    return <main className="mx-auto max-w-lg p-8" role="alert"><h1 className="text-xl font-bold">Konfigurasi diperlukan</h1><p className="mt-3">{configurationError}</p></main>;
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
    return <LoginPage />;
  }

  const isAdmin = profile.role === 'admin';

  function handleOpenVerificationQueue(year: number, month: number) {
    setVerificationMonthFilter({ year, month });
    setAdminPage('verification');
  }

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
                <span className="text-base font-bold text-slate-900">BCDC <span className="font-medium text-teal-700">/ Absensi</span></span>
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
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setAdminPage('recap')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    adminPage === 'recap'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <BarChart3 className="h-4 w-4" />
                  Rekap Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerificationMonthFilter({});
                    setAdminPage('verification');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    adminPage === 'verification'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <CheckSquare className="h-4 w-4" />
                  Verifikasi
                </button>
                <button
                  type="button"
                  onClick={() => setAdminPage('master')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    adminPage === 'master'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Database className="h-4 w-4" />
                  Data Master
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setTherapistPage('input')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    therapistPage === 'input'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <PlusCircle className="h-4 w-4" />
                  Input Sesi
                </button>
                <button
                  type="button"
                  onClick={() => setTherapistPage('sessions')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    therapistPage === 'sessions'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <ClipboardList className="h-4 w-4" />
                  Sesi Saya
                </button>
              </>
            )}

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
        {isAdmin ? (
          adminPage === 'recap' ? (
            <AdminRecapPage onOpenVerificationQueue={handleOpenVerificationQueue} />
          ) : adminPage === 'verification' ? (
            <AdminVerificationPage
              initialYear={verificationMonthFilter.year}
              initialMonth={verificationMonthFilter.month}
            />
          ) : (
            <AdminMasterDataPage />
          )
        ) : therapistPage === 'input' ? (
          <TherapistInputPage onGoToMySessions={() => setTherapistPage('sessions')} />
        ) : (
          <TherapistSessionsPage />
        )}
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
