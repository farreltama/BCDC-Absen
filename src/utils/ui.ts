import { GENERIC_ERROR_MESSAGE, toFriendlyError } from '../services/errors';

export const years = () => Array.from({ length: new Date().getFullYear() + 2 - 2026 }, (_, i) => 2026 + i);

export const INACTIVE_ACCOUNT = 'Akun ini sudah tidak aktif, sehingga portal tidak bisa dibuka. Hubungi admin.';

/** Pesan untuk pengguna: galat terkendali diterjemahkan; selainnya memakai pesan konteks dari pemanggil. */
export function uiError(error: unknown, fallback: string): string {
  const source = String((error as { message?: string } | null)?.message ?? '');
  if (source.includes('GANTI_NOT_LINKED')) return 'Sesi Ganti harus ditautkan ke sesi Izin atau Hutang sebelum diverifikasi.';
  if (source.startsWith('Profil akun belum aktif')) return INACTIVE_ACCOUNT;
  const friendly = toFriendlyError(error);
  return friendly === GENERIC_ERROR_MESSAGE ? fallback : friendly;
}
