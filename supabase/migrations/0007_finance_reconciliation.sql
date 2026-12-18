-- Finance reconciliation (Gelombang 1, langkah 1). Accounting formulas are unchanged.
-- report_finance_month(M) additionally returns opening balances (position at the end of
-- the month before M) per package and in total, plus a reconciliation block:
--   receivable_open - deferred_open + recognized - cash_in = receivable - deferred
-- Adjustments without a package are part of the summary cash_in / recognized (unchanged
-- KPIs) but never of any package balance, so the reconciliation uses package mutations
-- only and lists the unlinked amounts separately (unlinked_cash_in / unlinked_recognized).
-- pending_sessions: active sessions still awaiting verification with service_date in M;
-- their value is not recognized yet, so the month's figures can still change.

create or replace function public.report_finance_month(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m_end date; rows jsonb; other_rec bigint; other_cash bigint; s jsonb; r jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  m_end:=(p_month+interval '1 month')::date;
  with per as (
    select p.id,p.client_id,c.name as client_name,p.service_type_id,
      coalesce(sum(e.amount) filter (where e.kind='cash' and e.event_date>=p_month and e.event_date<m_end),0) as cash_in,
      coalesce(sum(e.amount) filter (where e.kind='rec' and e.event_date>=p_month and e.event_date<m_end),0) as recognized,
      coalesce(sum(e.amount) filter (where e.kind='cash' and e.event_date<p_month),0) as cash_open,
      coalesce(sum(e.amount) filter (where e.kind='rec' and e.event_date<p_month),0) as rec_open,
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
      greatest(0,rec_open-cash_open) as receivable_open,greatest(0,cash_open-rec_open) as deferred_open,
      greatest(0,fixed_total+extra_cum-cash_cum) as remaining_billing
    from per where cash_in<>0 or recognized<>0 or rec_cum<>cash_cum or rec_open<>cash_open or remaining_quota>0)
  select coalesce(jsonb_agg(jsonb_build_object('package_id',id,'client_id',client_id,'client_name',client_name,
      'service_type_id',service_type_id,'month',p_month,'cash_in',cash_in,'recognized',recognized,
      'receivable_open',receivable_open,'deferred_open',deferred_open,
      'receivable',receivable,'deferred',deferred,'remaining_billing',remaining_billing,
      'remaining_quota',remaining_quota) order by client_name,id),'[]'::jsonb)
  into rows from shaped;
  select coalesce(sum(amount_delta) filter (where target_type<>'payment'),0),
         coalesce(sum(amount_delta) filter (where target_type='payment'),0)
    into other_rec,other_cash from public.adjustments where package_id is null and effective_month=p_month;
  select jsonb_build_object(
      'cash_in',coalesce(sum((x->>'cash_in')::bigint),0),
      'recognized',coalesce(sum((x->>'recognized')::bigint),0),
      'receivable_open',coalesce(sum((x->>'receivable_open')::bigint),0),
      'deferred_open',coalesce(sum((x->>'deferred_open')::bigint),0),
      'receivable',coalesce(sum((x->>'receivable')::bigint),0),
      'deferred',coalesce(sum((x->>'deferred')::bigint),0),
      'remaining_billing',coalesce(sum((x->>'remaining_billing')::bigint),0),
      'remaining_quota',coalesce(sum((x->>'remaining_quota')::bigint),0))
    into s from jsonb_array_elements(rows) x;
  r:=jsonb_build_object(
    'opening_net',(s->>'receivable_open')::bigint-(s->>'deferred_open')::bigint,
    'recognized',(s->>'recognized')::bigint,
    'cash_in',(s->>'cash_in')::bigint,
    'closing_net',(s->>'receivable')::bigint-(s->>'deferred')::bigint,
    'unlinked_recognized',other_rec,
    'unlinked_cash_in',other_cash);
  r:=r||jsonb_build_object('difference',
    (r->>'opening_net')::bigint+(r->>'recognized')::bigint-(r->>'cash_in')::bigint-(r->>'closing_net')::bigint);
  return jsonb_build_object('month',p_month,
    'closed',exists(select 1 from public.month_closings where month=p_month),
    'summary',jsonb_build_object('month',p_month,
      'cash_in',other_cash+(s->>'cash_in')::bigint,
      'recognized',other_rec+(s->>'recognized')::bigint,
      'receivable_open',(s->>'receivable_open')::bigint,
      'deferred_open',(s->>'deferred_open')::bigint,
      'receivable',(s->>'receivable')::bigint,
      'deferred',(s->>'deferred')::bigint,
      'remaining_billing',(s->>'remaining_billing')::bigint,
      'remaining_quota',(s->>'remaining_quota')::bigint),
    'reconciliation',r,
    'pending_sessions',(select count(*) from public.sessions
      where status='pending' and deleted_at is null and service_date>=p_month and service_date<m_end),
    'packages',rows);
end;
$$;
