import { describe, expect, it } from 'vitest';
import { computeMonthlyRecap, formatMinutes, getJakartaTodayIsoDate, getMonthDateRange } from './recap';
import type { SessionWithDetails } from '../types/domain';

function makeSession(overrides: Partial<SessionWithDetails>): SessionWithDetails {
  return {
    id: 's-1',
    therapist_id: 't-a',
    therapist_name: 'Terapis A',
    client_id: 'c-1',
    client_name: 'Klien 1',
    service_type_id: 'st-1',
    service_type_name: 'Terapi Wicara',
    service_date: '2026-11-10',
    duration_minutes: 30,
    status: 'verified',
    submitted_by: 't-a',
    submitted_by_name: 'Terapis A',
    created_at: '2026-11-10T08:00:00Z',
    updated_at: '2026-11-10T08:00:00Z',
    updated_by: 'admin-1',
    verified_by: 'admin-1',
    verified_by_name: 'Admin',
    verified_at: '2026-11-10T09:00:00Z',
    ...overrides,
  };
}

describe('computeMonthlyRecap (sesuai kontrak MVP)', () => {
  it('menghitung rentang tanggal bulan dengan benar termasuk Desember', () => {
    expect(getMonthDateRange(2026, 11)).toEqual({
      startDate: '2026-11-01',
      nextMonthStartDate: '2026-12-01',
    });
    expect(getMonthDateRange(2026, 12)).toEqual({
      startDate: '2026-12-01',
      nextMonthStartDate: '2027-01-01',
    });
  });

  it('menghitung skenario penerimaan: 3 sesi terverifikasi (105 mnt), 1 menunggu (20 mnt), dan 1 klien unik per terapis', () => {
    const sessions: SessionWithDetails[] = [
      makeSession({ id: 's1', therapist_id: 't-a', therapist_name: 'Terapis A', client_id: 'c-1', duration_minutes: 30, status: 'verified' }),
      makeSession({ id: 's2', therapist_id: 't-a', therapist_name: 'Terapis A', client_id: 'c-1', duration_minutes: 30, status: 'verified' }),
      makeSession({ id: 's3', therapist_id: 't-b', therapist_name: 'Terapis B', client_id: 'c-1', duration_minutes: 45, status: 'verified' }),
      makeSession({
        id: 's4',
        therapist_id: 't-a',
        therapist_name: 'Terapis A',
        client_id: 'c-1',
        duration_minutes: 20,
        status: 'pending',
        verified_by: null,
        verified_by_name: null,
        verified_at: null,
      }),
    ];

    const recap = computeMonthlyRecap(sessions, 2026, 11);
    expect(recap.verified_session_count).toBe(3);
    expect(recap.verified_total_minutes).toBe(105);
    expect(recap.pending_session_count).toBe(1);
    expect(recap.therapist_rows).toEqual([
      {
        therapist_id: 't-a',
        therapist_name: 'Terapis A',
        session_count: 2,
        total_minutes: 60,
        unique_client_count: 1,
      },
      {
        therapist_id: 't-b',
        therapist_name: 'Terapis B',
        session_count: 1,
        total_minutes: 45,
        unique_client_count: 1,
      },
    ]);
  });

  it('tetap menghitung bulan layanan meskipun verifikasi dilakukan di bulan berikutnya', () => {
    const sessions: SessionWithDetails[] = [
      makeSession({ id: 's1', therapist_id: 't-a', therapist_name: 'Terapis A', duration_minutes: 30, service_date: '2026-11-10' }),
      makeSession({ id: 's2', therapist_id: 't-a', therapist_name: 'Terapis A', duration_minutes: 30, service_date: '2026-11-10' }),
      makeSession({ id: 's3', therapist_id: 't-b', therapist_name: 'Terapis B', duration_minutes: 45, service_date: '2026-11-10' }),
      makeSession({
        id: 's4',
        therapist_id: 't-a',
        therapist_name: 'Terapis A',
        duration_minutes: 25,
        service_date: '2026-11-28',
        verified_at: '2026-12-02T10:00:00Z',
      }),
    ];

    const recapNov = computeMonthlyRecap(sessions, 2026, 11);
    expect(recapNov.verified_session_count).toBe(4);
    expect(recapNov.verified_total_minutes).toBe(130);
    expect(recapNov.pending_session_count).toBe(0);

    const recapDec = computeMonthlyRecap(sessions, 2026, 12);
    expect(recapDec.verified_session_count).toBe(0);
    expect(recapDec.verified_total_minutes).toBe(0);
    expect(recapDec.pending_session_count).toBe(0);
    expect(recapDec.therapist_rows).toEqual([]);
  });

  it('memformat menit ke jam dan menit', () => {
    expect(formatMinutes(45)).toBe('45 menit');
    expect(formatMinutes(105)).toBe('105 menit (1 jam 45 mnt)');
  });
});

describe('getJakartaTodayIsoDate', () => {
  it('uses WIB, not UTC or the browser zone', () => {
    // 2026-12-19 17:30 UTC is already 2026-12-20 00:30 WIB.
    expect(getJakartaTodayIsoDate(new Date('2026-12-19T17:30:00Z'))).toBe('2026-12-20');
    expect(getJakartaTodayIsoDate(new Date('2026-12-19T16:59:00Z'))).toBe('2026-12-19');
  });
});
