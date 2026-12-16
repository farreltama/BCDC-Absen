import { INACTIVE_ACCOUNT, uiError } from '../utils/ui';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { configurationError, isSupabaseConfigured, supabase } from '../lib/supabase';
import { dataService } from '../services/dataService';
import type { Profile } from '../types/domain';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const generation = useRef(0);
  useEffect(() => {
    if (configurationError) { setLoading(false); return; }
    let timer: ReturnType<typeof setTimeout>;
    async function refresh(ticket: number, userId?: string) {
      try {
        const next = await dataService.getCurrentProfile();
        if (generation.current !== ticket) return;
        setProfile(next);
        setError(null);
        // R12: sesi masih ada tetapi profil nonaktif (mis. terapis resign).
        if (!next && userId) {
          await dataService.signOut();
          setError(INACTIVE_ACCOUNT);
        }
      } catch (err) {
        if (generation.current === ticket) {
          setError(uiError(err, 'Gagal memuat profil.'));
          setProfile(previous => previous?.id === userId ? previous : null);
        }
      } finally {
        if (generation.current === ticket) setLoading(false);
      }
    }
    if (!isSupabaseConfigured) void refresh(++generation.current);
    const subscription = isSupabaseConfigured && supabase
      ? supabase.auth.onAuthStateChange((_event, session) => {
          clearTimeout(timer);
          const ticket = ++generation.current;
          if (!session) { setProfile(null); setLoading(false); return; }
          setProfile(previous => previous?.id === session.user.id ? previous : null);
          timer = setTimeout(() => void refresh(ticket, session.user.id), 0);
        }).data.subscription : null;
    return () => { generation.current++; clearTimeout(timer); subscription?.unsubscribe(); };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    const p = await dataService.signIn(email, password);
    setProfile(p);
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    await dataService.signOut();
    generation.current++;
    setProfile(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider value={{ profile, loading, error, signIn, signOut, clearError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
