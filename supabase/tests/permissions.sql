-- Run in Supabase SQL Editor after creating these three *fictitious* Auth users:
-- admin-test@example.com, terapis-a-test@example.com, terapis-b-test@example.com
-- This test rolls back all master data and sessions it creates.
begin;

select set_config('bcdc.admin_id', id::text, true) from auth.users where email = 'admin-test@example.com';
select set_config('bcdc.a_id', id::text, true) from auth.users where email = 'terapis-a-test@example.com';
select set_config('bcdc.b_id', id::text, true) from auth.users where email = 'terapis-b-test@example.com';
do $$ begin
  if current_setting('bcdc.admin_id', true) is null or
     current_setting('bcdc.a_id', true) is null or
     current_setting('bcdc.b_id', true) is null then
    raise exception 'Create all three test users in Supabase Auth first';
  end if;
end $$;

insert into public.profiles(id, display_name, role, username) values
  (current_setting('bcdc.admin_id')::uuid, 'Admin Uji', 'admin', 'sql_admin'),
  (current_setting('bcdc.a_id')::uuid, 'Terapis A Uji', 'terapis', 'sql_a'),
  (current_setting('bcdc.b_id')::uuid, 'Terapis B Uji', 'terapis', 'sql_b')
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

