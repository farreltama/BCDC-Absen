// Logika tampilan murni untuk Absensi dan Klien & Paket. Tidak ada perhitungan uang di sini.
import type {
  AttendanceCode,
  AttendanceSummaryRow,
  ClientPackage,
  PackageScheduleEntry,
  TherapistPackage,
  TherapistSession,
} from '../types/domain';

export const codes = ['hadir', 'ganti', 'izin', 'hutang', 'hangus'] as const;
export const codeLabels: Record<AttendanceCode, string> = { hadir: 'Hadir', ganti: 'Ganti', izin: 'Izin', hutang: 'Hutang', hangus: 'Hangus' };
export const shortCodes: Record<AttendanceCode, string> = { hadir: 'H', ganti: 'G', izin: 'I', hutang: 'U', hangus: 'X' };

export const pad = (n: number) => String(n).padStart(2, '0');
export const monthKey = (year: number, month: number) => `${year}-${pad(month)}`;
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00`).getDay();

export interface MonthColumn {
  day: number;
  weekday: number;
  date: string;
}

/** Senin–Jumat berurutan, lalu blok Sabtu. Minggu tidak punya kolom. */
export function monthColumns(year: number, month: number): MonthColumn[] {
  const weekdays: MonthColumn[] = [];
  const saturdays: MonthColumn[] = [];
  for (let day = 1; day <= new Date(year, month, 0).getDate(); day++) {
    const date = `${monthKey(year, month)}-${pad(day)}`;
    const weekday = weekdayOf(date);
    if (weekday) (weekday === 6 ? saturdays : weekdays).push({ day, weekday, date });
  }
  return [...weekdays, ...saturdays];
}

/** Semua tanggal pada bulan itu yang jatuh pada hari tertentu (1 = Senin). */
export function datesForWeekday(year: number, month: number, weekday: number): string[] {
  return monthColumns(year, month)
    .filter((c) => c.weekday === weekday)
    .map((c) => c.date);
}

/** R15: paket bulan itu, paket lama yang masih punya sisa, atau yang punya catatan di bulan itu. */
export function visiblePackages<T extends TherapistPackage>(
  packages: T[],
  year: number,
  month: number,
  schedules: PackageScheduleEntry[],
  sessions: TherapistSession[],
): T[] {
  const key = monthKey(year, month);
  const used = new Set<string>();
  for (const s of schedules) if (s.scheduled_date.startsWith(key)) used.add(s.package_id);
  for (const s of sessions) if (s.package_id && s.service_date.startsWith(key)) used.add(s.package_id);
  return packages.filter((p) => {
    const start = p.start_month.slice(0, 7);
    if (used.has(p.id)) return true;
    if (start > key) return false;
    return start === key || (p.status === 'aktif' && p.remaining_quota > 0);
  });
}

export function cellsByPackage(schedules: PackageScheduleEntry[], sessions: TherapistSession[]) {
  const cells = new Map<string, { schedules: PackageScheduleEntry[]; sessions: TherapistSession[] }>();
  function cell(packageId: string, date: string) {
    const key = `${packageId}/${date}`;
    let value = cells.get(key);
    if (!value) cells.set(key, (value = { schedules: [], sessions: [] }));
    return value;
  }
  for (const s of schedules) cell(s.package_id, s.scheduled_date).schedules.push(s);
  for (const s of sessions) if (s.package_id) cell(s.package_id, s.service_date).sessions.push(s);
  return cell;
}

export interface Counts {
  hadir: number;
  izin: number;
  ganti: number;
  hutang: number;
  hangus: number;
}
const zero = (): Counts => ({ hadir: 0, izin: 0, ganti: 0, hutang: 0, hangus: 0 });
function add(target: Counts, row: Counts) {
  for (const code of codes) target[code] += row[code];
}

/** Total per terapis dan keseluruhan untuk baris yang tampil. Kuota dan sisa memakai total server. */
export function summaryTotals(rows: AttendanceSummaryRow[]) {
  const therapists = new Map<string, { id: string; name: string; rows: AttendanceSummaryRow[]; total: Counts }>();
  const total = zero();
  for (const row of rows) {
    let group = therapists.get(row.therapist_id);
    if (!group) therapists.set(row.therapist_id, (group = { id: row.therapist_id, name: row.therapist_name, rows: [], total: zero() }));
    group.rows.push(row);
    add(group.total, row);
    add(total, row);
  }
  return { therapists: [...therapists.values()], total };
}

export function packageCounts(rows: AttendanceSummaryRow[], packageId: string): Counts {
  const result = zero();
  for (const row of rows) if (row.package_id === packageId) add(result, row);
  return result;
}

export type PackageFilter = 'aktif' | 'belum_lunas' | 'selesai' | 'semua';

export function matchesPackageFilter(p: Pick<ClientPackage, 'status' | 'payment_status'>, filter: PackageFilter): boolean {
  if (filter === 'semua') return true;
  if (filter === 'belum_lunas') return p.payment_status !== 'lunas';
  return p.status === filter;
}

/** Sesi Izin/Hutang klien yang belum punya pengganti (A3). */
export function replaceable(sessions: TherapistSession[], clientId: string, ownId?: string): TherapistSession[] {
  const taken = new Set(sessions.filter((s) => s.id !== ownId && !s.deleted_at).map((s) => s.replaces_session_id));
  return sessions.filter(
    (s) => s.client_id === clientId && s.id !== ownId && (s.attendance_code === 'izin' || s.attendance_code === 'hutang') && !taken.has(s.id),
  );
}

/** Paket yang boleh dipilih untuk sesi baru. Evaluasi dibeli sebagai paket sendiri. */
export function packagesForSession<T extends TherapistPackage>(packages: T[], clientId: string): T[] {
  return packages.filter((p) => p.client_id === clientId && p.status === 'aktif' && p.remaining_quota > 0);
}

/** Perubahan sebelum → sesudah pada payload notifikasi ({ before, after } berisi baris sesi). */
export function sessionChanges(payload: Record<string, unknown>, names: (id: string) => string): string[] {
  const before = (payload.before ?? null) as Record<string, unknown> | null;
  const after = (payload.after ?? null) as Record<string, unknown> | null;
  if (!after) return [];
  const fields: [string, string, (v: unknown) => string][] = [
    ['service_date', 'Tanggal', String],
    ['client_id', 'Klien', (v) => names(String(v))],
    ['service_type_id', 'Layanan', (v) => names(String(v))],
    ['duration_minutes', 'Durasi (menit)', String],
    ['overtime_minutes', 'Kelebihan (menit)', String],
    ['attendance_code', 'Kode', (v) => codeLabels[v as AttendanceCode] ?? String(v)],
  ];
  const show = (v: unknown, format: (v: unknown) => string) => (v === null || v === undefined ? '-' : format(v));
  const changes = fields
    .filter(([key]) => before && before[key] !== after[key])
    .map(([key, label, format]) => `${label}: ${show(before![key], format)} → ${show(after[key], format)}`);
  const context = [after.service_date, after.client_id ? names(String(after.client_id)) : null].filter(Boolean).join(' · ');
  return context ? [context, ...changes] : changes;
}

/**
 * Sesi menunggu yang "biasa": bisa diverifikasi tanpa keputusan admin. Sesi dengan kelebihan menit,
 * Ganti tanpa tautan (D2), tanpa paket, atau di bulan yang sudah ditutup tetap diperiksa satu per satu.
 */
export function plainPendingSessions<T extends TherapistSession>(sessions: T[], closedMonths: ReadonlySet<string>): T[] {
  return sessions.filter(
    (s) =>
      s.status === 'pending' &&
      !s.deleted_at &&
      s.package_id !== null &&
      !s.overtime_minutes &&
      !(s.attendance_code === 'ganti' && !s.replaces_session_id) &&
      !closedMonths.has(s.service_date.slice(0, 7)),
  );
}
