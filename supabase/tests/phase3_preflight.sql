-- Phase 3 preflight for 0004_phase3_packages.sql. Read-only: run as table owner in the SQL Editor.
-- Part A runs BEFORE 0004 on a 0001-0003 database. Part B runs AFTER 0004.
-- Never run 0004 on agnpumpzrxvcgbabafrq (frozen Phase 2 demo, A1).

-- A1. Expected state: 0003 present, 0004 absent. Both columns must be true / false as labelled.
select to_regclass('public.payments') is not null as has_0003_payments,
       to_regclass('public.client_schedules') is not null as has_0003_schedules,
       exists(select 1 from information_schema.columns where table_schema='public'
         and table_name='service_types' and column_name='price_per_session') as has_0003_price,
       to_regclass('public.packages') is not null as already_has_0004;

-- A2. Baseline counts to compare after the upgrade (all must stay equal).
select (select count(*) from public.profiles) as profiles, (select count(*) from public.clients) as clients,
       (select count(*) from public.service_types) as service_types, (select count(*) from public.sessions) as sessions,
       (select count(*) from public.payments) as payments, (select count(*) from public.notifications) as notifications,
       (select count(*) from public.session_revisions) as revisions;

-- A3. Must be empty: 0004 requires these named objects from 0003 with these exact signatures.
select f from unnest(array[
  'public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer,text,text)',
  'public.admin_verify_session(uuid,timestamptz)',
  'public.admin_record_session(uuid,uuid,uuid,uuid,date,integer,text,text)',
  'public.audit_session_change(public.sessions,public.sessions,text)',
  'public.lock_pending_session(uuid,timestamptz)',
  'public.void_payment(uuid,text)',
  'public.record_payment(uuid,uuid,date,date,integer,text,text)',
  'public.validate_session_target(uuid,uuid,uuid,text,integer)',
  'public.sessions_before_insert()', 'public.sessions_before_update()']) f
where to_regprocedure(f) is null
union all
select 'index '||i from unnest(array['public.clients_normalized_name_key']) i where to_regclass(i) is null
union all
select 'trigger '||t from unnest(array['trg_sessions_before_insert','trg_sessions_before_update',
  'trg_profiles_updated_at','trg_clients_updated_at']) t
where not exists(select 1 from pg_trigger where tgname=t);

-- A4. Data that changes meaning. Informational; review with admin before the upgrade.
select 'terapis nonaktif -> employment_status nonaktif' as item, count(*) from public.profiles where role='terapis' and not is_active
union all select 'sesi lama tanpa paket (panel Perlu dihubungkan, A14)', count(*) from public.sessions
union all select 'sesi pending lama (hanya bisa diverifikasi setelah ditautkan ke paket)', count(*) from public.sessions where status='pending'
union all select 'Ganti terverifikasi tanpa tautan (perlu tautan sebelum koreksi)', count(*) from public.sessions
  where attendance_code='ganti' and status='verified'
union all select 'Hutang dengan durasi > 0 (tetap tersimpan, tidak dihitung jam kerja)', count(*) from public.sessions
  where attendance_code='hutang' and duration_minutes>0
union all select 'notifikasi berisi unit_price (akan dibersihkan)', count(*) from public.notifications where payload::text like '%unit_price%'
union all select 'nama klien kembar setelah lower/trim (diizinkan di Fase 3)', count(*) from (
  select lower(trim(name)) from public.clients group by 1 having count(*)>1) d;

-- B1. AFTER 0004: must be empty (RLS on every table, no money column outside money tables).
select 'rls off: '||c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and not c.relrowsecurity
union all
select 'money column: '||table_name||'.'||column_name from information_schema.columns
where table_schema='public' and table_name in ('sessions','service_types','packages','package_schedules','clients',
  'profiles','notifications','therapist_sessions','therapist_packages','therapist_service_types')
  and column_name ~ '(price|rate|value|charge|amount|total|fee)'
union all
select 'missing: '||f from unnest(array['public.submit_session(uuid,uuid,uuid,uuid,date,integer,text,integer,uuid)',
  'public.admin_verify_session(uuid,timestamptz,boolean)','public.record_package_payment(uuid,uuid,date,integer,text,text,jsonb)',
  'public.admin_close_month(date,text)','public.report_finance_month(date)','public.assert_active_account()']) f
where to_regprocedure(f) is null;

-- B2. AFTER 0004: functions executable by anon must be empty. Authenticated list must match supabase/README.md.
select p.oid::regprocedure as anon_can_execute from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and has_function_privilege('anon', p.oid, 'execute');
select p.oid::regprocedure as authenticated_can_execute from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and has_function_privilege('authenticated', p.oid, 'execute') order by 1;

-- B3. AFTER 0004: money moved, nothing lost. Both differences must be 0.
select (select count(*) from public.sessions)-(select count(*) from public.session_billing) as sessions_without_billing,
       (select count(*) from public.service_types)-(select count(*) from public.service_rates) as services_without_rate;
