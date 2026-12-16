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
      ('${a}','terapis-a-test@example.com'),('${b}','terapis-b-test@example.com'),
      ('10000000-0000-4000-8000-000000000004','finance-test@example.com');`);
  // Phase 2 scenarios run on 0001-0003; 0004 is covered by tests/database-phase3.test.ts.
  for (const name of readdirSync('supabase/migrations').filter(name => name.endsWith('.sql') && name < '0004').sort()) {
    // gen_random_uuid is built into Postgres; pgcrypto is not needed by these tests.
    await db.exec(readFileSync(`supabase/migrations/${name}`, 'utf8')
      .replace('create extension if not exists pgcrypto;', ''));
  }
}, 30000);
afterAll(async () => { await db.close(); });

it('upgrades populated 0001/0002 without changing legacy columns and rolls back duplicate-name failures', async () => {
  const upgrade = new PGlite();
  try {
    await upgrade.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to authenticated, anon;`);
    for (const file of ['0001_initial_schema.sql', '0002_access_hardening.sql']) {
      await upgrade.exec(readFileSync(`supabase/migrations/${file}`, 'utf8')
        .replace('create extension if not exists pgcrypto;', ''));
    }
    await upgrade.exec(`insert into auth.users values('${admin}'),('${a}');
      insert into public.profiles(id,display_name,role) values
        ('${admin}','Legacy Admin','admin'),('${a}','Legacy Therapist','terapis');
      insert into public.clients(id,name) values('${client}','Legacy Client');
      insert into public.service_types(id,name) values('${service}','Legacy Service');
      insert into public.therapist_clients values('${a}','${client}',now());
      select set_config('request.jwt.claim.sub','${a}',false);
      insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes)
      values('${id(900)}','${a}','${client}','${service}','2026-11-20',30),
        ('${id(901)}','${a}','${client}','${service}','2026-11-20',45);
      select set_config('request.jwt.claim.sub','${admin}',false);
      select public.admin_verify_session(id,updated_at) from public.sessions where id='${id(900)}';`);
    const tables = ['profiles', 'clients', 'service_types', 'therapist_clients', 'sessions'];
    const before = new Map<string, Record<string, unknown>[]>();
    for (const table of tables) {
      before.set(table, (await upgrade.query<{ row: Record<string, unknown> }>(
        `select to_jsonb(t) as row from public.${table} t order by to_jsonb(t)::text`)).rows.map(r => r.row));
    }
    const migration = readFileSync('supabase/migrations/0003_phase2.sql', 'utf8');
    await upgrade.exec(`insert into public.clients(id,name) values('${id(902)}',' LEGACY CLIENT '); begin;`);
    await expect(upgrade.exec(migration)).rejects.toMatchObject({ code: '23505' });
    await upgrade.exec('rollback');
    expect((await upgrade.query(`select column_name from information_schema.columns
      where table_schema='public' and table_name='profiles' and column_name='username'`)).rows).toHaveLength(0);
    await upgrade.exec(`delete from public.clients where id='${id(902)}'; begin;`);
    await upgrade.exec(migration);
    await upgrade.exec('commit');
    const added = ['username', 'job_title', 'discipline', 'code', 'price_per_session', 'attendance_code', 'unit_price', 'admin_note'];
    for (const table of tables) {
      const after = (await upgrade.query<{ row: Record<string, unknown> }>(
        `select to_jsonb(t) as row from public.${table} t`)).rows.map(({ row }) => {
          for (const column of added) delete row[column];
          return row;
        });
      expect(after).toEqual(expect.arrayContaining(before.get(table)!));
      expect(after).toHaveLength(before.get(table)!.length);
    }
    expect((await upgrade.query(`select attendance_code,unit_price from public.sessions`)).rows)
      .toEqual([{ attendance_code: 'hadir', unit_price: 0 }, { attendance_code: 'hadir', unit_price: 0 }]);
    expect((await upgrade.query(`select tgname from pg_trigger where tgrelid in
      ('public.profiles'::regclass,'public.service_types'::regclass,'public.sessions'::regclass)
      and not tgisinternal and tgenabled <> 'O'`)).rows).toHaveLength(0);
  } finally {
    await upgrade.close();
  }
}, 30000);

it('passes the branch SQL permission and audit suite under authenticated/anon roles', async () => {
  await db.exec(readFileSync('supabase/tests/permissions.sql', 'utf8'));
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

it('enforces phase 2 pricing snapshots, five-code revenue, payments voiding, notifications and admin guards', async () => {
  const finance = '10000000-0000-4000-8000-000000000004';
  const client2 = '20000000-0000-4000-8000-000000000002';
  const svcTw = '30000000-0000-4000-8000-000000000002';
  const svcSi = '30000000-0000-4000-8000-000000000003';

  await db.exec(`reset role;
    update public.clients set is_active = true where id = '${client}';
    insert into public.profiles(id, display_name, role, username)
    values ('${finance}', 'Finance', 'finance', 'finance_test')
    on conflict (id) do update set is_active = true;
    insert into public.clients(id, name) values ('${client2}', 'Klien Fase 2')
    on conflict (id) do update set is_active = true;
    insert into public.service_types(id, name, code, price_per_session) values
      ('${svcTw}', 'Terapi Wicara Uji', 'TW_UJI', 120000),
      ('${svcSi}', 'Sensori Uji', 'SI_UJI', 170000)
    on conflict (id) do update set price_per_session = excluded.price_per_session, is_active = true;
    insert into public.therapist_clients(therapist_id, client_id) values ('${a}', '${client2}')
    on conflict do nothing;`);

  // Snapshot price across Nov -> Dec price change & service swap
  await asUser(a);
  const novRes = await db.query<{ id: string; updated_at: string; unit_price: number }>(`
    insert into sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
    values ('${id(101)}', '${a}', '${client2}', '${svcTw}', '2026-11-30', 30) returning id, updated_at, unit_price`);
  expect(novRes.rows[0].unit_price).toBe(120000);

  await asUser(admin);
  await db.query('select * from admin_verify_session($1, $2)', [novRes.rows[0].id, novRes.rows[0].updated_at]);
  await db.query('update service_types set price_per_session = 150000 where id = $1', [svcTw]);

  await asUser(a);
  const decRes = await db.query<{ id: string; updated_at: string; unit_price: number }>(`
    insert into sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
    values ('${id(102)}', '${a}', '${client2}', '${svcTw}', '2026-12-01', 30) returning id, updated_at, unit_price`);
  expect(decRes.rows[0].unit_price).toBe(150000);

  // admin_correct_session rejects non-therapist target
  await asUser(admin);
  await expect(
    db.query('select * from admin_correct_session($1, $2, $3, $4, $5, $6, $7)', [
      decRes.rows[0].id, decRes.rows[0].updated_at, finance, client2, svcSi, '2026-12-01', 30,
    ])
  ).rejects.toThrow(/INVALID_THERAPIST/);

  // Swapping service refreshes snapshot before verification
  const swapped = await db.query<{ id: string; updated_at: string; unit_price: number }>(
    'select id, updated_at, unit_price from admin_correct_session($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [decRes.rows[0].id, decRes.rows[0].updated_at, a, client2, svcSi, '2026-12-01', 35, 'ganti', 'Ubah ke SI']
  );
  expect(swapped.rows[0].unit_price).toBe(170000);
  await db.query('select * from admin_verify_session($1, $2)', [swapped.rows[0].id, swapped.rows[0].updated_at]);

  // Five-code revenue = 480,000; delivered = 3 sessions, 90 minutes (acceptance #5)
  await db.query('update service_types set price_per_session = 120000 where id = $1', [svcTw]);
  const codes = [
    ['hadir', 30],
    ['ganti', 30],
    ['hutang', 30],
    ['izin', 0],
    ['hangus', 0],
  ] as const;
  for (let i = 0; i < codes.length; i++) {
    const [code, mins] = codes[i];
    await db.query(
      'select * from admin_record_session($1, $2, $3, $4, $5, $6, $7, $8)',
      [id(201 + i), a, client2, svcTw, '2026-12-05', mins, code, `Catat ${code}`]
    );
  }
  await asUser(a);
  await db.query(`
    insert into sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
    values ('${id(206)}', '${a}', '${client2}', '${svcTw}', '2026-12-05', 30)`);

  // Finance reads only verified sessions for client2 -> revenue 480,000 (excluding pending 206 & decRes 102)
  await asUser(finance);
  const rev = await db.query<{
    nilai_jasa: string;
    sesi_terlaksana: string;
    menit_terlaksana: string;
  }>(`
    select
      coalesce(sum(case when attendance_code <> 'izin' then unit_price else 0 end), 0)::text as nilai_jasa,
      count(*) filter (where attendance_code in ('hadir','ganti','hutang'))::text as sesi_terlaksana,
      coalesce(sum(duration_minutes) filter (where attendance_code in ('hadir','ganti','hutang')), 0)::text as menit_terlaksana
    from sessions
    where client_id = $1 and service_date >= '2026-12-01' and service_date < '2027-01-01'
      and id <> $2`, [client2, decRes.rows[0].id]);
  expect(rev.rows[0]).toEqual({ nilai_jasa: '480000', sesi_terlaksana: '3', menit_terlaksana: '90' });

  // Payments & voiding (acceptance #6)
  const p1 = '50000000-0000-4000-8000-000000000001';
  const p2 = '50000000-0000-4000-8000-000000000002';
  await db.query('select * from record_payment($1, $2, $3, $4, $5, $6, $7)', [
    p1, client2, '2026-12-01', '2026-12-28', 300000, 'transfer', 'Transfer Des',
  ]);
  await db.query('select * from record_payment($1, $2, $3, $4, $5, $6, $7)', [
    p2, client2, '2026-12-01', '2027-01-02', 100000, 'tunai', 'Tunai Jan',
  ]);
  await db.query('select * from void_payment($1, $2)', [p2, 'salah pilih klien']);
  await expect(db.query('select * from void_payment($1, $2)', [p2, 'ulang'])).rejects.toThrow(/PAYMENT_ALREADY_VOIDED/);

  const cashRes = await db.query<{ uang_masuk: string }>(
    `select coalesce(sum(amount) filter (where voided_at is null), 0)::text as uang_masuk
     from payments where client_id = $1 and billing_month = '2026-12-01'`,
    [client2]
  );
  expect(cashRes.rows[0].uang_masuk).toBe('300000');
  expect(Number(rev.rows[0].nilai_jasa) - Number(cashRes.rows[0].uang_masuk)).toBe(180000);

  // Admin self-protection & last-admin guard
  await asUser(admin);
  await expect(db.query('update profiles set is_active = false where id = $1', [admin])).rejects.toThrow(/ADMIN_SELF_PROTECTED/);
  await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  await expect(db.query("update profiles set role = 'finance' where id = $1", [admin])).rejects.toThrow(/LAST_ADMIN/);
});

it('loads demo_desember_2026.sql idempotently and matches Product demo figures', async () => {
  const seedSql = readFileSync('supabase/seed/demo_desember_2026.sql', 'utf8');

  // Fails with clear error if demo profiles do not exist yet
  await db.exec('reset role');
  await expect(db.exec(seedSql)).rejects.toThrow(/DEMO_PREREQ_MISSING/);
  await db.exec('rollback');

  // Create 5 demo Auth accounts + profiles as Edge Function would
  const demoUsers = [
    ['d0000000-0000-4000-8000-000000000001', 'demo-admin@bcdc.local', 'demo.admin', 'admin', 'Demo Admin'],
    ['d0000000-0000-4000-8000-000000000002', 'demo-finance@bcdc.local', 'demo.finance', 'finance', 'Demo Finance'],
    ['d0000000-0000-4000-8000-000000000003', 'demo-wicara@bcdc.local', 'demo.wicara', 'terapis', 'Demo Pita Jingga'],
    ['d0000000-0000-4000-8000-000000000004', 'demo-evaluasi@bcdc.local', 'demo.evaluasi', 'terapis', 'Demo Pita Hijau'],
    ['d0000000-0000-4000-8000-000000000005', 'demo-sensori@bcdc.local', 'demo.sensori', 'terapis', 'Demo Pita Ungu'],
  ] as const;

  for (const [uid, email, username, role, name] of demoUsers) {
    await db.query('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [uid, email]);
    await db.query(
      'insert into public.profiles(id, display_name, role, username) values ($1, $2, $3, $4) on conflict do nothing',
      [uid, name, role, username]
    );
  }

  // A service created earlier under another ID must be reported before reset.
  await db.query('insert into public.service_types(id,name,code) values($1,$2,$3)',
    [id(999), 'Existing conflicting demo service', 'TW']);
  await expect(db.exec(seedSql)).rejects.toThrow(/DEMO_MASTER_CONFLICT/);
  await db.exec('rollback');
  await db.query('delete from public.service_types where id=$1', [id(999)]);

  // Run seed twice to prove idempotency
  await db.exec(seedSql);
  await db.exec(seedSql);

  const summary = await db.query<{
    total_sessions: string;
    verified_sessions: string;
    pending_sessions: string;
    nilai_jasa: string;
  }>(`
    select
      count(*)::text as total_sessions,
      count(*) filter (where status = 'verified')::text as verified_sessions,
      count(*) filter (where status = 'pending')::text as pending_sessions,
      coalesce(sum(case when status = 'verified' and attendance_code <> 'izin' then unit_price else 0 end), 0)::text as nilai_jasa
    from public.sessions
    where client_id in (
      'd2026000-0000-4000-8000-000000000101',
      'd2026000-0000-4000-8000-000000000102',
      'd2026000-0000-4000-8000-000000000103'
    )`);
  expect(summary.rows[0]).toEqual({
    total_sessions: '15',
    verified_sessions: '13',
    pending_sessions: '2',
    nilai_jasa: '1800000',
  });

  const cash = await db.query<{ uang_masuk: string }>(`
    select coalesce(sum(amount) filter (where voided_at is null), 0)::text as uang_masuk
    from public.payments where billing_month = '2026-12-01'
      and client_id in (
        'd2026000-0000-4000-8000-000000000101',
        'd2026000-0000-4000-8000-000000000102',
        'd2026000-0000-4000-8000-000000000103'
      )`);
  expect(cash.rows[0].uang_masuk).toBe('1500000');
  const voided = await db.query<{ count: number }>(`
    select count(*)::integer as count from public.payments
    where id='d2026000-0000-4000-8000-000000000704'
      and voided_at is not null and voided_by is not null and length(void_reason)>0`);
  expect(voided.rows[0].count).toBe(1);

  const notifCounts = await db.query<{ username: string; unread: string }>(`
    select p.username, count(n.id) filter (where n.read_at is null)::text as unread
    from public.profiles p
    left join public.notifications n on n.recipient_id = p.id
    where p.username in ('demo.wicara', 'demo.evaluasi')
    group by p.username
    order by p.username`);
  expect(notifCounts.rows).toEqual([
    { username: 'demo.evaluasi', unread: '2' },
    { username: 'demo.wicara', unread: '0' },
  ]);

  // Simulate demo presentation steps: A 3rd session 45 -> 50 -> verified; cash +100k -> void
  const wicaraId = 'd0000000-0000-4000-8000-000000000003';
  const adminDemoId = 'd0000000-0000-4000-8000-000000000001';
  const financeDemoId = 'd0000000-0000-4000-8000-000000000002';
  const clientA = 'd2026000-0000-4000-8000-000000000101';
  const svcTw = 'd2026000-0000-4000-8000-000000000201';
  const sDemo3 = 'd2026000-0000-4000-8000-000000000499';

  await asUser(wicaraId);
  const s3 = await db.query<{ id: string; updated_at: string }>(`
    insert into public.sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
    values ($1, $2, $3, $4, '2026-12-01', 45) returning id, updated_at`,
    [sDemo3, wicaraId, clientA, svcTw]);

  await asUser(adminDemoId);
  const corr = await db.query<{ id: string; updated_at: string }>(
    'select id, updated_at from public.admin_correct_session($1, $2, $3, $4, $5, $6, $7)',
    [s3.rows[0].id, s3.rows[0].updated_at, wicaraId, clientA, svcTw, '2026-12-01', 50]
  );
  await db.query('select * from public.admin_verify_session($1, $2)', [corr.rows[0].id, corr.rows[0].updated_at]);

  await asUser(financeDemoId);
  const aStats = await db.query<{ delivered: string; mins: string; jasa: string }>(`
    select
      count(*) filter (where attendance_code in ('hadir','ganti','hutang'))::text as delivered,
      coalesce(sum(duration_minutes) filter (where attendance_code in ('hadir','ganti','hutang')), 0)::text as mins,
      coalesce(sum(case when attendance_code <> 'izin' then unit_price else 0 end), 0)::text as jasa
    from public.sessions where client_id = $1 and status = 'verified'`, [clientA]);
  expect(aStats.rows[0]).toEqual({ delivered: '5', mins: '185', jasa: '720000' });

  const pExtra = 'd2026000-0000-4000-8000-000000000799';
  await db.query('select * from public.record_payment($1, $2, $3, $4, $5, $6)', [
    pExtra, clientA, '2026-12-01', '2026-12-30', 100000, 'tunai',
  ]);
  await db.query('select * from public.void_payment($1, $2)', [pExtra, 'transaksi contoh tercatat ganda']);

  const totalAfter = await db.query<{ jasa: string; kas: string }>(`
    select
      (select coalesce(sum(case when attendance_code <> 'izin' then unit_price else 0 end), 0)
       from public.sessions where status = 'verified' and client_id in (
         'd2026000-0000-4000-8000-000000000101',
         'd2026000-0000-4000-8000-000000000102',
         'd2026000-0000-4000-8000-000000000103'
       ))::text as jasa,
      (select coalesce(sum(amount) filter (where voided_at is null), 0)
       from public.payments where billing_month = '2026-12-01' and client_id in (
         'd2026000-0000-4000-8000-000000000101',
         'd2026000-0000-4000-8000-000000000102',
         'd2026000-0000-4000-8000-000000000103'
       ))::text as kas`);
  expect(totalAfter.rows[0]).toEqual({ jasa: '1920000', kas: '1500000' });
  await db.exec('reset role');
});

