-- Run in a test project after creating these four fictitious Auth users:
-- admin-test@example.com, terapis-a-test@example.com, terapis-b-test@example.com,
-- finance-test@example.com. All fixtures and helper functions roll back.
-- This test rolls back all master data and sessions it creates.
begin;

select set_config('bcdc.admin_id', id::text, true) from auth.users where email = 'admin-test@example.com';
select set_config('bcdc.a_id', id::text, true) from auth.users where email = 'terapis-a-test@example.com';
select set_config('bcdc.b_id', id::text, true) from auth.users where email = 'terapis-b-test@example.com';
select set_config('bcdc.finance_id', id::text, true) from auth.users where email = 'finance-test@example.com';
do $$ begin
  if current_setting('bcdc.admin_id', true) is null or
     current_setting('bcdc.a_id', true) is null or
     current_setting('bcdc.b_id', true) is null or
     current_setting('bcdc.finance_id', true) is null then
    raise exception 'Create all four test users in Supabase Auth first';
  end if;
end $$;

insert into public.profiles(id, display_name, role, username) values
  (current_setting('bcdc.admin_id')::uuid, 'Admin Uji', 'admin', 'sql_admin'),
  (current_setting('bcdc.a_id')::uuid, 'Terapis A Uji', 'terapis', 'sql_a'),
  (current_setting('bcdc.b_id')::uuid, 'Terapis B Uji', 'terapis', 'sql_b'),
  (current_setting('bcdc.finance_id')::uuid, 'Finance Uji', 'finance', 'sql_finance')
on conflict (id) do update set display_name = excluded.display_name,
  role = excluded.role, is_active = true;
insert into public.clients(id, name) values
  ('00000000-0000-4000-8000-000000000101', 'Klien Fiktif Satu')
on conflict (id) do update set name = excluded.name, is_active = true;
insert into public.service_types(id, name, code) values
  ('00000000-0000-4000-8000-000000000201', 'Layanan Fiktif', 'SQL_TEST')
on conflict (id) do update set name = excluded.name, is_active = true;
insert into public.therapist_clients(therapist_id, client_id) values
  (current_setting('bcdc.a_id')::uuid, '00000000-0000-4000-8000-000000000101'),
  (current_setting('bcdc.b_id')::uuid, '00000000-0000-4000-8000-000000000101')
on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('bcdc.a_id'), true);
insert into public.sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes) values
  ('00000000-0000-4000-8000-000000000301', current_setting('bcdc.a_id')::uuid, '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', '2026-11-20', 30),
  ('00000000-0000-4000-8000-000000000302', current_setting('bcdc.a_id')::uuid, '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', '2026-11-20', 30);
do $$ begin
  if (select count(*) from public.sessions where service_date >= '2026-11-01' and service_date < '2026-12-01' and id in ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000303')) <> 2 then
    raise exception 'A must see two legitimate same-day sessions'; end if;
  begin
    insert into public.sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
    values ('00000000-0000-4000-8000-000000000301', current_setting('bcdc.a_id')::uuid,
      '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', '2026-11-20', 30);
    raise exception 'Duplicate UUID was accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
    values ('00000000-0000-4000-8000-000000000303', current_setting('bcdc.b_id')::uuid,
      '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', '2026-11-20', 45);
    raise exception 'A submitted as B';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set role = 'admin' where id = current_setting('bcdc.a_id')::uuid;
    raise exception 'A changed own role';
  exception when insufficient_privilege then null; end;
  begin
    update public.sessions set status = 'verified' where id = '00000000-0000-4000-8000-000000000301';
    raise exception 'A directly verified';
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_verify_session('00000000-0000-4000-8000-000000000301',
      (select updated_at from public.sessions where id = '00000000-0000-4000-8000-000000000301'));
    raise exception 'A verified through RPC';
  exception when others then
    if sqlerrm not like 'FORBIDDEN:%' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claim.sub', current_setting('bcdc.b_id'), true);
insert into public.sessions(id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
values ('00000000-0000-4000-8000-000000000303', current_setting('bcdc.b_id')::uuid,
  '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', '2026-11-20', 45);
do $$ begin
  if (select count(*) from public.sessions where service_date >= '2026-11-01' and service_date < '2026-12-01' and id in ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000303')) <> 1 then
    raise exception 'B should see only B session'; end if;
end $$;

select set_config('request.jwt.claim.sub', current_setting('bcdc.a_id'), true);
do $$ begin
  if exists (select 1 from public.sessions where id = '00000000-0000-4000-8000-000000000303') then
    raise exception 'A can read B session'; end if;
end $$;

select set_config('request.jwt.claim.sub', current_setting('bcdc.admin_id'), true);
do $$ declare r public.sessions; begin
  if (select count(*) from public.sessions where service_date >= '2026-11-01' and service_date < '2026-12-01' and id in ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000303')) <> 3 then
    raise exception 'Admin queue should contain three sessions'; end if;
  select * into r from public.sessions where id = '00000000-0000-4000-8000-000000000301';
  r := public.admin_correct_session(r.id, r.updated_at, r.therapist_id, r.client_id,
    r.service_type_id, r.service_date, 25);
  if r.status <> 'pending' or r.duration_minutes <> 25
     or r.updated_by <> current_setting('bcdc.admin_id')::uuid then
    raise exception 'Correction audit failed'; end if;
  begin
    perform public.admin_verify_session(r.id, r.created_at);
    raise exception 'Stale version was accepted';
  exception when others then
    if sqlerrm not like 'SESSION_CONFLICT:%' then raise; end if;
  end;
  r := public.admin_verify_session(r.id, r.updated_at);
  if r.status <> 'verified' or r.verified_by <> current_setting('bcdc.admin_id')::uuid
     or r.updated_by <> current_setting('bcdc.admin_id')::uuid
     or r.verified_at is null then raise exception 'Verification audit failed'; end if;
end $$;

-- Phase 2 acceptance, using fixtures isolated from the November MVP checks.
reset role;
create temporary table phase2_assertions (description text) on commit drop;
create function pg_temp.assert_true(value boolean, description text) returns void language plpgsql as $$
begin
  if value is distinct from true then raise exception 'ASSERTION_FAILED: %', description; end if;
end $$;
create function pg_temp.expect_error(statement text, pattern text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm like pattern then return; end if;
    raise;
  end;
  raise exception 'EXPECTED_ERROR: %', statement;
end $$;
insert into public.clients(id,name) values('00000000-0000-4000-8000-000000000102','Klien Fase Dua Uji');
insert into public.service_types(id,name,code,price_per_session) values
 ('00000000-0000-4000-8000-000000000202','Wicara Fase Dua Uji','SQL_TW',120000),
 ('00000000-0000-4000-8000-000000000203','Sensori Fase Dua Uji','SQL_SI',170000);
insert into public.therapist_clients(therapist_id,client_id) values
 (current_setting('bcdc.a_id')::uuid,'00000000-0000-4000-8000-000000000102');
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('bcdc.admin_id'),true);
insert into public.client_schedules(client_id,weekday,service_type_id,therapist_id,start_time,valid_from,valid_to)
 values('00000000-0000-4000-8000-000000000102',2,'00000000-0000-4000-8000-000000000202',
 current_setting('bcdc.a_id')::uuid,'09:00','2026-12-08','2026-12-22');
select pg_temp.expect_error(format('update public.profiles set is_active=false where id=%L',current_setting('bcdc.admin_id')),'ADMIN_SELF_PROTECTED:%');
select set_config('request.jwt.claim.sub',current_setting('bcdc.a_id'),true);
do $$ declare code text; begin
  foreach code in array array['izin','hangus','hutang'] loop
    perform pg_temp.expect_error(format(
      'insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes,attendance_code) values(gen_random_uuid(),%L,%L,%L,%L,30,%L)',
      current_setting('bcdc.a_id'),'00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','2026-12-01',code),
      'INVALID_ATTENDANCE_CODE:%');
  end loop;
  perform pg_temp.expect_error(format(
    'insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes) values(gen_random_uuid(),%L,%L,%L,%L,30)',
    current_setting('bcdc.a_id'),'00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202',
    (clock_timestamp() at time zone 'Asia/Jakarta')::date+1),'FUTURE_SERVICE_DATE:%');
end $$;
insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes)
select ('00000000-0000-4000-8000-00000000040'||n)::uuid,current_setting('bcdc.a_id')::uuid,
 '00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','2026-12-01',
 case when n=3 then 45 else 30 end from generate_series(1,3) n;
select pg_temp.assert_true((select count(*)=3 and sum(duration_minutes)=105 from public.sessions
 where id in ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000403')), 'Three same-day sessions / 105 minutes');
select pg_temp.assert_true((select count(*)=1 from public.client_schedules where client_id='00000000-0000-4000-8000-000000000102'),'Assigned schedule visible');
select set_config('request.jwt.claim.sub',current_setting('bcdc.admin_id'),true);
do $$ declare r public.sessions; begin
 select * into r from public.sessions where id='00000000-0000-4000-8000-000000000403';
 r := public.admin_correct_session(r.id,r.updated_at,r.therapist_id,r.client_id,r.service_type_id,r.service_date,50,'ganti','Koreksi 45 ke 50');
 perform pg_temp.assert_true(r.status='pending' and r.unit_price=120000,'Correction stays pending and retains snapshot');
 r := public.admin_verify_session(r.id,r.updated_at);
 perform pg_temp.assert_true(r.duration_minutes=50 and r.attendance_code='ganti','Verified correction');
 perform pg_temp.assert_true((select count(*)=2 from public.session_revisions where session_id=r.id),'Two audit revisions');
end $$;
select set_config('request.jwt.claim.sub',current_setting('bcdc.a_id'),true);
select pg_temp.assert_true((select count(*)=2 from public.notifications where session_id='00000000-0000-4000-8000-000000000403' and read_at is null),'Two unread notifications');
select pg_temp.assert_true((select payload->'before'->>'duration_minutes'='45' and payload->'after'->>'duration_minutes'='50'
 from public.notifications where session_id='00000000-0000-4000-8000-000000000403' and kind='session_corrected'),'Before/after payload');
select pg_temp.assert_true(public.mark_notifications_read(array(select id from public.notifications where session_id='00000000-0000-4000-8000-000000000403' and kind='session_corrected'))=1,'Read first');
select pg_temp.assert_true(public.mark_notifications_read(array(select id from public.notifications where session_id='00000000-0000-4000-8000-000000000403'))=1,'Read remaining');
select pg_temp.assert_true(public.mark_notifications_read(array(select id from public.notifications where session_id='00000000-0000-4000-8000-000000000403'))=0,'Read retry is idempotent');
select set_config('request.jwt.claim.sub',current_setting('bcdc.b_id'),true);
select pg_temp.assert_true(not exists(select 1 from public.notifications where session_id='00000000-0000-4000-8000-000000000403'),'Other therapist notifications hidden');
select pg_temp.assert_true(not exists(select 1 from public.client_schedules where client_id='00000000-0000-4000-8000-000000000102'),'Unassigned schedule hidden');

-- Snapshot survives price edits and verification. A different service refreshes it.
select set_config('request.jwt.claim.sub',current_setting('bcdc.admin_id'),true);
update public.service_types set price_per_session=150000 where id='00000000-0000-4000-8000-000000000202';
do $$ declare r public.sessions; begin
 select * into r from public.sessions where id='00000000-0000-4000-8000-000000000401';
 r := public.admin_verify_session(r.id,r.updated_at);
 perform pg_temp.assert_true(r.unit_price=120000,'Pending snapshot survives price change');
 select * into r from public.sessions where id='00000000-0000-4000-8000-000000000402';
 r := public.admin_correct_session(r.id,r.updated_at,r.therapist_id,r.client_id,'00000000-0000-4000-8000-000000000203',r.service_date,30);
 r := public.admin_verify_session(r.id,r.updated_at);
 perform pg_temp.assert_true(r.unit_price=170000,'Changed service refreshes snapshot');
 perform pg_temp.expect_error(format('select public.admin_correct_session(%L,%L,%L,%L,%L,%L,40)',r.id,r.updated_at,r.therapist_id,r.client_id,r.service_type_id,r.service_date),'SESSION_ALREADY_VERIFIED:%');
end $$;
select set_config('request.jwt.claim.sub',current_setting('bcdc.a_id'),true);
insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes)
 values('00000000-0000-4000-8000-000000000404',current_setting('bcdc.a_id')::uuid,
 '00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','2026-12-01',30);
select pg_temp.assert_true((select unit_price=150000 from public.sessions where id='00000000-0000-4000-8000-000000000404'),'New session snapshots new price');

-- Five codes match Product acceptance #5. Pending and separate fixtures excluded.
select set_config('request.jwt.claim.sub',current_setting('bcdc.admin_id'),true);
update public.service_types set price_per_session=120000 where id='00000000-0000-4000-8000-000000000202';
do $$ declare code text; n integer := 0; r public.sessions; begin
 foreach code in array array['hadir','ganti','hutang','izin','hangus'] loop
  n := n+1;
  r := public.admin_record_session(('00000000-0000-4000-8000-00000000050'||n)::uuid,
    current_setting('bcdc.a_id')::uuid,'00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202',
    '2026-12-01',case when code in ('izin','hangus') then 0 else 30 end,code,'Contoh penerimaan');
  perform pg_temp.assert_true(r.status='verified' and r.verified_by=current_setting('bcdc.admin_id')::uuid,'Admin record verified');
 end loop;
 perform pg_temp.assert_true((select sum(case when attendance_code<>'izin' then unit_price else 0 end)=480000
  and count(*) filter(where attendance_code in ('hadir','ganti','hutang'))=3
  and sum(duration_minutes) filter(where attendance_code in ('hadir','ganti','hutang'))=90
  from public.sessions where id between '00000000-0000-4000-8000-000000000501' and '00000000-0000-4000-8000-000000000505'
  and status='verified' and service_date between '2026-12-01' and '2026-12-31'),'480000 revenue, three delivered / 90 minutes');
end $$;
select set_config('request.jwt.claim.sub',current_setting('bcdc.finance_id'),true);
select pg_temp.assert_true((select count(*)=1 from public.profiles),'Finance login profile');
select pg_temp.assert_true(not exists(select 1 from public.sessions where status='pending'),'Finance cannot read pending');
select pg_temp.assert_true((select count(*)=5 from public.sessions where id between '00000000-0000-4000-8000-000000000501' and '00000000-0000-4000-8000-000000000505'),'Finance reads verified');
select pg_temp.expect_error('select public.admin_verify_session(''00000000-0000-4000-8000-000000000404'',now())','FORBIDDEN:%');
select pg_temp.expect_error(format('select public.admin_correct_session(%L,now(),%L,%L,%L,%L,30)',
 '00000000-0000-4000-8000-000000000404',current_setting('bcdc.a_id'),'00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','2026-12-01'),'FORBIDDEN:%');
select pg_temp.expect_error('insert into public.clients(name) values(''Finance forbidden'')','%row-level security%');
update public.service_types set price_per_session=999 where id='00000000-0000-4000-8000-000000000202';
select pg_temp.assert_true((select price_per_session=120000 from public.service_types where id='00000000-0000-4000-8000-000000000202'),'Finance master update affects zero rows');
select public.record_payment('00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000102','2026-12-01','2026-12-28',300000,'transfer');
select public.record_payment('00000000-0000-4000-8000-000000000602','00000000-0000-4000-8000-000000000102','2026-12-01','2027-01-02',100000,'tunai');
select pg_temp.assert_true((select sum(amount)=400000 from public.payments where id in ('00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000602') and billing_month='2026-12-01'),'Cash 400000 / difference 80000');
select pg_temp.expect_error('select public.void_payment(''00000000-0000-4000-8000-000000000602'','' '')','VOID_REASON_REQUIRED:%');
select public.void_payment('00000000-0000-4000-8000-000000000602','salah pilih klien');
select pg_temp.assert_true((select 480000-sum(amount)=180000 from public.payments where id in ('00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000602') and voided_at is null),'Cash 300000 / difference 180000');
select pg_temp.assert_true((select void_reason='salah pilih klien' and voided_by=current_setting('bcdc.finance_id')::uuid and voided_at is not null from public.payments where id='00000000-0000-4000-8000-000000000602'),'Void preserves audit');
select pg_temp.expect_error('select public.void_payment(''00000000-0000-4000-8000-000000000602'',''ulang'')','PAYMENT_ALREADY_VOIDED:%');
select pg_temp.expect_error('delete from public.payments','permission denied%');
select pg_temp.expect_error('update public.payments set amount=1','permission denied%');
select set_config('request.jwt.claim.sub',current_setting('bcdc.b_id'),true);
select pg_temp.assert_true(not exists(select 1 from public.payments),'Therapist payments hidden');
select pg_temp.expect_error('select public.record_payment(gen_random_uuid(),''00000000-0000-4000-8000-000000000102'',''2026-12-01'',''2026-12-28'',1,''tunai'')','FORBIDDEN:%');
reset role;
do $$ declare notification_id uuid; begin
 select id into notification_id from public.notifications where recipient_id=current_setting('bcdc.a_id')::uuid and read_at is null limit 1;
 perform set_config('bcdc.notification_id',notification_id::text,true);
end $$;
set local role authenticated;
select pg_temp.assert_true(public.mark_notifications_read(array[current_setting('bcdc.notification_id')::uuid])=0,'Cannot mark another recipient read');
reset role;
select pg_temp.assert_true((select read_at is null from public.notifications where id=current_setting('bcdc.notification_id')::uuid),'Other recipient read_at unchanged');
-- Last-admin assertion applies when the test admin is the only active admin.
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if (select count(*) from public.profiles where role='admin' and is_active)=1 then
  perform pg_temp.expect_error(format('update public.profiles set role=''finance'' where id=%L',current_setting('bcdc.admin_id')),'LAST_ADMIN:%');
 end if;
end $$;

-- A disabled profile loses all operational reads even with an existing JWT.
reset role;
update public.profiles set is_active = false where id = current_setting('bcdc.a_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('bcdc.a_id'), true);
do $$ begin
  if exists (select 1 from public.sessions) or exists (select 1 from public.clients)
     or exists (select 1 from public.profiles) then
    raise exception 'Inactive A still has operational read access'; end if;
end $$;

-- An anonymous request has no table access.
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
  begin
    perform count(*) from public.sessions;
    raise exception 'Anonymous read was accepted';
  exception when insufficient_privilege then null; end;
end $$;
rollback;

