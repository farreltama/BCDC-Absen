import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';

// Permanent delete of unused master data (0014) on a real Postgres engine with simulated Auth/JWT claims.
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
