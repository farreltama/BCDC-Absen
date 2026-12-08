export interface SupabaseConfiguration {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export function validateSupabaseConfiguration(
  env: SupabaseConfiguration,
): string[] {
  const errors: string[] = [];
  const url = env.VITE_SUPABASE_URL?.trim() ?? "";
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  try {
    const parsed = new URL(url);
    const local =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (
      (parsed.protocol !== "https:" &&
        !(local && parsed.protocol === "http:")) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    )
      throw new Error();
  } catch {
    errors.push(
      "URL Supabase harus berupa origin HTTPS yang valid, atau HTTP localhost untuk pengembangan.",
    );
  }
  if (key.startsWith("sb_publishable_") && key.length > 20) return errors;
  try {
    const parts = key.split(".");
    if (parts.length !== 3) throw new Error();
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    if (payload.role !== "anon") throw new Error();
  } catch {
    errors.push(
      "Gunakan publishable key atau anon key Supabase yang valid untuk frontend.",
    );
  }
  return errors;
}
