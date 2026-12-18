-- Gelombang 2, item 2: Dashboard charts. Money formulas are untouched. Both reports carry
-- no money, are admin/finance only (phase3_require_staff) and are never granted to therapists.

-- Working minutes per service for one month (donut chart). Same rule as report_therapist_hours:
-- Hadir/Ganti use the actual duration, Hangus the scheduled duration, Izin and Hutang count 0.
create function public.report_service_hours(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  select coalesce(jsonb_agg(jsonb_build_object('service_type_id',service_type_id,'code',code,'name',name,
      'minutes',minutes,'sessions',sessions) order by code),'[]'::jsonb)
  into result from (
    select t.id as service_type_id,t.code,t.name,
      coalesce(sum(public.phase3_work_minutes(s.attendance_code,s.duration_minutes,
        s.scheduled_duration_minutes)),0)::integer as minutes,
      (count(*) filter (where s.attendance_code in ('hadir','ganti','hangus')))::integer as sessions
    from public.sessions s join public.service_types t on t.id=s.service_type_id
    where s.status='verified' and s.deleted_at is null
      and s.service_date>=p_month and s.service_date<(p_month+interval '1 month')::date
    group by t.id,t.code,t.name) x;
  return result;
end;
$$;

-- Verified session counts per code for the p_months months ending at p_month (oldest first),
-- including months with no sessions. The attendance rate (A10) is derived from these counts.
create function public.report_attendance_trend(p_month date,p_months integer default 6) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  if p_months is null or p_months<1 or p_months>24 then
    raise exception 'INVALID_RANGE: Jumlah bulan harus 1 sampai 24.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('month',m,'hadir',hadir,'ganti',ganti,'izin',izin,
      'hutang',hutang,'hangus',hangus) order by m),'[]'::jsonb)
  into result from (
    select g.m::date as m,
      (count(s.id) filter (where s.attendance_code='hadir'))::integer as hadir,
      (count(s.id) filter (where s.attendance_code='ganti'))::integer as ganti,
      (count(s.id) filter (where s.attendance_code='izin'))::integer as izin,
      (count(s.id) filter (where s.attendance_code='hutang'))::integer as hutang,
      (count(s.id) filter (where s.attendance_code='hangus'))::integer as hangus
    from generate_series((p_month::timestamp-((p_months-1)*interval '1 month')),p_month::timestamp,
      interval '1 month') as g(m)
    left join public.sessions s on s.status='verified' and s.deleted_at is null
      and s.service_date>=g.m::date and s.service_date<(g.m+interval '1 month')::date
    group by g.m) x;
  return result;
end;
$$;

revoke all on function public.report_service_hours(date) from public,anon;
revoke all on function public.report_attendance_trend(date,integer) from public,anon;
grant execute on function public.report_service_hours(date) to authenticated;
grant execute on function public.report_attendance_trend(date,integer) to authenticated;
