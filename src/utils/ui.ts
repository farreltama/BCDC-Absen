import { isKnownError, toFriendlyError } from '../services/errors';

export const years = () => Array.from({ length: new Date().getFullYear() + 2 - 2026 }, (_, i) => 2026 + i);

/** Pesan untuk pengguna: kode yang dikenal dipetakan; selainnya memakai pesan konteks dari pemanggil. */
export function uiError(error: unknown, fallback: string): string {
  return isKnownError(error) ? toFriendlyError(error) : fallback;
}
