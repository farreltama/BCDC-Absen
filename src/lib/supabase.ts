import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);
export const isDemoEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === 'true';
export const configurationError = !isSupabaseConfigured && !isDemoEnabled
  ? 'Supabase belum dikonfigurasi. Hubungi pengelola aplikasi untuk mengisi URL dan publishable key Supabase.'
  : null;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
