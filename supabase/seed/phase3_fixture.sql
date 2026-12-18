-- Product fixture for an isolated Phase 3 test database. Create the five Auth
-- accounts with scripts/ci-local-accounts.mjs before running as the table owner.
begin;

create function pg_temp.phase3_fixture_id(p_number integer) returns uuid language sql immutable as $$
  select ('f3000000-0000-4000-8000-' || lpad(p_number::text,12,'0'))::uuid;
$$;

do $$
declare
  fixture record;
  account_id uuid;
  actors uuid[] := '{}';
  service_ids jsonb := '{}';
  service_id uuid;
  admin_id uuid;
  p public.packages;
  s public.sessions;
  schedule public.package_schedules;
  today date := (clock_timestamp() at time zone 'Asia/Jakarta')::date;
  fixture_note constant text := 'Fixture BCDC Fase 3 df41345';
begin
  perform public.phase3_lock();
  if exists(select 1 from public.month_closings where month='2026-12-01' and note=fixture_note)
    and (select count(*) from public.packages
         where id between pg_temp.phase3_fixture_id(301) and pg_temp.phase3_fixture_id(306))=6 then
    return;
  end if;
  if exists(select 1 from public.clients) or exists(select 1 from public.month_closings) then
    raise exception 'PHASE3_SEED_REQUIRES_EMPTY_DATABASE: Use an isolated test database without clients or closings.';
  end if;

  for fixture in select * from (values
    ('seed.admin','Demo Admin Kertas','admin','aktif',null::date,null::text,null::text),
    ('seed.finance','Demo Finance Kertas','finance','aktif',null,null,null),
    ('seed.terapis-a','Demo Terapis Jingga','terapis','aktif',null,'Terapis wicara','Terapi wicara'),
    ('seed.terapis-b','Demo Psikolog Ungu','terapis','aktif',null,'Psikolog','Evaluasi dan konseling'),
    ('seed.resign','Demo Terapis Abu','terapis','resign','2026-11-30','Terapis',null)
  ) a(username,display_name,role,employment_status,resigned_on,job_title,discipline)
  loop
    select id into account_id from auth.users
    where email=encode(convert_to(fixture.username,'UTF8'),'hex')||'@accounts.bcdc.invalid';
    if not found then raise exception 'PHASE3_SEED_MISSING_AUTH: %',fixture.username; end if;
    actors:=array_append(actors,account_id);
    insert into public.profiles(id,username,display_name,role,employment_status,resigned_on,is_active,job_title,discipline)
    values(account_id,fixture.username,fixture.display_name,fixture.role,fixture.employment_status,fixture.resigned_on,
      fixture.employment_status='aktif',fixture.job_title,fixture.discipline);
  end loop;
  admin_id:=actors[1];
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  -- The fixture loads January 2027 as a future test report. The admin future-date guard
  -- (0008) is switched off only inside this transaction and switched back on at the end.
  if exists(select 1 from pg_trigger where tgname='phase3_admin_future_guard') then
    alter table public.sessions disable trigger phase3_admin_future_guard;
  end if;

  for fixture in select * from (values
    (201,'TW','Terapi Wicara','terapi','per_sesi',225000,null::integer,true),
    (202,'SI','Sensori Integrasi','terapi','per_sesi',225000,null,true),
    (203,'OT','Terapi Okupasi','terapi','per_sesi',225000,null,true),
    (204,'BT','Terapi Perilaku','terapi','per_sesi',225000,null,true),
    (205,'RM','Remedial','terapi','per_sesi',225000,null,true),
    (206,'FS','Fisioterapi','terapi','per_sesi',225000,null,true),
    (207,'KONS','Konseling Psikolog','konseling','per_jam',300000,5000,true),
    (208,'E','Evaluasi','evaluasi','per_sesi',275000,null,false)
  ) t(n,code,name,category,unit,rate,extra,consumes_quota)
  loop
    select id into service_id from public.service_types where lower(code)=lower(fixture.code);
    service_id:=coalesce(service_id,pg_temp.phase3_fixture_id(fixture.n));
    perform public.admin_save_service_type(service_id,fixture.code,fixture.name,fixture.category,fixture.unit,
      fixture.rate,fixture.extra,0,60,fixture.consumes_quota,true,true);
    service_ids:=service_ids||jsonb_build_object(fixture.code,service_id);
  end loop;
  update public.clinic_settings set registration_fee=200000 where id;

  insert into public.clients(id,name,parent_phone,registered_on) values
    (pg_temp.phase3_fixture_id(101),'Adi Contoh','0800-0000-0001','2026-12-01'),
    (pg_temp.phase3_fixture_id(102),'Adi Contoh','0800-0000-0002','2026-12-01'),
    (pg_temp.phase3_fixture_id(103),'Citra Contoh','0800-0000-0003','2026-12-01'),
    (pg_temp.phase3_fixture_id(104),'Dara Contoh','0800-0000-0004','2027-01-04');
  insert into public.therapist_clients(therapist_id,client_id) values
    (actors[3],pg_temp.phase3_fixture_id(101)),(actors[3],pg_temp.phase3_fixture_id(102)),
    (actors[4],pg_temp.phase3_fixture_id(102)),(actors[3],pg_temp.phase3_fixture_id(103)),
    (actors[4],pg_temp.phase3_fixture_id(104));

  for fixture in select * from (values
    (301,101,'TW',8,date '2026-12-01',3,array['2026-12-02','2026-12-09','2026-12-16',
      '2027-01-06','2027-01-13','2027-01-20','2027-01-27','2027-01-29']::date[]),
    (302,102,'TW',4,'2026-12-01',3,array['2026-12-28','2027-01-12','2027-01-19','2027-01-26']::date[]),
    (303,102,'SI',4,'2026-12-01',4,array['2027-01-06','2027-01-13','2027-01-20','2027-01-27']::date[]),
    (304,103,'TW',8,'2026-12-01',3,array['2027-01-05','2027-01-12','2027-01-19',
      '2027-01-21','2027-01-22','2027-01-25','2027-01-26','2027-01-28']::date[]),
    (305,104,'KONS',4,'2027-01-01',4,array['2027-01-05','2027-01-12','2027-01-19','2027-01-26']::date[]),
    (306,104,'E',1,'2027-01-01',4,array['2027-01-07']::date[])
  ) t(package_no,client_no,code,quota,start_month,actor,dates)
  order by package_no
  loop
    perform public.admin_create_package(pg_temp.phase3_fixture_id(fixture.package_no),
      pg_temp.phase3_fixture_id(fixture.client_no),(service_ids->>fixture.code)::uuid,fixture.quota,60,fixture.start_month);
    insert into public.package_schedules(id,package_id,therapist_id,scheduled_date,duration_minutes)
    select pg_temp.phase3_fixture_id(fixture.package_no*10+pos::integer),
      pg_temp.phase3_fixture_id(fixture.package_no),actors[fixture.actor],d,60
    from unnest(fixture.dates) with ordinality as dates(d,pos);
  end loop;

  perform public.admin_record_session(pg_temp.phase3_fixture_id(409),pg_temp.phase3_fixture_id(302),actors[3],
    pg_temp.phase3_fixture_id(102),(service_ids->>'TW')::uuid,'2026-12-28',0,'izin');
  select * into strict schedule from public.package_schedules where id=pg_temp.phase3_fixture_id(3021);
  perform public.admin_move_schedule(schedule.id,'2027-01-05',schedule.updated_at);

  for fixture in select * from (values
    (401,301,3,date '2026-12-02',60,'hadir',null::integer,false,true),
    (402,301,3,'2026-12-09',60,'hadir',null,false,true),
    (403,301,3,'2026-12-16',60,'hadir',null,false,true),
    (404,301,3,'2027-01-06',60,'hadir',null,false,true),
    (405,301,3,'2027-01-13',60,'hadir',null,false,true),
    (406,301,3,'2027-01-20',60,'hadir',null,false,true),
    (407,301,3,'2027-01-27',60,'hadir',null,false,true),
    (408,301,3,'2027-01-29',60,'hadir',null,false,true),
    (410,302,3,'2027-01-05',60,'ganti',null,false,true),
    (411,302,3,'2027-01-12',0,'hutang',null,false,true),
    (412,302,3,'2027-01-19',60,'hadir',null,false,false),
    (413,303,4,'2027-01-06',60,'hadir',null,false,true),
    (414,303,4,'2027-01-13',0,'hangus',null,false,true),
    (415,304,3,'2027-01-05',60,'hadir',null,false,true),
    (416,304,3,'2027-01-12',60,'hadir',null,false,true),
    (417,304,3,'2027-01-19',60,'hadir',null,false,true),
    (418,305,4,'2027-01-05',45,'hadir',null,false,true),
    (419,305,4,'2027-01-12',75,'hadir',15,true,true),
    (420,306,4,'2027-01-07',60,'hadir',null,false,true)
  ) t(session_no,package_no,actor,day,minutes,code,overtime,billed,verified)
  order by session_no
  loop
    select * into strict p from public.packages where id=pg_temp.phase3_fixture_id(fixture.package_no);
    if fixture.code in ('hutang','hangus') then
      perform public.admin_record_session(pg_temp.phase3_fixture_id(fixture.session_no),p.id,
        actors[fixture.actor],p.client_id,p.service_type_id,fixture.day,fixture.minutes,fixture.code);
      continue;
    end if;

    if fixture.day<=today then
      perform set_config('request.jwt.claim.sub',actors[fixture.actor]::text,true);
      perform public.submit_session(pg_temp.phase3_fixture_id(fixture.session_no),p.id,p.client_id,
        p.service_type_id,fixture.day,fixture.minutes,fixture.code,fixture.overtime);
      perform set_config('request.jwt.claim.sub',admin_id::text,true);
    else
      -- Load a future test report as the owner. The normal INSERT still validates
      -- package, duration and scheduling. Restore only the original author/snapshot.
      insert into public.sessions(id,package_id,therapist_id,client_id,service_type_id,service_date,
        duration_minutes,attendance_code,overtime_minutes)
      values(pg_temp.phase3_fixture_id(fixture.session_no),p.id,actors[fixture.actor],p.client_id,
        p.service_type_id,fixture.day,fixture.minutes,fixture.code,fixture.overtime);
      alter table public.sessions disable trigger phase3_session_guard;
      update public.sessions set submitted_by=actors[fixture.actor],updated_by=actors[fixture.actor],
        reported_attendance_code=fixture.code,reported_duration_minutes=fixture.minutes,
        reported_service_date=fixture.day,reported_overtime_minutes=fixture.overtime,reported_at=created_at
      where id=pg_temp.phase3_fixture_id(fixture.session_no);
      alter table public.sessions enable trigger phase3_session_guard;
    end if;

    select * into strict s from public.sessions where id=pg_temp.phase3_fixture_id(fixture.session_no);
    if fixture.code='ganti' then
      perform public.admin_correct_session(s.id,s.updated_at,s.therapist_id,p.id,s.service_type_id,
        s.service_date,s.duration_minutes,p_replaces_session_id=>pg_temp.phase3_fixture_id(409));
      select * into strict s from public.sessions where id=pg_temp.phase3_fixture_id(fixture.session_no);
    end if;
    if fixture.verified then
      perform public.admin_verify_session(s.id,s.updated_at,fixture.billed);
    end if;
  end loop;

  update public.packages set status='selesai'
    where id in (pg_temp.phase3_fixture_id(301),pg_temp.phase3_fixture_id(306));
  select * into strict p from public.packages where id=pg_temp.phase3_fixture_id(304);
  if today>=date '2027-01-20' then
    perform public.admin_stop_package(p.id,'2027-01-20',p.updated_at);
  else
    -- Future fixture only. Match the stop RPC's quota calculation and preconditions.
    if exists(select 1 from public.sessions where package_id=p.id and deleted_at is null
      and (status='pending' or service_date>'2027-01-20')) then
      raise exception 'PHASE3_SEED_INVALID_STOP: Fixture has pending or later sessions.';
    end if;
    update public.packages set status='dihentikan',stopped_on='2027-01-20',
      forfeited_sessions=p.quota-public.phase3_quota_used(p.id) where id=p.id;
  end if;

  perform set_config('request.jwt.claim.sub',actors[2]::text,true);
  for fixture in select * from (values
    (501,101,date '2026-12-02',2000000,jsonb_build_array(
      jsonb_build_object('package_id',pg_temp.phase3_fixture_id(301),'amount',2000000))),
    (502,102,'2026-12-02',2000000,jsonb_build_array(
      jsonb_build_object('package_id',pg_temp.phase3_fixture_id(302),'amount',1100000),
      jsonb_build_object('package_id',pg_temp.phase3_fixture_id(303),'amount',900000))),
    (503,103,'2026-12-02',900000,jsonb_build_array(
      jsonb_build_object('package_id',pg_temp.phase3_fixture_id(304),'amount',900000))),
    (504,104,'2027-01-04',1200000,jsonb_build_array(
      jsonb_build_object('package_id',pg_temp.phase3_fixture_id(305),'amount',1200000)))
  ) t(n,client_no,day,amount,allocations)
  loop
    perform public.record_package_payment(pg_temp.phase3_fixture_id(fixture.n),pg_temp.phase3_fixture_id(fixture.client_no),
      fixture.day,fixture.amount,'transfer','Pembayaran fiktif Fase 3',fixture.allocations);
  end loop;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if today>=date '2027-01-01' then
    perform public.admin_close_month('2026-12-01',fixture_note);
  else
    if exists(select 1 from public.sessions where status='pending' and deleted_at is null
      and service_date>='2026-12-01' and service_date<'2027-01-01') then
      raise exception 'PHASE3_SEED_INVALID_CLOSING: December has pending sessions.';
    end if;
    insert into public.month_closings(month,closed_by,note) values('2026-12-01',admin_id,fixture_note);
  end if;
  if exists(select 1 from pg_trigger where tgname='phase3_admin_future_guard') then
    alter table public.sessions enable trigger phase3_admin_future_guard;
  end if;
end;
$$;

drop function pg_temp.phase3_fixture_id(integer);
commit;
