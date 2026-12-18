-- Gelombang 1 rekonsiliasi, langkah 3. Accounting formulas are unchanged.

-- 1. Every new adjustment is linked to a package (ADJUSTMENT_PACKAGE_REQUIRED).
--    Legacy rows without package_id are left untouched (constraint NOT VALID).
--    target_type 'other' now also needs a package: p_target_id is that package.
alter table public.adjustments drop constraint if exists adjustments_package_required;
alter table public.adjustments add constraint adjustments_package_required
  check (package_id is not null) not valid;

create or replace function public.admin_create_adjustment(p_adjustment_id uuid,p_referenced_month date,p_target_type text,
  p_target_id uuid,p_amount_delta integer,p_reason text,p_effective_month date default null)
returns public.adjustments language plpgsql security definer set search_path = '' as $$
declare effective date := coalesce(p_effective_month,public.phase3_month(public.phase3_today()));
  pkg uuid; result public.adjustments;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  if p_reason is null or btrim(p_reason)='' then
    raise exception 'ADJUSTMENT_REASON_REQUIRED: Alasan adjustment wajib diisi.';
  end if;
  perform public.phase3_check_month(p_referenced_month);
  perform public.phase3_check_month(effective);
  perform public.phase3_assert_open(effective);
  if not exists(select 1 from public.month_closings where month=p_referenced_month) then
    raise exception 'MONTH_NOT_CLOSED: Bulan rujukan belum ditutup.';
  end if;
  if p_amount_delta is null or p_amount_delta=0 or effective<=p_referenced_month
    or p_target_type is null or p_target_type not in ('session','package','payment','other') then
    raise exception 'INVALID_ADJUSTMENT: Adjustment tidak valid.';
  end if;
  if p_target_type='session' then
    select package_id into pkg from public.sessions where id=p_target_id;
  elsif p_target_type in ('package','other') then
    select id into pkg from public.packages where id=p_target_id;
  elsif p_target_type='payment' then
    -- A cash correction must land on exactly one package.
    select min(package_id::text)::uuid into pkg from public.package_payment_allocations
      where payment_id=p_target_id having count(*)=1;
  end if;
  if pkg is null then
    raise exception 'ADJUSTMENT_PACKAGE_REQUIRED: Adjustment wajib terhubung ke satu paket.';
  end if;
  insert into public.adjustments(id,effective_month,referenced_month,target_type,target_id,package_id,
    amount_delta,reason,created_by)
  values(p_adjustment_id,effective,p_referenced_month,p_target_type,p_target_id,pkg,p_amount_delta,
    btrim(p_reason),auth.uid()) returning * into result;
  return result;
end;
$$;

-- 2. Admins cannot record, correct or verify hadir/ganti/hangus after today (Asia/Jakarta),
--    same rule as therapists (FUTURE_SERVICE_DATE). Izin/hutang keep the current rule.
--    Checked only when date, code, status or deletion changes, so legacy rows stay as they are
--    until someone touches them. Owner/seed runs without a JWT are not affected.
create function public.phase3_admin_future_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is null and new.attendance_code in ('hadir','ganti','hangus')
    and new.service_date>public.phase3_today() and public.is_active_admin()
    and (tg_op='INSERT' or (old.service_date,old.attendance_code,old.status,old.deleted_at)
      is distinct from (new.service_date,new.attendance_code,new.status,new.deleted_at)) then
    raise exception 'FUTURE_SERVICE_DATE: Sesi hadir, ganti, atau hangus tidak boleh bertanggal setelah hari ini.';
  end if;
  return new;
end;
$$;
drop trigger if exists phase3_admin_future_guard on public.sessions;
create trigger phase3_admin_future_guard before insert or update on public.sessions
  for each row execute function public.phase3_admin_future_guard();
revoke all on function public.phase3_admin_future_guard() from public,anon,authenticated;
