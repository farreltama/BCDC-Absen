import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { validateSupabaseConfiguration } from "./supabaseConfig";
export { validateSupabaseConfiguration } from "./supabaseConfig";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

// Local HTTP Supabase (supabase start) is allowed only in DEV; production builds require HTTPS.
export const isSupabaseConfigured =
  validateSupabaseConfiguration(
    {
      VITE_SUPABASE_URL: supabaseUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: supabasePublishableKey,
    },
    { allowLocalHttp: import.meta.env.DEV },
  ).length === 0;
export const isDemoEnabled =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";
export const configurationError =
  !isSupabaseConfigured && !isDemoEnabled
    ? "Supabase belum dikonfigurasi. Hubungi pengelola aplikasi untuk mengisi URL dan publishable key Supabase."
    : null;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
