import type { MonthlyRecapSummary, Profile, SessionWithDetails, TherapistRecapRow } from '../types/domain';

export function getMonthDateRange(year: number, month: number): { startDate: string; nextMonthStartDate: string } {
  const startYear = year;
  const startMonth = String(month).padStart(2, '0');
  const startDate = `${startYear}-${startMonth}-01`;

  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthStartDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

  return { startDate, nextMonthStartDate };
}

export function isDateInMonth(serviceDate: string, year: number, month: number): boolean {
  const { startDate, nextMonthStartDate } = getMonthDateRange(year, month);
  return serviceDate >= startDate && serviceDate < nextMonthStartDate;
}

export function computeMonthlyRecap(
  sessions: SessionWithDetails[],
  year: number,
  month: number,
  therapists: Profile[] = [],
): MonthlyRecapSummary {
  const monthSessions = sessions.filter((s) => isDateInMonth(s.service_date, year, month));

  const verifiedSessions = monthSessions.filter((s) => s.status === 'verified');
  const pendingSessions = monthSessions.filter((s) => s.status === 'pending');

  const therapistMap = new Map<
    string,
    {
      therapist_id: string;
      therapist_name: string;
      session_count: number;
      total_minutes: number;
      client_ids: Set<string>;
    }
  >();

  const nameLookup = new Map(therapists.map((t) => [t.id, t.display_name]));

  for (const session of verifiedSessions) {
    const existing = therapistMap.get(session.therapist_id);
    if (existing) {
      existing.session_count += 1;
      existing.total_minutes += session.duration_minutes;
      existing.client_ids.add(session.client_id);
    } else {
      therapistMap.set(session.therapist_id, {
        therapist_id: session.therapist_id,
        therapist_name: session.therapist_name || nameLookup.get(session.therapist_id) || 'Terapis',
        session_count: 1,
        total_minutes: session.duration_minutes,
        client_ids: new Set([session.client_id]),
      });
    }
  }

  const therapist_rows: TherapistRecapRow[] = Array.from(therapistMap.values())
    .map((entry) => ({
      therapist_id: entry.therapist_id,
      therapist_name: entry.therapist_name,
      session_count: entry.session_count,
      total_minutes: entry.total_minutes,
      unique_client_count: entry.client_ids.size,
    }))
    .sort((a, b) => a.therapist_name.localeCompare(b.therapist_name, 'id'));

  const verified_total_minutes = verifiedSessions.reduce((sum, s) => sum + s.duration_minutes, 0);

  return {
    year,
    month,
    verified_session_count: verifiedSessions.length,
    verified_total_minutes,
    pending_session_count: pendingSessions.length,
    therapist_rows,
  };
}

export function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return `${totalMinutes} menit`;
  }
  return `${totalMinutes} menit (${hours} jam ${mins} mnt)`;
}

export function formatHoursMinutesShort(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} mnt`;
  if (mins === 0) return `${hours} jam`;
  return `${hours} jam ${mins} mnt`;
}

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES_ID[month - 1] ?? ''} ${year}`;
}

export function formatDateId(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTH_NAMES_ID[m - 1] ?? m} ${y}`;
}

/** Hari ini menurut WIB (Asia/Jakarta), sama dengan phase3_today() di database. */
export function getJakartaTodayIsoDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
