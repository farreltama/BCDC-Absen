import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Phase 3 (0004) on a real Postgres engine with simulated Auth/JWT claims.
const golden = JSON.parse(readFileSync('tests/fixtures/billing-golden.json', 'utf8'));
const migrations = readdirSync('supabase/migrations').filter(n => n.endsWith('.sql')).sort();
const load = (name: string) => readFileSync(`supabase/migrations/${name}`, 'utf8')
  .replace('create extension if not exists pgcrypto;', '');
const bootstrap = `create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to authenticated, anon;`;

const db = new PGlite();
const u = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [admin, ta, tb, fin, tr] = [1, 2, 3, 4, 5].map(u);
const c = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [C1, ADI, C3] = [1, 2, 3].map(c);
const sv = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [TW, SI, KON, EV] = [1, 2, 3, 4].map(sv);
const pk = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [P1, PADI, PADI2, PKON, PEV] = [1, 2, 3, 4, 5].map(pk);
const sid = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const pay = (n: number) => `60000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const as = async (uid: string | null, owner = false) => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? '']);
  if (!owner) await db.exec('set role authenticated');
};
const call = async <T = Record<string, unknown>>(fn: string, ...args: unknown[]) =>
  (await db.query<T>(`select * from public.${fn}(${args.map((_, i) => `$${i + 1}`).join(',')})`, args)).rows[0];
const json = async (fn: string, ...args: unknown[]) =>
  (await db.query<{ r: any }>(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(',')}) as r`, args)).rows[0].r;
const ver = async (id: string) =>
  (await db.query<{ v: string }>('select updated_at::text as v from public.therapist_sessions where id=$1', [id])).rows[0].v;
const fails = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(code);
const count = async (sql: string, args: unknown[] = []) =>
  Number((await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) x`, args)).rows[0].n);
const submit = (id: string, pkg: string, client: string, svc: string, date: string, min: number,
  code = 'hadir', overtime: number | null = null, replaces: string | null = null) =>
  call('submit_session', id, pkg, client, svc, date, min, code, overtime, replaces);
const record = (id: string, pkg: string, therapist: string, client: string, svc: string, date: string,
  min: number, code: string, replaces: string | null = null) =>
  call('admin_record_session', id, pkg, therapist, client, svc, date, min, code, null, false, replaces, null);
const verify = async (id: string, overtime: boolean | null = null) =>
  call('admin_verify_session', id, await ver(id), overtime);
const pkgRow = async (id: string) => (await db.query<any>(
  'select * from public.client_packages where id=$1', [id])).rows[0];
const finance = async (month: string) => json('report_finance_month', month);
const pkgReport = (r: any, id: string) => r.packages.find((x: any) => x.package_id === id);

beforeAll(async () => {
  await db.exec(bootstrap);
  for (const name of migrations) await db.exec(load(name));
  await db.exec(`insert into auth.users values ('${admin}'),('${ta}'),('${tb}'),('${fin}'),('${tr}');
    insert into public.profiles(id,display_name,role,username) values
      ('${admin}','Admin Uji','admin','admin.uji'),('${ta}','Terapis A','terapis','terapis.a'),
      ('${tb}','Terapis B','terapis','terapis.b'),('${fin}','Finance Uji','finance','finance.uji'),
      ('${tr}','Terapis Resign','terapis','terapis.r');
    insert into public.clients(id,name,parent_phone) values
      ('${C1}','Klien Satu','0811'),('${ADI}','Adi','0812'),('${C3}','Klien Tiga','0813');
    insert into public.therapist_clients(therapist_id,client_id) values
      ('${ta}','${C1}'),('${tb}','${C1}'),('${ta}','${ADI}'),('${ta}','${C3}'),('${tr}','${C3}');`);
  await as(admin);
  await call('admin_save_service_type', TW, 'TW', 'Terapi Wicara', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await call('admin_save_service_type', SI, 'SI', 'Sensori Integrasi', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await call('admin_save_service_type', KON, 'KON', 'Konseling', 'konseling', 'per_jam', 300000, 5000, 0, 60, true, true, true);
  await call('admin_save_service_type', EV, 'E', 'Evaluasi', 'evaluasi', 'per_sesi', 275000, null, 0, null, false, true, true);
}, 60000);
afterAll(async () => { await db.close(); });

it('matches billing-golden.json for hourly charges, package totals and counseling overtime', async () => {
  const hourly = async (d: number, r: number, m: number, t: number) =>
    Number((await db.query<{ v: string }>('select public.billing_hourly_charge($1,$2,$3,$4)::text as v', [d, r, m, t])).rows[0].v);
  for (const k of golden.per_jam.cases)
    expect(await hourly(k.durasi, golden.per_jam.tarif_per_jam, golden.per_jam.tarif_per_menit, golden.per_jam.toleransi_menit)).toBe(k.total);
  for (const v of golden.per_jam_variants) for (const k of v.cases)
    expect(await hourly(k.durasi, v.tarif_per_jam, v.tarif_per_menit, v.toleransi_menit)).toBe(k.total);
  for (const p of golden.package_totals) {
    const unit = Number((await db.query<{ v: string }>('select public.billing_session_charge($1,$2,$3,$4,$5)::text as v',
      [p.billing_unit, p.rate, p.tarif_per_menit ?? null, p.toleransi_menit ?? 0, p.duration_per_session])).rows[0].v);
    expect(unit * p.quota).toBe(p.expected.base);
    expect(unit * p.quota + p.registration_fee + p.overtime_total).toBe(p.expected.effective);
  }
  for (const o of golden.counseling_overtime) {
    const charge = await hourly(o.overtime_billed ? o.actual : o.package_duration, o.tarif_per_jam, o.tarif_per_menit, o.toleransi_menit);
    expect(charge).toBe(o.expected_session_charge);
    expect(charge - await hourly(o.package_duration, o.tarif_per_jam, o.tarif_per_menit, o.toleransi_menit)).toBe(o.expected_overtime_extra);
  }
});

it('creates packages with locked billing and one lifetime registration fee', async () => {
  await as(admin);
  await call('admin_create_package', P1, C1, TW, 4, 60, '2026-12-01');
  await call('admin_create_package', PADI, ADI, TW, 8, 60, '2026-10-01');
  await call('admin_create_package', PADI2, ADI, TW, 8, 60, '2026-12-01');
  await call('admin_create_package', PKON, C3, KON, 6, 60, '2026-12-01');
  const adi = await pkgRow(PADI);
  expect([Number(adi.base_total), adi.registration_fee, Number(adi.effective_total), adi.payment_status])
    .toEqual([1800000, 200000, 2000000, 'belum_bayar']);
  expect((await pkgRow(PADI2)).registration_fee).toBe(0);
  expect(Number((await pkgRow(PKON)).base_total)).toBe(1800000);
  await fails(call('admin_create_package', pk(9), C1, TW, 1, 60, '2026-12-02'), 'INVALID_BILLING_MONTH');
  // Raising a rate later does not change a locked package.
  await call('admin_save_service_type', TW, 'TW', 'Terapi Wicara', 'terapi', 'per_sesi', 250000, null, 0, 60, true, true, true);
  expect((await pkgRow(P1)).unit_rate).toBe(225000);
  await call('admin_save_service_type', TW, 'TW', 'Terapi Wicara', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await fails(call('admin_save_service_type', TW, 'TW', 'Terapi Wicara', 'terapi', 'per_jam', 225000, null, 0, 60, true, true, true), 'SERVICE_IN_USE');
  await as(fin);
  await fails(call('admin_create_package', pk(9), C1, TW, 1, 60, '2026-12-01'), 'FORBIDDEN');
});

it('enforces schedules, daily limits, quota, Ganti linking (D2), Hangus and Evaluasi (D1)', async () => {
  await as(admin);
  expect((await db.query(`select * from public.admin_bulk_schedule($1,$2,60,'{2026-12-02,2026-12-03,2026-12-04}')`, [P1, ta])).rows).toHaveLength(3);
  await fails(db.query(`select * from public.admin_bulk_schedule($1,$2,60,'{2026-12-08,2026-12-09}')`, [P1, ta]), 'SCHEDULE_OVER_QUOTA');
  await fails(db.query(`select * from public.admin_bulk_schedule($1,$2,60,'{2026-12-08}')`, [P1, tr]), 'INVALID_ASSIGNMENT');

  await as(ta);
  await submit(sid(1), P1, C1, TW, '2026-12-01', 60);
  await as(tb);
  await submit(sid(2), P1, C1, TW, '2026-12-01', 60); // two therapists, 120 minutes: allowed
  await as(ta);
  await fails(submit(sid(90), P1, C1, TW, '2026-12-01', 30), 'DAILY_LIMIT');
  await fails(submit(sid(90), P1, C1, EV, '2026-12-01', 30), 'MIXED_SERVICE');
  await fails(submit(sid(90), P1, C1, TW, '2026-12-05', 60, 'hutang'), 'INVALID_ATTENDANCE_CODE');
  await fails(submit(sid(90), P1, C1, TW, '2099-12-05', 60), 'FUTURE_SERVICE_DATE');
  await fails(submit(sid(90), P1, C1, TW, '2026-12-05', 60, 'hadir', 10), 'INVALID_OVERTIME');
  await fails(submit(sid(90), PKON, C3, TW, '2026-12-05', 60), 'INVALID_SERVICE_TYPE');

  await as(admin);
  await record(sid(3), P1, ta, C1, TW, '2026-12-02', 0, 'hutang');
  await as(ta);
  const ganti = await submit(sid(4), P1, C1, TW, '2026-12-03', 50, 'ganti'); // D2: no link yet
  expect(ganti.replaces_session_id).toBeNull();
  await as(admin);
  await fails(verify(sid(4)), 'GANTI_NOT_LINKED');
  await fails(record(sid(91), P1, ta, C1, TW, '2026-12-10', 60, 'ganti'), 'GANTI_NOT_LINKED');
  await call('admin_correct_session', sid(4), await ver(sid(4)), ta, P1, TW, '2026-12-03', 50, null, null, null, sid(3), null);
  await verify(sid(4));
  await verify(sid(1));
  await verify(sid(2));
  await fails(record(sid(92), P1, ta, C1, TW, '2026-12-07', 0, 'hangus'), 'SCHEDULE_REQUIRED');
  await record(sid(5), P1, ta, C1, TW, '2026-12-04', 0, 'hangus');
  const s5 = (await db.query<any>('select * from public.admin_sessions where id=$1', [sid(5)])).rows[0];
  expect([s5.scheduled_duration_minutes, Number(s5.session_value)]).toEqual([60, 225000]);
  expect((await pkgRow(P1)).remaining_quota).toBe(0);
  await as(ta);
  await fails(submit(sid(93), P1, C1, TW, '2026-12-05', 60), 'QUOTA_EXHAUSTED');

  // D1: Evaluasi only through its own package; the therapy-package route is rejected (no double billing).
  await fails(submit(sid(94), P1, C1, EV, '2026-12-06', 60), 'EVALUATION_PACKAGE_REQUIRED');
  await as(admin);
  await fails(record(sid(94), P1, ta, C1, EV, '2026-12-06', 60, 'hadir'), 'EVALUATION_PACKAGE_REQUIRED');
  await call('admin_create_package', PEV, C1, EV, 2, 60, '2026-12-01');
  await as(ta);
  await submit(sid(6), PEV, C1, EV, '2026-12-06', 60);
  await as(admin);
  await db.query(`update public.packages set status='selesai' where id=$1`, [P1]);
  await as(ta);
  await submit(sid(7), PEV, C1, EV, '2026-12-07', 45);
  await fails(submit(sid(94), P1, C1, TW, '2026-12-08', 60), 'PACKAGE_INACTIVE');
  await as(admin);
  await verify(sid(6));
  const row = await pkgRow(P1);
  expect([Number(row.evaluation_total), Number(row.effective_total), row.remaining_quota]).toEqual([0, 1100000, 0]);
  expect((await pkgRow(PEV)).remaining_quota).toBe(0);
  // Hutang + linked Ganti is counted once: 3 x 225.000 + Hangus 225.000 + registration 200.000.
  const dec = await finance('2026-12-01');
  expect(pkgReport(dec, P1).recognized).toBe(4 * 225000 + 200000);
  expect(pkgReport(dec, PEV).recognized).toBe(275000);
  await fails(call('admin_correct_session', sid(3), await ver(sid(3)), ta, P1, TW, '2026-12-02', 0, 'hangus', null, null, null, null),
    'INVALID_REPLACEMENT');
});

it('lets therapists edit or soft-delete only their pending sessions with revisions', async () => {
  await as(ta);
  await fails(call('update_pending_session', sid(1), await ver(sid(1)), '2026-12-01', 45, null, null, null), 'SESSION_NOT_PENDING');
  const edited = await call<any>('update_pending_session', sid(7), await ver(sid(7)), '2026-12-07', 30, null, null, null);
  expect([edited.duration_minutes, edited.reported_duration_minutes]).toEqual([30, 45]);
  await fails(call('update_pending_session', sid(7), '2026-01-01 00:00:00+00', '2026-12-07', 30, null, null, null), 'SESSION_CONFLICT');
  await call('delete_pending_session', sid(7), await ver(sid(7)));
  expect(await count('select 1 from public.therapist_sessions where id=$1', [sid(7)])).toBe(0);
  await as(tb);
  await fails(call('delete_pending_session', sid(6), '2026-01-01 00:00:00+00'), 'SESSION_NOT_FOUND');
  await as(admin);
  expect(await count(`select 1 from public.session_revisions where session_id=$1 and kind in ('therapist_edit','therapist_delete')`,
    [sid(7)])).toBe(2);
  expect((await db.query<any>('select deleted_at from public.admin_sessions where id=$1', [sid(7)])).rows[0].deleted_at).not.toBeNull();
});

it('bills counseling overtime only when admin confirms it', async () => {
  await as(ta);
  await submit(sid(10), PKON, C3, KON, '2026-12-02', 75, 'hadir', 15);
  await submit(sid(11), PKON, C3, KON, '2026-12-03', 45);
  await submit(sid(12), PKON, C3, KON, '2026-12-04', 75, 'hadir', 15);
  await as(admin);
  await verify(sid(10), true);
  await verify(sid(11));
  await verify(sid(12), false);
  const v = (await db.query<any>(`select id,billed_duration_minutes b,session_value::int v,overtime_charge::int o
    from public.admin_sessions where id = any($1) order by id`, [[sid(10), sid(11), sid(12)]])).rows;
  expect(v.map(r => [r.b, r.v, r.o])).toEqual([[75, 375000, 75000], [60, 300000, 0], [60, 300000, 0]]);
  expect(Number((await pkgRow(PKON)).overtime_total)).toBe(75000);
  await fails(verify(sid(10), true), 'SESSION_ALREADY_VERIFIED');
});

it('records split payments atomically and voids with a reason (golden payment_split)', async () => {
  await as(fin);
  for (const [i, k] of golden.payment_split.entries()) {
    const allocations = k.allocations.map((amount: number, j: number) => ({ package_id: j ? PADI2 : PADI, amount }));
    const p = json('record_package_payment', pay(100 + i), ADI, '2026-12-11', k.amount, 'transfer', null, JSON.stringify(allocations));
    if (k.expected.ok) expect((await p).allocations).toHaveLength(k.allocations.length);
    else await fails(p, k.expected.reason);
  }
  await fails(json('record_package_payment', pay(150), ADI, '2026-12-11', 100, 'transfer', null,
    JSON.stringify([{ package_id: P1, amount: 100 }])), 'INVALID_ALLOCATION');
  await fails(json('record_package_payment', pay(150), ADI, '2026-12-11', 100, 'cek', null, '[]'), 'INVALID_PAYMENT_METHOD');
  await fails(json('void_payment', pay(100), ' '), 'VOID_REASON_REQUIRED');
  for (const [i, k] of golden.payment_split.entries()) if (k.expected.ok) await json('void_payment', pay(100 + i), 'uji');
  await fails(json('void_payment', pay(100), 'lagi'), 'PAYMENT_ALREADY_VOIDED');
  await fails(json('void_payment', pay(199), 'x'), 'PAYMENT_NOT_FOUND');
  expect((await pkgRow(PADI)).paid_total).toBe(0);
  await as(ta);
  await fails(json('record_package_payment', pay(151), ADI, '2026-12-11', 100, 'transfer', null, '[]'), 'FORBIDDEN');
});

it('reports cross-month accrual for the Adi example, then closes the month and uses adjustments', async () => {
  await as(admin);
  const dates = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'];
  for (const [i, d] of dates.entries()) await record(sid(20 + i), PADI, ta, ADI, TW, d, 60, 'hadir');
  await as(fin);
  await json('record_package_payment', pay(1), ADI, '2026-10-10', 2000000, 'transfer', 'Lunas',
    JSON.stringify([{ package_id: PADI, amount: 2000000 }]));
  const want = golden.accrual[0].expected;
  const oct = pkgReport(await finance('2026-10-01'), PADI);
  const nov = pkgReport(await finance('2026-11-01'), PADI);
  for (const [got, exp] of [[oct, want['2027-01']], [nov, want['2027-02']]])
    expect([got.cash_in, got.recognized, got.receivable, got.deferred, got.remaining_quota])
      .toEqual([exp.cash_in, exp.recognized, exp.receivable, exp.deferred, exp.remaining_quota]);
  expect((await pkgRow(PADI)).payment_status).toBe('lunas');
  const ledger = await json('report_client_ledger', ADI);
  const ledgerPkg = ledger.packages.find((x: any) => x.package_id === PADI);
  expect([ledgerPkg.entries.at(-1).balance, ledgerPkg.closing_balance]).toEqual([0, 0]);
  // 0008: month filter, opening balance and closing balance equal the monthly report (test e).
  const octLedger = await json('report_client_ledger', ADI, '2026-10-01');
  for (const [month, ledgerMonth] of [['2026-10-01', octLedger], ['2026-11-01', await json('report_client_ledger', ADI, '2026-11-01')]]) {
    const report = await finance(month as string);
    for (const lp of (ledgerMonth as any).packages) {
      const rp = pkgReport(report, lp.package_id) ?? { receivable: 0, deferred: 0, receivable_open: 0, deferred_open: 0 };
      expect([lp.receivable, lp.deferred], lp.package_id).toEqual([rp.receivable, rp.deferred]);
      expect(lp.opening_balance).toBe(rp.receivable_open - rp.deferred_open);
      expect(lp.opening_balance + lp.debit - lp.credit).toBe(lp.closing_balance);
    }
  }
  expect(octLedger.packages.flatMap((x: any) => x.entries).every((e: any) => e.date < '2026-11-01')).toBe(true);
  expect(octLedger.packages.map((x: any) => [x.service_name, x.start_month, x.quota]))
    .toEqual([['Terapi Wicara', '2026-10-01', 8]]);

  await fails(call('admin_close_month', '2026-10-01', null), 'FORBIDDEN');
  await as(admin);
  await call('admin_close_month', '2026-10-01', 'Tutup Oktober');
  await fails(call('admin_close_month', '2026-10-01', null), 'MONTH_ALREADY_CLOSED');
  await fails(call('admin_close_month', '2099-01-01', null), 'MONTH_NOT_ENDED');
  await fails(call('admin_correct_session', sid(20), await ver(sid(20)), ta, PADI, TW, '2026-10-05', 45, null, null, null, null, null),
    'MONTH_CLOSED');
  await fails(record(sid(95), PADI, ta, ADI, TW, '2026-10-20', 60, 'hadir'), 'MONTH_CLOSED');
  await fails(json('void_payment', pay(1), 'salah'), 'MONTH_CLOSED');
  await fails(call('admin_correct_session', sid(23), await ver(sid(23)), ta, PADI, TW, '2026-12-02', 60, null, null, null, null, null),
    'CROSS_MONTH_CORRECTION');
  await fails(call('admin_create_adjustment', pay(300), '2026-11-01', 'package', PADI, -1000, 'x', '2026-12-01'), 'MONTH_NOT_CLOSED');
  await fails(call('admin_create_adjustment', pay(300), '2026-10-01', 'package', PADI, -1000, ' ', '2026-12-01'), 'ADJUSTMENT_REASON_REQUIRED');
  await fails(call('admin_create_adjustment', pay(300), '2026-10-01', 'package', PADI, -1000, 'x', '2026-10-01'), 'MONTH_CLOSED');
  // 0008: every new adjustment needs a package; 'other' points to a package via target_id.
  await fails(call('admin_create_adjustment', pay(301), '2026-10-01', 'other', null, -1000, 'x', '2026-12-01'), 'ADJUSTMENT_PACKAGE_REQUIRED');
  await fails(call('admin_create_adjustment', pay(301), '2026-10-01', 'package', pk(99), -1000, 'x', '2026-12-01'), 'ADJUSTMENT_PACKAGE_REQUIRED');
  await as(admin, true);
  await fails(db.query(`insert into public.adjustments(id,effective_month,referenced_month,target_type,amount_delta,reason,created_by)
    values ($1,'2026-12-01','2026-10-01','other',1,'x',$2)`, [pay(302), admin]), 'adjustments_package_required');
  await as(admin);
  await call('admin_create_adjustment', pay(300), '2026-10-01', 'session', sid(20), -25000, 'Diskon Oktober', '2026-12-01');
  expect(pkgReport(await finance('2026-10-01'), PADI).recognized).toBe(want['2027-01'].recognized);
  expect(pkgReport(await finance('2026-12-01'), PADI).recognized).toBe(-25000);
  expect((await finance('2026-10-01')).closed).toBe(true);
});

it('stops a package: remaining quota becomes Hangus revenue in the stop month (A5)', async () => {
  await as(admin);
  const before = await pkgRow(PADI2);
  await fails(call('admin_stop_package', PADI2, '2026-12-10', '2026-01-01 00:00:00+00'), 'SESSION_CONFLICT');
  const stopped = await call<any>('admin_stop_package', PADI2, '2026-12-10',
    (await db.query<{ v: string }>('select updated_at::text v from public.packages where id=$1', [PADI2])).rows[0].v);
  expect([stopped.status, stopped.forfeited_sessions, stopped.remaining_quota]).toEqual(['dihentikan', 8, 0]);
  expect(before.registration_fee).toBe(0);
  expect(pkgReport(await finance('2026-12-01'), PADI2).recognized).toBe(8 * 225000);
  await as(ta);
  await fails(submit(sid(96), PADI2, ADI, TW, '2026-12-11', 60), 'PACKAGE_STOPPED');
});

it('hides every money value from therapist JWTs across tables, views, RPCs and notifications', async () => {
  await as(ta);
  for (const rel of ['service_rates', 'clinic_settings', 'package_billing', 'session_billing', 'package_payments',
    'package_payment_allocations', 'adjustments', 'payments', 'service_catalog', 'client_packages', 'admin_sessions'])
    expect(await count(`select 1 from public.${rel}`), rel).toBe(0);
  for (const fn of ['report_finance_month', 'report_attendance_summary', 'report_therapist_hours', 'report_therapist_discrepancy'])
    await fails(json(fn, '2026-12-01'), 'FORBIDDEN');
  await fails(json('report_client_ledger', C1), 'FORBIDDEN');
  const money = /price|rate|value|charge|amount|total|fee|billing/;
  const cols = (await db.query<{ t: string; c: string }>(`select table_name t,column_name c from information_schema.columns
    where table_schema='public' and table_name in ('sessions','service_types','packages','package_schedules','therapist_sessions',
      'therapist_packages','therapist_service_types','notifications','clients','profiles')`)).rows;
  expect(cols.filter(r => money.test(r.c) && r.c !== 'billing_unit').map(r => `${r.t}.${r.c}`)).toEqual([]);
  const notes = (await db.query<{ p: string }>('select payload::text p from public.notifications')).rows;
  expect(notes.length).toBeGreaterThan(0);
  expect(notes.filter(n => /unit_price|session_value|overtime_charge|rate/.test(n.p))).toEqual([]);
  expect(await count('select 1 from public.therapist_packages')).toBe(5); // assigned clients C1 (terapi+evaluasi), ADI, C3
  expect(await count('select 1 from public.therapist_sessions where therapist_id<>$1', [ta])).toBe(0);
  expect(await count('select 1 from public.package_schedules')).toBe(3);
  await as(tb);
  expect(await count('select 1 from public.therapist_packages')).toBe(2); // C1 terapi + evaluasi
  expect(await count('select 1 from public.clients')).toBe(1);
  expect(await count('select 1 from public.month_closings')).toBe(1);
  await fails(db.query(`insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes)
    values($1,$2,$3,$4,'2026-12-01',60)`, [sid(97), tb, C1, TW]), 'permission denied');
});

it('gives finance read-only access to sessions (including pending), closings, profiles and reports', async () => {
  await as(ta);
  await submit(sid(30), PKON, C3, KON, '2026-12-09', 60);
  await as(admin);
  await call('admin_correct_session', sid(11), await ver(sid(11)), ta, PKON, KON, '2026-12-03', 50, null, null, null, null, null);
  await as(fin);
  expect(await count(`select 1 from public.therapist_sessions where status='pending'`)).toBeGreaterThan(0);
  expect(await count('select 1 from public.month_closings')).toBe(1);
  expect(await count(`select 1 from public.profiles where role='terapis'`)).toBe(3);
  expect(await count('select 1 from public.therapist_clients')).toBe(5);
  expect(await count('select 1 from public.client_packages')).toBe(5);
  expect(await count('select 1 from public.clinic_settings')).toBe(1);
  await fails(verify(sid(30)), 'FORBIDDEN');
  await fails(submit(sid(98), PKON, C3, KON, '2026-12-09', 60), 'FORBIDDEN');
  expect((await db.query(`update public.clinic_settings set registration_fee=1`)).affectedRows).toBe(0); // RLS: admin only
  const att = await json('report_attendance_summary', '2026-12-01');
  const p1 = att.rows.filter((r: any) => r.package_id === P1);
  expect(p1.reduce((n: number, r: any) => n + r.hadir + r.ganti + r.hutang + r.hangus, 0)).toBe(5); // Evaluasi has its own package
  const hours = await json('report_therapist_hours', '2026-12-01');
  expect(hours.find((r: any) => r.therapist_id === ta).total_minutes).toBeGreaterThan(0);
  const diff = await json('report_therapist_discrepancy', '2026-12-01');
  const labels = diff.find((r: any) => r.therapist_id === ta).sessions.map((s: any) => s.label);
  expect(labels).toContain('tanpa laporan terapis');
  expect(labels).toContain('dikoreksi');
});

it('blocks resigned therapists in the database while keeping their history (R12)', async () => {
  await as(admin);
  await record(sid(40), PKON, tr, C3, KON, '2026-12-10', 60, 'hadir');
  await fails(db.query(`update public.profiles set employment_status='resign' where id=$1`, [tr]), 'profiles_resignation_check');
  await db.query(`update public.profiles set employment_status='resign',resigned_on='2026-12-12' where id=$1`, [tr]);
  await fails(record(sid(41), PKON, tr, C3, KON, '2026-12-11', 60, 'hadir'), 'INVALID_THERAPIST');
  await fails(db.query(`update public.profiles set employment_status='resign',resigned_on='2026-12-12' where id=$1`, [admin]),
    'ADMIN_SELF_PROTECTED');
  expect((await json('report_therapist_hours', '2026-12-01')).find((r: any) => r.therapist_id === tr).total_minutes).toBe(60);
  await as(tr);
  await fails(call('assert_active_account'), 'THERAPIST_RESIGNED');
  await fails(submit(sid(42), PKON, C3, KON, '2026-12-11', 60), 'THERAPIST_RESIGNED');
  await fails(json('mark_notifications_read', '{}'), 'THERAPIST_RESIGNED');
  for (const rel of ['therapist_sessions', 'notifications', 'clients', 'therapist_packages', 'package_schedules', 'profiles'])
    expect(await count(`select 1 from public.${rel}`), rel).toBe(0);
  await as(ta);
  expect((await call<any>('assert_active_account')).id).toBe(ta);
});

it('upgrades populated 0003 data: money moves to money tables, legacy columns stay intact', async () => {
  const up = new PGlite();
  try {
    await up.exec(bootstrap);
    for (const name of migrations.filter(n => n < '0004')) await up.exec(load(name));
    await up.exec(`insert into auth.users values ('${admin}'),('${ta}');
      insert into public.profiles(id,display_name,role,username) values
        ('${admin}','Admin','admin','admin.lama'),('${ta}','Terapis','terapis','terapis.lama');
      insert into public.clients(id,name) values('${C1}','Klien Lama');
      insert into public.service_types(id,name,code,price_per_session) values('${TW}','Terapi Wicara','TW',200000);
      insert into public.therapist_clients(therapist_id,client_id) values('${ta}','${C1}');
      select set_config('request.jwt.claim.sub','${ta}',false);
      insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes,attendance_code)
        values('${sid(1)}','${ta}','${C1}','${TW}','2026-11-20',60,'hadir'),('${sid(2)}','${ta}','${C1}','${TW}','2026-11-21',60,'ganti');
      select set_config('request.jwt.claim.sub','${admin}',false);
      select public.admin_verify_session(id,updated_at) from public.sessions where id='${sid(1)}';
      select public.record_payment('${pay(1)}','${C1}','2026-11-01','2026-11-20',200000,'transfer');`);
    const snap = async (t: string) => (await up.query<{ r: Record<string, unknown> }>(
      `select to_jsonb(x) r from public.${t} x order by x.id`)).rows.map(r => r.r);
    const tables = ['profiles', 'clients', 'service_types', 'sessions', 'payments', 'notifications', 'session_revisions'];
    const before = Object.fromEntries(await Promise.all(tables.map(async t => [t, await snap(t)])));
    const [partA, partB] = readFileSync('supabase/tests/phase3_preflight.sql', 'utf8').split('-- B1.');
    const pre = await up.exec(partA);
    expect(pre[0].rows[0]).toMatchObject({ has_0003_payments: true, has_0003_price: true, already_has_0004: false });
    expect(pre[2].rows).toEqual([]); // A3: every object 0004 replaces exists
    await up.exec(load(migrations.find(n => n.startsWith('0004'))!));
    const post = await up.exec('-- B1.' + partB);
    expect(post[0].rows).toEqual([]); // B1: RLS everywhere, no money columns, contract present
    expect(post[1].rows).toEqual([]); // B2: anon executes nothing
    expect(post[3].rows[0]).toEqual({ sessions_without_billing: 0, services_without_rate: 0 });
    for (const t of tables) {
      const after = await snap(t);
      expect(after).toHaveLength(before[t].length);
      before[t].forEach((row: Record<string, unknown>, i: number) => {
        for (const [k, v] of Object.entries(row)) {
          if (['unit_price', 'price_per_session'].includes(k) || (t === 'notifications' && k === 'payload')) continue;
          expect(after[i][k], `${t}.${k}`).toEqual(v);
        }
      });
    }
    expect((await up.query<any>(`select rate from public.service_rates where service_type_id=$1`, [TW])).rows[0].rate).toBe(200000);
    expect((await up.query<any>(`select session_id,unit_price,session_value::int v from public.session_billing order by session_id`)).rows
      .map(r => [r.unit_price, r.v])).toEqual([[200000, 200000], [200000, 0]]);
    expect((await up.query<any>(`select employment_status from public.profiles where id=$1`, [ta])).rows[0].employment_status).toBe('aktif');
    expect((await up.query<any>(`select count(*)::int n from public.notifications where payload::text like '%unit_price%'`)).rows[0].n).toBe(0);
  } finally {
    await up.close();
  }
}, 60000);

it('gives anon no privilege on any public table, view, sequence or function (0005)', async () => {
  await as(null, true);
  const rows = (await db.query<{ name: string }>(`
    select c.relname as name from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','v','m','p','f','S')
      and (has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        or (c.relkind='S' and has_sequence_privilege('anon', c.oid, 'USAGE,SELECT,UPDATE')))
    union all
    select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and has_function_privilege('anon', p.oid, 'EXECUTE')`)).rows;
  expect(rows).toEqual([]);
  await db.exec('create table public.anon_probe(id int); create function public.anon_probe_fn() returns int language sql as $$ select 1 $$;');
  expect((await db.query<any>(`select has_table_privilege('anon','public.anon_probe','SELECT') t,
    has_function_privilege('anon','public.anon_probe_fn()','EXECUTE') f`)).rows[0]).toEqual({ t: false, f: false });
  await db.exec('drop table public.anon_probe; drop function public.anon_probe_fn();');
});

it('grants service_role only SELECT and INSERT on profiles for admin-users create_account (0006)', async () => {
  await as(null, true);
  const privs = (await db.query<{ t: string; p: string }>(`
    select table_name t, string_agg(privilege_type, ',' order by privilege_type) p
    from information_schema.role_table_grants
    where grantee='service_role' and table_schema='public' group by table_name`)).rows;
  expect(privs).toEqual([{ t: 'profiles', p: 'INSERT,SELECT' }]);
  const id = '0f000000-0000-4000-8000-000000000001';
  await db.query('insert into auth.users values ($1)', [id]);
  await db.exec('set role service_role');
  const row = (await db.query<any>(`insert into public.profiles(id,display_name,role,username,is_active)
    values ($1,'Akun Edge','terapis','akun.edge',true) returning *`, [id])).rows[0];
  expect([row.username, row.employment_status]).toEqual(['akun.edge', 'aktif']);
  await expect(db.query(`update public.profiles set is_active=false where id=$1`, [id])).rejects.toThrow('permission denied');
  await db.exec('reset role');
  await db.query('delete from public.profiles where id=$1', [id]);
  await db.query('delete from auth.users where id=$1', [id]);
});

it('rejects future hadir/ganti/hangus for admins but keeps izin/hutang and legacy rows (0008)', async () => {
  await as(admin, true);
  const today = (await db.query<{ d: string }>(`select public.phase3_today()::text d`)).rows[0].d;
  const future = (await db.query<{ d: string }>(`select (public.phase3_today()+1)::text d`)).rows[0].d;
  const F = pk(60);
  await db.exec('reset role');
  await db.query(`insert into public.clients(id,name) values ($1,'Klien Masa Depan')`, [c(60)]);
  await db.query(`insert into public.therapist_clients(therapist_id,client_id) values ($1,$2)`, [ta, c(60)]);
  await as(admin);
  await call('admin_create_package', F, c(60), TW, 4, 60, today.slice(0, 8) + '01');
  for (const code of ['hadir', 'ganti', 'hangus'])
    await fails(record(sid(600), F, ta, c(60), TW, future, code === 'hangus' ? 0 : 60, code), 'FUTURE_SERVICE_DATE');
  // Izin is still allowed in the future for admins (current rule, unchanged).
  await record(sid(601), F, ta, c(60), TW, future, 0, 'izin');
  // A legacy verified future row (written before 0008) stays; re-verifying or moving it is checked.
  await db.exec('reset role');
  await db.query(`alter table public.sessions disable trigger phase3_admin_future_guard`);
  await as(admin);
  await record(sid(602), F, ta, c(60), TW, future, 60, 'hadir');
  await db.exec('reset role');
  await db.query(`alter table public.sessions enable trigger phase3_admin_future_guard`);
  await as(admin);
  // admin_record_session stores it verified. Touching it keeps legacy data unless date/code change.
  await call('admin_correct_session', sid(602), await ver(sid(602)), ta, F, TW, future, 45, null, null, null, null, null);
  await fails(call('admin_correct_session', sid(602), await ver(sid(602)), ta, F, TW, future, 0, 'hangus', null, null, null, null),
    'FUTURE_SERVICE_DATE');
  await call('admin_correct_session', sid(602), await ver(sid(602)), ta, F, TW, today, 60, null, null, null, null, null);
});

it('reconciles a December payment for a November session and the 8 x 150.000 example (0007/0009)', async () => {
  const S150 = sv(70);
  const [K1, K2] = [c(70), c(71)];
  const [PN, P8] = [pk(70), pk(71)];
  await db.exec('reset role');
  await db.query(`insert into public.clients(id,name) values ($1,'Klien Nov'),($2,'Klien 150')`, [K1, K2]);
  await db.query(`insert into public.therapist_clients(therapist_id,client_id) values ($1,$2),($1,$3)`, [ta, K1, K2]);
  const fee = (await db.query<{ f: number }>('select registration_fee f from public.clinic_settings')).rows[0].f;
  await db.query('update public.clinic_settings set registration_fee=0'); // (d) "tanpa registrasi"
  await as(admin);
  await call('admin_save_service_type', S150, 'T150', 'Terapi 150', 'terapi', 'per_sesi', 150000, null, 0, null, true, true, true);
  await call('admin_create_package', PN, K1, S150, 4, 60, '2026-11-01');
  await call('admin_create_package', P8, K2, S150, 8, 60, '2026-12-01');
  await db.exec('reset role');
  await db.query('update public.clinic_settings set registration_fee=$1', [fee]);
  await as(admin);

  // (c) session in November, paid in December: both months balance, Dec opens with Nov's receivable.
  await record(sid(700), PN, ta, K1, S150, '2026-11-10', 60, 'hadir');
  await as(fin);
  await json('record_package_payment', pay(700), K1, '2026-12-05', 150000, 'transfer', null, JSON.stringify([{ package_id: PN, amount: 150000 }]));
  const [nov, dec] = [await finance('2026-11-01'), await finance('2026-12-01')];
  expect([nov.reconciliation.difference, dec.reconciliation.difference]).toEqual([0, 0]);
  const [pn11, pn12] = [pkgReport(nov, PN), pkgReport(dec, PN)];
  expect([pn11.recognized, pn11.cash_in, pn11.receivable]).toEqual([150000, 0, 150000]);
  expect([pn12.receivable_open, pn12.recognized, pn12.cash_in, pn12.receivable, pn12.deferred]).toEqual([150000, 0, 150000, 0, 0]);
  expect([dec.summary.receivable_open, dec.summary.deferred_open]).toEqual([nov.summary.receivable, nov.summary.deferred]);

  // (d) 8 x 150.000 without registration, 5 hadir + 1 hangus.
  await as(admin);
  await db.query(`select * from public.admin_bulk_schedule($1,$2,60,'{2026-12-07}')`, [P8, ta]);
  for (const [i, d] of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].entries())
    await record(sid(710 + i), P8, ta, K2, S150, d, 60, 'hadir');
  await record(sid(716), P8, ta, K2, S150, '2026-12-07', 0, 'hangus');
  await as(fin);
  await json('record_package_payment', pay(710), K2, '2026-12-08', 300000, 'transfer', null, JSON.stringify([{ package_id: P8, amount: 300000 }]));
  let row = pkgReport(await finance('2026-12-01'), P8);
  expect([row.recognized, row.receivable, row.deferred, row.remaining_billing]).toEqual([900000, 600000, 0, 900000]);
  await json('record_package_payment', pay(711), K2, '2026-12-09', 700000, 'transfer', null, JSON.stringify([{ package_id: P8, amount: 700000 }]));
  const dec2 = await finance('2026-12-01');
  row = pkgReport(dec2, P8);
  expect([row.recognized, row.receivable, row.deferred, row.remaining_billing]).toEqual([900000, 0, 100000, 200000]);
  expect(dec2.reconciliation.difference).toBe(0);

  // (e) ledger closing per package = monthly report balances.
  for (const k of [K1, K2]) {
    const ledger = await json('report_client_ledger', k, '2026-12-01');
    for (const lp of ledger.packages) {
      const rp = pkgReport(dec2, lp.package_id);
      expect([lp.receivable, lp.deferred, lp.opening_balance]).toEqual([rp.receivable, rp.deferred, rp.receivable_open - rp.deferred_open]);
    }
  }
  const l2 = await json('report_client_ledger', K2, '2026-12-01');
  expect([l2.totals.debit, l2.totals.credit, l2.totals.closing_balance, l2.totals.deferred]).toEqual([900000, 1000000, -100000, 100000]);
  const l1 = await json('report_client_ledger', K1, '2026-11-01');
  expect(l1.packages[0].entries.map((e: any) => e.date)).toEqual(['2026-11-10']); // December payment excluded
});
