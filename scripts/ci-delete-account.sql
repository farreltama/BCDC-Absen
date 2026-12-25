-- Hanya untuk Supabase LOKAL di CI. Memakai akun 'ci.hapus' (tanpa riwayat) dari ci-local-accounts.mjs.
insert into public.profiles(id,username,display_name,role)
select id,'ci.hapus','Akun Uji Hapus','terapis' from auth.users
where email=encode(convert_to('ci.hapus','UTF8'),'hex')||'@accounts.bcdc.invalid';

select set_config('ci.unused',(select id::text from public.profiles where username='ci.hapus'),false),
  set_config('ci.used',(select id::text from public.profiles where username='seed.terapis-a'),false),
  set_config('request.jwt.claims',json_build_object('sub',(select id from public.profiles where username='seed.admin'),
    'role','authenticated')::text,false);

set role authenticated;
select public.admin_delete_account(current_setting('ci.unused')::uuid);
do $$ begin
  perform public.admin_delete_account(current_setting('ci.used')::uuid);
  raise exception 'Akun yang punya riwayat ikut terhapus.';
exception when others then
  if sqlerrm not like 'HAS_HISTORY%' then raise; end if;
end $$;
reset role;

do $$ begin
  if exists(select 1 from auth.users where id=current_setting('ci.unused')::uuid)
    or exists(select 1 from auth.identities where user_id=current_setting('ci.unused')::uuid)
    or exists(select 1 from public.profiles where id=current_setting('ci.unused')::uuid) then
    raise exception 'Login akun yang dihapus masih ada.'; end if;
  if not exists(select 1 from auth.users where id=current_setting('ci.used')::uuid) then
    raise exception 'Login akun yang punya riwayat hilang.'; end if;
end $$;
-- 0015: setelah konfirmasi ulang, akun yang punya riwayat juga bisa dihapus beserta login-nya.
set role authenticated;
select public.admin_delete_preview('account',current_setting('ci.used')::uuid);
select public.admin_delete_with_history('account',current_setting('ci.used')::uuid);
reset role;
do $$ begin
  if exists(select 1 from auth.users where id=current_setting('ci.used')::uuid)
    or exists(select 1 from public.sessions where therapist_id=current_setting('ci.used')::uuid) then
    raise exception 'Akun atau riwayatnya masih ada.'; end if;
end $$;
\echo Hapus akun: OK
