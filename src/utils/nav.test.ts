import { describe, expect, it } from 'vitest';
import { NAV, formatRoute, parseHash } from './nav';

describe('navigasi per peran (R16)', () => {
  it('menu admin, finance, dan terapis sesuai spesifikasi', () => {
    expect(NAV.admin.map((p) => p.label)).toEqual(['Dashboard', 'Klien & Paket', 'Absensi', 'Keuangan', 'Pengaturan']);
    expect(NAV.finance.map((p) => p.label)).toEqual(['Dashboard', 'Klien & Paket', 'Absensi', 'Keuangan']);
    expect(NAV.terapis.map((p) => p.label)).toEqual(['Input Sesi', 'Sesi Saya', 'Notifikasi']);
  });

  it('finance tidak punya tab verifikasi dan tidak bisa membukanya lewat hash', () => {
    expect(NAV.finance.find((p) => p.id === 'absensi')?.tabs).toBeUndefined();
    expect(parseHash('finance', '#/finance/absensi/verifikasi')).toEqual({ page: 'absensi', tab: undefined });
  });

  it('menerima hash sah, termasuk tab', () => {
    expect(parseHash('admin', '#/admin/keuangan/pembayaran')).toEqual({ page: 'keuangan', tab: 'pembayaran' });
    expect(formatRoute('admin', { page: 'keuangan', tab: 'pembayaran' })).toBe('#/admin/keuangan/pembayaran');
  });

  it('tab tidak dikenal jatuh ke tab pertama, halaman tidak dikenal ke halaman awal', () => {
    expect(parseHash('admin', '#/admin/keuangan/xyz')).toEqual({ page: 'keuangan', tab: 'laporan' });
    expect(parseHash('admin', '#/admin/tidakada')).toEqual({ page: 'dashboard' });
    expect(parseHash('admin', '')).toEqual({ page: 'dashboard' });
  });

  it('hash milik peran lain ditolak', () => {
    expect(parseHash('terapis', '#/admin/keuangan')).toEqual({ page: 'input' });
  });

  it('alamat Fase 2 dialihkan', () => {
    expect(parseHash('admin', '#/admin/rekap')).toEqual({ page: 'dashboard' });
    expect(parseHash('admin', '#/admin/verifikasi')).toEqual({ page: 'absensi', tab: 'verifikasi' });
    expect(parseHash('admin', '#/admin/database')).toEqual({ page: 'pengaturan' });
    expect(parseHash('finance', '#/finance/spp')).toEqual({ page: 'keuangan', tab: 'pembayaran' });
  });
});
