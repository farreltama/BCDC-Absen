-- Phase 3 packages, access boundaries and operational RPCs.
alter table public.profiles add column employment_status text not null default 'aktif'
  check (employment_status in ('aktif','nonaktif','resign')),
  add column resigned_on date,
  add constraint profiles_resignation_check check ((employment_status='resign') = (resigned_on is not null));
-- Backfill new columns only; keep the business audit timestamps (same pattern as 0003).
alter table public.profiles disable trigger trg_profiles_updated_at;
update public.profiles set employment_status='nonaktif' where role='terapis' and not is_active;
alter table public.profiles enable trigger trg_profiles_updated_at;

create or replace function public.is_active_therapist() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id=(select auth.uid())
    and role='terapis' and is_active and employment_status='aktif' and resigned_on is null);
$$;
create or replace function public.is_active_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id=(select auth.uid())
    and role='admin' and is_active and employment_status='aktif');
$$;
create or replace function public.is_active_finance() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id=(select auth.uid())
    and role='finance' and is_active and employment_status='aktif');
$$;
create or replace function public.guard_admin_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role='admin' and old.is_active and old.employment_status='aktif' then
    if tg_op='DELETE' or new.role<>'admin' or not new.is_active or new.employment_status<>'aktif' then
      if old.id=auth.uid() then
        raise exception 'ADMIN_SELF_PROTECTED: Admin tidak dapat menonaktifkan atau menurunkan dirinya.';
      end if;
      perform id from public.profiles where role='admin' and is_active and employment_status='aktif' order by id for update;
      if not exists(select 1 from public.profiles where role='admin' and is_active
        and employment_status='aktif' and id<>old.id) then
        raise exception 'LAST_ADMIN: Admin aktif terakhir wajib dipertahankan.';
      end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
-- Lets the app tell a resigned therapist apart from a missing profile at login.
create function public.assert_active_account() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles where id=(select auth.uid());
  if not found then raise exception 'FORBIDDEN: Profil tidak ditemukan.'; end if;
  if me.is_active and me.employment_status='aktif' then return me; end if;
  if me.role='terapis' then raise exception 'THERAPIST_RESIGNED: Akses terapis sudah dinonaktifkan.'; end if;
  raise exception 'FORBIDDEN: Akun tidak aktif.';
end;
$$;

alter table public.clients add column parent_phone text, add column registered_on date;
alter table public.clients disable trigger trg_clients_updated_at;
update public.clients set registered_on=(created_at at time zone 'Asia/Jakarta')::date;
alter table public.clients enable trigger trg_clients_updated_at;
alter table public.clients alter column registered_on set not null,
  alter column registered_on set default ((now() at time zone 'Asia/Jakarta')::date),
  add constraint clients_parent_phone_check check (parent_phone is null or regexp_replace(parent_phone,'[^0-9]','','g')<>'');
drop index public.clients_normalized_name_key;
create unique index clients_name_phone_key on public.clients
  (lower(trim(name)),regexp_replace(parent_phone,'[^0-9]','','g')) where parent_phone is not null;
grant insert (parent_phone,registered_on), update (parent_phone,registered_on) on public.clients to authenticated;
grant update (employment_status,resigned_on) on public.profiles to authenticated;

alter table public.service_types
  add column category text not null default 'terapi' check (category in ('terapi','konseling','evaluasi')),
  add column billing_unit text not null default 'per_sesi' check (billing_unit in ('per_sesi','per_jam','per_menit')),
  add column standard_duration_minutes integer check (standard_duration_minutes>0),
  add column consumes_quota boolean not null default true,
  add column billable boolean not null default true;

create table public.service_rates (
  service_type_id uuid primary key references public.service_types(id),
  rate integer not null check (rate>=0),
  overtime_rate_per_minute integer check (overtime_rate_per_minute>=0),
  tolerance_minutes integer not null default 0 check (tolerance_minutes>=0)
);
insert into public.service_rates(service_type_id,rate)
select id,price_per_session from public.service_types;
alter table public.service_types drop column price_per_session;
revoke insert (name,is_active,code), update (name,is_active,code) on public.service_types from authenticated;

create table public.clinic_settings (
  id boolean primary key default true check (id),
  registration_fee integer not null default 200000 check (registration_fee>=0),
  evaluation_interval_sessions integer check (evaluation_interval_sessions>0),
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid references public.profiles(id)
);
insert into public.clinic_settings default values;

create table public.packages (
  id uuid primary key,
  client_id uuid not null references public.clients(id),
  service_type_id uuid not null references public.service_types(id),
  quota integer not null check (quota>0),
  duration_minutes integer check (duration_minutes>0),
  start_month date not null check (isfinite(start_month) and extract(day from start_month)=1),
  status text not null default 'aktif' check (status in ('aktif','selesai','dihentikan')),
  stopped_on date,
  forfeited_sessions integer not null default 0 check (forfeited_sessions between 0 and quota),
  created_by uuid not null default auth.uid() references public.profiles(id),
  updated_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((status='dihentikan') = (stopped_on is not null)),
  check (stopped_on is null or (isfinite(stopped_on) and stopped_on>=start_month))
);
create index packages_client_idx on public.packages(client_id,start_month);
create table public.package_billing (
  package_id uuid primary key references public.packages(id),
  billing_unit text not null check (billing_unit in ('per_sesi','per_jam','per_menit')),
  unit_rate integer not null check (unit_rate>=0),
  overtime_rate_per_minute integer check (overtime_rate_per_minute>=0),
  tolerance_minutes integer not null check (tolerance_minutes>=0),
  registration_fee integer not null check (registration_fee>=0),
  base_total bigint not null check (base_total>=0)
);
create table public.package_schedules (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.packages(id),
  scheduled_date date not null check (isfinite(scheduled_date)),
  therapist_id uuid not null references public.profiles(id),
  duration_minutes integer not null check (duration_minutes between 1 and 120),
  moved_from_date date,
  moved_by uuid references public.profiles(id),
  moved_at timestamptz,
  created_by uuid not null default auth.uid() references public.profiles(id),
  updated_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index package_schedules_package_date_idx on public.package_schedules(package_id,scheduled_date);
create index package_schedules_date_idx on public.package_schedules(scheduled_date);

alter table public.sessions
  add column package_id uuid references public.packages(id),
  add column schedule_entry_id uuid references public.package_schedules(id),
  add column replaces_session_id uuid references public.sessions(id),
  add column overtime_minutes integer check (overtime_minutes>=0),
  add column scheduled_duration_minutes integer check (scheduled_duration_minutes>0),
  add column reported_attendance_code text,
  add column reported_duration_minutes integer,
  add column reported_overtime_minutes integer,
  add column reported_service_date date,
  add column reported_at timestamptz,
  add column deleted_at timestamptz,
  add column deleted_by uuid references public.profiles(id);
-- R5: only Hadir/Ganti carry an actual duration. Izin, Hutang and Hangus are stored with 0.
alter table public.sessions drop constraint sessions_duration_minutes_check,
  add constraint sessions_duration_minutes_check check (
    (attendance_code in ('hadir','ganti') and duration_minutes>0)
    or (attendance_code in ('izin','hutang','hangus') and duration_minutes>=0));
create index sessions_package_date_idx on public.sessions(package_id,service_date) where deleted_at is null;
create unique index sessions_one_replacement_key on public.sessions(replaces_session_id)
where deleted_at is null and replaces_session_id is not null;
create table public.session_billing (
  session_id uuid primary key references public.sessions(id),
  unit_price integer not null check (unit_price>=0),
  billed_duration_minutes integer not null check (billed_duration_minutes>=0),
  overtime_billed boolean not null default false,
  session_value bigint not null check (session_value>=0),
  overtime_charge bigint not null default 0 check (overtime_charge>=0)
);
insert into public.session_billing(session_id,unit_price,billed_duration_minutes,session_value)
select id,unit_price,duration_minutes,
  case when status='verified' and attendance_code not in ('izin','hutang') then unit_price else 0 end
from public.sessions;

-- Retire Phase 2 writers before changing the protected row types.
drop function public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer,text,text);
drop function public.admin_verify_session(uuid,timestamptz);
drop function public.admin_record_session(uuid,uuid,uuid,uuid,date,integer,text,text);
drop function public.audit_session_change(public.sessions,public.sessions,text);
drop function public.lock_pending_session(uuid,timestamptz);
drop function public.void_payment(uuid,text);
drop function public.record_payment(uuid,uuid,date,date,integer,text,text);
drop policy sessions_therapist_insert on public.sessions;
revoke insert (id,therapist_id,client_id,service_type_id,service_date,duration_minutes,attendance_code)
  on public.sessions from authenticated;
alter table public.sessions drop column unit_price;
alter table public.session_revisions drop constraint session_revisions_kind_check,
  add constraint session_revisions_kind_check check (kind in ('correct','verify','record','therapist_edit','therapist_delete','link'));
alter table public.notifications drop constraint notifications_kind_check,
  add constraint notifications_kind_check check (kind in ('session_corrected','session_verified','session_deleted'));
update public.notifications
set payload=jsonb_build_object(
  'before', (payload->'before')-'unit_price'-'admin_note',
  'after', (payload->'after')-'unit_price'-'admin_note')
where payload ? 'after';

create table public.package_payments (
  id uuid primary key,
  client_id uuid not null references public.clients(id),
  received_on date not null check (isfinite(received_on)),
  amount integer not null check (amount>0),
  method text not null check (method in ('tunai','transfer','lainnya')),
  note text,
  recorded_by uuid not null references public.profiles(id),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((voided_at is null and voided_by is null and void_reason is null)
    or (voided_at is not null and voided_by is not null and void_reason is not null and btrim(void_reason)<>''))
);
create index package_payments_received_idx on public.package_payments(received_on);
create table public.package_payment_allocations (
  payment_id uuid not null references public.package_payments(id),
  package_id uuid not null references public.packages(id),
  amount integer not null check (amount>0),
  primary key (payment_id,package_id)
);
create index package_payment_allocations_package_idx on public.package_payment_allocations(package_id);
create table public.month_closings (
  month date primary key check (isfinite(month) and extract(day from month)=1),
  closed_at timestamptz not null default clock_timestamp(),
  closed_by uuid not null references public.profiles(id),
  note text
);
create table public.adjustments (
  id uuid primary key,
  effective_month date not null check (isfinite(effective_month) and extract(day from effective_month)=1),
  referenced_month date not null references public.month_closings(month),
  target_type text not null check (target_type in ('session','package','payment','other')),
  target_id uuid,
  package_id uuid references public.packages(id),
  amount_delta integer not null check (amount_delta<>0),
  reason text not null check (btrim(reason)<>''),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  check (effective_month>referenced_month)
);
create index adjustments_package_month_idx on public.adjustments(package_id,effective_month);

create function public.billing_hourly_charge(p_minutes integer,p_rate_per_hour integer,
  p_rate_per_minute integer,p_tolerance integer) returns bigint
language sql immutable strict set search_path = '' as $$
  select (p_minutes/60)::bigint*p_rate_per_hour
    + least(p_rate_per_hour, greatest(0,p_minutes%60-p_tolerance)::bigint*p_rate_per_minute);
$$;
create function public.billing_session_charge(p_unit text,p_rate integer,p_rate_per_minute integer,
  p_tolerance integer,p_minutes integer) returns bigint
language sql immutable set search_path = '' as $$
  select case p_unit
    when 'per_sesi' then p_rate
    when 'per_menit' then p_rate::bigint*p_minutes
    when 'per_jam' then public.billing_hourly_charge(p_minutes,p_rate,coalesce(p_rate_per_minute,0),p_tolerance)
  end;
$$;

-- Monthly closing and clinical writes share a transaction lock. It also serializes
-- quota, replacement, daily totals, and first-package registration calculations.
create function public.phase3_lock() returns void language sql set search_path = '' as $$
  select pg_advisory_xact_lock(202603, 1);
$$;
create function public.phase3_month(p_date date) returns date
language sql immutable strict set search_path = '' as $$
  select date_trunc('month', p_date::timestamp)::date;
$$;
create function public.phase3_check_month(p_month date) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_month is null or not isfinite(p_month) or extract(day from p_month)<>1 then
    raise exception 'INVALID_BILLING_MONTH: Gunakan tanggal pertama bulan.';
  end if;
end;
$$;
create function public.phase3_assert_open(p_date date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.phase3_lock();
  if exists(select 1 from public.month_closings where month=public.phase3_month(p_date)) then
    raise exception 'MONTH_CLOSED: Bulan sudah ditutup.';
  end if;
end;
$$;
create function public.phase3_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active_admin() or public.is_active_finance();
$$;
create function public.phase3_assigned(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_therapist() and exists(select 1 from public.therapist_clients
    where client_id=p_client_id and therapist_id=(select auth.uid()));
$$;
create function public.phase3_quota_used(p_package_id uuid,p_before date default null) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.sessions s join public.service_types t on t.id=s.service_type_id
  where s.package_id=p_package_id and s.deleted_at is null and t.consumes_quota
    and s.attendance_code in ('hadir','ganti','hangus')
    and (p_before is null or (s.status='verified' and s.service_date<p_before));
$$;
create function public.phase3_remaining(p_package_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0,p.quota-p.forfeited_sessions-public.phase3_quota_used(p.id))
  from public.packages p where p.id=p_package_id
    and (public.phase3_staff() or public.phase3_assigned(p.client_id));
$$;

do $$
declare t text;
begin
  foreach t in array array['service_rates','clinic_settings','package_billing','session_billing',
    'package_payments','package_payment_allocations','adjustments','packages','package_schedules','month_closings']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select public.phase3_staff()))',t);
  end loop;
end;
$$;
create policy packages_therapist_read on public.packages for select to authenticated
  using (public.phase3_assigned(client_id));
create policy schedules_therapist_read on public.package_schedules for select to authenticated
  using (exists(select 1 from public.packages p where p.id=package_id and public.phase3_assigned(p.client_id)));
create policy closing_therapist_read on public.month_closings for select to authenticated
  using (public.is_active_therapist());
create policy settings_admin_update on public.clinic_settings for update to authenticated
  using (public.is_active_admin()) with check (public.is_active_admin());
grant update (registration_fee,evaluation_interval_sessions) on public.clinic_settings to authenticated;
create policy packages_admin_update on public.packages for update to authenticated
  using (public.is_active_admin()) with check (public.is_active_admin());
grant update (status) on public.packages to authenticated;
create policy schedules_admin_write on public.package_schedules for all to authenticated
  using (public.is_active_admin()) with check (public.is_active_admin());
grant insert (id,package_id,scheduled_date,therapist_id,duration_minutes),
  update (therapist_id,duration_minutes),delete on public.package_schedules to authenticated;
revoke insert (client_id,weekday,service_type_id,therapist_id,start_time,valid_from,valid_to),
  update (client_id,weekday,service_type_id,therapist_id,start_time,valid_from,valid_to),delete
  on public.client_schedules from authenticated;

create policy profiles_finance_read on public.profiles for select to authenticated
  using ((select public.is_active_finance()));
create policy therapist_clients_finance_read on public.therapist_clients for select to authenticated
  using ((select public.is_active_finance()));
drop policy sessions_select_policy on public.sessions;
create policy sessions_select_policy on public.sessions for select to authenticated
  using (public.phase3_staff() or (deleted_at is null and public.is_active_therapist()
    and therapist_id=(select auth.uid())));

create view public.therapist_service_types with (security_invoker=true) as
  select id,code,name,category,billing_unit,standard_duration_minutes,consumes_quota,is_active from public.service_types;
create view public.service_catalog with (security_invoker=true) as
  select s.*,r.rate,r.overtime_rate_per_minute,r.tolerance_minutes
  from public.service_types s join public.service_rates r on r.service_type_id=s.id;
create view public.therapist_packages with (security_invoker=true) as
  select p.*,public.phase3_remaining(p.id) as remaining_quota from public.packages p;
create view public.therapist_sessions with (security_invoker=true) as
  select s.* from public.sessions s where deleted_at is null;
create view public.admin_sessions with (security_invoker=true) as
  select s.*,b.unit_price,b.billed_duration_minutes,b.overtime_billed,b.session_value,b.overtime_charge
  from public.sessions s join public.session_billing b on b.session_id=s.id;
create view public.client_packages with (security_invoker=true) as
  select p.*,b.billing_unit,b.unit_rate,b.overtime_rate_per_minute,b.tolerance_minutes,b.registration_fee,b.base_total,
    o.overtime as overtime_total, o.evaluation as evaluation_total,
    b.base_total+b.registration_fee+o.overtime+o.evaluation as effective_total,
    paid.total as paid_total,
    greatest(0,b.base_total+b.registration_fee+o.overtime+o.evaluation-paid.total) as remaining_billing,
    case when paid.total=0 then 'belum_bayar'
         when paid.total<b.base_total+b.registration_fee+o.overtime+o.evaluation then 'cicilan' else 'lunas' end as payment_status
  from public.therapist_packages p join public.package_billing b on b.package_id=p.id
  cross join lateral (select
      coalesce(sum(v.overtime_charge) filter (where s.service_type_id=p.service_type_id),0)::bigint as overtime,
      coalesce(sum(v.session_value) filter (where s.service_type_id<>p.service_type_id),0)::bigint as evaluation
    from public.sessions s join public.session_billing v on v.session_id=s.id
    where s.package_id=p.id and s.status='verified' and s.deleted_at is null) o
  cross join lateral (select coalesce(sum(a.amount),0) as total from public.package_payment_allocations a
    join public.package_payments y on y.id=a.payment_id and y.voided_at is null where a.package_id=p.id) paid;

revoke all on public.therapist_service_types,public.service_catalog,public.therapist_packages,
  public.therapist_sessions,public.admin_sessions,public.client_packages from public,anon,authenticated;
grant select on public.therapist_service_types,public.service_catalog,public.therapist_packages,
  public.therapist_sessions,public.admin_sessions,public.client_packages to authenticated;

create function public.phase3_settings_audit() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger phase3_settings_audit before update on public.clinic_settings
  for each row execute function public.phase3_settings_audit();

create function public.admin_save_service_type(p_id uuid,p_code text,p_name text,p_category text,p_billing_unit text,
  p_rate integer,p_overtime_rate_per_minute integer default null,p_tolerance_minutes integer default 0,
  p_standard_duration_minutes integer default null,p_consumes_quota boolean default true,
  p_billable boolean default true,p_is_active boolean default true)
returns public.service_catalog language plpgsql security definer set search_path = '' as $$
declare result public.service_catalog;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.phase3_lock();
  if p_rate is null or p_rate<0 then raise exception 'INVALID_PRICE: Tarif harus nonnegatif.'; end if;
  if p_standard_duration_minutes<=0 then raise exception 'INVALID_DURATION: Durasi tidak valid.'; end if;
  if p_tolerance_minutes is null or p_tolerance_minutes<0 or p_overtime_rate_per_minute<0
    or (p_category<>'konseling' and (coalesce(p_overtime_rate_per_minute,0)<>0 or p_tolerance_minutes<>0))
  then raise exception 'INVALID_OVERTIME: Tarif tambahan khusus konseling.'; end if;
  if p_id is null or p_category is null or p_category not in ('terapi','konseling','evaluasi')
    or p_billing_unit is null or p_billing_unit not in ('per_sesi','per_jam','per_menit')
    or p_code is null or length(btrim(p_code)) not between 1 and 40 or coalesce(btrim(p_name),'')=''
  then raise exception 'INVALID_SERVICE_TYPE: Data layanan tidak valid.'; end if;
  -- The package rate is locked. Keep the interpretation of existing packages stable too.
  if exists(select 1 from public.service_types s join public.packages p on p.service_type_id=s.id
    where s.id=p_id and (s.category,s.billing_unit,s.standard_duration_minutes,s.consumes_quota,s.billable)
       is distinct from (p_category,p_billing_unit,p_standard_duration_minutes,p_consumes_quota,p_billable))
  then raise exception 'SERVICE_IN_USE: Paket lama memakai aturan layanan ini.'; end if;
  insert into public.service_types(id,code,name,category,billing_unit,standard_duration_minutes,consumes_quota,billable,is_active)
    values(p_id,btrim(p_code),btrim(p_name),p_category,p_billing_unit,p_standard_duration_minutes,p_consumes_quota,p_billable,p_is_active)
    on conflict (id) do update set code=excluded.code,name=excluded.name,category=excluded.category,
      billing_unit=excluded.billing_unit,standard_duration_minutes=excluded.standard_duration_minutes,
      consumes_quota=excluded.consumes_quota,billable=excluded.billable,is_active=excluded.is_active;
  insert into public.service_rates values(p_id,p_rate,p_overtime_rate_per_minute,p_tolerance_minutes)
    on conflict (service_type_id) do update set rate=excluded.rate,overtime_rate_per_minute=excluded.overtime_rate_per_minute,
      tolerance_minutes=excluded.tolerance_minutes;
  select * into result from public.service_catalog where id=p_id;
  return result;
end;
$$;

create function public.admin_create_package(p_package_id uuid,p_client_id uuid,p_service_type_id uuid,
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
  if not s.consumes_quota then
    raise exception 'INVALID_SERVICE_TYPE: Layanan tanpa kuota dicatat pada paket terapi klien.';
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

create function public.phase3_package_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.phase3_lock();
  -- Completion leaves the package financial history intact. Stopping posts a new event.
  if old.status='dihentikan' and new.status<>old.status then
    raise exception 'PACKAGE_STOPPED: Paket sudah dihentikan.';
  end if;
  if current_setting('role',true)='authenticated' and new.status='dihentikan' and new.stopped_on is null then
    raise exception 'INVALID_STOP_DATE: Gunakan aksi penghentian paket.';
  end if;
  if new.stopped_on is distinct from old.stopped_on then
    perform public.phase3_assert_open(new.stopped_on);
  end if;
  new.updated_by:=auth.uid();
  new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
  return new;
end;
$$;
create trigger phase3_package_update before update on public.packages
  for each row execute function public.phase3_package_update();

create function public.admin_stop_package(p_package_id uuid,p_stopped_on date,p_expected_updated_at timestamptz)
returns public.client_packages language plpgsql security definer set search_path = '' as $$
declare p public.packages; result public.client_packages;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.phase3_assert_open(p_stopped_on);
  select * into p from public.packages where id=p_package_id;
  if not found then raise exception 'PACKAGE_NOT_FOUND: Paket tidak ditemukan.'; end if;
  if p.status='dihentikan' then raise exception 'PACKAGE_STOPPED: Paket sudah dihentikan.'; end if;
  if p.updated_at is distinct from p_expected_updated_at then raise exception 'SESSION_CONFLICT: Muat ulang paket.'; end if;
  if p_stopped_on is null or not isfinite(p_stopped_on) or p_stopped_on<p.start_month
    or p_stopped_on>(clock_timestamp() at time zone 'Asia/Jakarta')::date
    or exists(select 1 from public.sessions where package_id=p.id and deleted_at is null and service_date>p_stopped_on)
  then raise exception 'INVALID_STOP_DATE: Tanggal berhenti tidak valid.'; end if;
  if exists(select 1 from public.sessions where package_id=p.id and deleted_at is null and status='pending') then
    raise exception 'PACKAGE_HAS_PENDING: Selesaikan laporan menunggu sebelum menghentikan paket.';
  end if;
  update public.packages set status='dihentikan',stopped_on=p_stopped_on,
    forfeited_sessions=case when (select consumes_quota from public.service_types where id=p.service_type_id)
      then greatest(0,p.quota-public.phase3_quota_used(p.id)) else 0 end where id=p.id;
  select * into result from public.client_packages where id=p.id;
  return result;
end;
$$;

create function public.phase3_check_therapist(p_therapist_id uuid,p_client_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.profiles where id=p_therapist_id and role='terapis'
    and is_active and employment_status='aktif' and resigned_on is null) then
    raise exception 'INVALID_THERAPIST: Terapis harus aktif.';
  end if;
  if not exists(select 1 from public.therapist_clients where therapist_id=p_therapist_id and client_id=p_client_id) then
    raise exception 'INVALID_ASSIGNMENT: Klien harus ditugaskan ke terapis.';
  end if;
end;
$$;

create function public.phase3_schedule_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.packages;
begin
  if tg_op<>'INSERT' then perform public.phase3_assert_open(old.scheduled_date); end if;
  if tg_op='DELETE' then return old; end if;
  perform public.phase3_assert_open(new.scheduled_date);
  select * into p from public.packages where id=new.package_id;
  if not found then raise exception 'PACKAGE_NOT_FOUND: Paket tidak ditemukan.'; end if;
  if p.status<>'aktif' then raise exception 'PACKAGE_INACTIVE: Paket tidak aktif.'; end if;
  if new.duration_minutes is null or new.duration_minutes not between 1 and 120
    then raise exception 'INVALID_DURATION: Durasi jadwal harus 1–120 menit.'; end if;
  perform public.phase3_check_therapist(new.therapist_id,p.client_id);
  if tg_op='INSERT' and (select count(*) from public.package_schedules where package_id=p.id)>=p.quota then
    raise exception 'SCHEDULE_OVER_QUOTA: Jadwal melebihi kuota paket.';
  end if;
  if tg_op='UPDATE' then
    new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
    if old.scheduled_date is distinct from new.scheduled_date then
      new.moved_from_date:=coalesce(old.moved_from_date,old.scheduled_date);
      new.moved_by:=auth.uid();
      new.moved_at:=clock_timestamp();
    end if;
  end if;
  new.updated_by:=auth.uid();
  return new;
end;
$$;
create trigger phase3_schedule_guard before insert or update or delete on public.package_schedules
  for each row execute function public.phase3_schedule_guard();

create function public.admin_bulk_schedule(p_package_id uuid,p_therapist_id uuid,p_duration_minutes integer,p_dates date[])
returns setof public.package_schedules language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.phase3_lock();
  if cardinality(p_dates) is null or cardinality(p_dates)=0 or array_position(p_dates,null) is not null then
    raise exception 'INVALID_SCHEDULE_DATE: Isi tanggal jadwal.';
  end if;
  return query insert into public.package_schedules(package_id,therapist_id,duration_minutes,scheduled_date)
    select p_package_id,p_therapist_id,p_duration_minutes,d from unnest(p_dates) d returning *;
end;
$$;
create function public.admin_move_schedule(p_schedule_id uuid,p_new_date date,p_expected_updated_at timestamptz)
returns public.package_schedules language plpgsql security definer set search_path = '' as $$
declare entry public.package_schedules;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.phase3_assert_open(p_new_date);
  select * into entry from public.package_schedules where id=p_schedule_id;
  if not found then raise exception 'SCHEDULE_NOT_FOUND: Jadwal tidak ditemukan.'; end if;
  if entry.updated_at is distinct from p_expected_updated_at then raise exception 'SESSION_CONFLICT: Muat ulang jadwal.'; end if;
  if p_new_date is null or not isfinite(p_new_date) then raise exception 'INVALID_SCHEDULE_DATE: Tanggal tidak valid.'; end if;
  update public.package_schedules set scheduled_date=p_new_date where id=p_schedule_id returning * into entry;
  return entry;
end;
$$;

create function public.phase3_require_therapist() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_active_therapist() then return; end if;
  if exists(select 1 from public.profiles where id=(select auth.uid()) and role='terapis') then
    raise exception 'THERAPIST_RESIGNED: Akses terapis sudah dinonaktifkan.';
  end if;
  raise exception 'FORBIDDEN: Memerlukan terapis aktif.';
end;
$$;

create function public.phase3_session_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.packages;
  svc public.service_types;
  original public.sessions;
  total_minutes bigint;
  effective_minutes integer;
begin
  if tg_op<>'INSERT' then perform public.phase3_assert_open(old.service_date); end if;
  if tg_op='DELETE' then raise exception 'SESSION_DELETE_FORBIDDEN: Gunakan hapus lunak.'; end if;
  perform public.phase3_assert_open(new.service_date);
  if tg_op='UPDATE' then
    new.id:=old.id;
    new.created_at:=old.created_at;
    new.submitted_by:=old.submitted_by;
    new.reported_attendance_code:=old.reported_attendance_code;
    new.reported_duration_minutes:=old.reported_duration_minutes;
    new.reported_overtime_minutes:=old.reported_overtime_minutes;
    new.reported_service_date:=old.reported_service_date;
    new.reported_at:=old.reported_at;
    if old.deleted_at is not null then raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.'; end if;
    if old.status='verified' and public.phase3_month(old.service_date)<>public.phase3_month(new.service_date) then
      raise exception 'CROSS_MONTH_CORRECTION: Gunakan adjustment untuk pindah bulan.';
    end if;
    if old.status='verified' and new.deleted_at is not null then
      raise exception 'SESSION_NOT_PENDING: Hanya sesi menunggu dapat dihapus.';
    end if;
  else
    new.submitted_by:=auth.uid();
    new.created_at:=clock_timestamp();
    if public.is_active_therapist() then
      new.reported_attendance_code:=new.attendance_code;
      new.reported_duration_minutes:=new.duration_minutes;
      new.reported_overtime_minutes:=new.overtime_minutes;
      new.reported_service_date:=new.service_date;
      new.reported_at:=new.created_at;
    end if;
  end if;
  new.updated_by:=auth.uid();
  new.updated_at:=case when tg_op='INSERT' then new.created_at
    else greatest(clock_timestamp(),old.updated_at+interval '1 microsecond') end;
  if new.status='verified' then
    if tg_op='INSERT' or old.status<>'verified' then
      new.verified_by:=auth.uid();
      new.verified_at:=clock_timestamp();
    end if;
  else
    new.verified_by:=null;
    new.verified_at:=null;
  end if;
  if new.deleted_at is not null then return new; end if;

  if new.package_id is null then raise exception 'NO_ACTIVE_PACKAGE: Pilih paket terlebih dahulu.'; end if;
  select * into p from public.packages where id=new.package_id;
  if not found then raise exception 'PACKAGE_NOT_FOUND: Paket tidak ditemukan.'; end if;
  if p.client_id<>new.client_id then raise exception 'INVALID_CLIENT: Paket milik klien lain.'; end if;
  select * into svc from public.service_types where id=new.service_type_id;
  if not found or (p.service_type_id<>new.service_type_id and
      (svc.category<>'evaluasi' or exists(select 1 from public.service_types
        where id=p.service_type_id and category='evaluasi'))) then
    raise exception 'INVALID_SERVICE_TYPE: Layanan tidak cocok dengan paket.';
  end if;
  if tg_op='INSERT' or (old.client_id,old.therapist_id) is distinct from (new.client_id,new.therapist_id) then
    perform public.phase3_check_therapist(new.therapist_id,new.client_id);
  elsif public.is_active_therapist() then
    perform public.phase3_check_therapist(new.therapist_id,new.client_id);
  end if;
  if tg_op='INSERT' or (old.package_id,old.service_type_id) is distinct from (new.package_id,new.service_type_id)
    or public.is_active_therapist() then
    if not svc.is_active then raise exception 'SERVICE_INACTIVE: Layanan nonaktif.'; end if;
    if not exists(select 1 from public.clients where id=new.client_id and is_active) then
      raise exception 'CLIENT_INACTIVE: Klien nonaktif.';
    end if;
  end if;
  if p.status='dihentikan' and (tg_op='INSERT' or old.package_id is distinct from new.package_id) then
    raise exception 'PACKAGE_STOPPED: Paket sudah dihentikan.';
  end if;
  if p.status<>'aktif' and (svc.category<>'evaluasi' or p.status='dihentikan')
    and (tg_op='INSERT' or old.package_id is distinct from new.package_id or public.is_active_therapist()) then
    raise exception 'PACKAGE_INACTIVE: Paket tidak aktif.';
  end if;
  if new.service_date is null or not isfinite(new.service_date)
    or (public.is_active_therapist() and new.service_date>(clock_timestamp() at time zone 'Asia/Jakarta')::date) then
    raise exception 'FUTURE_SERVICE_DATE: Tanggal layanan tidak valid.';
  end if;
  if new.service_date<p.start_month or (p.stopped_on is not null and new.service_date>p.stopped_on) then
    raise exception 'PACKAGE_INACTIVE: Tanggal di luar periode paket.';
  end if;
  if new.attendance_code is null or new.attendance_code not in ('hadir','ganti','izin','hutang','hangus')
    or (public.is_active_therapist() and new.attendance_code not in ('hadir','ganti')) then
    raise exception 'INVALID_ATTENDANCE_CODE: Kode hasil tidak diizinkan.';
  end if;
  if new.duration_minutes is null or new.duration_minutes<0
    or (new.attendance_code in ('hadir','ganti') and new.duration_minutes=0) then
    raise exception 'INVALID_DURATION: Durasi tidak sesuai kode hasil.';
  end if;
  if new.attendance_code in ('izin','hutang','hangus') then new.duration_minutes:=0; end if;
  if new.overtime_minutes<0 or (coalesce(new.overtime_minutes,0)>0 and
    (svc.category<>'konseling' or new.attendance_code not in ('hadir','ganti'))) then
    raise exception 'INVALID_OVERTIME: Menit tambahan khusus konseling yang terlaksana.';
  end if;

  if new.attendance_code='ganti' then
    if new.replaces_session_id is null and new.status='verified' then
      raise exception 'GANTI_NOT_LINKED: Tautkan Ganti ke Izin atau Hutang sebelum verifikasi.';
    end if;
    if new.replaces_session_id is not null then
      select * into original from public.sessions where id=new.replaces_session_id;
      if not found or original.id=new.id or original.package_id is distinct from new.package_id
        or original.service_type_id<>new.service_type_id or original.attendance_code not in ('izin','hutang')
        or original.status<>'verified' or original.deleted_at is not null
        or (public.is_active_therapist() and original.therapist_id<>auth.uid())
        or exists(select 1 from public.sessions where replaces_session_id=original.id and deleted_at is null and id<>new.id)
      then raise exception 'INVALID_REPLACEMENT: Referensi Ganti tidak valid.'; end if;
    end if;
  else
    new.replaces_session_id:=null;
  end if;
  if tg_op='UPDATE' and (old.attendance_code,old.package_id,old.service_type_id)
    is distinct from (new.attendance_code,new.package_id,new.service_type_id)
    and exists(select 1 from public.sessions where replaces_session_id=old.id and deleted_at is null)
  then raise exception 'INVALID_REPLACEMENT: Sesi asal sudah memiliki pengganti.'; end if;

  if tg_op='INSERT' or (old.package_id,old.service_date,old.therapist_id,old.service_type_id)
    is distinct from (new.package_id,new.service_date,new.therapist_id,new.service_type_id) then
    select id,duration_minutes into new.schedule_entry_id,new.scheduled_duration_minutes
    from public.package_schedules where package_id=new.package_id and therapist_id=new.therapist_id
      and scheduled_date=new.service_date and p.service_type_id=new.service_type_id
    order by id limit 1;
  end if;
  if new.attendance_code='hangus' and new.scheduled_duration_minutes is null then
    raise exception 'SCHEDULE_REQUIRED: Hangus memerlukan jadwal awal.';
  end if;

  if svc.consumes_quota and new.attendance_code in ('hadir','ganti','hangus')
    and (select count(*) from public.sessions s join public.service_types t on t.id=s.service_type_id
      where s.package_id=p.id and s.id<>new.id and s.deleted_at is null and t.consumes_quota
      and s.attendance_code in ('hadir','ganti','hangus'))>=p.quota-p.forfeited_sessions then
    raise exception 'QUOTA_EXHAUSTED: Kuota paket tidak cukup.';
  end if;
  if exists(select 1 from public.sessions s where s.client_id=new.client_id and s.service_date=new.service_date
    and s.id<>new.id and s.deleted_at is null and s.service_type_id<>new.service_type_id) then
    raise exception 'MIXED_SERVICE: Layanan pada tanggal tersebut tidak memenuhi aturan harian.';
  end if;
  select coalesce(sum(case when attendance_code='hangus' then scheduled_duration_minutes
                         when attendance_code in ('hadir','ganti') then duration_minutes else 0 end),0)
    into total_minutes from public.sessions
    where client_id=new.client_id and service_date=new.service_date and id<>new.id and deleted_at is null;
  effective_minutes:=case when new.attendance_code='hangus' then new.scheduled_duration_minutes
    when new.attendance_code in ('hadir','ganti') then new.duration_minutes else 0 end;
  if total_minutes+effective_minutes>120 then raise exception 'DAILY_LIMIT: Durasi harian melebihi 120 menit.'; end if;
  return new;
end;
$$;

drop trigger trg_sessions_before_insert on public.sessions;
drop trigger trg_sessions_before_update on public.sessions;
drop function public.sessions_before_insert();
drop function public.sessions_before_update();
drop function public.validate_session_target(uuid,uuid,uuid,text,integer);
create trigger phase3_session_guard before insert or update or delete on public.sessions
  for each row execute function public.phase3_session_guard();

create function public.phase3_price_session(p_session_id uuid,p_bill_overtime boolean,p_reset_rate boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
  p public.packages;
  t public.service_catalog;
  b public.package_billing;
  previous public.session_billing;
  locked_rate integer;
  unit text;
  extra_rate integer;
  tolerance integer;
  base_minutes integer;
  billed_minutes integer;
  value bigint := 0;
  extra bigint := 0;
  billed boolean;
begin
  select * into s from public.sessions where id=p_session_id;
  if s.deleted_at is not null then return; end if;
  select * into p from public.packages where id=s.package_id;
  select * into b from public.package_billing where package_id=s.package_id;
  select * into t from public.service_catalog where id=s.service_type_id;
  select * into previous from public.session_billing where session_id=s.id;

  if t.category='evaluasi' and t.id<>p.service_type_id then
    locked_rate:=case when p_reset_rate then t.rate else coalesce(previous.unit_price,t.rate) end;
    unit:='per_sesi';
  else
    locked_rate:=b.unit_rate;
    unit:=b.billing_unit;
    extra_rate:=b.overtime_rate_per_minute;
    tolerance:=b.tolerance_minutes;
  end if;
  if p_bill_overtime is true and (t.category<>'konseling' or s.status<>'verified'
    or s.attendance_code not in ('hadir','ganti') or coalesce(s.overtime_minutes,0)=0) then
    raise exception 'INVALID_OVERTIME: Konfirmasi hanya untuk kelebihan menit konseling terverifikasi.';
  end if;
  billed:=t.category='konseling' and s.status='verified' and s.attendance_code in ('hadir','ganti')
    and coalesce(s.overtime_minutes,0)>0 and coalesce(p_bill_overtime,previous.overtime_billed,false);
  base_minutes:=coalesce(p.duration_minutes,t.standard_duration_minutes,s.scheduled_duration_minutes,s.duration_minutes);
  billed_minutes:=case when billed then greatest(base_minutes,s.duration_minutes) else base_minutes end;
  if t.billable and s.status='verified' and s.attendance_code in ('hadir','ganti','hangus') then
    value:=public.billing_session_charge(unit,locked_rate,extra_rate,tolerance,base_minutes);
    if billed then
      -- Honor the reported excess, capped by the additional actual duration.
      extra:=greatest(0,public.billing_session_charge(unit,locked_rate,extra_rate,tolerance,
        least(billed_minutes,base_minutes+s.overtime_minutes))-value);
    end if;
  end if;
  insert into public.session_billing(session_id,unit_price,billed_duration_minutes,overtime_billed,session_value,overtime_charge)
    values(s.id,locked_rate,billed_minutes,billed,value+extra,extra)
    on conflict (session_id) do update set unit_price=excluded.unit_price,
      billed_duration_minutes=excluded.billed_duration_minutes,overtime_billed=excluded.overtime_billed,
      session_value=excluded.session_value,overtime_charge=excluded.overtime_charge;
end;
$$;

create function public.phase3_session_charge_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.phase3_price_session(new.id,null,tg_op='INSERT' or old.service_type_id<>new.service_type_id
    or old.package_id is distinct from new.package_id);
  return null;
end;
$$;
create trigger phase3_session_charge after insert or update on public.sessions
  for each row execute function public.phase3_session_charge_trigger();

create function public.phase3_session_audit(p_before public.sessions,p_after public.sessions,p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
declare payload jsonb;
begin
  insert into public.session_revisions(session_id,kind,changed_by,"before","after")
    values(p_after.id,p_kind,auth.uid(),to_jsonb(p_before),to_jsonb(p_after));
  if p_kind in ('verify','record','correct','link') then
    payload:=jsonb_build_object('before',to_jsonb(p_before)-'admin_note','after',to_jsonb(p_after)-'admin_note');
    insert into public.notifications(recipient_id,session_id,kind,payload)
    values(p_after.therapist_id,p_after.id,case when p_kind in ('verify','record') then 'session_verified'
      else 'session_corrected' end,payload);
    if p_kind='correct' and p_before.therapist_id<>p_after.therapist_id then
      insert into public.notifications(recipient_id,session_id,kind,payload)
        values(p_before.therapist_id,p_after.id,'session_corrected',payload);
    end if;
  end if;
end;
$$;

create function public.phase3_get_session(p_session_id uuid,p_expected_updated_at timestamptz,p_own boolean)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare s public.sessions;
begin
  perform public.phase3_lock();
  select * into s from public.sessions where id=p_session_id and deleted_at is null
    and (not p_own or therapist_id=auth.uid());
  if not found then raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.'; end if;
  if p_own and s.status<>'pending' then raise exception 'SESSION_NOT_PENDING: Sesi sudah diperiksa.'; end if;
  if s.updated_at is distinct from p_expected_updated_at then raise exception 'SESSION_CONFLICT: Muat ulang sesi.'; end if;
  return s;
end;
$$;

create function public.submit_session(p_session_id uuid,p_package_id uuid,p_client_id uuid,p_service_type_id uuid,
  p_service_date date,p_duration_minutes integer,p_attendance_code text default 'hadir',
  p_overtime_minutes integer default null,p_replaces_session_id uuid default null)
returns public.therapist_sessions language plpgsql security definer set search_path = '' as $$
declare result public.therapist_sessions;
begin
  perform public.phase3_require_therapist();
  insert into public.sessions(id,package_id,therapist_id,client_id,service_type_id,service_date,duration_minutes,
    attendance_code,overtime_minutes,replaces_session_id)
  values(p_session_id,p_package_id,auth.uid(),p_client_id,p_service_type_id,p_service_date,p_duration_minutes,
    p_attendance_code,p_overtime_minutes,p_replaces_session_id);
  select * into result from public.therapist_sessions where id=p_session_id;
  return result;
end;
$$;

create function public.update_pending_session(p_session_id uuid,p_expected_updated_at timestamptz,
  p_service_date date,p_duration_minutes integer,p_attendance_code text default null,
  p_overtime_minutes integer default null,p_replaces_session_id uuid default null)
returns public.therapist_sessions language plpgsql security definer set search_path = '' as $$
declare previous public.sessions; changed public.sessions; result public.therapist_sessions;
begin
  perform public.phase3_require_therapist();
  previous:=public.phase3_get_session(p_session_id,p_expected_updated_at,true);
  update public.sessions set service_date=p_service_date,duration_minutes=p_duration_minutes,
    attendance_code=coalesce(p_attendance_code,previous.attendance_code),
    overtime_minutes=p_overtime_minutes,replaces_session_id=p_replaces_session_id
    where id=p_session_id returning * into changed;
  perform public.phase3_session_audit(previous,changed,'therapist_edit');
  select * into result from public.therapist_sessions where id=p_session_id;
  return result;
end;
$$;

create function public.delete_pending_session(p_session_id uuid,p_expected_updated_at timestamptz)
returns public.therapist_sessions language plpgsql security definer set search_path = '' as $$
declare previous public.sessions; changed public.sessions; result public.therapist_sessions;
begin
  perform public.phase3_require_therapist();
  previous:=public.phase3_get_session(p_session_id,p_expected_updated_at,true);
  update public.sessions set deleted_at=clock_timestamp(),deleted_by=auth.uid()
    where id=p_session_id returning * into changed;
  perform public.phase3_session_audit(previous,changed,'therapist_delete');
  result:=jsonb_populate_record(null::public.therapist_sessions,to_jsonb(changed));
  return result;
end;
$$;

create function public.admin_record_session(p_session_id uuid,p_package_id uuid,p_therapist_id uuid,
  p_client_id uuid,p_service_type_id uuid,p_service_date date,p_duration_minutes integer,p_attendance_code text,
  p_overtime_minutes integer default null,p_overtime_billed boolean default false,
  p_replaces_session_id uuid default null,p_admin_note text default null)
returns public.admin_sessions language plpgsql security definer set search_path = '' as $$
declare changed public.sessions; result public.admin_sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  insert into public.sessions(id,package_id,therapist_id,client_id,service_type_id,service_date,duration_minutes,
    attendance_code,status,overtime_minutes,replaces_session_id,admin_note)
  values(p_session_id,p_package_id,p_therapist_id,p_client_id,p_service_type_id,p_service_date,p_duration_minutes,
    p_attendance_code,'verified',p_overtime_minutes,p_replaces_session_id,p_admin_note) returning * into changed;
  perform public.phase3_price_session(changed.id,p_overtime_billed);
  perform public.phase3_session_audit(null,changed,'record');
  select * into result from public.admin_sessions where id=changed.id;
  return result;
end;
$$;

create function public.admin_correct_session(p_session_id uuid,p_expected_updated_at timestamptz,p_therapist_id uuid,
  p_package_id uuid,p_service_type_id uuid,p_service_date date,p_duration_minutes integer,p_attendance_code text default null,
  p_overtime_minutes integer default null,p_overtime_billed boolean default null,
  p_replaces_session_id uuid default null,p_admin_note text default null)
returns public.admin_sessions language plpgsql security definer set search_path = '' as $$
declare previous public.sessions; changed public.sessions; result public.admin_sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  previous:=public.phase3_get_session(p_session_id,p_expected_updated_at,false);
  update public.sessions set therapist_id=p_therapist_id,package_id=p_package_id,service_type_id=p_service_type_id,
    service_date=p_service_date,duration_minutes=p_duration_minutes,attendance_code=coalesce(p_attendance_code,previous.attendance_code),
    overtime_minutes=coalesce(p_overtime_minutes,previous.overtime_minutes),
    replaces_session_id=coalesce(p_replaces_session_id,previous.replaces_session_id),
    admin_note=coalesce(p_admin_note,previous.admin_note)
    where id=p_session_id returning * into changed;
  perform public.phase3_price_session(changed.id,p_overtime_billed);
  perform public.phase3_session_audit(previous,changed,'correct');
  select * into result from public.admin_sessions where id=changed.id;
  return result;
end;
$$;

create function public.admin_verify_session(p_session_id uuid,p_expected_updated_at timestamptz,p_overtime_billed boolean default null)
returns public.admin_sessions language plpgsql security definer set search_path = '' as $$
declare previous public.sessions; changed public.sessions; result public.admin_sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  previous:=public.phase3_get_session(p_session_id,p_expected_updated_at,false);
  if previous.status='verified' then raise exception 'SESSION_ALREADY_VERIFIED: Sesi sudah diverifikasi.'; end if;
  update public.sessions set status='verified' where id=p_session_id returning * into changed;
  perform public.phase3_price_session(changed.id,p_overtime_billed);
  perform public.phase3_session_audit(previous,changed,'verify');
  select * into result from public.admin_sessions where id=changed.id;
  return result;
end;
$$;

create function public.admin_link_session_to_package(p_session_id uuid,p_expected_updated_at timestamptz,p_package_id uuid)
returns public.admin_sessions language plpgsql security definer set search_path = '' as $$
declare previous public.sessions; changed public.sessions; result public.admin_sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  previous:=public.phase3_get_session(p_session_id,p_expected_updated_at,false);
  update public.sessions set package_id=p_package_id where id=p_session_id returning * into changed;
  perform public.phase3_session_audit(previous,changed,'link');
  select * into result from public.admin_sessions where id=changed.id;
  return result;
end;
$$;

create or replace function public.mark_notifications_read(ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  perform public.phase3_require_therapist();
  update public.notifications set read_at=clock_timestamp()
    where recipient_id=(select auth.uid()) and id=any(ids) and read_at is null;
  get diagnostics changed=row_count;
  return changed;
end;
$$;

-- Payments: one transfer split over packages of the same client (R9).
create function public.phase3_payment_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op<>'INSERT' then perform public.phase3_assert_open(old.received_on); end if;
  if tg_op='DELETE' then raise exception 'FORBIDDEN: Pembayaran tidak dihapus, gunakan void.'; end if;
  perform public.phase3_assert_open(new.received_on);
  if tg_op='UPDATE' then
    new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
  end if;
  return new;
end;
$$;
create trigger phase3_payment_guard before insert or update or delete on public.package_payments
  for each row execute function public.phase3_payment_guard();
create trigger phase3_legacy_payment_guard before update or delete on public.payments
  for each row execute function public.phase3_payment_guard();
create function public.phase3_allocation_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.phase3_assert_open((select received_on from public.package_payments
    where id=case when tg_op='INSERT' then new.payment_id else old.payment_id end));
  if tg_op<>'INSERT' then raise exception 'FORBIDDEN: Alokasi tidak diubah, gunakan void.'; end if;
  return new;
end;
$$;
create trigger phase3_allocation_guard before insert or update or delete on public.package_payment_allocations
  for each row execute function public.phase3_allocation_guard();

create function public.phase3_payment_json(p_payment_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(y)||jsonb_build_object('allocations',coalesce((select jsonb_agg(jsonb_build_object(
      'package_id',a.package_id,'amount',a.amount) order by a.package_id)
    from public.package_payment_allocations a where a.payment_id=y.id),'[]'::jsonb))
  from public.package_payments y where y.id=p_payment_id;
$$;

create function public.record_package_payment(p_payment_id uuid,p_client_id uuid,p_received_on date,
  p_amount integer,p_method text,p_note text,p_allocations jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item jsonb; total bigint := 0; package_ids uuid[] := '{}'; pkg uuid; amount numeric;
begin
  if not public.phase3_staff() then raise exception 'FORBIDDEN: Memerlukan admin/finance aktif.'; end if;
  if p_amount is null or p_amount<=0 then raise exception 'INVALID_AMOUNT: Nominal harus positif.'; end if;
  if p_method is null or p_method not in ('tunai','transfer','lainnya') then
    raise exception 'INVALID_PAYMENT_METHOD: Metode pembayaran tidak dikenal.';
  end if;
  if p_received_on is null or not isfinite(p_received_on) then
    raise exception 'INVALID_AMOUNT: Tanggal bayar tidak valid.';
  end if;
  if not exists(select 1 from public.clients where id=p_client_id) then
    raise exception 'INVALID_CLIENT: Klien tidak ditemukan.';
  end if;
  perform public.phase3_assert_open(p_received_on);
  if p_allocations is null or jsonb_typeof(p_allocations)<>'array' or jsonb_array_length(p_allocations)=0 then
    raise exception 'ALLOCATION_MISMATCH: Jumlah pembagian harus sama dengan nominal transfer.';
  end if;
  for item in select value from jsonb_array_elements(p_allocations) loop
    begin
      pkg:=(item->>'package_id')::uuid;
      amount:=(item->>'amount')::numeric;
    exception when others then
      raise exception 'INVALID_ALLOCATION: Pembagian tidak valid.';
    end;
    if pkg is null or amount is null or amount<=0 or amount<>trunc(amount) or amount>2147483647
      or pkg=any(package_ids)
      or not exists(select 1 from public.packages where id=pkg and client_id=p_client_id) then
      raise exception 'INVALID_ALLOCATION: Pembagian tidak valid.';
    end if;
    package_ids:=package_ids||pkg;
    total:=total+amount::bigint;
  end loop;
  if total<>p_amount then
    raise exception 'ALLOCATION_MISMATCH: Jumlah pembagian harus sama dengan nominal transfer.';
  end if;
  insert into public.package_payments(id,client_id,received_on,amount,method,note,recorded_by)
    values(p_payment_id,p_client_id,p_received_on,p_amount,p_method,nullif(btrim(p_note),''),auth.uid());
  insert into public.package_payment_allocations(payment_id,package_id,amount)
    select p_payment_id,(e->>'package_id')::uuid,(e->>'amount')::integer from jsonb_array_elements(p_allocations) e;
  return public.phase3_payment_json(p_payment_id);
end;
$$;

create function public.void_payment(p_payment_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare legacy public.payments;
begin
  if not public.phase3_staff() then raise exception 'FORBIDDEN: Memerlukan admin/finance aktif.'; end if;
  if p_reason is null or btrim(p_reason)='' then raise exception 'VOID_REASON_REQUIRED: Alasan wajib diisi.'; end if;
  perform public.phase3_lock();
  if exists(select 1 from public.package_payments where id=p_payment_id) then
    if (select voided_at from public.package_payments where id=p_payment_id) is not null then
      raise exception 'PAYMENT_ALREADY_VOIDED: Pembayaran sudah dibatalkan.';
    end if;
    update public.package_payments set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=btrim(p_reason)
      where id=p_payment_id;
    return public.phase3_payment_json(p_payment_id);
  end if;
  select * into legacy from public.payments where id=p_payment_id;
  if not found then raise exception 'PAYMENT_NOT_FOUND: Pembayaran tidak ditemukan.'; end if;
  if legacy.voided_at is not null then raise exception 'PAYMENT_ALREADY_VOIDED: Pembayaran sudah dibatalkan.'; end if;
  update public.payments set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=btrim(p_reason)
    where id=p_payment_id returning * into legacy;
  return to_jsonb(legacy);
end;
$$;

-- Closing (R13) and adjustments (A8).
create function public.phase3_today() returns date language sql stable set search_path = '' as $$
  select (clock_timestamp() at time zone 'Asia/Jakarta')::date;
$$;
create function public.admin_close_month(p_month date,p_note text default null)
returns public.month_closings language plpgsql security definer set search_path = '' as $$
declare result public.month_closings;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.phase3_check_month(p_month);
  perform public.phase3_lock();
  if exists(select 1 from public.month_closings where month=p_month) then
    raise exception 'MONTH_ALREADY_CLOSED: Bulan sudah ditutup.';
  end if;
  if (p_month+interval '1 month')::date>public.phase3_today() then
    raise exception 'MONTH_NOT_ENDED: Bulan belum berakhir.';
  end if;
  if exists(select 1 from public.sessions where status='pending' and deleted_at is null
    and service_date>=p_month and service_date<(p_month+interval '1 month')::date) then
    raise exception 'MONTH_HAS_PENDING: Masih ada sesi menunggu verifikasi.';
  end if;
  insert into public.month_closings(month,closed_by,note) values(p_month,auth.uid(),nullif(btrim(p_note),''))
    returning * into result;
  return result;
end;
$$;
create function public.admin_create_adjustment(p_adjustment_id uuid,p_referenced_month date,p_target_type text,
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
  elsif p_target_type='package' then
    select id into pkg from public.packages where id=p_target_id;
  elsif p_target_type='payment' then
    -- A cash correction must land on exactly one package.
    select min(package_id::text)::uuid into pkg from public.package_payment_allocations
      where payment_id=p_target_id having count(*)=1;
  end if;
  if p_target_type<>'other' and pkg is null then
    raise exception 'INVALID_ADJUSTMENT: Target adjustment tidak ditemukan atau tidak memiliki satu paket.';
  end if;
  insert into public.adjustments(id,effective_month,referenced_month,target_type,target_id,package_id,
    amount_delta,reason,created_by)
  values(p_adjustment_id,effective,p_referenced_month,p_target_type,p_target_id,pkg,p_amount_delta,
    btrim(p_reason),auth.uid()) returning * into result;
  return result;
end;
$$;

-- Reports (R10, R11, R15). Money totals live in SQL only.
create function public.phase3_require_staff() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.phase3_staff() then raise exception 'FORBIDDEN: Memerlukan admin/finance aktif.'; end if;
end;
$$;
create function public.phase3_work_minutes(p_code text,p_duration integer,p_scheduled integer) returns integer
language sql immutable set search_path = '' as $$
  select case when p_code in ('hadir','ganti') then coalesce(p_duration,0)
              when p_code='hangus' then coalesce(p_scheduled,0) else 0 end;
$$;
-- Dated money events per package. kind: rec = recognized revenue, cash = cash in.
create function public.phase3_package_events() returns table(package_id uuid,event_date date,kind text,
  label text,amount bigint,extra bigint,ref_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.package_id,s.service_date,'rec','sesi:'||t.code||':'||s.attendance_code,v.session_value,
    case when s.service_type_id=p.service_type_id then v.overtime_charge else v.session_value end,s.id
  from public.sessions s join public.session_billing v on v.session_id=s.id
  join public.packages p on p.id=s.package_id join public.service_types t on t.id=s.service_type_id
  where s.status='verified' and s.deleted_at is null and v.session_value<>0
  union all
  select b.package_id,p.start_month,'rec','registrasi',b.registration_fee::bigint,0,p.id
  from public.package_billing b join public.packages p on p.id=b.package_id where b.registration_fee<>0
  union all
  select p.id,p.stopped_on,'rec','hangus_berhenti',p.forfeited_sessions::bigint*(b.base_total/p.quota),0,p.id
  from public.packages p join public.package_billing b on b.package_id=p.id
  where p.stopped_on is not null and p.forfeited_sessions>0
  union all
  select a.package_id,a.effective_month,case when a.target_type='payment' then 'cash' else 'rec' end,
    'adjustment:'||a.reason,a.amount_delta::bigint,0,a.id
  from public.adjustments a where a.package_id is not null
  union all
  select a.package_id,y.received_on,'cash','pembayaran:'||y.method,a.amount::bigint,0,y.id
  from public.package_payment_allocations a join public.package_payments y on y.id=a.payment_id
  where y.voided_at is null;
$$;
create function public.phase3_used_until(p_package_id uuid,p_end date) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.sessions s join public.service_types t on t.id=s.service_type_id
  where s.package_id=p_package_id and s.status='verified' and s.deleted_at is null and t.consumes_quota
    and s.attendance_code in ('hadir','ganti','hangus') and s.service_date<p_end;
$$;

create function public.report_finance_month(p_month date) returns jsonb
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
      greatest(0,p.quota-public.phase3_used_until(p.id,m_end)
        -case when p.stopped_on<m_end then p.forfeited_sessions else 0 end) as remaining_quota
    from public.packages p join public.package_billing b on b.package_id=p.id
    join public.clients c on c.id=p.client_id
    left join public.phase3_package_events() e on e.package_id=p.id
    where p.start_month<m_end
    group by p.id,c.name,b.base_total,b.registration_fee),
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

create function public.report_client_ledger(p_client_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform public.phase3_require_staff();
  select coalesce(jsonb_agg(jsonb_build_object('date',event_date,'kind',kind,'package_id',package_id,
      'description',label,'debit',debit,'credit',credit,'balance',balance,'ref_id',ref_id)
      order by package_id,event_date,ord,ref_id),'[]'::jsonb)
  into result from (
    select e.package_id,e.event_date,e.label,e.ref_id,
      case when e.kind='rec' then split_part(e.label,':',1) else 'pembayaran' end as kind,
      case when e.kind='rec' then e.amount else 0 end as debit,
      case when e.kind='cash' then e.amount else 0 end as credit,
      case when e.kind='rec' then 0 else 1 end as ord,
      sum(case when e.kind='rec' then e.amount else -e.amount end)
        over (partition by e.package_id order by e.event_date,case when e.kind='rec' then 0 else 1 end,e.ref_id
              rows unbounded preceding) as balance
    from public.phase3_package_events() e join public.packages p on p.id=e.package_id
    where p.client_id=p_client_id) x;
  return result;
end;
$$;

create function public.report_attendance_summary(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m_end date; rows jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  m_end:=(p_month+interval '1 month')::date;
  select coalesce(jsonb_agg(jsonb_build_object('therapist_id',therapist_id,'therapist_name',therapist_name,
      'client_id',client_id,'client_name',client_name,'package_id',package_id,'hadir',hadir,'izin',izin,
      'ganti',ganti,'hutang',hutang,'hangus',hangus,'quota',quota,'remaining',remaining)
      order by therapist_name,client_name,package_id),'[]'::jsonb)
  into rows from (
    select s.therapist_id,pr.display_name as therapist_name,s.client_id,c.name as client_name,s.package_id,
      count(*) filter (where s.attendance_code='hadir') as hadir,
      count(*) filter (where s.attendance_code='izin') as izin,
      count(*) filter (where s.attendance_code='ganti') as ganti,
      count(*) filter (where s.attendance_code='hutang') as hutang,
      count(*) filter (where s.attendance_code='hangus') as hangus,
      max(p.quota) as quota,
      max(greatest(0,p.quota-public.phase3_used_until(p.id,m_end)
        -case when p.stopped_on<m_end then p.forfeited_sessions else 0 end)) as remaining
    from public.sessions s join public.profiles pr on pr.id=s.therapist_id
    join public.clients c on c.id=s.client_id left join public.packages p on p.id=s.package_id
    where s.status='verified' and s.deleted_at is null and s.service_date>=p_month and s.service_date<m_end
    group by s.therapist_id,pr.display_name,s.client_id,c.name,s.package_id) x;
  return jsonb_build_object('month',p_month,'rows',rows,'totals',jsonb_build_object(
    'hadir',coalesce((select sum((r->>'hadir')::int) from jsonb_array_elements(rows) r),0),
    'izin',coalesce((select sum((r->>'izin')::int) from jsonb_array_elements(rows) r),0),
    'ganti',coalesce((select sum((r->>'ganti')::int) from jsonb_array_elements(rows) r),0),
    'hutang',coalesce((select sum((r->>'hutang')::int) from jsonb_array_elements(rows) r),0),
    'hangus',coalesce((select sum((r->>'hangus')::int) from jsonb_array_elements(rows) r),0)));
end;
$$;

create function public.report_therapist_hours(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  select coalesce(jsonb_agg(jsonb_build_object('therapist_id',therapist_id,'therapist_name',therapist_name,
      'weekday_minutes',weekday,'saturday_minutes',saturday,'sunday_minutes',sunday,
      'total_minutes',weekday+saturday+sunday) order by therapist_name),'[]'::jsonb)
  into result from (
    select s.therapist_id,pr.display_name as therapist_name,
      coalesce(sum(m) filter (where extract(isodow from s.service_date)<6),0) as weekday,
      coalesce(sum(m) filter (where extract(isodow from s.service_date)=6),0) as saturday,
      coalesce(sum(m) filter (where extract(isodow from s.service_date)=7),0) as sunday
    from public.sessions s join public.profiles pr on pr.id=s.therapist_id
    cross join lateral (select public.phase3_work_minutes(s.attendance_code,s.duration_minutes,
      s.scheduled_duration_minutes) as m) w
    where s.status='verified' and s.deleted_at is null
      and s.service_date>=p_month and s.service_date<(p_month+interval '1 month')::date
    group by s.therapist_id,pr.display_name) x;
  return result;
end;
$$;

create function public.report_therapist_discrepancy(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m_end date; result jsonb;
begin
  perform public.phase3_require_staff();
  perform public.phase3_check_month(p_month);
  m_end:=(p_month+interval '1 month')::date;
  with parts as (
    select s.submitted_by as therapist_id,s.id,s.reported_service_date as service_date,s.client_id,
      public.phase3_work_minutes(s.reported_attendance_code,s.reported_duration_minutes,null) as reported,0 as admin,
      s.status,true as has_report
    from public.sessions s where s.deleted_at is null and s.reported_at is not null
      and s.reported_service_date>=p_month and s.reported_service_date<m_end
    union all
    select s.therapist_id,s.id,s.service_date,s.client_id,0,
      public.phase3_work_minutes(s.attendance_code,s.duration_minutes,s.scheduled_duration_minutes),
      s.status,s.reported_at is not null
    from public.sessions s where s.deleted_at is null and s.status='verified'
      and s.service_date>=p_month and s.service_date<m_end),
  per_session as (
    select therapist_id,id,min(service_date) as service_date,min(client_id::text)::uuid as client_id,
      sum(reported)::integer as reported,sum(admin)::integer as admin,
      case when not bool_or(has_report) then 'tanpa laporan terapis'
           when bool_and(status='pending') then 'menunggu verifikasi'
           when sum(reported)=sum(admin) then 'sesuai' else 'dikoreksi' end as label
    from parts group by therapist_id,id)
  select coalesce(jsonb_agg(t order by t->>'therapist_name'),'[]'::jsonb) into result from (
    select jsonb_build_object('therapist_id',ps.therapist_id,'therapist_name',pr.display_name,
      'reported_minutes',sum(ps.reported),'admin_minutes',sum(ps.admin),
      'difference_minutes',sum(ps.admin)-sum(ps.reported),
      'sessions',jsonb_agg(jsonb_build_object('session_id',ps.id,'service_date',ps.service_date,
        'client_id',ps.client_id,'reported_minutes',ps.reported,'admin_minutes',ps.admin,'label',ps.label)
        order by ps.service_date,ps.id)) as t
    from per_session ps join public.profiles pr on pr.id=ps.therapist_id
    group by ps.therapist_id,pr.display_name) x;
  return result;
end;
$$;

-- Function privileges: nothing is executable by default; grant the public contract only.
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function
  public.is_active_admin(),public.is_active_therapist(),public.is_active_finance(),
  public.has_own_session_for_client(uuid),public.has_own_session_for_service(uuid),
  public.has_own_session_for_profile(uuid),
  public.phase3_staff(),public.phase3_assigned(uuid),public.phase3_remaining(uuid),
  public.billing_hourly_charge(integer,integer,integer,integer),
  public.billing_session_charge(text,integer,integer,integer,integer),
  public.assert_active_account(),
  public.admin_save_service_type(uuid,text,text,text,text,integer,integer,integer,integer,boolean,boolean,boolean),
  public.admin_create_package(uuid,uuid,uuid,integer,integer,date),
  public.admin_stop_package(uuid,date,timestamptz),
  public.admin_bulk_schedule(uuid,uuid,integer,date[]),
  public.admin_move_schedule(uuid,date,timestamptz),
  public.submit_session(uuid,uuid,uuid,uuid,date,integer,text,integer,uuid),
  public.update_pending_session(uuid,timestamptz,date,integer,text,integer,uuid),
  public.delete_pending_session(uuid,timestamptz),
  public.admin_record_session(uuid,uuid,uuid,uuid,uuid,date,integer,text,integer,boolean,uuid,text),
  public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer,text,integer,boolean,uuid,text),
  public.admin_verify_session(uuid,timestamptz,boolean),
  public.admin_link_session_to_package(uuid,timestamptz,uuid),
  public.mark_notifications_read(uuid[]),
  public.record_package_payment(uuid,uuid,date,integer,text,text,jsonb),
  public.void_payment(uuid,text),
  public.admin_close_month(date,text),
  public.admin_create_adjustment(uuid,date,text,uuid,integer,text,date),
  public.report_finance_month(date),public.report_client_ledger(uuid),
  public.report_attendance_summary(date),public.report_therapist_hours(date),
  public.report_therapist_discrepancy(date)
to authenticated;
