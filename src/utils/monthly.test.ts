import { describe, expect, it } from 'vitest';
import { attendanceGrid, balance, monthColumns, sessionValue } from './monthly';
import type { ClientSchedule, SessionWithDetails } from '../types/domain';

function makeSchedule(overrides: Partial<ClientSchedule> = {}): ClientSchedule {
  return {
    id: 'sch-1',
    client_id: 'client-1',
    weekday: 1,
    service_type_id: 'svc-1',
    therapist_id: 'ther-1',
    start_time: '09:00:00',
    valid_from: '2026-12-01',
    valid_to: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    created_by: 'admin-1',
    updated_by: 'admin-1',
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionWithDetails> = {}): SessionWithDetails {
  return {
    id: 'sess-1',
    therapist_id: 'ther-1',
    client_id: 'client-1',
    service_type_id: 'svc-1',
    service_date: '2026-12-07',
    duration_minutes: 45,
    status: 'verified',
    attendance_code: 'hadir',
    unit_price: 250000,
    submitted_by: 'ther-1',
    created_at: '2026-12-07T01:00:00Z',
    updated_at: '2026-12-07T01:00:00Z',
    updated_by: 'admin-1',
    verified_by: 'admin-1',
    verified_at: '2026-12-07T02:00:00Z',
    therapist_name: 'Terapis A',
    client_name: 'Klien A',
    service_type_name: 'Terapi Wicara',
    submitted_by_name: 'Terapis A',
    verified_by_name: 'Admin',
    ...overrides,
  };
}

describe('monthColumns', () => {
  it('skips Sundays and groups Monday-Friday before Saturdays', () => {
    // December 2026: Dec 1 is Tuesday, Dec 5/12/19/26 are Saturdays, Dec 6/13/20/27 are Sundays
    const cols = monthColumns(2026, 12);
    expect(cols.some((c) => c.weekday === 0)).toBe(false);
    expect(cols).toHaveLength(27); // 31 days - 4 Sundays

    const firstSaturdayIndex = cols.findIndex((c) => c.weekday === 6);
    expect(firstSaturdayIndex).toBe(23); // 23 weekdays (Mon-Fri) before 4 Saturdays
    expect(cols.slice(firstSaturdayIndex).every((c) => c.weekday === 6)).toBe(true);
    expect(cols.slice(0, firstSaturdayIndex).every((c) => c.weekday >= 1 && c.weekday <= 5)).toBe(true);
  });
});

describe('attendanceGrid', () => {
  it('expands weekly schedules respecting valid_from and valid_to', () => {
    const schedules = [
      makeSchedule({
        id: 'sch-mon',
        weekday: 1, // Monday: Dec 7, 14, 21, 28
        valid_from: '2026-12-08',
        valid_to: '2026-12-22',
      }),
    ];
    const grid = attendanceGrid(2026, 12, schedules, []);

    expect(grid.cell('client-1', '2026-12-07').schedules).toHaveLength(0); // before valid_from
    expect(grid.cell('client-1', '2026-12-14').schedules).toHaveLength(1); // inside range
    expect(grid.cell('client-1', '2026-12-21').schedules).toHaveLength(1); // inside range
    expect(grid.cell('client-1', '2026-12-28').schedules).toHaveLength(0); // after valid_to
  });

  it('keeps more than 2 sessions on the same day without truncation', () => {
    const sessions = [
      makeSession({ id: 's1', service_date: '2026-12-07' }),
      makeSession({ id: 's2', service_date: '2026-12-07', attendance_code: 'ganti' }),
      makeSession({ id: 's3', service_date: '2026-12-07', attendance_code: 'hutang' }),
    ];
    const grid = attendanceGrid(2026, 12, [], sessions);
    expect(grid.cell('client-1', '2026-12-07').sessions).toHaveLength(3);
  });
});

describe('sessionValue and balance', () => {
  it('values verified hadir/ganti/hutang/hangus at unit_price and izin/pending at 0', () => {
    expect(sessionValue(makeSession({ status: 'verified', attendance_code: 'hadir', unit_price: 200000 }))).toBe(200000);
    expect(sessionValue(makeSession({ status: 'verified', attendance_code: 'ganti', unit_price: 200000 }))).toBe(200000);
    expect(sessionValue(makeSession({ status: 'verified', attendance_code: 'hutang', unit_price: 200000 }))).toBe(200000);
    expect(sessionValue(makeSession({ status: 'verified', attendance_code: 'hangus', unit_price: 200000 }))).toBe(200000);
    expect(sessionValue(makeSession({ status: 'verified', attendance_code: 'izin', unit_price: 200000 }))).toBe(0);
    expect(sessionValue(makeSession({ status: 'pending', attendance_code: 'hadir', unit_price: 200000 }))).toBe(0);
  });

  it('computes SPP balance as serviceValue minus moneyReceived', () => {
    expect(balance(1000000, 600000)).toBe(400000);
    expect(balance(1000000, 1000000)).toBe(0);
    expect(balance(800000, 1000000)).toBe(-200000);
  });
});
