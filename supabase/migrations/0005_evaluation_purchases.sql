-- Standalone evaluation purchases and attendance balances per package.

create or replace function public.admin_create_package(p_package_id uuid,p_client_id uuid,p_service_type_id uuid,
  p_quota integer,p_duration_minutes integer,p_start_month date)
returns public.client_packages language plpgsql security definer set search_path = '' as $$
declare c public.clients; s public.service_catalog; fee integer := 0; unit_value bigint; result public.client_packages;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.phase3_check_month(p_start_month);
  perform public.phase3_assert_open(p_start_month);
  select * into c from public.clients where id=p_client_id;
  if not found then raise exception 'INVALID_CLIENT: Klien tidak ditemukan.'; end if;
  if not c.is_active then raise exception 'CLIENT_INACTIVE: Klien nonaktif.'; end if;
  select * into s from public.service_catalog where id=p_service_type_id;
  if not found then raise exception 'INVALID_SERVICE_TYPE: Layanan tidak ditemukan.'; end if;
  if not s.is_active then raise exception 'SERVICE_INACTIVE: Layanan nonaktif.'; end if;
  if not s.consumes_quota and (s.category<>'evaluasi' or not s.billable or s.billing_unit<>'per_sesi') then
    raise exception 'INVALID_SERVICE_TYPE: Pembelian tanpa kuota hanya untuk Evaluasi per sesi.';
  end if;
  if p_quota is null or p_quota<1 then raise exception 'INVALID_QUOTA: Kuota harus positif.'; end if;
  if p_duration_minutes<=0 or (s.billing_unit<>'per_sesi' and p_duration_minutes is null) then
    raise exception 'INVALID_DURATION: Durasi paket tidak valid.';
  end if;
  if not exists(select 1 from public.packages where client_id=p_client_id) then
    select registration_fee into fee from public.clinic_settings where id;
  end if;
  unit_value := case when s.billable then public.billing_session_charge(s.billing_unit,s.rate,
    s.overtime_rate_per_minute,s.tolerance_minutes,p_duration_minutes) else 0 end;
  insert into public.packages(id,client_id,service_type_id,quota,duration_minutes,start_month)
    values(p_package_id,p_client_id,p_service_type_id,p_quota,p_duration_minutes,p_start_month);
  insert into public.package_billing values(p_package_id,s.billing_unit,s.rate,
    s.overtime_rate_per_minute,s.tolerance_minutes,fee,p_quota*unit_value);
  select * into result from public.client_packages where id=p_package_id;
  return result;
end;
$$;

create or replace function public.report_attendance_summary(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare month_end date; result jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  month_end:=(p_month+interval '1 month')::date;
  with balances as (
    select p.id,p.client_id,
      case when t.consumes_quota then p.quota else 0 end as quota,
      case when t.consumes_quota then greatest(0,p.quota-public.phase3_used_until(p.id,month_end)
        -case when p.stopped_on<month_end then p.forfeited_sessions else 0 end) else 0 end as remaining,
      case when p.stopped_on>=p_month and p.stopped_on<month_end then p.forfeited_sessions else 0 end as forfeited
    from public.packages p join public.service_types t on t.id=p.service_type_id
    where p.start_month<month_end
  ), realized as (
    select s.therapist_id,s.client_id,s.package_id,
      count(*) filter (where s.attendance_code='hadir') as hadir,
      count(*) filter (where s.attendance_code='izin') as izin,
      count(*) filter (where s.attendance_code='ganti') as ganti,
      count(*) filter (where s.attendance_code='hutang') as hutang,
      count(*) filter (where s.attendance_code='hangus') as hangus
    from public.sessions s
    where s.status='verified' and s.deleted_at is null and s.service_date>=p_month and s.service_date<month_end
    group by s.therapist_id,s.client_id,s.package_id
  ), activity as (
    select * from realized
    union all
    select responsible.therapist_id,b.client_id,b.id,0,0,0,0,0
    from balances b
    cross join lateral (
      select therapist_id from (
        select therapist_id,1 as priority,scheduled_date as sort_date
        from public.package_schedules where package_id=b.id
        union all
        select therapist_id,2,null from public.therapist_clients where client_id=b.client_id
      ) candidates order by priority,sort_date,therapist_id limit 1
    ) responsible
    where b.remaining>0 and not exists(select 1 from realized where package_id=b.id)
  ), detail as (
    select a.*,pr.display_name as therapist_name,c.name as client_name,b.quota,b.remaining
    from activity a join public.profiles pr on pr.id=a.therapist_id
    join public.clients c on c.id=a.client_id left join balances b on b.id=a.package_id
  )
  select jsonb_build_object('month',p_month,
    'rows',coalesce((select jsonb_agg(to_jsonb(d) order by therapist_name,client_name,package_id) from detail d),'[]'::jsonb),
    'totals',jsonb_build_object(
      'hadir',coalesce(sum(hadir),0),'izin',coalesce(sum(izin),0),'ganti',coalesce(sum(ganti),0),
      'hutang',coalesce(sum(hutang),0),'hangus',coalesce(sum(hangus),0),
      'quota',coalesce((select sum(quota) from balances),0),
      'remaining',coalesce((select sum(remaining) from balances),0),
      'forfeited',coalesce((select sum(forfeited) from balances),0)))
  into result from realized;
  return result;
end;
$$;

-- Standalone Evaluasi uses its own purchased units, never the therapy quota.
-- Evaluasi is recorded only on an Evaluasi package (one billing path, no double billing).
create function public.phase3_standalone_evaluation_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare purchased_units integer;
begin
  if new.deleted_at is null
    and (tg_op='INSERT' or (old.package_id,old.service_type_id) is distinct from (new.package_id,new.service_type_id))
    and exists(select 1 from public.service_types t join public.packages p on p.id=new.package_id
      where t.id=new.service_type_id and t.category='evaluasi' and p.service_type_id<>new.service_type_id) then
    raise exception 'EVALUATION_PACKAGE_REQUIRED: Evaluasi dicatat pada paket Evaluasi tersendiri.';
  end if;
  if new.deleted_at is not null or new.attendance_code not in ('hadir','ganti','hangus') then
    return new;
  end if;
  select p.quota into purchased_units
  from public.packages p join public.service_types t on t.id=p.service_type_id
  where p.id=new.package_id and p.service_type_id=new.service_type_id
    and t.category='evaluasi' and not t.consumes_quota;
  if found and (select count(*) from public.sessions s
    where s.package_id=new.package_id and s.service_type_id=new.service_type_id
      and s.id<>new.id and s.deleted_at is null and s.attendance_code in ('hadir','ganti','hangus'))>=purchased_units then
    raise exception 'QUOTA_EXHAUSTED: Jumlah Evaluasi yang dibeli sudah terpakai.';
  end if;
  return new;
end;
$$;
-- Triggers of the same kind run by name. The session guard acquires the
-- transaction lock and validates the session before this trigger runs.
create trigger phase3_standalone_evaluation_guard before insert or update on public.sessions
  for each row execute function public.phase3_standalone_evaluation_guard();
revoke all on function public.phase3_standalone_evaluation_guard() from public,anon,authenticated;

create or replace function public.phase3_remaining(p_package_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when t.consumes_quota then greatest(0,p.quota-p.forfeited_sessions-public.phase3_quota_used(p.id))
    else greatest(0,p.quota-(select count(*)::integer from public.sessions s
      where s.package_id=p.id and s.service_type_id=p.service_type_id and s.deleted_at is null
        and s.attendance_code in ('hadir','ganti','hangus'))) end
  from public.packages p join public.service_types t on t.id=p.service_type_id where p.id=p_package_id
    and (public.phase3_staff() or public.phase3_assigned(p.client_id));
$$;

create or replace function public.report_finance_month(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m_end date; rows jsonb; other_rec bigint; other_cash bigint;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  m_end:=(p_month+interval '1 month')::date;
  with per as (
    select p.id,p.client_id,c.name as client_name,p.service_type_id,
      coalesce(sum(e.amount) filter (where e.kind='cash' and e.event_date>=p_month and e.event_date<m_end),0) as cash_in,
      coalesce(sum(e.amount) filter (where e.kind='rec' and e.event_date>=p_month and e.event_date<m_end),0) as recognized,
      coalesce(sum(e.amount) filter (where e.kind='cash' and e.event_date<m_end),0) as cash_cum,
      coalesce(sum(e.amount) filter (where e.kind='rec' and e.event_date<m_end),0) as rec_cum,
      coalesce(sum(e.extra) filter (where e.kind='rec' and e.event_date<m_end),0) as extra_cum,
      b.base_total+b.registration_fee as fixed_total,
      case when t.consumes_quota then greatest(0,p.quota-public.phase3_used_until(p.id,m_end)
        -case when p.stopped_on<m_end then p.forfeited_sessions else 0 end) else 0 end as remaining_quota
    from public.packages p join public.package_billing b on b.package_id=p.id
    join public.clients c on c.id=p.client_id join public.service_types t on t.id=p.service_type_id
    left join public.phase3_package_events() e on e.package_id=p.id
    where p.start_month<m_end
    group by p.id,c.name,b.base_total,b.registration_fee,t.consumes_quota),
  shaped as (
    select *,greatest(0,rec_cum-cash_cum) as receivable,greatest(0,cash_cum-rec_cum) as deferred,
      greatest(0,fixed_total+extra_cum-cash_cum) as remaining_billing
    from per where cash_in<>0 or recognized<>0 or rec_cum<>cash_cum or remaining_quota>0)
  select coalesce(jsonb_agg(jsonb_build_object('package_id',id,'client_id',client_id,'client_name',client_name,
      'service_type_id',service_type_id,'month',p_month,'cash_in',cash_in,'recognized',recognized,
      'receivable',receivable,'deferred',deferred,'remaining_billing',remaining_billing,
      'remaining_quota',remaining_quota) order by client_name,id),'[]'::jsonb)
  into rows from shaped;
  select coalesce(sum(amount_delta) filter (where target_type<>'payment'),0),
         coalesce(sum(amount_delta) filter (where target_type='payment'),0)
    into other_rec,other_cash from public.adjustments where package_id is null and effective_month=p_month;
  return jsonb_build_object('month',p_month,
    'closed',exists(select 1 from public.month_closings where month=p_month),
    'summary',jsonb_build_object('month',p_month,
      'cash_in',other_cash+coalesce((select sum((r->>'cash_in')::bigint) from jsonb_array_elements(rows) r),0),
      'recognized',other_rec+coalesce((select sum((r->>'recognized')::bigint) from jsonb_array_elements(rows) r),0),
      'receivable',coalesce((select sum((r->>'receivable')::bigint) from jsonb_array_elements(rows) r),0),
      'deferred',coalesce((select sum((r->>'deferred')::bigint) from jsonb_array_elements(rows) r),0),
      'remaining_billing',coalesce((select sum((r->>'remaining_billing')::bigint) from jsonb_array_elements(rows) r),0),
      'remaining_quota',coalesce((select sum((r->>'remaining_quota')::bigint) from jsonb_array_elements(rows) r),0)),
    'packages',rows);
end;
$$;

-- Defense in depth: anon (not logged in) gets nothing in public. Login goes through
-- Supabase Auth; every RPC (incl. assert_active_account) runs as authenticated.
-- Without privileges, PostgREST also hides these objects from the anon OpenAPI schema.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;
-- New functions are not executable by PUBLIC (and so anon); grant authenticated explicitly.
alter default privileges revoke execute on functions from public;
