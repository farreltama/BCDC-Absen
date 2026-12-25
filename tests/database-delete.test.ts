import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Permanent delete (0014 without history, 0015 with history) on a real Postgres engine with simulated Auth/JWT claims.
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

const [adminB, taFree] = [5, 6].map(n => id(1, n));
const [C3] = [3].map(n => id(2, n));
const count = async (table: string, where: string) =>
  (await db.query<{ n: number }>(`select count(*)::int n from ${table} where ${where}`)).rows[0].n;
const asOwner = async <T,>(work: () => Promise<T>) => { await db.exec('reset role'); const r = await work(); await db.exec('set role authenticated'); return r; };

beforeAll(async () => {
  await db.exec(bootstrap);
  for (const name of migrations) await db.exec(load(name));
  await db.exec(`insert into auth.users values ('${admin}'),('${ta}'),('${tb}'),('${fin}'),('${adminB}'),('${taFree}');
    insert into public.profiles(id,display_name,role,username) values
      ('${admin}','Admin Uji','admin','admin.uji'),('${ta}','Terapis A','terapis','terapis.a'),
      ('${tb}','Terapis B','terapis','terapis.b'),('${fin}','Finance Uji','finance','finance.uji'),
      ('${adminB}','Admin Kedua','admin','admin.dua'),('${taFree}','Terapis Baru','terapis','terapis.baru');
    insert into public.clients(id,name,parent_phone) values ('${C1}','Klien Satu','0811'),('${C2}','Klien Dua','0812'),('${C3}','Klien Tiga','0813');
    insert into public.therapist_clients(therapist_id,client_id) values
      ('${ta}','${C1}'),('${ta}','${C2}'),('${taFree}','${C2}'),('${taFree}','${C1}');`);
  await as(admin);
  await call('admin_save_service_type', TW, 'TW', 'Terapi Wicara', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await call('admin_save_service_type', OT, 'OT', 'Okupasi', 'terapi', 'per_sesi', 225000, null, 0, 60, true, true, true);
  await call('admin_create_package', PTW_DEC, C1, TW, 8, 60, '2026-12-01');
  await record(1, PTW_DEC, ta, C1, TW, '2026-12-02', 60);
});
afterAll(() => db.close());

it('refuses everyone but an active admin', async () => {
  for (const who of [ta, fin, null]) {
    await as(who);
    await fails(call('admin_delete_client', C3), 'FORBIDDEN');
    await fails(call('admin_delete_service_type', OT), 'FORBIDDEN');
    await fails(call('admin_delete_account', taFree), 'FORBIDDEN');
  }
  await db.exec('reset role; set role anon');
  await fails(call('admin_delete_client', C3), 'permission denied');
  expect(await asOwner(() => count('public.clients', `id='${C3}'`))).toBe(1);
});

it('keeps used data, including its assignments and rate, when a delete is refused', async () => {
  await as(admin);
  await fails(call('admin_delete_client', C1), 'HAS_HISTORY');
  await fails(call('admin_delete_service_type', TW), 'HAS_HISTORY');
  await fails(call('admin_delete_account', ta), 'HAS_HISTORY');
  await asOwner(async () => {
    expect(await count('public.therapist_clients', `client_id='${C1}'`)).toBe(2);
    expect(await count('public.service_rates', `service_type_id='${TW}'`)).toBe(1);
    expect(await count('public.therapist_clients', `therapist_id='${ta}'`)).toBe(2);
    expect(await count('auth.users', `id='${ta}'`)).toBe(1);
  });
});

it('deletes unused clients, services and accounts together with their assignments, rate and login', async () => {
  await as(admin);
  await call('admin_delete_client', C2);
  await call('admin_delete_service_type', OT);
  await call('admin_delete_account', taFree);
  await call('admin_delete_account', fin);
  await asOwner(async () => {
    expect(await count('public.clients', `id='${C2}'`)).toBe(0);
    expect(await count('public.therapist_clients', `client_id='${C2}' or therapist_id='${taFree}'`)).toBe(0);
    expect(await count('public.service_types', `id='${OT}'`)).toBe(0);
    expect(await count('public.service_rates', `service_type_id='${OT}'`)).toBe(0);
    expect(await count('public.profiles', `id in ('${taFree}','${fin}')`)).toBe(0);
    expect(await count('auth.users', `id in ('${taFree}','${fin}')`)).toBe(0);
  });
  await fails(call('admin_delete_client', C2), 'RECORD_NOT_FOUND');
});

it('protects the own account and an admin who already did something', async () => {
  await as(adminB);
  await fails(call('admin_delete_account', adminB), 'SELF_DELETE');
  await fails(call('admin_delete_account', admin), 'HAS_HISTORY');
  await as(admin);
  await call('admin_delete_account', adminB);
  expect(await asOwner(() => count('auth.users', `id='${adminB}'`))).toBe(0);
});

// ------------------------------------------------------------- 0015: delete together with the history
const [C4, C5] = [4, 5].map(n => id(2, n));
const [tc, td, finB, adminC] = [7, 8, 9, 10].map(n => id(1, n));
const KP = id(3, 9);
const [P4TW, P4KP, P5TW] = [21, 22, 23].map(n => id(5, n));
const pay = (n: number, client: string, date: string, parts: [string, number][]) =>
  call('record_package_payment', id(6, n), client, date, parts.reduce((t, p) => t + p[1], 0), 'transfer', null,
    JSON.stringify(parts.map(([package_id, amount]) => ({ package_id, amount }))));
const everything = async () => asOwner(async () => {
  const out: Record<string, number> = {};
  for (const t of ['packages', 'sessions', 'session_billing', 'session_revisions', 'package_schedules', 'package_payments',
    'package_payment_allocations', 'package_billing', 'adjustments', 'notifications', 'clients', 'service_types', 'profiles', 'therapist_clients'])
    out[t] = await count(`public.${t}`, 'true');
  return out;
});

it('sets up two clients with packages, sessions, shared payments and a closed month', async () => {
  await db.exec(`reset role; insert into auth.users values ('${tc}'),('${td}'),('${finB}'),('${adminC}');
    insert into public.profiles(id,display_name,role,username) values ('${tc}','Terapis C','terapis','terapis.c'),
      ('${td}','Terapis D','terapis','terapis.d'),('${finB}','Finance B','finance','finance.b'),('${adminC}','Admin C','admin','admin.c');
    insert into public.clients(id,name,parent_phone) values ('${C4}','Klien Empat','0814'),('${C5}','Klien Lima','0815');
    insert into public.therapist_clients(therapist_id,client_id) values ('${tc}','${C4}'),('${td}','${C4}'),('${tc}','${C5}');`);
  await as(adminC);
  await call('admin_save_service_type', KP, 'KP', 'Konseling', 'konseling', 'per_jam', 300000, 5000, 0, 60, true, true, true);
  await call('admin_create_package', P4TW, C4, TW, 8, 60, '2026-11-01');
  await call('admin_create_package', P4KP, C4, KP, 4, 60, '2026-11-01');
  await call('admin_create_package', P5TW, C5, TW, 8, 60, '2026-11-01');
  await db.query('select public.admin_bulk_schedule($1,$2,60,$3::date[])', [P4TW, tc, ['2026-11-03', '2026-11-10']]);
  await record(41, P4TW, tc, C4, TW, '2026-11-03', 60);
  await record(42, P4TW, tc, C4, TW, '2026-11-10', 0, 'izin');
  await call('admin_record_session', id(4, 43), P4TW, td, C4, TW, '2026-11-12', 60, 'ganti', null, false, id(4, 42), null);
  await record(44, P4KP, td, C4, KP, '2026-11-17', 60);
  await record(45, P5TW, tc, C5, TW, '2026-11-04', 60);
  await as(finB);
  await pay(1, C4, '2026-11-05', [[P4TW, 500000], [P4KP, 300000]]);
  await pay(2, C4, '2026-11-06', [[P4KP, 100000]]);
  await pay(3, C5, '2026-11-06', [[P5TW, 700000]]);
  await as(adminC);
  await call('admin_close_month', '2026-11-01', null);
  await call('admin_create_adjustment', id(8, 1), '2026-11-01', 'package', P4TW, -1000, 'Koreksi uji', null);
});

it('lets only an active admin preview or delete history, and never the own account', async () => {
  for (const who of [tc, finB, null]) {
    await as(who);
    await fails(json('admin_delete_preview', 'client', C4), 'FORBIDDEN');
    await fails(call('admin_delete_with_history', 'client', C4), 'FORBIDDEN');
  }
  await as(admin);
  await fails(call('admin_delete_with_history', 'account', admin), 'SELF_DELETE');
  await fails(call('admin_delete_with_history', 'client', id(2, 99)), 'RECORD_NOT_FOUND');
  await fails(call('admin_delete_with_history', 'apa', C4), 'RECORD_NOT_FOUND');
  await fails(json('phase3_delete_scope', 'client', C4), 'permission denied');
  await db.exec('reset role; set role anon');
  await fails(json('admin_delete_preview', 'client', C4), 'permission denied');
});

it('previews what will disappear, including closed months', async () => {
  await as(admin);
  expect(await json('admin_delete_preview', 'client', C4))
    .toEqual({ packages: 2, sessions: 4, schedules: 2, payments: 2, closed_months: ['2026-11-01'] });
  expect(await json('admin_delete_preview', 'account', tc))
    .toEqual({ packages: 0, sessions: 3, schedules: 2, payments: 0, closed_months: ['2026-11-01'] });
  expect(await json('admin_delete_preview', 'service', KP)).toMatchObject({ packages: 1, sessions: 1, payments: 1 });
});

it('service: removes its packages and sessions, and keeps the rest of a shared payment', async () => {
  await as(admin);
  await call('admin_delete_with_history', 'service', KP);
  await asOwner(async () => {
    expect(await count('public.packages', `id='${P4KP}'`)).toBe(0);
    expect(await count('public.sessions', `service_type_id='${KP}'`)).toBe(0);
    expect(await count('public.package_payments', `id='${id(6, 2)}'`)).toBe(0);
    expect(await count('public.package_payments', `id='${id(6, 1)}' and amount=500000`)).toBe(1);
    expect(await count('public.packages', `id='${P4TW}'`)).toBe(1);
  });
  const nov = await json('report_finance_month', '2026-11-01');
  expect(nov.summary.cash_in).toBe(1200000);
  expect(nov.reconciliation.difference).toBe(0);
});

it('therapist: removes the login and own sessions, keeps the clients, packages and other therapists\' sessions', async () => {
  await as(admin);
  await call('admin_delete_with_history', 'account', tc);
  await asOwner(async () => {
    expect(await count('auth.users', `id='${tc}'`)).toBe(0);
    expect(await count('public.profiles', `id='${tc}'`)).toBe(0);
    expect(await count('public.sessions', `id in ('${id(4, 41)}','${id(4, 42)}','${id(4, 45)}')`)).toBe(0);
    expect(await count('public.sessions', `id='${id(4, 43)}' and replaces_session_id is null and attendance_code='ganti'`)).toBe(1);
    expect(await count('public.packages', `id in ('${P4TW}','${P5TW}')`)).toBe(2);
    expect(await count('public.package_payments', `client_id in ('${C4}','${C5}')`)).toBe(2);
  });
});

it('admin and finance: the login goes, clinic records stay under the admin who deleted it', async () => {
  const before = await everything();
  await as(admin);
  await call('admin_delete_with_history', 'account', finB);
  await call('admin_delete_with_history', 'account', adminC);
  expect(await everything()).toEqual({ ...before, profiles: before.profiles - 2 });
  await asOwner(async () => {
    expect(await count('public.package_payments', `recorded_by='${admin}'`)).toBe(2);
    expect(await count('public.month_closings', `closed_by='${admin}'`)).toBe(1);
    expect(await count('auth.users', `id in ('${finB}','${adminC}')`)).toBe(0);
  });
});

it('client: removes everything of that client and nothing of another, with balanced reports', async () => {
  await as(admin);
  await call('admin_delete_with_history', 'client', C4);
  await asOwner(async () => {
    for (const t of ['packages', 'sessions', 'package_payments', 'therapist_clients'])
      expect(await count(`public.${t}`, `client_id='${C4}'`), t).toBe(0);
    expect(await count('public.adjustments', 'true')).toBe(0);
    expect(await count('public.session_billing b', 'not exists(select 1 from public.sessions s where s.id=b.session_id)')).toBe(0);
    expect(await count('public.package_payments', `client_id='${C5}' and amount=700000`)).toBe(1);
  });
  for (const m of ['2026-11-01', '2026-12-01']) expect((await json('report_finance_month', m)).reconciliation.difference).toBe(0);
});

it('leaves the normal guards on after a delete', async () => {
  await as(admin);
  await fails(record(60, P5TW, tb, C5, TW, '2026-11-20', 60), 'MONTH_CLOSED');
  await asOwner(async () => {
    await fails(db.query(`delete from public.package_payments where client_id='${C5}'`), 'MONTH_CLOSED');
    await fails(db.query(`delete from public.sessions where id='${id(4, 1)}'`), 'SESSION_DELETE_FORBIDDEN');
    // One combined statement: the bypass ends with the function, not with the transaction.
    await db.exec('begin');
    await db.query('select public.admin_delete_with_history($1,$2)', ['client', C5]);
    await fails(db.query(`delete from public.sessions where id='${id(4, 1)}'`), 'SESSION_DELETE_FORBIDDEN');
    await db.exec('rollback');
  });
});
