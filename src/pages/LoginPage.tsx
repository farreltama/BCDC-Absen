import { uiError } from '../utils/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, KeyRound, RotateCcw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { DemoAccountInfo } from '../services/demoData';

type DemoAccountCard = DemoAccountInfo & { username?: string };

export function LoginPage() {
  const { signIn, error: authError, clearError } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [demoResetDone, setDemoResetDone] = useState(false);

  const isDemo = dataService.mode === 'demo';
  const [accounts, setAccounts] = useState<DemoAccountCard[]>([]);
  useEffect(() => {
    if (import.meta.env.DEV && isDemo) void import('../services/demoData').then((m) => setAccounts(m.DEMO_ACCOUNTS));
  }, [isDemo]);
  const displayedError = localError ?? authError;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    clearError();
    if (!username.trim() || !password) {
      setLocalError('Username dan kata sandi wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(username, password);
    } catch (err) {
      setLocalError(uiError(err, 'Gagal masuk.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDemoLogin(demoUsername: string, demoPassword: string) {
    setLocalError(null);
    clearError();
    setUsername(demoUsername);
    setPassword(demoPassword);
    setSubmitting(true);
    try {
      await signIn(demoUsername, demoPassword);
    } catch (err) {
      setLocalError(uiError(err, 'Gagal masuk mode demo.'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetDemo() {
    dataService.resetDemoData?.();
    setDemoResetDone(true);
    setTimeout(() => setDemoResetDone(false), 3000);
  }

  return (
    <div className="app-shell flex min-h-screen items-center justify-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="brand-mark mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-teal-700">BCDC / Absensi</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Selamat datang kembali</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Masuk dengan akun pribadi untuk mencatat atau memverifikasi sesi layanan.
          </p>
        </div>

        {isDemo ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <p className="font-semibold">Mode Demo (Data Fiktif Lokal)</p>
            <p className="mt-1 text-amber-800">
              Variabel <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_URL</code> dan{' '}
              <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_PUBLISHABLE_KEY</code>
              tidak digunakan. Demo lokal diaktifkan secara eksplisit dan memakai data fiktif di browser.
            </p>
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_18px_50px_rgba(25,64,57,0.08)] sm:p-8">
          {displayedError ? (
            <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{displayedError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                id="username"
                type="text" required autoCapitalize="none" spellCheck={false}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username Anda"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Kata Sandi
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? 'Memproses...' : 'Masuk'}
            </button>
          </form>

          {isDemo ? (
            <div className="mt-6 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Akun Uji Cepat
                </p>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Data Demo
                </button>
              </div>
              {demoResetDone ? (
                <p className="mt-1 text-xs text-emerald-700">Data demo dikembalikan ke kondisi awal.</p>
              ) : null}
              <div className="mt-2.5 grid gap-2">
                {accounts.map((acc) => {
                  const loginId = acc.username ?? acc.email;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleQuickDemoLogin(loginId, acc.password)}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs hover:border-teal-300 hover:bg-teal-50/50"
                    >
                      <div>
                        <span className="font-medium text-slate-900">{acc.display_name}</span>
                        <span className="ml-2 text-slate-500">{loginId}</span>
                      </div>
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                        {acc.role}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
