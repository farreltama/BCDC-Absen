import type { UserRole } from '../types/domain';

/** Struktur menu per peran (PHASE3_SPEC R16). Hash: #/<peran>/<halaman>[/<tab>]. */
export interface NavPage {
  id: string;
  label: string;
  tabs?: readonly { id: string; label: string }[];
}

const KEUANGAN_TABS = [
  { id: 'laporan', label: 'Laporan' },
  { id: 'pembayaran', label: 'Pembayaran' },
] as const;

export const NAV: Record<UserRole, readonly NavPage[]> = {
  admin: [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'klien', label: 'Klien & Paket' },
    {
      id: 'absensi',
      label: 'Absensi',
      tabs: [
        { id: 'kalender', label: 'Kalender' },
        { id: 'verifikasi', label: 'Perlu verifikasi' },
        { id: 'hubungkan', label: 'Perlu dihubungkan' },
      ],
    },
    { id: 'keuangan', label: 'Keuangan', tabs: KEUANGAN_TABS },
    { id: 'pengaturan', label: 'Pengaturan' },
  ],
  finance: [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'klien', label: 'Klien & Paket' },
    { id: 'absensi', label: 'Absensi' },
    { id: 'keuangan', label: 'Keuangan', tabs: KEUANGAN_TABS },
  ],
  terapis: [
    { id: 'input', label: 'Input Sesi' },
    { id: 'sesi', label: 'Sesi Saya' },
    { id: 'notifikasi', label: 'Notifikasi' },
  ],
};

/** Alamat Fase 2 yang masih mungkin tersimpan di bookmark atau riwayat. */
const LEGACY: Partial<Record<UserRole, Record<string, string>>> = {
  admin: {
    rekap: 'dashboard',
    verifikasi: 'absensi/verifikasi',
    pendapatan: 'keuangan/laporan',
    spp: 'keuangan/pembayaran',
    database: 'pengaturan',
  },
  finance: {
    rekap: 'dashboard',
    pendapatan: 'keuangan/laporan',
    spp: 'keuangan/pembayaran',
  },
};

export interface Route {
  page: string;
  tab?: string;
}

export const defaultRoute = (role: UserRole): Route => ({ page: NAV[role][0].id });

export function formatRoute(role: UserRole, route: Route): string {
  return `#/${role}/${route.page}${route.tab ? `/${route.tab}` : ''}`;
}

/** Mengubah hash menjadi rute yang sah untuk peran; selain itu kembali ke halaman awal. */
export function parseHash(role: UserRole, hash: string): Route {
  const [hashRole, rawPage, rawTab] = hash.replace(/^#\/?/, '').split('/');
  if (hashRole !== role || !rawPage) return defaultRoute(role);
  const legacy = LEGACY[role]?.[rawPage];
  if (legacy) {
    const [page, tab] = legacy.split('/');
    return { page, tab };
  }
  const page = NAV[role].find((p) => p.id === rawPage);
  if (!page) return defaultRoute(role);
  const tab = page.tabs?.find((t) => t.id === rawTab)?.id ?? page.tabs?.[0]?.id;
  return { page: page.id, tab };
}
