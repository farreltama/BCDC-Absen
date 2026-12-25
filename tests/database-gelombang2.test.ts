import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Gelombang 2 reports (0010, 0011) on a real Postgres engine with simulated Auth/JWT claims.
const migrations = readdirSync('supabase/migrations').filter(n => n.endsWith('.sql')).sort();
const load = (name: string) => readFileSync(`supabase/migrations/${name}`, 'utf8').replace('create extension if not exists pgcrypto;', '');
const bootstrap = `create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to authenticated, anon;`;

const db = new PGlite();
const id = (p: number, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [admin, ta, tb, fin] = [1, 2, 3, 4].map(n => id(1, n));
const [C1, C2] = [1, 2].map(n => id(2, n));
const [TW, OT, EV] = [1, 2, 3].map(n => id(3, n));
const [PTW_NOV, PTW_DEC, POT_DEC, PEV] = [1, 2, 3, 4].map(n => id(5, n));
const sid = (n: number) => id(4, n);

const as = async (uid: string | null) => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? '']);
  await db.exec('set role authenticated');
};
const call = async (fn: string, ...args: unknown[]) =>
  (await db.query(`select * from public.${fn}(${args.map((_, i) => `$${i + 1}`).join(',')})`, args)).rows[0];
const json = async (fn: string, ...args: unknown[]) =>
  (await db.query<{ r: any }>(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(',')}) as r`, args)).rows[0].r;
const fails = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(code);
const record = (n: number, pkg: string, therapist: string, client: string, svc: string, date: string, min: number, code = 'hadir') =>
  call('admin_record_session', sid(n), pkg, therapist, client, svc, date, min, code, null, false, null, null);

beforeAll(async () => {
  await db.exec(bootstrap);
  for (const name of migrations) await db.exec(load(name));
  await db.exec(`insert into auth.users values ('${admin}'),('${ta}'),('${tb}'),('${fin}');
    insert into public.profiles(id,display_name,role,username) values
      ('${admin}','Admin Uji','admin','admin.uji'),('${ta}','Terapis A','terapis','terapis.a'),
      ('${tb}','Terapis B','terapis','terapis.b'),('${fin}','Finance Uji','finance','finance.uji');
    insert into public.clients(id,name,parent_phone) values ('${C1}','Klien Satu','0811'),('${C2}','Klien Dua','0812');
    insert into public.therapist_clients(therapist_id,client_id) values
      ('${ta}','${C1}'),('${tb}','${C1}'),('${ta}','${C2}');`);
  await as(admin);
  await call('admin_save_service_type', TW, 'TW', 'Terapi Wicara', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await call('admin_save_service_type', OT, 'OT', 'Okupasi', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await call('admin_save_service_type', EV, 'E', 'Evaluasi', 'evaluasi', 'per_sesi', 275000, null, 0, null, false, true, true);
  await call('admin_create_package', PTW_NOV, C1, TW, 8, 60, '2026-11-01');
  await call('admin_create_package', PTW_DEC, C1, TW, 8, 60, '2026-12-01');
  await call('admin_create_package', POT_DEC, C2, OT, 8, 60, '2026-12-01');
  await call('admin_create_package', PEV, C1, EV, 2, 60, '2026-12-01');
  // November: one Hadir, one Izin. December (5 Dec is a Saturday, 6 Dec a Sunday): mix of codes.
  await record(1, PTW_NOV, ta, C1, TW, '2026-11-10', 60);
  await record(2, PTW_NOV, ta, C1, TW, '2026-11-11', 0, 'izin');
  await record(3, PTW_DEC, ta, C1, TW, '2026-12-02', 60);
  await record(4, PTW_DEC, ta, C1, TW, '2026-12-05', 45);
  await record(5, PTW_DEC, tb, C1, TW, '2026-12-06', 30);
  await record(6, PTW_DEC, ta, C1, TW, '2026-12-03', 0, 'hutang');
  await record(7, POT_DEC, ta, C2, OT, '2026-12-04', 90);
  await record(8, PEV, ta, C1, EV, '2026-12-07', 60);
}, 60000);
afterAll(async () => { await db.close(); });

it('sums working minutes per service in the same way as the therapist hours report', async () => {
  await as(admin);
  const services = await json('report_service_hours', '2026-12-01');
  const by = Object.fromEntries(services.map((s: any) => [s.code, s]));
  expect(by.TW).toMatchObject({ minutes: 135, sessions: 3 }); // 60 + 45 + 30, Hutang counts 0
  expect(by.OT).toMatchObject({ minutes: 90, sessions: 1 });
  expect(by.E).toMatchObject({ minutes: 60, sessions: 1 }); // Evaluasi counts as working time (R14)
  const hours = await json('report_therapist_hours', '2026-12-01');
  const total = hours.reduce((n: number, r: any) => n + r.total_minutes, 0);
  expect(services.reduce((n: number, s: any) => n + s.minutes, 0)).toBe(total);
  const a = hours.find((r: any) => r.therapist_id === ta);
  expect(a).toMatchObject({ weekday_minutes: 210, saturday_minutes: 45, sunday_minutes: 0 }); // 2,4,7 Dec weekday, 5 Dec Saturday
  expect(hours.find((r: any) => r.therapist_id === tb)).toMatchObject({ sunday_minutes: 30, weekday_minutes: 0 });
  expect(await json('report_service_hours', '2027-06-01')).toEqual([]);
});

it('returns an attendance trend with empty months and the requested length', async () => {
  await as(admin);
  const trend = await json('report_attendance_trend', '2026-12-01', 3);
  expect(trend.map((m: any) => m.month)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
  expect(trend[0]).toMatchObject({ hadir: 0, izin: 0 });
  expect(trend[1]).toMatchObject({ hadir: 1, izin: 1 });
  expect(trend[2]).toMatchObject({ hadir: 5, hutang: 1, izin: 0 });
  expect((await json('report_attendance_trend', '2026-12-01')).length).toBe(6); // default length
  expect((await json('report_attendance_trend', '2027-01-01', 2)).map((m: any) => m.month)).toEqual(['2026-12-01', '2027-01-01']);
  await fails(json('report_attendance_trend', '2026-12-01', 0), 'INVALID_RANGE');
  await fails(json('report_attendance_trend', '2026-12-01', 25), 'INVALID_RANGE');
  await fails(json('report_attendance_trend', '2026-12-15', 3), 'INVALID_BILLING_MONTH');
  await fails(json('report_service_hours', '2026-12-15'), 'INVALID_BILLING_MONTH');
});

it('lets finance read the Gelombang 2 reports and keeps them away from therapists (R12)', async () => {
  await as(fin);
  expect((await json('report_attendance_trend', '2026-12-01', 2)).length).toBe(2);
  expect((await json('report_service_hours', '2026-12-01')).length).toBe(3);
  for (const t of [ta, tb]) {
    await as(t);
    await fails(json('report_service_hours', '2026-12-01'), 'FORBIDDEN');
    await fails(json('report_attendance_trend', '2026-12-01', 2), 'FORBIDDEN');
  }
});

it('exposes no money field in the new reports', async () => {
  await as(admin);
  const text = JSON.stringify([await json('report_service_hours', '2026-12-01'), await json('report_attendance_trend', '2026-12-01', 3)]);
  expect(text).not.toMatch(/price|rate"|value|amount|fee|rupiah/i);
});

it('lets admin read therapist notifications for the portal simulation, and nobody else (0011)', async () => {
  await db.exec('reset role');
  await db.query(`insert into public.notifications(recipient_id,session_id,kind,payload) values
    ($1,$3,'session_corrected','{"before":{"duration_minutes":60},"after":{"duration_minutes":90}}'),
    ($2,$3,'session_verified','{}')`, [ta, tb, sid(3)]);
  const visible = async (uid: string) => {
    await as(uid);
    return (await db.query<{ recipient_id: string }>('select distinct recipient_id from public.notifications order by recipient_id')).rows.map(r => r.recipient_id);
  };
  expect(await visible(admin)).toEqual([ta, tb].sort());
  expect(await visible(ta)).toEqual([ta]);
  expect(await visible(tb)).toEqual([tb]);
  expect(await visible(fin)).toEqual([]);
  // Admin cannot mark a therapist's notification as read on their behalf.
  await as(admin);
  await fails(db.query("select * from public.mark_notifications_read('{}'::uuid[])"), 'FORBIDDEN');
  await db.exec('reset role');
  expect((await db.query<{ n: number }>('select count(*)::int n from public.notifications where read_at is not null')).rows[0].n).toBe(0);
});

// ---- Pengingat Evaluasi (0012, R14). Q2 is open, so the rules are conservative (see CATATAN_GELOMBANG2).
const iso = (d: Date) => d.toISOString().slice(0, 10);
const ago = (today: string, days: number) => iso(new Date(Date.parse(`${today}T00:00:00Z`) - days * 86400000));
const monthOf = (date: string) => `${date.slice(0, 7)}-01`;

it('reminds an Evaluasi at the end of a package, once, and not for old or stopped data (0012)', async () => {
  await db.exec('reset role');
  const today = (await db.query<{ d: string }>('select public.phase3_today()::text d')).rows[0].d;
  const [C3, C4, C5] = [3, 4, 5].map(n => id(2, n));
  const [P3, P4, P5, PE3] = [6, 7, 8, 9].map(n => id(5, n));
  await db.query(`insert into public.clients(id,name,parent_phone) values ($1,'Klien Selesai','0813'),($2,'Klien Berkala','0814'),($3,'Klien Lama','0815')`, [C3, C4, C5]);
  await db.query(`insert into public.therapist_clients(therapist_id,client_id) values ($1,$2),($1,$3),($1,$4)`, [ta, C3, C4, C5]);
  await as(admin);
  const d1 = ago(today, 6), d2 = ago(today, 4), old = ago(today, 120);
  await call('admin_create_package', P3, C3, TW, 2, 60, monthOf(d1));
  await record(20, P3, ta, C3, TW, d1, 60);
  await record(21, P3, ta, C3, TW, d2, 60);
  await call('admin_create_package', P5, C5, TW, 1, 60, monthOf(old));
  await record(22, P5, ta, C5, TW, old, 60);

  let due = await json('report_evaluation_due');
  const mine = due.filter((r: any) => r.client_id === C3);
  expect(mine).toHaveLength(1);
  expect(mine[0]).toMatchObject({ reason: 'akhir_paket', package_id: P3, service_code: 'TW', last_session_date: d2, evaluation_units_left: 0, last_evaluation_date: null });
  expect(due.filter((r: any) => r.client_id === C5)).toEqual([]); // finished more than 90 days ago
  expect(due.filter((r: any) => r.reason === 'berkala')).toEqual([]); // interval not set

  // Buying an Evaluasi package shows the unit; recording it clears the reminder.
  await call('admin_create_package', PE3, C3, EV, 1, 60, monthOf(today));
  due = await json('report_evaluation_due');
  expect(due.find((r: any) => r.client_id === C3).evaluation_units_left).toBe(1);
  await record(23, PE3, ta, C3, EV, today, 45);
  due = await json('report_evaluation_due');
  expect(due.filter((r: any) => r.client_id === C3)).toEqual([]);

  // Periodic reminder: every 3 delivered sessions since the last Evaluasi, only when the interval is set.
  await call('admin_create_package', P4, C4, TW, 8, 60, monthOf(ago(today, 20)));
  await record(24, P4, ta, C4, TW, ago(today, 20), 60);
  await record(25, P4, ta, C4, TW, ago(today, 19), 60);
  await db.query('update public.clinic_settings set evaluation_interval_sessions=3');
  expect((await json('report_evaluation_due')).filter((r: any) => r.client_id === C4)).toEqual([]); // 2 of 3
  await record(26, P4, ta, C4, TW, ago(today, 18), 60);
  const periodic = (await json('report_evaluation_due')).filter((r: any) => r.client_id === C4);
  expect(periodic).toHaveLength(1);
  expect(periodic[0]).toMatchObject({ reason: 'berkala', sessions_since_evaluation: 3, interval_sessions: 3, package_id: null });
  await db.query('update public.clinic_settings set evaluation_interval_sessions=null');
  expect((await json('report_evaluation_due')).filter((r: any) => r.reason === 'berkala')).toEqual([]);
});

it('keeps the Evaluasi reminder away from therapists and free of money', async () => {
  await as(fin);
  expect(Array.isArray(await json('report_evaluation_due'))).toBe(true);
  await as(ta);
  await fails(json('report_evaluation_due'), 'FORBIDDEN');
  await as(admin);
  expect(JSON.stringify(await json('report_evaluation_due'))).not.toMatch(/price|rate"|value|amount|fee|total/i);
});

it('ignores sessions dated after today in the Evaluasi reminder (0013)', async () => {
  await db.exec('reset role');
  const today = (await db.query<{ d: string }>('select public.phase3_today()::text d')).rows[0].d;
  const ahead = iso(new Date(Date.parse(`${today}T00:00:00Z`) + 9 * 86400000));
  const C6 = id(2, 6), P6 = id(5, 10);
  await db.query(`insert into public.clients(id,name,parent_phone) values ($1,'Klien Masa Depan','0816')`, [C6]);
  await db.query(`insert into public.therapist_clients(therapist_id,client_id) values ($1,$2)`, [ta, C6]);
  await as(admin);
  await call('admin_create_package', P6, C6, TW, 2, 60, monthOf(ago(today, 3)));
  await record(30, P6, ta, C6, TW, ago(today, 3), 60);
  await record(31, P6, ta, C6, TW, ago(today, 2), 60);
  // A legacy row from before 0008: the second session was saved with a future date. Triggers are off so the
  // test also works when "ahead" falls in the next month (CROSS_MONTH_CORRECTION).
  await db.exec('reset role; alter table public.sessions disable trigger user');
  await db.query('update public.sessions set service_date=$1 where id=$2', [ahead, sid(31)]);
  await as(admin);
  expect((await json('report_evaluation_due')).filter((r: any) => r.client_id === C6)).toEqual([]);
  // Once the date is corrected to one that has passed, the package counts as finished.
  await db.exec('reset role');
  await db.query('update public.sessions set service_date=$1 where id=$2', [ago(today, 1), sid(31)]);
  await db.exec('alter table public.sessions enable trigger user');
  await as(admin);
  const due = (await json('report_evaluation_due')).filter((r: any) => r.client_id === C6);
  expect(due).toHaveLength(1);
  expect(due[0]).toMatchObject({ reason: 'akhir_paket', package_id: P6, last_session_date: ago(today, 1) });
});
