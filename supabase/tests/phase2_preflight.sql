-- Read-only checks BEFORE 0003, using the owner/SQL Editor in the target project.
-- Both duplicate queries must return zero rows. Resolve duplicates explicitly.
select lower(trim(name)) as normalized_name, array_agg(id order by id) as ids
from public.clients group by lower(trim(name)) having count(*) > 1;

select lower(trim(name)) as normalized_name, array_agg(id order by id) as ids
from public.service_types group by lower(trim(name)) having count(*) > 1;

-- 0002 must have been applied. Expect updated_by NOT NULL, the two RPCs,
-- and all three original timestamp/session triggers enabled (O).
select column_name, is_nullable from information_schema.columns
where table_schema='public' and table_name='sessions' and column_name='updated_by';
select to_regprocedure('public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer)'),
       to_regprocedure('public.admin_verify_session(uuid,timestamptz)');
select tgname, tgenabled from pg_trigger where tgname in
  ('trg_profiles_updated_at','trg_service_types_updated_at','trg_sessions_before_update');

-- Baseline row counts for the migration log.
select 'profiles' as table_name,count(*) from public.profiles
union all select 'clients',count(*) from public.clients
union all select 'service_types',count(*) from public.service_types
union all select 'therapist_clients',count(*) from public.therapist_clients
union all select 'sessions',count(*) from public.sessions;
