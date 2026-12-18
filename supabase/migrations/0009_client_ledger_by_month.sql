-- Gelombang 1 rekonsiliasi, langkah 4. Accounting formulas are unchanged.

-- Client ledger per month, grouped per package. p_month null = whole history.
--    Only events dated before the end of the selected month. Per package: opening balance
--    (before the month), month debit (recognized) and credit (cash), running balance and
--    closing balance; closing equals receivable - deferred of report_finance_month.
drop function if exists public.report_client_ledger(uuid);
create function public.report_client_ledger(p_client_id uuid,p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m_start date; m_end date; pkgs jsonb;
begin
  perform public.phase3_require_staff();
  if p_month is not null then
    perform public.phase3_check_month(p_month);
    m_start:=p_month; m_end:=(p_month+interval '1 month')::date;
  end if;
  with ev as (
    select e.package_id,e.event_date,e.label,e.ref_id,
      case when e.kind='rec' then split_part(e.label,':',1) else 'pembayaran' end as kind,
      case when e.kind='rec' then e.amount else 0 end as debit,
      case when e.kind='cash' then e.amount else 0 end as credit,
      case when e.kind='rec' then 0 else 1 end as ord,
      (m_start is null or e.event_date>=m_start) as in_month
    from public.phase3_package_events() e join public.packages p on p.id=e.package_id
    where p.client_id=p_client_id and (m_end is null or e.event_date<m_end)),
  run as (
    select *,sum(debit-credit) over (partition by package_id order by event_date,ord,ref_id
      rows unbounded preceding) as balance from ev),
  per as (
    select p.id,t.name as service_name,p.start_month,p.quota,p.status,
      coalesce(sum(r.debit-r.credit) filter (where not r.in_month),0) as opening_balance,
      coalesce(sum(r.debit) filter (where r.in_month),0) as debit,
      coalesce(sum(r.credit) filter (where r.in_month),0) as credit,
      coalesce(sum(r.debit-r.credit),0) as closing_balance,
      coalesce(jsonb_agg(jsonb_build_object('date',r.event_date,'kind',r.kind,'package_id',r.package_id,
        'description',r.label,'debit',r.debit,'credit',r.credit,'balance',r.balance,'ref_id',r.ref_id,
        'in_month',r.in_month) order by r.event_date,r.ord,r.ref_id) filter (where r.package_id is not null),
        '[]'::jsonb) as entries
    from public.packages p join public.service_types t on t.id=p.service_type_id
    left join run r on r.package_id=p.id
    where p.client_id=p_client_id and (m_end is null or p.start_month<m_end)
    group by p.id,t.name)
  select coalesce(jsonb_agg(jsonb_build_object('package_id',id,'service_name',service_name,
      'start_month',start_month,'quota',quota,'status',status,'opening_balance',opening_balance,
      'debit',debit,'credit',credit,'closing_balance',closing_balance,
      'receivable',greatest(0,closing_balance),'deferred',greatest(0,-closing_balance),
      'entries',entries) order by start_month,id),'[]'::jsonb)
  into pkgs from per;
  return jsonb_build_object('client_id',p_client_id,'month',p_month,'packages',pkgs,
    'totals',jsonb_build_object(
      'opening_balance',coalesce((select sum((x->>'opening_balance')::bigint) from jsonb_array_elements(pkgs) x),0),
      'debit',coalesce((select sum((x->>'debit')::bigint) from jsonb_array_elements(pkgs) x),0),
      'credit',coalesce((select sum((x->>'credit')::bigint) from jsonb_array_elements(pkgs) x),0),
      'closing_balance',coalesce((select sum((x->>'closing_balance')::bigint) from jsonb_array_elements(pkgs) x),0),
      'receivable',coalesce((select sum((x->>'receivable')::bigint) from jsonb_array_elements(pkgs) x),0),
      'deferred',coalesce((select sum((x->>'deferred')::bigint) from jsonb_array_elements(pkgs) x),0)));
end;
$$;
revoke all on function public.report_client_ledger(uuid,date) from public,anon;
grant execute on function public.report_client_ledger(uuid,date) to authenticated;
