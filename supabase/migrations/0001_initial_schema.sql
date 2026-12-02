-- BCDC Absensi MVP — Skema Awal, RLS, dan RPC Verifikasi
-- Mengacu pada docs/MVP_CONTRACT.md

create extension if not exists pgcrypto;

-- 1. Tabel Master & Profil
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) > 0),
  role text not null check (role in ('admin', 'terapis')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.therapist_clients (
  therapist_id uuid not null references public.profiles(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (therapist_id, client_id)
);

-- 2. Tabel Sesi
-- Tidak ada unique constraint pada (therapist_id, client_id, service_date)
-- agar klien yang ditangani beberapa kali/terapis pada tanggal sama tetap sah.
create table if not exists public.sessions (
  id uuid primary key,
  therapist_id uuid not null references public.profiles(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete restrict,
  service_type_id uuid not null references public.service_types(id) on delete restrict,
  service_date date not null,
  duration_minutes integer not null check (duration_minutes > 0),
  status text not null default 'pending' check (status in ('pending', 'verified')),
  submitted_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_by uuid null references public.profiles(id) on delete restrict,
  verified_at timestamptz null,
  constraint sessions_verification_consistency check (
    (status = 'pending' and verified_by is null and verified_at is null)
    or (status = 'verified' and verified_by is not null and verified_at is not null)
  )
);

create index if not exists idx_sessions_date_status_therapist
  on public.sessions (service_date, status, therapist_id);

create index if not exists idx_sessions_therapist_date
  on public.sessions (therapist_id, service_date desc);

create index if not exists idx_therapist_clients_client
  on public.therapist_clients (client_id);

-- 3. Fungsi Pembantu Hak Akses (RLS)
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active = true
  );
$$;

create or replace function public.is_active_therapist()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'terapis'
      and p.is_active = true
  );
$$;

-- 4. Trigger Integritas Data & Stempel Waktu Server
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists trg_service_types_updated_at on public.service_types;
create trigger trg_service_types_updated_at
  before update on public.service_types
  for each row execute function public.set_updated_at();

create or replace function public.sessions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.submitted_by := auth.uid();
  new.status := 'pending';
  new.verified_by := null;
  new.verified_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_sessions_before_insert on public.sessions;
create trigger trg_sessions_before_insert
  before insert on public.sessions
  for each row execute function public.sessions_before_insert();

create or replace function public.sessions_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'verified' then
    raise exception 'SESSION_ALREADY_VERIFIED: Sesi terverifikasi bersifat hanya-baca.';
  end if;

  -- Jaga kolom jejak awal agar tidak dapat diubah
  new.id := old.id;
  new.submitted_by := old.submitted_by;
  new.created_at := old.created_at;
  new.updated_at := now();

  if new.status = 'verified' then
    new.verified_by := auth.uid();
    new.verified_at := now();
  else
    new.verified_by := null;
    new.verified_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sessions_before_update on public.sessions;
create trigger trg_sessions_before_update
  before update on public.sessions
  for each row execute function public.sessions_before_update();

-- 5. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.service_types enable row level security;
alter table public.therapist_clients enable row level security;
alter table public.sessions enable row level security;

-- Profiles
drop policy if exists profiles_select_policy on public.profiles;
create policy profiles_select_policy on public.profiles
  for select to authenticated
  using (
    (id = auth.uid() and is_active = true)
    or public.is_active_admin()
  );

drop policy if exists profiles_admin_insert on public.profiles;
create policy profiles_admin_insert on public.profiles
  for insert to authenticated
  with check (public.is_active_admin());

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles
  for update to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- Clients
drop policy if exists clients_select_policy on public.clients;
create policy clients_select_policy on public.clients
  for select to authenticated
  using (
    public.is_active_admin()
    or (
      public.is_active_therapist()
      and (
        exists (
          select 1 from public.therapist_clients tc
          where tc.therapist_id = auth.uid()
            and tc.client_id = clients.id
        )
        or exists (
          select 1 from public.sessions s
          where s.therapist_id = auth.uid()
            and s.client_id = clients.id
        )
      )
    )
  );

drop policy if exists clients_admin_insert on public.clients;
create policy clients_admin_insert on public.clients
  for insert to authenticated
  with check (public.is_active_admin());

drop policy if exists clients_admin_update on public.clients;
create policy clients_admin_update on public.clients
  for update to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- Service types
drop policy if exists service_types_select_policy on public.service_types;
create policy service_types_select_policy on public.service_types
  for select to authenticated
  using (
    public.is_active_admin()
    or (
      public.is_active_therapist()
      and (
        is_active = true
        or exists (
          select 1 from public.sessions s
          where s.therapist_id = auth.uid()
            and s.service_type_id = service_types.id
        )
      )
    )
  );

drop policy if exists service_types_admin_insert on public.service_types;
create policy service_types_admin_insert on public.service_types
  for insert to authenticated
  with check (public.is_active_admin());

drop policy if exists service_types_admin_update on public.service_types;
create policy service_types_admin_update on public.service_types
  for update to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- Therapist-Client Assignments
drop policy if exists therapist_clients_select_policy on public.therapist_clients;
create policy therapist_clients_select_policy on public.therapist_clients
  for select to authenticated
  using (
    public.is_active_admin()
    or (public.is_active_therapist() and therapist_id = auth.uid())
  );

drop policy if exists therapist_clients_admin_insert on public.therapist_clients;
create policy therapist_clients_admin_insert on public.therapist_clients
  for insert to authenticated
  with check (public.is_active_admin());

drop policy if exists therapist_clients_admin_delete on public.therapist_clients;
create policy therapist_clients_admin_delete on public.therapist_clients
  for delete to authenticated
  using (public.is_active_admin());

-- Sessions
drop policy if exists sessions_select_policy on public.sessions;
create policy sessions_select_policy on public.sessions
  for select to authenticated
  using (
    public.is_active_admin()
    or (public.is_active_therapist() and therapist_id = auth.uid())
  );

drop policy if exists sessions_therapist_insert on public.sessions;
create policy sessions_therapist_insert on public.sessions
  for insert to authenticated
  with check (
    public.is_active_therapist()
    and therapist_id = auth.uid()
    and submitted_by = auth.uid()
    and status = 'pending'
    and verified_by is null
    and verified_at is null
    and exists (
      select 1 from public.therapist_clients tc
      where tc.therapist_id = auth.uid()
        and tc.client_id = sessions.client_id
    )
    and exists (
      select 1 from public.clients c
      where c.id = sessions.client_id
        and c.is_active = true
    )
    and exists (
      select 1 from public.service_types st
      where st.id = sessions.service_type_id
        and st.is_active = true
    )
  );

drop policy if exists sessions_admin_update on public.sessions;
create policy sessions_admin_update on public.sessions
  for update to authenticated
  using (public.is_active_admin() and status = 'pending')
  with check (public.is_active_admin());

-- 6. RPC Admin (SECURITY INVOKER — tunduk pada RLS pemanggil)
create or replace function public.admin_correct_session(
  p_session_id uuid,
  p_expected_updated_at timestamptz,
  p_therapist_id uuid,
  p_client_id uuid,
  p_service_type_id uuid,
  p_service_date date,
  p_duration_minutes integer
)
returns public.sessions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_updated public.sessions;
  v_existing public.sessions;
begin
  if not public.is_active_admin() then
    raise exception 'FORBIDDEN: Hanya admin aktif yang dapat mengoreksi sesi.';
  end if;

  if p_duration_minutes is null or p_duration_minutes <= 0 then
    raise exception 'INVALID_DURATION: Durasi sesi harus bilangan bulat positif.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_therapist_id and role = 'terapis'
  ) then
    raise exception 'INVALID_THERAPIST: Terapis tidak ditemukan.';
  end if;

  update public.sessions
  set
    therapist_id = p_therapist_id,
    client_id = p_client_id,
    service_type_id = p_service_type_id,
    service_date = p_service_date,
    duration_minutes = p_duration_minutes
  where id = p_session_id
    and status = 'pending'
    and updated_at = p_expected_updated_at
  returning * into v_updated;

  if found then
    return v_updated;
  end if;

  select * into v_existing from public.sessions where id = p_session_id;
  if not found then
    raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.';
  elsif v_existing.status = 'verified' then
    raise exception 'SESSION_ALREADY_VERIFIED: Sesi sudah diverifikasi dan bersifat hanya-baca.';
  else
    raise exception 'SESSION_CONFLICT: Sesi telah berubah oleh pembaruan lain. Muat ulang data sebelum menyimpan.';
  end if;
end;
$$;

create or replace function public.admin_verify_session(
  p_session_id uuid,
  p_expected_updated_at timestamptz
)
returns public.sessions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_updated public.sessions;
  v_existing public.sessions;
begin
  if not public.is_active_admin() then
    raise exception 'FORBIDDEN: Hanya admin aktif yang dapat memverifikasi sesi.';
  end if;

  update public.sessions
  set
    status = 'verified'
  where id = p_session_id
    and status = 'pending'
    and updated_at = p_expected_updated_at
  returning * into v_updated;

  if found then
    return v_updated;
  end if;

  select * into v_existing from public.sessions where id = p_session_id;
  if not found then
    raise exception 'SESSION_NOT_FOUND: Sesi tidak ditemukan.';
  elsif v_existing.status = 'verified' then
    raise exception 'SESSION_ALREADY_VERIFIED: Sesi sudah diverifikasi sebelumnya.';
  else
    raise exception 'SESSION_CONFLICT: Sesi telah berubah oleh pembaruan lain. Muat ulang data sebelum memverifikasi.';
  end if;
end;
$$;

grant execute on function public.admin_correct_session(uuid, timestamptz, uuid, uuid, uuid, date, integer) to authenticated;
grant execute on function public.admin_verify_session(uuid, timestamptz) to authenticated;
