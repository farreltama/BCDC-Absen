-- Edge Function admin-users (create_account) inserts the new profile with the
-- service_role client and reads it back (insert(...).select("*").single()).
-- That is the only table access done as service_role: reset_password and
-- set_active touch public.profiles through the caller JWT (authenticated), and
-- Auth user management goes through the Auth Admin API, not table privileges.
-- Minimum privileges: INSERT (new row) + SELECT (RETURNING the row).
-- GRANT is idempotent, so projects that already ran the manual grant are fine.
-- Guarded so plain Postgres/PGlite without the Supabase role still migrates.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert on public.profiles to service_role;
  end if;
end;
$$;
