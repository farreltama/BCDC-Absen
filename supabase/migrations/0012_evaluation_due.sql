-- Gelombang 2, item 5: Pengingat Evaluasi (R14). No money, staff only, read-only.
-- Q2 (duration and periodic frequency of Evaluasi) is still open, so the rules are conservative:
--  * akhir_paket: a therapy or counselling package (consumes quota, status aktif or selesai) has no quota
--    left, its last session is within the last 90 days, and the client has no Evaluasi session on or after
--    that last session.
--  * berkala: only when clinic_settings.evaluation_interval_sessions is set. One row per active client whose
--    verified Hadir/Ganti sessions on quota-consuming services since the last Evaluasi (or ever) reach the interval.
-- Evaluasi is bought as its own package (D1); evaluation_units_left tells admin whether one is available.
create function public.report_evaluation_due() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date; every integer; result jsonb;
begin
  perform public.phase3_require_staff();
  today:=public.phase3_today();
  select evaluation_interval_sessions into every from public.clinic_settings where id;
  with last_eval as (
    select s.client_id,max(s.service_date) as last_date
    from public.sessions s join public.service_types t on t.id=s.service_type_id
    where t.category='evaluasi' and s.deleted_at is null and s.attendance_code in ('hadir','ganti')
    group by s.client_id),
  eval_left as (
    select p.client_id,sum(public.phase3_remaining(p.id))::integer as units
    from public.packages p join public.service_types t on t.id=p.service_type_id
    where t.category='evaluasi' and p.status='aktif' group by p.client_id),
  ended as (
    select p.client_id,p.id as package_id,t.code,t.name,
      (select max(s.service_date) from public.sessions s
        where s.package_id=p.id and s.deleted_at is null and s.attendance_code in ('hadir','ganti','hangus')) as last_session
    from public.packages p join public.service_types t on t.id=p.service_type_id
    where t.consumes_quota and p.status in ('aktif','selesai') and public.phase3_remaining(p.id)=0),
  per_package as (
    select e.client_id,e.package_id,e.code,e.name,e.last_session
    from ended e join public.clients c on c.id=e.client_id
    left join last_eval le on le.client_id=e.client_id
    where c.is_active and e.last_session is not null and e.last_session>=today-90
      and (le.last_date is null or le.last_date<e.last_session)),
  delivered as (
    select s.client_id,count(*) filter (where le.last_date is null or s.service_date>le.last_date)::integer as since
    from public.sessions s join public.service_types t on t.id=s.service_type_id
    left join last_eval le on le.client_id=s.client_id
    where t.consumes_quota and s.deleted_at is null and s.status='verified' and s.attendance_code in ('hadir','ganti')
    group by s.client_id),
  periodic as (
    select d.client_id,d.since from delivered d join public.clients c on c.id=d.client_id
    where every is not null and c.is_active and d.since>=every),
  rows as (
    select c.id as client_id,c.name as client_name,'akhir_paket'::text as reason,p.package_id,p.code as service_code,
      p.name as service_name,null::integer as sessions_since,p.last_session as last_session_date
    from per_package p join public.clients c on c.id=p.client_id
    union all
    select c.id,c.name,'berkala',null,null,null,q.since,null
    from periodic q join public.clients c on c.id=q.client_id)
  select coalesce(jsonb_agg(jsonb_build_object('client_id',r.client_id,'client_name',r.client_name,
      'reason',r.reason,'package_id',r.package_id,'service_code',r.service_code,'service_name',r.service_name,
      'sessions_since_evaluation',r.sessions_since,'interval_sessions',case when r.reason='berkala' then every end,
      'last_session_date',r.last_session_date,'last_evaluation_date',le.last_date,
      'evaluation_units_left',coalesce(el.units,0)) order by r.client_name,r.reason,r.package_id),'[]'::jsonb)
  into result from rows r left join last_eval le on le.client_id=r.client_id
    left join eval_left el on el.client_id=r.client_id;
  return result;
end;
$$;
revoke all on function public.report_evaluation_due() from public,anon;
grant execute on function public.report_evaluation_due() to authenticated;
