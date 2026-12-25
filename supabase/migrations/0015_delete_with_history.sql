-- User decision 2026-12-25 (second): everything may be deleted, history included, after a second confirmation.
-- 0014 stays the first step (it refuses with HAS_HISTORY); the app then shows admin_delete_preview and, once the
-- admin confirms again, calls admin_delete_with_history.
--
-- The delete guards of 0004 stay in force for every other path. They are skipped only while the transaction-local
-- setting bcdc.purge is on, which nothing but admin_delete_with_history sets. No accounting formula changes.

do $$
declare t record; def text;
begin
  for t in select tg.oid,tg.tgname,tg.tgrelid::regclass as rel from pg_trigger tg
    where not tg.tgisinternal and tg.tgname in ('phase3_session_guard','phase3_session_charge',
      'phase3_standalone_evaluation_guard','phase3_admin_future_guard','phase3_schedule_guard','phase3_payment_guard',
      'phase3_legacy_payment_guard','phase3_allocation_guard','trg_schedule_audit') loop
    def:=pg_get_triggerdef(t.oid);
    execute format('drop trigger %I on %s',t.tgname,t.rel);
    execute replace(def,' FOR EACH ROW EXECUTE ',
      ' FOR EACH ROW WHEN (current_setting(''bcdc.purge'',true) is distinct from ''on'') EXECUTE ');
  end loop;
  -- Count only our own: Supabase ships storage/realtime triggers that also have a WHEN clause.
  if (select count(*) from pg_trigger where not tgisinternal and tgqual is not null
      and tgname in ('phase3_session_guard','phase3_session_charge','phase3_standalone_evaluation_guard',
        'phase3_admin_future_guard','phase3_schedule_guard','phase3_payment_guard','phase3_legacy_payment_guard',
        'phase3_allocation_guard','trg_schedule_audit'))<>9 then
    raise exception 'Penjaga hapus tidak lengkap terpasang.';
  end if;
end $$;

-- One definition of what disappears, shared by the preview and the delete so they cannot disagree.
create function public.phase3_delete_scope(p_kind text,p_id uuid,out pkgs uuid[],out sess uuid[],out pays uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_kind is null or p_kind not in ('client','service','account') then
    raise exception 'RECORD_NOT_FOUND: Jenis data tidak dikenal.';
  end if;
  pkgs:=array(select id from public.packages
    where (p_kind='client' and client_id=p_id) or (p_kind='service' and service_type_id=p_id));
  sess:=array(select id from public.sessions where package_id=any(pkgs)
    or (p_kind='client' and client_id=p_id) or (p_kind='service' and service_type_id=p_id)
    or (p_kind='account' and therapist_id=p_id));
  -- A payment shared with a package that stays is kept and reduced, so it is not listed here.
  pays:=array(select y.id from public.package_payments y where (p_kind='client' and y.client_id=p_id)
    or (exists(select 1 from public.package_payment_allocations a where a.payment_id=y.id and a.package_id=any(pkgs))
      and not exists(select 1 from public.package_payment_allocations a where a.payment_id=y.id and a.package_id<>all(pkgs))));
end;
$$;

create function public.admin_delete_preview(p_kind text,p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s record;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  select * into s from public.phase3_delete_scope(p_kind,p_id);
  return jsonb_build_object(
    'packages',cardinality(s.pkgs),
    'sessions',(select count(*) from public.sessions where id=any(s.sess) and deleted_at is null),
    'schedules',(select count(*) from public.package_schedules
      where package_id=any(s.pkgs) or (p_kind='account' and therapist_id=p_id)),
    'payments',cardinality(s.pays)+(select count(*) from public.payments where p_kind='client' and client_id=p_id),
    'closed_months',(select coalesce(jsonb_agg(m.month order by m.month),'[]'::jsonb) from public.month_closings m
      where exists(select 1 from public.sessions x where x.id=any(s.sess) and x.deleted_at is null
          and x.status='verified' and public.phase3_month(x.service_date)=m.month)
        or exists(select 1 from public.package_payments y join public.package_payment_allocations a on a.payment_id=y.id
          where (y.id=any(s.pays) or a.package_id=any(s.pkgs)) and y.voided_at is null
          and public.phase3_month(y.received_on)=m.month)
        or exists(select 1 from public.packages p where p.id=any(s.pkgs)
          and (p.start_month=m.month or public.phase3_month(p.stopped_on)=m.month))
        or exists(select 1 from public.adjustments a where a.package_id=any(s.pkgs) and a.effective_month=m.month)));
end;
$$;

create function public.admin_delete_with_history(p_kind text,p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s record; f record; me uuid:=auth.uid();
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  if p_kind='account' and p_id=me then raise exception 'SELF_DELETE: Akun sendiri tidak dapat dihapus.'; end if;
  perform public.phase3_lock();
  select * into s from public.phase3_delete_scope(p_kind,p_id);
  if not (case p_kind when 'client' then exists(select 1 from public.clients where id=p_id)
    when 'service' then exists(select 1 from public.service_types where id=p_id)
    else exists(select 1 from public.profiles where id=p_id) end) then
    raise exception 'RECORD_NOT_FOUND: Data tidak ditemukan.';
  end if;
  perform set_config('bcdc.purge','on',true);

  delete from public.notifications where session_id=any(s.sess) or (p_kind='account' and recipient_id=p_id);
  delete from public.session_revisions where session_id=any(s.sess);
  delete from public.session_billing where session_id=any(s.sess);
  -- A Ganti that stays loses its link; the Izin/Hutang it replaced is gone.
  update public.sessions set replaces_session_id=null where replaces_session_id=any(s.sess) and id<>all(s.sess);
  delete from public.adjustments where package_id=any(s.pkgs) or target_id=any(s.pkgs||s.sess||s.pays);
  delete from public.sessions where id=any(s.sess);

  update public.sessions set schedule_entry_id=null where schedule_entry_id in (select id from public.package_schedules
    where package_id=any(s.pkgs) or (p_kind='account' and therapist_id=p_id));
  delete from public.package_schedules where package_id=any(s.pkgs) or (p_kind='account' and therapist_id=p_id);
  delete from public.client_schedules where (p_kind='client' and client_id=p_id)
    or (p_kind='service' and service_type_id=p_id) or (p_kind='account' and therapist_id=p_id);

  update public.package_payments y set amount=y.amount-cut.total
    from (select payment_id,sum(amount)::integer as total from public.package_payment_allocations
      where package_id=any(s.pkgs) group by payment_id) cut
    where cut.payment_id=y.id and y.id<>all(s.pays);
  delete from public.package_payment_allocations where package_id=any(s.pkgs) or payment_id=any(s.pays);
  delete from public.package_payments where id=any(s.pays);
  if p_kind='client' then delete from public.payments where client_id=p_id; end if;
  delete from public.package_billing where package_id=any(s.pkgs);
  delete from public.packages where id=any(s.pkgs);

  if p_kind='client' then
    delete from public.therapist_clients where client_id=p_id;
    delete from public.clients where id=p_id;
  elsif p_kind='service' then
    delete from public.service_rates where service_type_id=p_id;
    delete from public.service_types where id=p_id;
  else
    delete from public.therapist_clients where therapist_id=p_id;
    -- Clinic records this account only entered or checked (packages, payments, verifications, closings) belong to
    -- clients that stay. They move to the admin doing the delete. Read from the catalog so no column is missed.
    for f in select k.conrelid::regclass as rel,a.attname as col from pg_catalog.pg_constraint k
      join pg_catalog.pg_attribute a on a.attrelid=k.conrelid and a.attnum=k.conkey[1]
      where k.contype='f' and k.confrelid='public.profiles'::regclass and a.attname not in ('therapist_id','recipient_id') loop
      execute format('update %s set %I=$1 where %I=$2',f.rel,f.col,f.col) using me,p_id;
    end loop;
    delete from auth.users where id=p_id;
  end if;
  perform set_config('bcdc.purge','off',true);
end;
$$;

revoke all on function public.phase3_delete_scope(text,uuid) from public,anon,authenticated;
revoke all on function public.admin_delete_preview(text,uuid),public.admin_delete_with_history(text,uuid) from public,anon;
grant execute on function public.admin_delete_preview(text,uuid),public.admin_delete_with_history(text,uuid) to authenticated;
