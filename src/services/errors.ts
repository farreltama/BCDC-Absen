const messages: Record<string, string> = {
  ADMIN_SELF_PROTECTED: "Anda tidak dapat menonaktifkan akun sendiri.",
  LAST_ADMIN: "Minimal satu akun admin harus tetap aktif.",
  FUTURE_SERVICE_DATE:
    "Tanggal sesi belum terjadi. Hadir, Ganti, dan Hangus hanya bisa dicatat atau diverifikasi untuk hari ini atau tanggal sebelumnya (WIB). Untuk rencana sesi, gunakan Jadwal.",
  HAS_HISTORY:
    "Data ini sudah punya riwayat sehingga tidak dapat dihapus. Nonaktifkan saja.",
  SELF_DELETE: "Anda tidak dapat menghapus akun sendiri.",
  RECORD_NOT_FOUND: "Data tidak ditemukan. Muat ulang halaman.",
  INVALID_THERAPIST: "Terapis harus aktif.",
  INVALID_CLIENT: "Klien harus aktif.",
  INVALID_SERVICE_TYPE: "Layanan tidak sesuai untuk tindakan ini.",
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
  DAILY_LIMIT:
    "Total sesi klien pada tanggal itu tidak boleh melebihi 2 jam. Periksa durasi atau tanggalnya.",
  MIXED_SERVICE:
    "Pada satu tanggal, satu klien hanya boleh menjalani satu jenis layanan.",
  QUOTA_EXHAUSTED:
    "Kuota paket sudah habis. Hubungi admin untuk menambah paket atau sesi.",
  NO_ACTIVE_PACKAGE:
    "Klien belum memiliki paket aktif dengan sisa kuota. Hubungi admin.",
  PACKAGE_INACTIVE: "Paket sudah tidak aktif.",
  PACKAGE_NOT_FOUND: "Paket tidak ditemukan atau tidak dapat diakses.",
  PACKAGE_STOPPED: "Paket sudah dihentikan.",
  SCHEDULE_OVER_QUOTA:
    "Jumlah jadwal awal melebihi kuota paket. Kurangi jadwal atau tambah kuota.",
  ALLOCATION_MISMATCH:
    "Jumlah pembagian ke paket harus sama dengan nominal pembayaran.",
  INVALID_ALLOCATION:
    "Setiap pembagian pembayaran harus berupa Rupiah bulat lebih dari nol.",
  MONTH_CLOSED:
    "Bulan ini sudah ditutup. Perubahan hanya dapat dibuat lewat penyesuaian.",
  MONTH_ALREADY_CLOSED: "Bulan ini sudah ditutup.",
  REPLACES_REQUIRED:
    "Sesi Ganti harus ditautkan ke sesi Izin atau Hutang yang diganti.",
  INVALID_REPLACEMENT:
    "Sesi yang diganti tidak valid atau sudah memiliki pengganti.",
  SESSION_NOT_PENDING:
    "Sesi sudah diverifikasi sehingga tidak dapat diubah atau dihapus.",
  INVALID_OVERTIME: "Menit kelebihan hanya berlaku untuk konseling psikolog.",
  SERVICE_IN_USE:
    "Layanan sudah dipakai paket dan tidak dapat dihapus. Nonaktifkan saja.",
  DUPLICATE_CLIENT:
    "Klien dengan nama dan nomor telepon yang sama sudah terdaftar.",
  INVALID_QUOTA: "Jumlah sesi paket harus berupa angka bulat lebih dari nol.",
  SCHEDULE_NOT_FOUND: "Jadwal tidak ditemukan. Muat ulang lalu coba lagi.",
  CROSS_MONTH_CORRECTION:
    "Tanggal tidak dapat dipindah ke bulan lain. Gunakan penyesuaian.",
  MONTH_NOT_ENDED: "Bulan belum berakhir sehingga belum dapat ditutup.",
  MONTH_HAS_PENDING:
    "Masih ada sesi yang menunggu verifikasi di bulan ini. Selesaikan dulu.",
  MONTH_NOT_CLOSED:
    "Penyesuaian hanya untuk bulan yang sudah ditutup. Ubah datanya langsung.",
  ADJUSTMENT_REASON_REQUIRED: "Isi alasan penyesuaian.",
  INVALID_ADJUSTMENT: "Data penyesuaian tidak valid.",
  ADJUSTMENT_PACKAGE_REQUIRED: "Adjustment wajib terhubung ke satu paket. Pilih paket yang dikoreksi.",
  GANTI_NOT_LINKED:
    "Tautkan sesi Ganti ke sesi Izin atau Hutang sebelum verifikasi.",
  THERAPIST_RESIGNED: "Akun terapis sudah tidak aktif (resign). Hubungi admin.",
  LEGACY_REPLACED:
    "Fitur versi lama sudah diganti. Muat ulang aplikasi atau hubungi admin.",
  SCHEDULE_REQUIRED:
    "Hangus memerlukan jadwal awal pada paket, terapis, dan tanggal yang sama.",
  INVALID_SCHEDULE_DATE: "Tanggal jadwal tidak valid.",
  INVALID_STOP_DATE: "Tanggal berhenti berada di luar periode paket.",
  PACKAGE_HAS_PENDING:
    "Paket belum dapat dihentikan karena masih ada sesi yang menunggu verifikasi.",
  EVALUATION_PACKAGE_REQUIRED:
    "Evaluasi harus dicatat pada paket Evaluasi. Buat atau pilih paket Evaluasi klien ini.",
  DEMO_UNSUPPORTED: "Fitur ini tidak tersedia di mode demo.",
};

export const GENERIC_ERROR_MESSAGE =
  "Proses gagal. Muat ulang dan coba lagi, atau hubungi admin.";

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
    if (/clients/i.test(source))
      return "Klien dengan nama dan nomor telepon yang sama sudah terdaftar.";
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
    Object.values(messages).includes(message) ||
    /^(Anda tidak |Minimal satu |Akses dari |Layanan akun |Pembuatan akun |Status akun |Data tidak |Proses gagal |Koneksi bermasalah|Sesi login |Sesi telah |Sesi sudah |Sesi hanya |Sesi tidak |Pembayaran |Jumlah pembayaran |Kode layanan |Kode kehadiran |Harga harus |Metode pembayaran |Terapis harus |Layanan harus |Layanan tidak |Evaluasi harus |Data belum |Data terkait |Data yang sama |Username |Kata sandi |Nama |Jabatan |Bidang |Peran |ID akun |Status aktif |Permintaan |Tindakan |Isi |Bulan |Tahun |Durasi |Klien |Jenis layanan |Profil |Anda belum |Fitur ini |Total sesi |Pada satu tanggal |Kuota paket |Klien belum |Klien dengan |Jumlah jadwal |Jumlah pembagian |Setiap pembagian |Bulan ini |Paket |Sesi Ganti |Menit kelebihan Sesi tidak aktif)/.test(
      message,
    )
  )
    return message;
  return GENERIC_ERROR_MESSAGE;
}
