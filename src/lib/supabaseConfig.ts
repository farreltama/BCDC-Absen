// Pure configuration rules. Keep these in sync with scripts/check-env.mjs on the QA branch:
// the same URL and public-key rules apply in the Vercel build check and in the app.
// Local HTTP is accepted only when allowLocalHttp is true (development), never on Vercel builds.

export interface SupabaseConfiguration {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export interface SupabaseConfigurationOptions {
  allowLocalHttp?: boolean;
}

const PUBLISHABLE_KEY_PATTERN = /^sb_publishable_[A-Za-z0-9_-]{20,}$/;
const JWT_PART_PATTERN = /^[A-Za-z0-9_-]+$/;
// A 32-byte HS256 signature is exactly 43 unpadded base64url characters.
const JWT_SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isValidSupabaseUrl(
  value: string,
  options: SupabaseConfigurationOptions = {},
): boolean {
  try {
    const parsed = new URL(value);
    const secure =
      parsed.protocol === "https:" &&
      /^https:\/\//i.test(value) &&
      parsed.hostname.includes(".");
    const local =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    const localHttp =
      options.allowLocalHttp === true && local && parsed.protocol === "http:";
    return (
      (secure || localHttp) &&
      !parsed.username &&
      !parsed.password &&
      parsed.href === `${parsed.origin}/`
    );
  } catch {
    return false;
  }
}

function decodeBase64Url(part: string): string {
  const base64 = part
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(part.length / 4) * 4, "=");
  return atob(base64);
}

export function isValidPublicKey(value: string): boolean {
  if (PUBLISHABLE_KEY_PATTERN.test(value)) return true;
  // Existing projects may still use the legacy anon JWT as the public key.
  const parts = value.split(".");
  if (parts.length !== 3 || !parts.every((part) => JWT_PART_PATTERN.test(part)))
    return false;
  try {
    const header = JSON.parse(decodeBase64Url(parts[0]));
    const payload = JSON.parse(decodeBase64Url(parts[1]));
    return (
      header.alg === "HS256" &&
      payload.role === "anon" &&
      JWT_SIGNATURE_PATTERN.test(parts[2])
    );
  } catch {
    return false;
  }
}

export function validateSupabaseConfiguration(
  env: SupabaseConfiguration,
  options: SupabaseConfigurationOptions = {},
): string[] {
  const errors: string[] = [];
  const url = env.VITE_SUPABASE_URL?.trim() ?? "";
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  if (!isValidSupabaseUrl(url, options)) {
    errors.push(
      "URL Supabase harus berupa origin HTTPS proyek Supabase, atau HTTP localhost untuk pengembangan.",
    );
  }
  if (!isValidPublicKey(key)) {
    errors.push(
      "Gunakan publishable key atau anon key Supabase yang valid untuk frontend.",
    );
  }
  return errors;
}
