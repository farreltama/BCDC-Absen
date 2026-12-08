-- Hardening for the MVP contract. Apply after 0001_initial_schema.sql.
-- The browser uses only the authenticated role; service_role is never exposed.

-- Additional audit identity requested for the last change. Existing rows cannot
-- reconstruct past corrections, so their initial value is the original submitter.
alter table public.sessions add column if not exists updated_by uuid references public.profiles(id) on delete restrict;
update public.sessions set updated_by = submitted_by where updated_by is null;
alter table public.sessions alter column updated_by set not null;

create or replace function public.is_active_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_active);
$$;

create or replace function public.is_active_therapist()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'terapis' and p.is_active);
$$;

-- History labels remain visible after an assignment is removed or a master is disabled.
-- SECURITY DEFINER avoids a circular RLS lookup between sessions and master tables.
create or replace function public.has_own_session_for_client(p_client_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessions s
    where s.client_id = p_client_id and s.therapist_id = (select auth.uid())
      and public.is_active_therapist());
$$;

create or replace function public.has_own_session_for_service(p_service_type_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessions s
    where s.service_type_id = p_service_type_id and s.therapist_id = (select auth.uid())
      and public.is_active_therapist());
$$;

create or replace function public.has_own_session_for_profile(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessions s
    where s.therapist_id = (select auth.uid())
      and (s.therapist_id = p_profile_id or s.submitted_by = p_profile_id or s.verified_by = p_profile_id)
      and public.is_active_therapist());
$$;

drop policy if exists profiles_select_policy on public.profiles;
create policy profiles_select_policy on public.profiles for select to authenticated
  using (public.is_active_admin() or
    (public.is_active_therapist() and (id = (select auth.uid()) or public.has_own_session_for_profile(id))));

drop policy if exists clients_select_policy on public.clients;
create policy clients_select_policy on public.clients for select to authenticated
  using (public.is_active_admin() or
    (public.is_active_therapist() and
      (exists (select 1 from public.therapist_clients tc
        where tc.therapist_id = (select auth.uid()) and tc.client_id = clients.id)
       or public.has_own_session_for_client(id))));

drop policy if exists service_types_select_policy on public.service_types;
create policy service_types_select_policy on public.service_types for select to authenticated
  using (public.is_active_admin() or
    (public.is_active_therapist() and
      (is_active or public.has_own_session_for_service(id))));

drop policy if exists therapist_clients_admin_insert on public.therapist_clients;
create policy therapist_clients_admin_insert on public.therapist_clients for insert to authenticated
  with check (public.is_active_admin() and exists (
    select 1 from public.profiles p where p.id = therapist_id and p.role = 'terapis'));

-- The submitter and all timestamps are set by the database. Reject forged session
-- metadata rather than silently accepting it. The app inserts only business columns.
create or replace function public.sessions_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.submitted_by := auth.uid();
  new.updated_by := auth.uid();
  new.status := 'pending';
  new.verified_by := null;
  new.verified_at := null;
  new.created_at := clock_timestamp();
  new.updated_at := new.created_at;
  return new;
end;
$$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

create or replace function public.sessions_before_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'verified' then raise exception 'SESSION_ALREADY_VERIFIED: Sesi hanya-baca.'; end if;
  new.id := old.id;
  new.submitted_by := old.submitted_by;
  new.updated_by := auth.uid();
  new.created_at := old.created_at;
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  if new.status = 'verified' then
    new.verified_by := auth.uid();
    new.verified_at := clock_timestamp();
  else
    new.verified_by := null;
    new.verified_at := null;
  end if;
  return new;
end;
$$;

-- Direct UPDATE is forbidden by grants. These RPCs are the sole session update path.
-- They check the caller explicitly and compare the server timestamp in the same UPDATE.
create or replace function public.admin_correct_session(
  p_session_id uuid, p_expected_updated_at timestamptz, p_therapist_id uuid,
  p_client_id uuid, p_service_type_id uuid, p_service_date date,
  p_duration_minutes integer)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v_updated public.sessions; v_existing public.sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Hanya admin aktif yang dapat mengoreksi sesi.'; end if;
  if p_expected_updated_at is null then raise exception 'SESSION_CONFLICT: Muat ulang sesi.'; end if;
  if p_duration_minutes is null or p_duration_minutes <= 0 then raise exception 'INVALID_DURATION: Durasi harus positif.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_therapist_id and p.role = 'terapis') then
    raise exception 'INVALID_THERAPIST: Terapis tidak ditemukan.';
  end if;
  update public.sessions set therapist_id = p_therapist_id, client_id = p_client_id,
    service_type_id = p_service_type_id, service_date = p_service_date,
    duration_minutes = p_duration_minutes
  where id = p_session_id and status = 'pending' and updated_at = p_expected_updated_at
  returning * into v_updated;
  if found then return v_updated; end if;
  select * into v_existing from public.sessions where id = p_session_id;
  if not found then raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.';
  elsif v_existing.status = 'verified' then raise exception 'SESSION_ALREADY_VERIFIED: Sesi hanya-baca.';
  else raise exception 'SESSION_CONFLICT: Sesi berubah. Muat ulang data.'; end if;
end;
$$;

create or replace function public.admin_verify_session(p_session_id uuid, p_expected_updated_at timestamptz)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v_updated public.sessions; v_existing public.sessions;
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Hanya admin aktif yang dapat memverifikasi sesi.'; end if;
  if p_expected_updated_at is null then raise exception 'SESSION_CONFLICT: Muat ulang sesi.'; end if;
  update public.sessions set status = 'verified'
  where id = p_session_id and status = 'pending' and updated_at = p_expected_updated_at
  returning * into v_updated;
  if found then return v_updated; end if;
  select * into v_existing from public.sessions where id = p_session_id;
  if not found then raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.';
  elsif v_existing.status = 'verified' then raise exception 'SESSION_ALREADY_VERIFIED: Sesi sudah diverifikasi.';
  else raise exception 'SESSION_CONFLICT: Sesi berubah. Muat ulang data.'; end if;
end;
$$;

-- Supabase's default table grants can include writes to every column. Replace them.
revoke all on public.profiles, public.clients, public.service_types,
  public.therapist_clients, public.sessions from public, anon, authenticated;
grant select on public.profiles, public.clients, public.service_types,
  public.therapist_clients, public.sessions to authenticated;
-- Profile creation and role assignment require a trusted SQL/admin environment.
grant update (display_name, is_active) on public.profiles to authenticated;
grant insert (name, is_active) on public.clients, public.service_types to authenticated;
grant update (name, is_active) on public.clients, public.service_types to authenticated;
grant insert (therapist_id, client_id) on public.therapist_clients to authenticated;
grant delete on public.therapist_clients to authenticated;
grant insert (id, therapist_id, client_id, service_type_id, service_date, duration_minutes)
  on public.sessions to authenticated;

-- Built-in functions are executable by PUBLIC unless explicitly revoked.
revoke all on function public.is_active_admin(), public.is_active_therapist(),
  public.has_own_session_for_client(uuid), public.has_own_session_for_service(uuid),
  public.has_own_session_for_profile(uuid),
  public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer),
  public.admin_verify_session(uuid,timestamptz) from public, anon;
grant execute on function public.is_active_admin(), public.is_active_therapist(),
  public.has_own_session_for_client(uuid), public.has_own_session_for_service(uuid),
  public.has_own_session_for_profile(uuid),
  public.admin_correct_session(uuid,timestamptz,uuid,uuid,uuid,date,integer),
  public.admin_verify_session(uuid,timestamptz) to authenticated;
