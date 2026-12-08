import type { ClientSchedule, SessionWithDetails } from '../types/domain';

export interface MonthColumn {
  day: number;
  weekday: number;
  date: string;
}

export function monthColumns(year: number, month: number): MonthColumn[] {
  const weekdays: MonthColumn[] = [];
  const saturdays: MonthColumn[] = [];
  for (let day = 1; day <= new Date(year, month, 0).getDate(); day++) {
    const weekday = new Date(year, month - 1, day).getDay();
    if (!weekday) continue;
    const date = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
    (weekday === 6 ? saturdays : weekdays).push({ day, weekday, date });
  }
  return [...weekdays, ...saturdays];
}

export function attendanceGrid(
  year: number,
  month: number,
  schedules: ClientSchedule[],
  sessions: SessionWithDetails[],
) {
  const columns = monthColumns(year, month);
  const cells = new Map<string, { schedules: ClientSchedule[]; sessions: SessionWithDetails[] }>();
  function cell(clientId: string, date: string) {
    const key = clientId + '/' + date;
    let value = cells.get(key);
    if (!value) {
      value = { schedules: [], sessions: [] };
      cells.set(key, value);
    }
    return value;
  }
  for (const plan of schedules) {
    for (const { weekday, date } of columns) {
      if (weekday === plan.weekday && date >= plan.valid_from && (!plan.valid_to || date <= plan.valid_to)) {
        cell(plan.client_id, date).schedules.push(plan);
      }
    }
  }
  for (const session of sessions) {
    cell(session.client_id, session.service_date).sessions.push(session);
  }
  return { columns, cell };
}

export const rupiah = (amount: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);

export function sessionValue(s: Pick<SessionWithDetails, 'attendance_code' | 'status' | 'unit_price'>) {
  return s.status === 'verified' && s.attendance_code !== 'izin' ? s.unit_price ?? 0 : 0;
}

export function balance(serviceValue: number, moneyReceived: number) {
  return serviceValue - moneyReceived;
}

export const codes = ['hadir', 'ganti', 'hutang', 'izin', 'hangus'] as const;
export const codeLabels = { hadir: 'Hadir', ganti: 'Ganti', hutang: 'Hutang', izin: 'Izin', hangus: 'Hangus' };
export const shortCodes = { hadir: 'H', ganti: 'G', hutang: 'HT', izin: 'I', hangus: 'HG' };
