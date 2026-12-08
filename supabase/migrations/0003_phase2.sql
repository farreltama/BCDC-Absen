-- Phase 2. Legacy prices default to zero because historical prices are unknown.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','terapis','finance'));
alter table public.profiles add column username text;
alter table public.profiles add column job_title text;
alter table public.profiles add column discipline text;
-- Backfill only new columns, preserving the original business audit timestamps.
alter table public.profiles disable trigger trg_profiles_updated_at;
update public.profiles set username = replace(id::text, '-', '');
alter table public.profiles enable trigger trg_profiles_updated_at;
alter table public.profiles alter column username set not null;
alter table public.profiles add constraint profiles_username_check check (username ~ '^[a-z0-9._-]{3,32}$');
alter table public.profiles add constraint profiles_username_key unique (username);
alter table public.service_types add column code text;
alter table public.service_types add column price_per_session integer not null default 0 check (price_per_session >= 0);
alter table public.service_types disable trigger trg_service_types_updated_at;
update public.service_types set code = 'LEGACY_' || replace(id::text, '-', '');
alter table public.service_types enable trigger trg_service_types_updated_at;
alter table public.service_types alter column code set not null;
alter table public.service_types add constraint service_types_code_check check (code = trim(code) and length(code) between 1 and 40);
create unique index clients_normalized_name_key on public.clients (lower(trim(name)));
create unique index service_types_normalized_name_key on public.service_types (lower(trim(name)));
create unique index service_types_code_key on public.service_types (lower(code));

-- Disable only the immutable-row trigger while backfilling pre-Phase-2 sessions.
alter table public.sessions disable trigger trg_sessions_before_update;
alter table public.sessions add column attendance_code text not null default 'hadir'
  check (attendance_code in ('hadir','ganti','hutang','izin','hangus'));
alter table public.sessions add column unit_price integer not null default 0 check (unit_price >= 0);
alter table public.sessions add column admin_note text;
alter table public.sessions drop constraint sessions_duration_minutes_check;
alter table public.sessions add constraint sessions_duration_minutes_check check (
  (attendance_code in ('hadir','ganti','hutang') and duration_minutes > 0)
  or (attendance_code in ('izin','hangus') and duration_minutes >= 0));
alter table public.sessions enable trigger trg_sessions_before_update;

create table public.client_schedules (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  weekday integer not null check (weekday between 1 and 6),
  service_type_id uuid not null references public.service_types(id),
  therapist_id uuid references public.profiles(id),
  start_time time,
  valid_from date not null,
  valid_to date check (valid_to >= valid_from),
  created_by uuid not null default auth.uid() references public.profiles(id),
  updated_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create table public.session_revisions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id),
  kind text not null check (kind in ('correct','verify','record')),
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default clock_timestamp(),
  "before" jsonb,
  "after" jsonb not null
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id),
  session_id uuid not null references public.sessions(id),
  kind text not null check (kind in ('session_corrected','session_verified')),
  payload jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz
);
create table public.payments (
  id uuid primary key,
  client_id uuid not null references public.clients(id),
  billing_month date not null check (extract(day from billing_month) = 1),
  received_on date not null,
  amount integer not null check (amount > 0),
  method text not null check (method in ('tunai','transfer','lainnya')),
  note text,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text,
  constraint payments_void_consistency check (
    (voided_at is null and voided_by is null and void_reason is null)
    or (voided_at is not null and voided_by is not null and length(trim(void_reason)) > 0 and void_reason is not null))
);
create index sessions_client_month_idx on public.sessions(client_id,service_date);
create index sessions_service_month_idx on public.sessions(service_type_id,service_date);
create index sessions_submitted_by_idx on public.sessions(submitted_by);
create index sessions_verified_by_idx on public.sessions(verified_by);
create index sessions_updated_by_idx on public.sessions(updated_by);
create index schedules_client_dates_idx on public.client_schedules(client_id,valid_from,valid_to);
create index schedules_therapist_idx on public.client_schedules(therapist_id);
create index revisions_session_idx on public.session_revisions(session_id,changed_at);
create index notifications_recipient_idx on public.notifications(recipient_id,read_at,created_at desc);
create index notifications_session_idx on public.notifications(session_id);
create index payments_client_month_idx on public.payments(client_id,billing_month);
create index payments_month_idx on public.payments(billing_month,received_on);

create function public.is_active_finance()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'finance' and is_active);
$$;

create function public.guard_admin_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.is_active then
    if tg_op = 'DELETE' or new.role <> 'admin' or not new.is_active then
      if old.id = auth.uid() then raise exception 'ADMIN_SELF_PROTECTED: Admin tidak dapat menonaktifkan atau menurunkan dirinya.'; end if;
      -- Lock the surviving candidates too. Concurrent changes either serialize
      -- or abort with a serialization/deadlock error instead of removing all admins.
      perform id from public.profiles where role = 'admin' and is_active order by id for update;
      if not exists (select 1 from public.profiles where role = 'admin' and is_active and id <> old.id) then
        raise exception 'LAST_ADMIN: Admin aktif terakhir wajib dipertahankan.';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger trg_guard_admin before update or delete on public.profiles
for each row execute function public.guard_admin_profile();

create function public.schedule_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.therapist_id is not null and not exists (
    select 1 from public.profiles where id = new.therapist_id and role = 'terapis' and is_active
  ) then raise exception 'INVALID_THERAPIST: Jadwal memerlukan terapis aktif.'; end if;
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := clock_timestamp(); new.updated_at := new.created_at;
  else
    new.created_by := old.created_by; new.created_at := old.created_at;
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  end if;
  return new;
end;
$$;
create trigger trg_schedule_audit before insert or update on public.client_schedules
for each row execute function public.schedule_audit();

create or replace function public.sessions_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.submitted_by := auth.uid(); new.updated_by := auth.uid();
  new.status := 'pending'; new.verified_by := null; new.verified_at := null;
  new.created_at := clock_timestamp(); new.updated_at := new.created_at;
  select price_per_session into new.unit_price from public.service_types where id = new.service_type_id;
  if public.is_active_therapist() then
    if new.attendance_code not in ('hadir','ganti') then raise exception 'INVALID_ATTENDANCE_CODE: Terapis hanya dapat mencatat hadir/ganti.'; end if;
    if new.service_date > (clock_timestamp() at time zone 'Asia/Jakarta')::date then
      raise exception 'FUTURE_SERVICE_DATE: Sesi dicatat setelah diberikan.';
    end if;
  end if;
  return new;
end;
$$;
create or replace function public.sessions_before_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'verified' then raise exception 'SESSION_ALREADY_VERIFIED: Sesi hanya-baca.'; end if;
  new.id := old.id; new.submitted_by := old.submitted_by; new.created_at := old.created_at;
  new.updated_by := auth.uid();
  new.updated_at := greatest(clock_timestamp(),old.updated_at + interval '1 microsecond');
  new.unit_price := old.unit_price;
  if new.service_type_id <> old.service_type_id then
    select price_per_session into new.unit_price from public.service_types where id = new.service_type_id;
  end if;
  if new.status = 'verified' then
    new.verified_by := auth.uid(); new.verified_at := clock_timestamp();
  else new.verified_by := null; new.verified_at := null; end if;
  return new;
end;
$$;

-- Internal helpers have no client EXECUTE grant.
create function public.validate_session_target(p_therapist_id uuid,p_client_id uuid,p_service_type_id uuid,
  p_attendance_code text,p_duration_minutes integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = p_therapist_id and role = 'terapis' and is_active) then
    raise exception 'INVALID_THERAPIST: Terapis harus aktif.'; end if;
  if not exists (select 1 from public.clients where id = p_client_id and is_active) then
    raise exception 'INVALID_CLIENT: Klien harus aktif.'; end if;
  if not exists (select 1 from public.service_types where id = p_service_type_id and is_active) then
    raise exception 'INVALID_SERVICE_TYPE: Layanan harus aktif.'; end if;
  if not exists (select 1 from public.therapist_clients where therapist_id = p_therapist_id and client_id = p_client_id) then
    raise exception 'INVALID_ASSIGNMENT: Klien harus ditugaskan ke terapis.'; end if;
  if p_attendance_code is null or p_attendance_code not in ('hadir','ganti','hutang','izin','hangus') then
    raise exception 'INVALID_ATTENDANCE_CODE: Kode tidak valid.'; end if;
  if p_duration_minutes is null or p_duration_minutes < 0 or
    (p_attendance_code in ('hadir','ganti','hutang') and p_duration_minutes = 0) then
    raise exception 'INVALID_DURATION: Durasi tidak sesuai kode.'; end if;
end;
$$;
create function public.lock_pending_session(p_session_id uuid,p_expected_updated_at timestamptz)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v_row public.sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  select * into v_row from public.sessions where id = p_session_id for update;
  if not found then raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.'; end if;
  if v_row.status = 'verified' then raise exception 'SESSION_ALREADY_VERIFIED: Sesi hanya-baca.'; end if;
  if p_expected_updated_at is null or v_row.updated_at <> p_expected_updated_at then
    raise exception 'SESSION_CONFLICT: Muat ulang sesi.'; end if;
  return v_row;
end;
$$;
create function public.audit_session_change(p_before public.sessions,p_after public.sessions,p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_payload jsonb;
begin
  v_payload := jsonb_build_object('before',to_jsonb(p_before),'after',to_jsonb(p_after));
  insert into public.session_revisions(session_id,kind,changed_by,"before","after")
    values(p_after.id,p_kind,auth.uid(),to_jsonb(p_before),to_jsonb(p_after));
  insert into public.notifications(recipient_id,session_id,kind,payload)
    values(p_after.therapist_id,p_after.id,
      case when p_kind = 'correct' then 'session_corrected' else 'session_verified' end,v_payload);
  if p_kind = 'correct' and p_before.therapist_id <> p_after.therapist_id then
    insert into public.notifications(recipient_id,session_id,kind,payload)
      values(p_before.therapist_id,p_after.id,'session_corrected',v_payload);
  end if;
end;
$$;

drop function public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer);
create function public.admin_correct_session(
  p_session_id uuid,p_expected_updated_at timestamptz,p_therapist_id uuid,p_client_id uuid,
  p_service_type_id uuid,p_service_date date,p_duration_minutes integer,
  p_attendance_code text default null,p_admin_note text default null)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v_before public.sessions; v_after public.sessions;
begin
  v_before := public.lock_pending_session(p_session_id,p_expected_updated_at);
  perform public.validate_session_target(p_therapist_id,p_client_id,p_service_type_id,
    coalesce(p_attendance_code,v_before.attendance_code),p_duration_minutes);
  update public.sessions set therapist_id=p_therapist_id,client_id=p_client_id,service_type_id=p_service_type_id,
    service_date=p_service_date,duration_minutes=p_duration_minutes,
    attendance_code=coalesce(p_attendance_code,v_before.attendance_code),admin_note=coalesce(p_admin_note,v_before.admin_note)
    where id=p_session_id returning * into v_after;
  perform public.audit_session_change(v_before,v_after,'correct');
  return v_after;
end;
$$;
create or replace function public.admin_verify_session(p_session_id uuid,p_expected_updated_at timestamptz)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v_before public.sessions; v_after public.sessions;
begin
  v_before := public.lock_pending_session(p_session_id,p_expected_updated_at);
  update public.sessions set status='verified' where id=p_session_id returning * into v_after;
  perform public.audit_session_change(v_before,v_after,'verify');
  return v_after;
end;
$$;
create function public.admin_record_session(
  p_session_id uuid,p_therapist_id uuid,p_client_id uuid,p_service_type_id uuid,p_service_date date,
  p_duration_minutes integer,p_attendance_code text default 'hadir',p_admin_note text default null)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v_after public.sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  perform public.validate_session_target(p_therapist_id,p_client_id,p_service_type_id,p_attendance_code,p_duration_minutes);
  insert into public.sessions(id,therapist_id,client_id,service_type_id,service_date,duration_minutes,attendance_code,admin_note)
    values(p_session_id,p_therapist_id,p_client_id,p_service_type_id,p_service_date,p_duration_minutes,p_attendance_code,p_admin_note);
  update public.sessions set status='verified' where id=p_session_id returning * into v_after;
  perform public.audit_session_change(null::public.sessions,v_after,'record');
  return v_after;
end;
$$;
create function public.mark_notifications_read(ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not public.is_active_therapist() then raise exception 'FORBIDDEN: Memerlukan terapis aktif.'; end if;
  update public.notifications set read_at=clock_timestamp()
    where recipient_id=(select auth.uid()) and id=any(ids) and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
create function public.record_payment(p_payment_id uuid,p_client_id uuid,p_billing_month date,p_received_on date,
  p_amount integer,p_method text,p_note text default null)
returns public.payments language plpgsql security definer set search_path = '' as $$
declare v_row public.payments;
begin
  if not (public.is_active_admin() or public.is_active_finance()) then raise exception 'FORBIDDEN: Memerlukan admin/finance aktif.'; end if;
  insert into public.payments(id,client_id,billing_month,received_on,amount,method,note,recorded_by)
    values(p_payment_id,p_client_id,p_billing_month,p_received_on,p_amount,p_method,p_note,auth.uid()) returning * into v_row;
  return v_row;
end;
$$;
create function public.void_payment(p_payment_id uuid,p_reason text)
returns public.payments language plpgsql security definer set search_path = '' as $$
declare v_row public.payments;
begin
  if not (public.is_active_admin() or public.is_active_finance()) then raise exception 'FORBIDDEN: Memerlukan admin/finance aktif.'; end if;
  if p_reason is null or length(trim(p_reason))=0 then raise exception 'VOID_REASON_REQUIRED: Alasan wajib diisi.'; end if;
  select * into v_row from public.payments where id=p_payment_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND: Pembayaran tidak ditemukan.'; end if;
  if v_row.voided_at is not null then raise exception 'PAYMENT_ALREADY_VOIDED: Pembayaran sudah dibatalkan.'; end if;
  update public.payments set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=trim(p_reason),
    updated_at=greatest(clock_timestamp(),updated_at + interval '1 microsecond') where id=p_payment_id returning * into v_row;
  return v_row;
end;
$$;

alter table public.client_schedules enable row level security;
alter table public.session_revisions enable row level security;
alter table public.notifications enable row level security;
alter table public.payments enable row level security;
create policy schedules_read on public.client_schedules for select to authenticated using (
  public.is_active_admin() or public.is_active_finance() or
  (public.is_active_therapist() and exists (select 1 from public.therapist_clients tc
    where tc.client_id=client_schedules.client_id and tc.therapist_id=(select auth.uid()))));
create policy schedules_insert on public.client_schedules for insert to authenticated with check (public.is_active_admin());
create policy schedules_update on public.client_schedules for update to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy schedules_delete on public.client_schedules for delete to authenticated using (public.is_active_admin());
create policy revisions_read on public.session_revisions for select to authenticated using (public.is_active_admin());
create policy notifications_read on public.notifications for select to authenticated
  using (public.is_active_therapist() and recipient_id=(select auth.uid()));
create policy payments_read on public.payments for select to authenticated using (public.is_active_admin() or public.is_active_finance());
create policy clients_finance_read on public.clients for select to authenticated using (public.is_active_finance());
create policy services_finance_read on public.service_types for select to authenticated using (public.is_active_finance());
-- Finance must be able to load its own login profile.
create policy profiles_finance_self on public.profiles for select to authenticated using (public.is_active_finance() and id=(select auth.uid()));
drop policy sessions_select_policy on public.sessions;
create policy sessions_select_policy on public.sessions for select to authenticated using (
  public.is_active_admin() or (public.is_active_finance() and status='verified')
  or (public.is_active_therapist() and therapist_id=(select auth.uid())));
drop policy therapist_clients_select_policy on public.therapist_clients;
create policy therapist_clients_select_policy on public.therapist_clients for select to authenticated using (
  public.is_active_admin() or (public.is_active_therapist() and therapist_id=(select auth.uid())));
drop policy sessions_therapist_insert on public.sessions;
create policy sessions_therapist_insert on public.sessions for insert to authenticated with check (
  public.is_active_therapist() and therapist_id=(select auth.uid()) and submitted_by=(select auth.uid())
  and status='pending' and verified_by is null and verified_at is null and attendance_code in ('hadir','ganti')
  and exists(select 1 from public.therapist_clients where therapist_id=(select auth.uid()) and client_id=sessions.client_id)
  and exists(select 1 from public.clients where id=sessions.client_id and is_active)
  and exists(select 1 from public.service_types where id=sessions.service_type_id and is_active));

revoke all on public.client_schedules,public.session_revisions,public.notifications,public.payments from public,anon,authenticated;
grant select on public.client_schedules,public.session_revisions,public.notifications,public.payments to authenticated;
grant insert (client_id,weekday,service_type_id,therapist_id,start_time,valid_from,valid_to),
  update (client_id,weekday,service_type_id,therapist_id,start_time,valid_from,valid_to),delete on public.client_schedules to authenticated;
grant update (job_title,discipline) on public.profiles to authenticated;
grant insert (code,price_per_session),update (code,price_per_session) on public.service_types to authenticated;
grant insert (attendance_code) on public.sessions to authenticated;

revoke all on function public.is_active_finance(),public.guard_admin_profile(),public.schedule_audit(),
  public.validate_session_target(uuid,uuid,uuid,text,integer),public.lock_pending_session(uuid,timestamptz),
  public.audit_session_change(public.sessions,public.sessions,text),
  public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer,text,text),
  public.admin_record_session(uuid,uuid,uuid,uuid,date,integer,text,text),public.mark_notifications_read(uuid[]),
  public.record_payment(uuid,uuid,date,date,integer,text,text),public.void_payment(uuid,text),
  public.sessions_before_insert(),public.sessions_before_update(),public.set_updated_at() from public,anon,authenticated;
grant execute on function public.is_active_finance(),
  public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer,text,text),
  public.admin_record_session(uuid,uuid,uuid,uuid,date,integer,text,text),public.mark_notifications_read(uuid[]),
  public.record_payment(uuid,uuid,date,date,integer,text,text),public.void_payment(uuid,text) to authenticated;
