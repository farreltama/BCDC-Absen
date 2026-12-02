import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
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

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const p = await dataService.getCurrentProfile();
      setProfile(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat profil.');
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (configurationError) { setLoading(false); return; }
    void loadProfile();

    if (isSupabaseConfigured && supabase) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!session) {
          setProfile(null);
          setLoading(false);
        } else {
          // Defer API calls until Supabase releases its auth callback lock.
          setTimeout(() => { void loadProfile(); }, 0);
        }
      });
      return () => subscription.unsubscribe();
    }
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    const p = await dataService.signIn(email, password);
    setProfile(p);
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    await dataService.signOut();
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
