import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

const fixtureId = (n: number) => `f3000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const profiles = ['seed.admin', 'seed.finance', 'seed.terapis-a', 'seed.terapis-b', 'seed.resign'];
const codes = ['hadir', 'izin', 'ganti', 'hutang', 'hangus'] as const;

type FinanceRow = {
  cash_in: number; recognized: number; receivable: number; deferred: number; package_id: string;
  receivable_open: number; deferred_open: number; remaining_billing: number;
};
type Recon = { opening_net: number; recognized: number; cash_in: number; closing_net: number;
  unlinked_recognized: number; unlinked_cash_in: number; difference: number };
type Attendance = Record<typeof codes[number], number> & { quota: number; remaining: number; forfeited: number };
const kpis = ({ cash_in, recognized, receivable, deferred }: FinanceRow) => [cash_in, recognized, receivable, deferred];
const counts = (row: Attendance) => codes.map(code => row[code]);

it('loads the Product fixture twice and matches monthly KPIs, attendance and work minutes', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, email text unique);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to authenticated, anon;`);
    for (const name of readdirSync('supabase/migrations').filter(n => n.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(`supabase/migrations/${name}`, 'utf8')
        .replace('create extension if not exists pgcrypto;', ''));
    }
    for (const [index, name] of profiles.entries()) {
      await db.query('insert into auth.users values ($1,$2)', [
        fixtureId(index + 1), `${Buffer.from(name).toString('hex')}@accounts.bcdc.invalid`,
      ]);
    }
    const seed = readFileSync('supabase/seed/phase3_fixture.sql', 'utf8');
    await db.exec(seed);
    await db.exec(seed);
    expect((await db.query(`select
      (select count(*)::int from profiles) profiles,(select count(*)::int from clients) clients,
      (select count(*)::int from service_types) services,(select count(*)::int from packages) packages,
      (select count(*)::int from package_schedules) schedules,(select count(*)::int from sessions) sessions,
      (select count(*)::int from package_payments) payments,
      (select count(*)::int from package_payment_allocations) allocations`)).rows[0])
      .toEqual({ profiles: 5, clients: 4, services: 8, packages: 6, schedules: 29, sessions: 20, payments: 4, allocations: 5 });

    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [fixtureId(2)]);
    await db.exec('set role authenticated');
    const finance = async (month: string) => (await db.query<{
      report: { closed: boolean; summary: FinanceRow; packages: FinanceRow[]; reconciliation: Recon; pending_sessions: number };
    }>('select report_finance_month($1) report', [month])).rows[0].report;
    const attendance = async (month: string) => (await db.query<{
      report: { totals: Attendance; rows: (Attendance & { package_id: string; therapist_id: string })[] };
    }>('select report_attendance_summary($1) report', [month])).rows[0].report;
    const hours = async (month: string) => (await db.query<{
      report: { therapist_id: string; total_minutes: number; saturday_minutes: number; sunday_minutes: number }[];
    }>('select report_therapist_hours($1) report', [month])).rows[0].report;

    const december = '2026-12-01';
    const january = '2027-01-01';
    const dec = await finance(december);
    const jan = await finance(january);
    expect([dec.closed, jan.closed]).toEqual([true, false]);
    expect(kpis(dec.summary)).toEqual([4900000, 1275000, 0, 3625000]);
    expect(kpis(jan.summary)).toEqual([1200000, 4750000, 1375000, 1450000]);
    // 0007: opening balance = closing balance of the previous month; reconciliation balances.
    const nov = await finance('2026-11-01');
    for (const [prev, cur] of [[nov, dec], [dec, jan]]) {
      expect([cur.summary.receivable_open, cur.summary.deferred_open]).toEqual([prev.summary.receivable, prev.summary.deferred]);
      for (const row of cur.packages) {
        const before = prev.packages.find(x => x.package_id === row.package_id);
        expect([row.receivable_open, row.deferred_open]).toEqual([before?.receivable ?? 0, before?.deferred ?? 0]);
        expect(row.receivable_open - row.deferred_open + row.recognized - row.cash_in).toBe(row.receivable - row.deferred);
      }
      expect(cur.reconciliation.difference).toBe(0);
      expect(cur.reconciliation.opening_net + cur.reconciliation.recognized - cur.reconciliation.cash_in)
        .toBe(cur.summary.receivable - cur.summary.deferred);
    }
    expect([dec.summary.receivable_open, dec.summary.deferred_open, dec.summary.remaining_billing]).toEqual([0, 0, 1100000]);
    expect([jan.summary.receivable_open, jan.summary.deferred_open]).toEqual([0, 3625000]);
    // docs/PHASE3_SEED.md: Sisa Tagihan Paket Januari = Rp1.650.000 (C-TW 1.100.000 + 275.000 + 275.000).
    expect(jan.summary.remaining_billing).toBe(1650000);
    // (a)+(e): every seed month balances; ledger closing per package = monthly report.
    const feb = await finance('2027-02-01');
    expect(feb.reconciliation.difference).toBe(0);
    expect([feb.summary.receivable_open, feb.summary.deferred_open]).toEqual([jan.summary.receivable, jan.summary.deferred]);
    for (const [month, report] of [['2026-12-01', dec], ['2027-01-01', jan]] as const) {
      for (const clientId of [...new Set(report.packages.map(r => (r as FinanceRow & { client_id: string }).client_id))]) {
        const ledger = (await db.query<{ r: any }>('select report_client_ledger($1,$2) r', [clientId, month])).rows[0].r;
        for (const lp of ledger.packages) {
          const rp = report.packages.find(x => x.package_id === lp.package_id);
          expect([lp.receivable, lp.deferred, lp.opening_balance], lp.package_id)
            .toEqual([rp?.receivable ?? 0, rp?.deferred ?? 0, (rp?.receivable_open ?? 0) - (rp?.deferred_open ?? 0)]);
        }
      }
    }
    // Langkah 2: Januari punya satu sesi pending (412, 19 Jan); Desember sudah bersih.
    expect([nov.pending_sessions, dec.pending_sessions, jan.pending_sessions]).toEqual([0, 0, 1]);
    expect(dec.packages.map(row => [row.package_id, ...kpis(row)]).sort()).toEqual([
      [fixtureId(301), 2000000, 875000, 0, 1125000],
      [fixtureId(302), 1100000, 200000, 0, 900000],
      [fixtureId(303), 900000, 0, 0, 900000],
      [fixtureId(304), 900000, 200000, 0, 700000],
    ]);
    expect(jan.packages.map(row => [row.package_id, ...kpis(row)]).sort()).toEqual([
      [fixtureId(301), 0, 1125000, 0, 0],
      [fixtureId(302), 0, 225000, 0, 675000],
      [fixtureId(303), 0, 450000, 0, 450000],
      [fixtureId(304), 0, 1800000, 1100000, 0],
      [fixtureId(305), 1200000, 875000, 0, 325000],
      [fixtureId(306), 0, 275000, 275000, 0],
    ]);
    const decAttendance = await attendance(december);
    const janAttendance = await attendance(january);
    const byPackage = (report: typeof decAttendance) => report.rows
      .map(r => [r.package_id, r.therapist_id, ...counts(r), r.remaining, r.quota]).sort();
    expect(byPackage(decAttendance)).toEqual([
      [fixtureId(301), fixtureId(3), 3, 0, 0, 0, 0, 5, 8],
      [fixtureId(302), fixtureId(3), 0, 1, 0, 0, 0, 4, 4],
      [fixtureId(303), fixtureId(4), 0, 0, 0, 0, 0, 4, 4],
      [fixtureId(304), fixtureId(3), 0, 0, 0, 0, 0, 8, 8],
    ]);
    expect(byPackage(janAttendance)).toEqual([
      [fixtureId(301), fixtureId(3), 5, 0, 0, 0, 0, 0, 8],
      [fixtureId(302), fixtureId(3), 0, 0, 1, 1, 0, 3, 4],
      [fixtureId(303), fixtureId(4), 1, 0, 0, 0, 1, 2, 4],
      [fixtureId(304), fixtureId(3), 3, 0, 0, 0, 0, 0, 8],
      [fixtureId(305), fixtureId(4), 2, 0, 0, 0, 0, 2, 4],
      [fixtureId(306), fixtureId(4), 1, 0, 0, 0, 0, 0, 0],
    ]);
    expect(decAttendance.totals).toEqual({ hadir: 3, izin: 1, ganti: 0, hutang: 0, hangus: 0, remaining: 21, quota: 24, forfeited: 0 });
    expect(janAttendance.totals).toEqual({ hadir: 12, izin: 0, ganti: 1, hutang: 1, hangus: 1, remaining: 7, quota: 28, forfeited: 5 });
    expect((await hours(december)).map(r => [r.therapist_id, r.total_minutes, r.saturday_minutes, r.sunday_minutes]))
      .toEqual([[fixtureId(3), 180, 0, 0]]);
    expect((await hours(january)).map(r => [r.therapist_id, r.total_minutes, r.saturday_minutes, r.sunday_minutes]).sort())
      .toEqual([[fixtureId(3), 540, 0, 0], [fixtureId(4), 300, 0, 0]]);
    expect((await db.query(`select status,submitted_by,reported_duration_minutes from therapist_sessions where id=$1`,
      [fixtureId(412)])).rows[0]).toEqual({ status: 'pending', submitted_by: fixtureId(3), reported_duration_minutes: 60 });
    expect((await db.query('select remaining_quota from therapist_packages where id=$1', [fixtureId(302)])).rows[0])
      .toEqual({ remaining_quota: 2 });
    expect((await db.query(`select effective_total::int,payment_status from client_packages where id=$1`, [fixtureId(306)])).rows[0])
      .toEqual({ effective_total: 275000, payment_status: 'belum_bayar' });

    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [fixtureId(1)]);
    await expect(db.query(`select admin_record_session(
      $1, p.id, $2, p.client_id, p.service_type_id, '2027-01-08', 60, 'hadir')
      from packages p where p.id=$3`, [fixtureId(421), fixtureId(4), fixtureId(306)]))
      // Before 8 Jan 2027 (Asia/Jakarta) the admin future-date guard (0008) rejects first.
      .rejects.toThrow(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10) < '2027-01-08'
        ? 'FUTURE_SERVICE_DATE' : 'QUOTA_EXHAUSTED');
    await expect(db.query(`select admin_correct_session(
      s.id,s.updated_at,s.therapist_id,s.package_id,s.service_type_id,s.service_date,45)
      from therapist_sessions s where s.id=$1`, [fixtureId(401)])).rejects.toThrow('MONTH_CLOSED');
  } finally {
    await db.close();
  }
}, 30000);
