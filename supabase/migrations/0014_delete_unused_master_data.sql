-- Permanent delete for master data that was never used (salah input, akun uji yang belum dipakai).
-- "Used" is decided by the foreign keys, not by a hand-kept list: when any package, session, payment,
-- schedule, closing, revision or audit column still points at the row, the delete is refused and the
-- app offers Nonaktifkan instead. Therapist assignments alone are not history and go with the row.
-- Each function is one transaction: a refused delete leaves the assignments and rates as they were.
-- PG reports ON DELETE RESTRICT as 23503 or 23001 depending on the version, so both are handled.

create function public.admin_delete_client(p_client_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  begin
    delete from public.therapist_clients where client_id=p_client_id;
    delete from public.clients where id=p_client_id;
    if not found then raise exception 'RECORD_NOT_FOUND: Klien tidak ditemukan.'; end if;
  exception when foreign_key_violation or restrict_violation then
    raise exception 'HAS_HISTORY: Klien sudah punya riwayat.';
  end;
end;
$$;

create function public.admin_delete_service_type(p_service_type_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  begin
    delete from public.service_rates where service_type_id=p_service_type_id;
    delete from public.service_types where id=p_service_type_id;
    if not found then raise exception 'RECORD_NOT_FOUND: Layanan tidak ditemukan.'; end if;
  exception when foreign_key_violation or restrict_violation then
    raise exception 'HAS_HISTORY: Layanan sudah punya riwayat.';
  end;
end;
$$;

-- Deletes the login too: public.profiles cascades from auth.users, so both go or neither does.
-- trg_guard_admin (0003/0004) still protects the last active admin.
create function public.admin_delete_account(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_admin() then raise exception 'FORBIDDEN: Memerlukan admin aktif.'; end if;
  if p_user_id=auth.uid() then raise exception 'SELF_DELETE: Akun sendiri tidak dapat dihapus.'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then
    raise exception 'RECORD_NOT_FOUND: Akun tidak ditemukan.';
  end if;
  begin
    delete from public.therapist_clients where therapist_id=p_user_id;
    delete from auth.users where id=p_user_id;
  exception when foreign_key_violation or restrict_violation then
    raise exception 'HAS_HISTORY: Akun sudah punya riwayat.';
  end;
end;
$$;

revoke all on function public.admin_delete_client(uuid),public.admin_delete_service_type(uuid),
  public.admin_delete_account(uuid) from public,anon;
grant execute on function public.admin_delete_client(uuid),public.admin_delete_service_type(uuid),
  public.admin_delete_account(uuid) to authenticated;
