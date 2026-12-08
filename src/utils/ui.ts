export const years = () => Array.from({ length: new Date().getFullYear() + 2 - 2026 }, (_, i) => 2026 + i);

// TODO(fase2): gunakan toFriendlyError dari fase2/backend setelah di-merge.
export function uiError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message.trim() : '';
  if (!message) return fallback;
  if (/SESSION_CONFLICT/i.test(message)) {
    return 'Sesi sudah berubah atau diverifikasi oleh admin lain. Data terbaru telah dimuat ulang.';
  }
  if (/FORBIDDEN/i.test(message)) {
    return 'Akun Anda tidak memiliki izin untuk tindakan ini.';
  }
  if (/UNAUTHORIZED/i.test(message)) {
    return 'Sesi masuk tidak valid atau telah berakhir. Silakan masuk kembali.';
  }
  const stripped = message.replace(/^(VALIDATION|CONFLICT|NOT_FOUND|FORBIDDEN|UNAUTHORIZED|SESSION_CONFLICT):\s*/i, '').trim();
  return stripped || fallback;
}
