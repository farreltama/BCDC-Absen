import { describe, expect, it } from 'vitest';
import type { AttendanceSummaryRow, PackageScheduleEntry, TherapistPackage, TherapistSession } from '../types/domain';
import { cellsByPackage, datesForWeekday, matchesPackageFilter, monthColumns, packageCounts, packagesForSession, replaceable, sessionChanges, summaryTotals, visiblePackages } from './calendar';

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

  it('Evaluasi boleh memakai paket habis atau selesai, bukan yang dihentikan', () => {
    const list = [pkg('aktif', '2027-01-01', 3), pkg('habis', '2027-01-01', 0), pkg('selesai', '2027-01-01', 0, 'selesai'), pkg('stop', '2027-01-01', 2, 'dihentikan')].map((p) => ({ ...p, client_id: 'c' }));
    expect(packagesForSession(list, 'c', false).map((p) => p.id)).toEqual(['aktif']);
    expect(packagesForSession(list, 'c', true).map((p) => p.id)).toEqual(['aktif', 'habis', 'selesai']);
  });

  it('notifikasi menampilkan perubahan sebelum → sesudah', () => {
    const row = { service_date: '2027-01-04', client_id: 'c', duration_minutes: 60, attendance_code: 'hadir' };
    expect(sessionChanges({ before: row, after: { ...row, duration_minutes: 45 } }, () => 'Adi')).toEqual(['2027-01-04 · Adi', 'Durasi (menit): 60 → 45']);
    expect(sessionChanges({}, String)).toEqual([]);
  });

  it('total ringkasan per terapis, sisa dihitung sekali per paket', () => {
    const rows = [row('A', 'p1', 3, 4), row('B', 'p1', 2, 4), row('B', 'p2', 1, 3)];
    const result = summaryTotals(rows);
    expect(result.total.hadir).toBe(6);
    expect(result.therapists.find((t) => t.id === 'B')?.total.hangus).toBe(2);
    expect(result.remaining).toBe(7);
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
