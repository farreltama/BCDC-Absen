import { describe, expect, it } from 'vitest';
import type { AttendanceSummaryRow, PackageScheduleEntry, TherapistPackage, TherapistSession } from '../types/domain';
import { cellsByPackage, datesForWeekday, matchesPackageFilter, monthColumns, packageCounts, packagesForSession, plainPendingSessions, replaceable, sessionChanges, summaryTotals, visiblePackages } from './calendar';

const pkg = (id: string, start: string, remaining: number, status: TherapistPackage['status'] = 'aktif') =>
  ({ id, start_month: start, remaining_quota: remaining, status }) as TherapistPackage;
const session = (id: string, date: string, extra: Partial<TherapistSession> = {}) =>
  ({ id, service_date: date, package_id: 'a', client_id: 'c', attendance_code: 'hadir', ...extra }) as TherapistSession;
const row = (therapist: string, packageId: string, hadir: number, remaining: number) =>
  ({ therapist_id: therapist, therapist_name: therapist, package_id: packageId, hadir, izin: 0, ganti: 0, hutang: 0, hangus: 1, remaining }) as AttendanceSummaryRow;

describe('kalender', () => {
  it('Senin–Jumat lalu blok Sabtu, tanpa Minggu', () => {
    const cols = monthColumns(2027, 1);
    expect(cols).toHaveLength(26);
    expect(cols.slice(-5).map((c) => c.day)).toEqual([2, 9, 16, 23, 30]);
    expect(cols.some((c) => c.weekday === 0)).toBe(false);
    expect(datesForWeekday(2027, 1, 2)).toEqual(['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26']);
  });

  it('memuat paket lama yang masih bersisa, bukan paket masa depan atau habis', () => {
    const list = [pkg('lama', '2026-12-01', 2), pkg('habis', '2026-12-01', 0), pkg('depan', '2027-02-01', 8), pkg('baru', '2027-01-01', 8), pkg('stop', '2026-12-01', 3, 'dihentikan')];
    expect(visiblePackages(list, 2027, 1, [], []).map((p) => p.id)).toEqual(['lama', 'baru']);
    expect(visiblePackages(list, 2027, 1, [], [session('s', '2027-01-04', { package_id: 'habis' })]).map((p) => p.id)).toContain('habis');
  });

  it('menampung lebih dari dua sesi per sel', () => {
    const cell = cellsByPackage([{ package_id: 'a', scheduled_date: '2027-01-04' } as PackageScheduleEntry], ['1', '2', '3'].map((i) => session(i, '2027-01-04')));
    expect(cell('a', '2027-01-04').sessions).toHaveLength(3);
    expect(cell('a', '2027-01-04').schedules).toHaveLength(1);
    expect(cell('a', '2027-01-05').sessions).toEqual([]);
  });

  it('sesi baru hanya untuk paket aktif yang masih bersisa', () => {
    const list = [pkg('aktif', '2027-01-01', 3), pkg('habis', '2027-01-01', 0), pkg('stop', '2027-01-01', 2, 'dihentikan')].map((p) => ({ ...p, client_id: 'c' }));
    expect(packagesForSession(list, 'c').map((p) => p.id)).toEqual(['aktif']);
  });

  it('notifikasi menampilkan perubahan sebelum → sesudah', () => {
    const row = { service_date: '2027-01-04', client_id: 'c', duration_minutes: 60, attendance_code: 'hadir' };
    expect(sessionChanges({ before: row, after: { ...row, duration_minutes: 45 } }, () => 'Adi')).toEqual(['2027-01-04 · Adi', 'Durasi (menit): 60 → 45']);
    expect(sessionChanges({}, String)).toEqual([]);
  });

  it('total ringkasan per terapis', () => {
    const rows = [row('A', 'p1', 3, 4), row('B', 'p1', 2, 4), row('B', 'p2', 1, 3)];
    const result = summaryTotals(rows);
    expect(result.total.hadir).toBe(6);
    expect(result.therapists.find((t) => t.id === 'B')?.total.hangus).toBe(2);
    expect(packageCounts(rows, 'p1').hadir).toBe(5);
  });

  it('filter status paket dan calon Izin/Hutang tanpa pengganti', () => {
    expect(matchesPackageFilter({ status: 'selesai', payment_status: 'cicilan' }, 'belum_lunas')).toBe(true);
    expect(matchesPackageFilter({ status: 'selesai', payment_status: 'lunas' }, 'aktif')).toBe(false);
    const list = [session('i', '2027-01-04', { attendance_code: 'izin' }), session('u', '2027-01-05', { attendance_code: 'hutang' }), session('g', '2027-01-06', { attendance_code: 'ganti', replaces_session_id: 'i' })];
    expect(replaceable(list, 'c').map((s) => s.id)).toEqual(['u']);
    expect(replaceable(list, 'c', 'g').map((s) => s.id)).toEqual(['i', 'u']);
  });
});

describe('plainPendingSessions (verifikasi massal)', () => {
  const base = {
    id: 's', status: 'pending', deleted_at: null, package_id: 'p', overtime_minutes: null, attendance_code: 'hadir',
    replaces_session_id: null, service_date: '2026-12-02',
  } as unknown as Parameters<typeof plainPendingSessions>[0][number];
  const make = (over: Record<string, unknown>) => ({ ...base, ...over }) as typeof base;

  it('keeps only sessions that need no admin decision', () => {
    const rows = [
      make({ id: 'ok' }),
      make({ id: 'verified', status: 'verified' }),
      make({ id: 'overtime', overtime_minutes: 30 }),
      make({ id: 'ganti-unlinked', attendance_code: 'ganti' }),
      make({ id: 'ganti-linked', attendance_code: 'ganti', replaces_session_id: 'x' }),
      make({ id: 'no-package', package_id: null }),
      make({ id: 'closed', service_date: '2026-11-20' }),
      make({ id: 'deleted', deleted_at: '2026-12-03T00:00:00Z' }),
    ];
    expect(plainPendingSessions(rows, new Set(['2026-11'])).map((s) => s.id)).toEqual(['ok', 'ganti-linked']);
  });
});
