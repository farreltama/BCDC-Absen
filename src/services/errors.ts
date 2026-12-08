const messages: Record<string, string> = {
  ADMIN_SELF_PROTECTED: "Anda tidak dapat menonaktifkan akun sendiri.",
  LAST_ADMIN: "Minimal satu akun admin harus tetap aktif.",
  FUTURE_SERVICE_DATE: "Sesi hanya dapat dicatat setelah diberikan.",
  INVALID_THERAPIST: "Terapis harus aktif.",
  INVALID_CLIENT: "Klien harus aktif.",
  INVALID_SERVICE_TYPE: "Layanan harus aktif.",
  INVALID_ASSIGNMENT: "Klien belum ditugaskan kepada terapis ini.",
  FORBIDDEN: "Anda tidak memiliki izin untuk tindakan ini.",
  SESSION_CONFLICT: "Sesi telah diperbarui. Muat ulang sebelum melanjutkan.",
  SESSION_ALREADY_VERIFIED: "Sesi sudah diverifikasi dan tidak dapat diubah.",
  SESSION_NOT_FOUND: "Sesi tidak ditemukan atau tidak dapat diakses.",
  INVALID_ATTENDANCE_CODE: "Kode kehadiran tidak valid.",
  INVALID_DURATION: "Durasi sesi tidak sesuai dengan kode kehadiran.",
  INVALID_PRICE: "Harga harus berupa Rupiah bulat, minimal nol.",
  INVALID_AMOUNT: "Jumlah pembayaran harus berupa Rupiah bulat lebih dari nol.",
  INVALID_BILLING_MONTH: "Bulan tagihan tidak valid.",
  INVALID_PAYMENT_METHOD: "Metode pembayaran tidak valid.",
  PAYMENT_NOT_FOUND: "Pembayaran tidak ditemukan atau tidak dapat diakses.",
  PAYMENT_ALREADY_VOIDED: "Pembayaran sudah dibatalkan.",
  VOID_REASON_REQUIRED: "Isi alasan pembatalan pembayaran.",
  CLIENT_INACTIVE: "Klien tidak aktif. Hubungi admin.",
  THERAPIST_INACTIVE: "Terapis tidak aktif. Hubungi admin.",
  SERVICE_INACTIVE: "Layanan tidak aktif. Hubungi admin.",
  NOT_ASSIGNED: "Klien belum ditugaskan kepada terapis ini.",
};

type ErrorDetail = { code?: string; message?: string; details?: string };

function errorSource(error: unknown): string {
  const detail: ErrorDetail =
    error && typeof error === "object" ? (error as ErrorDetail) : {};
  const message = typeof error === "string" ? error : (detail.message ?? "");
  return `${detail.code ?? ""} ${message} ${detail.details ?? ""}`;
}

/**
 * Returns the controlled business error code (for example SESSION_CONFLICT) carried
 * by the error, or null. Front-end should use this instead of matching message text.
 */
export function knownErrorCode(error: unknown): string | null {
  const source = errorSource(error);
  for (const code of Object.keys(messages)) {
    if (source.includes(code)) return code;
  }
  return null;
}

/** True when the error is a controlled business error; pass `code` to test one specific code. */
export function isKnownError(error: unknown, code?: string): boolean {
  const found = knownErrorCode(error);
  return code ? found === code : found !== null;
}

export function toFriendlyError(error: unknown): string {
  const source = errorSource(error);
  const message =
    typeof error === "string"
      ? error
      : ((error as ErrorDetail | null)?.message ?? "");
  const code = knownErrorCode(error);
  if (code) return messages[code];
  if (
    /23505|already registered|already exists|email_exists|user_already_exists/i.test(
      source,
    )
  ) {
    if (/username|email|profiles/i.test(source))
      return "Username sudah digunakan. Pilih username lain.";
    if (/code/i.test(source)) return "Kode layanan sudah digunakan.";
    if (/clients/i.test(source)) return "Nama klien sudah digunakan.";
    if (/service_types/i.test(source)) return "Nama layanan sudah digunakan.";
    return "Data yang sama sudah tersimpan.";
  }
  if (/42501|row.level security|permission denied/i.test(source))
    return "Anda tidak memiliki izin untuk tindakan ini.";
  if (/invalid login|invalid_credentials/i.test(source))
    return "Username atau kata sandi tidak cocok.";
  if (
    /jwt|refresh.token|session.*expired|not authenticated|AUTH_REQUIRED|PGRST301|PGRST303/i.test(
      source,
    )
  )
    return "Sesi login berakhir. Silakan masuk kembali.";
  if (
    /fetch|network|offline|connection|timeout|Failed to send a request/i.test(
      source,
    )
  )
    return "Koneksi bermasalah. Periksa jaringan lalu coba lagi.";
  if (/23514|22003|22007|22P02|INVALID_/i.test(source))
    return "Data belum valid. Periksa isian lalu coba lagi.";
  if (/23503/i.test(source))
    return "Data terkait tidak tersedia. Muat ulang lalu coba lagi.";
  // Only controlled Indonesian validation messages may reach the interface.
  if (
    /^(Anda tidak |Minimal satu |Akses dari |Layanan akun |Pembuatan akun |Status akun |Data tidak |Proses gagal |Koneksi bermasalah|Sesi login |Sesi telah |Sesi sudah |Sesi hanya |Sesi tidak |Pembayaran |Jumlah pembayaran |Kode layanan |Kode kehadiran |Harga harus |Metode pembayaran |Terapis harus |Layanan harus |Data belum |Data terkait |Data yang sama |Username |Kata sandi |Nama |Jabatan |Bidang |Peran |ID akun |Status aktif |Permintaan |Tindakan |Isi |Bulan |Tahun |Durasi |Klien |Jenis layanan |Profil |Anda belum |Sesi tidak aktif)/.test(
      message,
    )
  )
    return message;
  return "Proses gagal. Muat ulang dan coba lagi, atau hubungi admin.";
}
