import { describe, expect, it } from 'vitest';
import { uiError, years } from './ui';

describe('uiError', () => {
  it('memetakan kode teknis ke pesan Indonesia', () => {
    expect(uiError(new Error('SESSION_CONFLICT: stale'), 'x')).toBe('Sesi telah diperbarui. Muat ulang sebelum melanjutkan.');
    expect(uiError({ code: '42501', message: 'permission denied' }, 'x')).toBe('Anda tidak memiliki izin untuk tindakan ini.');
  });
  it('memakai pesan konteks bila galat tidak dikenal, tanpa membocorkan teks mentah', () => {
    expect(uiError(new Error('boom: internal detail'), 'Gagal memuat rekap.')).toBe('Gagal memuat rekap.');
  });
});

describe('years', () => {
  it('mulai 2026 sampai tahun berjalan + 1', () => {
    const list = years();
    expect(list[0]).toBe(2026);
    expect(list.at(-1)).toBe(new Date().getFullYear() + 1);
  });
});
