import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { computeMonthlyRecap } from '../src/utils/recap';
import type { SessionWithDetails } from '../src/types/domain';

const db = new PGlite();
const admin = '10000000-0000-4000-8000-000000000001';
const a = '10000000-0000-4000-8000-000000000002';
const b = '10000000-0000-4000-8000-000000000003';
const client = '20000000-0000-4000-8000-000000000001';
const service = '30000000-0000-4000-8000-000000000001';
const id = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const asUser = async (uid: string) => {
  await db.exec('reset role; set role authenticated;');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
};
const submit = (n: number, therapist: string, minutes: number) => db.query(`
  insert into sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes)
  values ($1,$2,$3,$4,'2026-11-20',$5) returning *`, [id(n), therapist, client, service, minutes]);
const rows = async () => (await db.query<{row: SessionWithDetails}>(`select row_to_json(detail) as row from (select s.*, p.display_name therapist_name,
  c.name client_name, st.name service_type_name from sessions s
  left join profiles p on p.id=s.therapist_id left join clients c on c.id=s.client_id
  left join service_types st on st.id=s.service_type_id order by s.id) detail`)).rows.map(r => r.row);
const verify = async (row: SessionWithDetails) => db.query(
  'select * from admin_verify_session($1,$2)', [row.id, row.updated_at]);

beforeAll(async () => {
  // Real Postgres engine, simulated Auth schema/JWT claims; not a hosted Auth test.
  await db.exec(`create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to authenticated, anon;
    insert into auth.users values ('${admin}','admin-test@example.com'),
      ('${a}','terapis-a-test@example.com'),('${b}','terapis-b-test@example.com');`);
  for (const name of readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')).sort()) {
    // gen_random_uuid is built into Postgres; pgcrypto is not needed by these tests.
    await db.exec(readFileSync(`supabase/migrations/${name}`, 'utf8')
      .replace('create extension if not exists pgcrypto;', ''));
  }
}, 30000);
afterAll(async () => { await db.close(); });

it('passes the branch SQL permission and audit suite under authenticated/anon roles', async () => {
  await db.exec(readFileSync('supabase/tests/permissions.sql', 'utf8'));
});

it('stores same-day sessions, corrects/verifies with version checks and reconciles monthly details', async () => {
  await db.exec(`insert into profiles(id,display_name,role,username) values
    ('${admin}','Admin','admin','admin_test'),('${a}','A','terapis','therapist_a'),('${b}','B','terapis','therapist_b');
    insert into clients(id,name) values('${client}','Klien');
    insert into service_types(id,name,code) values('${service}','Layanan','LAY');
    insert into therapist_clients(therapist_id,client_id) values('${a}','${client}'),('${b}','${client}');`);
  await asUser(a);
  await submit(1, a, 30); await submit(2, a, 30);
  await expect(submit(1, a, 30)).rejects.toThrow(/duplicate key/);
  await asUser(b); await submit(3, b, 45);
  expect(await rows()).toHaveLength(1);
  await asUser(admin);
  expect(await rows()).toHaveLength(3);
  for (const row of await rows()) await verify(row);
  await asUser(a); await submit(4, a, 20);
  await asUser(admin);
  let detail = await rows();
  let recap = computeMonthlyRecap(detail, 2026, 11);
  expect(recap).toMatchObject({verified_session_count: 3, verified_total_minutes: 105, pending_session_count: 1});
  expect(recap.therapist_rows.map(r => r.unique_client_count)).toEqual([1, 1]);
  const pending = detail.find(s => s.status === 'pending')!;
  await db.query('select * from admin_correct_session($1,$2,$3,$4,$5,$6,$7)',
    [pending.id, pending.updated_at, a, client, service, '2026-11-20', 25]);
  await expect(verify(pending)).rejects.toThrow(/SESSION_CONFLICT/);
  detail = await rows();
  expect(computeMonthlyRecap(detail, 2026, 11).verified_total_minutes).toBe(105);
  await verify(detail.find(s => s.id === pending.id)!);
  detail = await rows();
  recap = computeMonthlyRecap(detail, 2026, 11);
  expect(recap).toMatchObject({verified_session_count: 4, verified_total_minutes: 130, pending_session_count: 0});
  for (const row of recap.therapist_rows) {
    const constituent = detail.filter(s => s.therapist_id === row.therapist_id && s.status === 'verified');
    expect(row.session_count).toBe(constituent.length);
    expect(row.total_minutes).toBe(constituent.reduce((n, s) => n + s.duration_minutes, 0));
    expect(row.unique_client_count).toBe(new Set(constituent.map(s => s.client_id)).size);
  }
  expect(computeMonthlyRecap(detail, 2026, 12).verified_session_count).toBe(0);
  await expect(verify(detail[0])).rejects.toThrow(/SESSION_ALREADY_VERIFIED/);
  // History survives unassignment and inactive master data.
  await db.query('delete from therapist_clients where therapist_id=$1', [a]);
  await db.query('update clients set is_active=false where id=$1', [client]);
  await db.query('update service_types set is_active=false where id=$1', [service]);
  await asUser(a);
  expect(await rows()).toHaveLength(3);
  expect((await rows())[0].client_name).toBe('Klien');
  await expect(submit(5, a, 30)).rejects.toThrow(/row-level security/);
  await db.exec('reset role');
});

