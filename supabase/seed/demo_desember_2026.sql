-- Seed demo pemegang saham: Desember 2026 (seluruh nama dan angka bersifat fiktif).
-- Seluruh price_per_session pada file ini adalah harga contoh, bukan harga resmi klinik.
--
-- Prasyarat:
--   Buat 5 akun Auth + profil terlebih dahulu melalui Edge Function (atau lingkungan admin tepercaya)
--   dengan username berikut:
--     1. demo.admin     (role = 'admin')
--     2. demo.finance   (role = 'finance')
--     3. demo.wicara    (role = 'terapis')
--     4. demo.evaluasi  (role = 'terapis')
--     5. demo.sensori   (role = 'terapis')
--
-- Skrip ini idempoten: dapat dijalankan ulang untuk mereset data demo ke keadaan awal
-- (15 sesi: 13 terverifikasi, 2 menunggu; nilai jasa Rp1.800.000; uang masuk Rp1.500.000).

begin;

do $$
declare
  v_admin_id uuid;
  v_finance_id uuid;
  v_wicara_id uuid;
  v_evaluasi_id uuid;
  v_sensori_id uuid;

  v_client_a constant uuid := 'd2026000-0000-4000-8000-000000000101';
  v_client_b constant uuid := 'd2026000-0000-4000-8000-000000000102';
  v_client_c constant uuid := 'd2026000-0000-4000-8000-000000000103';

  v_svc_tw constant uuid := 'd2026000-0000-4000-8000-000000000201';
  v_svc_e  constant uuid := 'd2026000-0000-4000-8000-000000000202';
  v_svc_si constant uuid := 'd2026000-0000-4000-8000-000000000203';

  v_s_b_12 constant uuid := 'd2026000-0000-4000-8000-000000000408';
  v_before_b12 jsonb;
  v_after_b12 jsonb;
begin
  -- Detect master-name/code collisions before any demo reset is attempted.
  if exists (
    select 1 from public.service_types s
    join (values
      (v_svc_tw, 'TW', 'Terapi Wicara'),
      (v_svc_e, 'E', 'Evaluasi'),
      (v_svc_si, 'SI', 'Sensori Integrasi')
    ) expected(id,code,name)
      on lower(s.code)=lower(expected.code) or lower(trim(s.name))=lower(trim(expected.name))
    where s.id<>expected.id
  ) or exists (
    select 1 from public.clients c
    join (values
      (v_client_a, 'Demo Awan Kertas'),
      (v_client_b, 'Demo Bulan Kertas'),
      (v_client_c, 'Demo Bintang Kertas')
    ) expected(id,name) on lower(trim(c.name))=lower(trim(expected.name))
    where c.id<>expected.id
  ) then
    raise exception 'DEMO_MASTER_CONFLICT: Nama/kode demo sudah dimiliki ID lain. Periksa master sebelum menjalankan seed.';
  end if;
  select id into v_admin_id from public.profiles where username = 'demo.admin' and role = 'admin';
  if v_admin_id is null then
    raise exception 'DEMO_PREREQ_MISSING: Profil username "demo.admin" (role admin) belum ada. Buat akun Auth & profil via Edge Function terlebih dahulu.';
  end if;

  select id into v_finance_id from public.profiles where username = 'demo.finance' and role = 'finance';
  if v_finance_id is null then
    raise exception 'DEMO_PREREQ_MISSING: Profil username "demo.finance" (role finance) belum ada. Buat akun Auth & profil via Edge Function terlebih dahulu.';
  end if;

  select id into v_wicara_id from public.profiles where username = 'demo.wicara' and role = 'terapis';
  if v_wicara_id is null then
    raise exception 'DEMO_PREREQ_MISSING: Profil username "demo.wicara" (role terapis) belum ada. Buat akun Auth & profil via Edge Function terlebih dahulu.';
  end if;

  select id into v_evaluasi_id from public.profiles where username = 'demo.evaluasi' and role = 'terapis';
  if v_evaluasi_id is null then
    raise exception 'DEMO_PREREQ_MISSING: Profil username "demo.evaluasi" (role terapis) belum ada. Buat akun Auth & profil via Edge Function terlebih dahulu.';
  end if;

  select id into v_sensori_id from public.profiles where username = 'demo.sensori' and role = 'terapis';
  if v_sensori_id is null then
    raise exception 'DEMO_PREREQ_MISSING: Profil username "demo.sensori" (role terapis) belum ada. Buat akun Auth & profil via Edge Function terlebih dahulu.';
  end if;

  -- Sinkronkan metadata fiktif profil klinis & status aktif.
  update public.profiles
  set display_name = 'Demo Admin', job_title = 'Koordinator Klinik', discipline = null, is_active = true
  where id = v_admin_id;

  update public.profiles
  set display_name = 'Demo Finance', job_title = 'Staf Keuangan', discipline = null, is_active = true
  where id = v_finance_id;

  update public.profiles
  set display_name = 'Demo Pita Jingga', job_title = 'Terapis wicara', discipline = 'Bahasa dan komunikasi', is_active = true
  where id = v_wicara_id;

  update public.profiles
  set display_name = 'Demo Pita Hijau', job_title = 'Psikolog', discipline = 'Evaluasi perkembangan', is_active = true
  where id = v_evaluasi_id;

  update public.profiles
  set display_name = 'Demo Pita Ungu', job_title = 'Terapis okupasi', discipline = 'Integrasi sensori', is_active = true
  where id = v_sensori_id;

  -- Bersihkan data demo sebelumnya (termasuk sesi/pembayaran tambahan yang dibuat saat presentasi).
  delete from public.notifications
  where session_id in (select id from public.sessions where client_id in (v_client_a, v_client_b, v_client_c));

  delete from public.session_revisions
  where session_id in (select id from public.sessions where client_id in (v_client_a, v_client_b, v_client_c));

  delete from public.payments
  where client_id in (v_client_a, v_client_b, v_client_c);

  delete from public.sessions
  where client_id in (v_client_a, v_client_b, v_client_c);

  delete from public.client_schedules
  where client_id in (v_client_a, v_client_b, v_client_c);

  delete from public.therapist_clients
  where client_id in (v_client_a, v_client_b, v_client_c);

  -- Master klien fiktif
  insert into public.clients (id, name, is_active) values
    (v_client_a, 'Demo Awan Kertas', true),
    (v_client_b, 'Demo Bulan Kertas', true),
    (v_client_c, 'Demo Bintang Kertas', true)
  on conflict (id) do update set name = excluded.name, is_active = true;

  -- Master jenis layanan (harga contoh, bukan harga resmi)
  insert into public.service_types (id, code, name, price_per_session, is_active) values
    (v_svc_tw, 'TW', 'Terapi Wicara', 120000, true),       -- harga contoh
    (v_svc_e,  'E',  'Evaluasi', 200000, true),            -- harga contoh
    (v_svc_si, 'SI', 'Sensori Integrasi', 150000, true)    -- harga contoh
  on conflict (id) do update
    set code = excluded.code,
        name = excluded.name,
        price_per_session = excluded.price_per_session,
        is_active = true;

  -- Penugasan klien ke terapis/psikolog
  insert into public.therapist_clients (therapist_id, client_id) values
    (v_wicara_id, v_client_a),
    (v_evaluasi_id, v_client_b),
    (v_sensori_id, v_client_c)
  on conflict do nothing;

  -- Jadwal awal mingguan (Sabtu = 6, Selasa = 2, Kamis = 4)
  alter table public.client_schedules disable trigger trg_schedule_audit;
  insert into public.client_schedules (
    id, client_id, weekday, service_type_id, therapist_id, start_time, valid_from, valid_to, created_by, updated_by
  ) values
    ('d2026000-0000-4000-8000-000000000301', v_client_a, 2, v_svc_tw, v_wicara_id,   '09:00', '2026-12-01', '2026-12-31', v_admin_id, v_admin_id),
    ('d2026000-0000-4000-8000-000000000302', v_client_b, 6, v_svc_e,  v_evaluasi_id, '10:00', '2026-12-05', '2026-12-26', v_admin_id, v_admin_id),
    ('d2026000-0000-4000-8000-000000000303', v_client_c, 4, v_svc_si, v_sensori_id,  '14:00', '2026-12-03', null,         v_admin_id, v_admin_id);
  alter table public.client_schedules enable trigger trg_schedule_audit;

  -- 15 catatan sesi Desember 2026 (13 terverifikasi, 2 menunggu)
  alter table public.sessions disable trigger trg_sessions_before_insert;
  alter table public.sessions disable trigger trg_sessions_before_update;

  insert into public.sessions (
    id, therapist_id, client_id, service_type_id, service_date, duration_minutes,
    attendance_code, unit_price, admin_note, status,
    submitted_by, verified_by, verified_at, updated_by, created_at, updated_at
  ) values
    -- Klien A (Demo Awan Kertas): 6 sesi terverifikasi, nilai jasa = Rp600.000
    ('d2026000-0000-4000-8000-000000000401', v_wicara_id, v_client_a, v_svc_tw, '2026-12-01', 30, 'hadir',  120000, null, 'verified', v_wicara_id, v_admin_id, '2026-12-01 12:00:00+07', v_admin_id, '2026-12-01 09:35:00+07', '2026-12-01 12:00:00+07'),
    ('d2026000-0000-4000-8000-000000000402', v_wicara_id, v_client_a, v_svc_tw, '2026-12-01', 30, 'hadir',  120000, null, 'verified', v_wicara_id, v_admin_id, '2026-12-01 12:05:00+07', v_admin_id, '2026-12-01 10:15:00+07', '2026-12-01 12:05:00+07'),
    ('d2026000-0000-4000-8000-000000000403', v_wicara_id, v_client_a, v_svc_tw, '2026-12-08',  0, 'izin',   120000, 'Klien sakit (dicatat admin)', 'verified', v_admin_id, v_admin_id, '2026-12-08 11:00:00+07', v_admin_id, '2026-12-08 11:00:00+07', '2026-12-08 11:00:00+07'),
    ('d2026000-0000-4000-8000-000000000404', v_wicara_id, v_client_a, v_svc_tw, '2026-12-15', 45, 'ganti',  120000, null, 'verified', v_wicara_id, v_admin_id, '2026-12-15 12:00:00+07', v_admin_id, '2026-12-15 09:50:00+07', '2026-12-15 12:00:00+07'),
    ('d2026000-0000-4000-8000-000000000405', v_wicara_id, v_client_a, v_svc_tw, '2026-12-22', 30, 'hutang', 120000, 'Sesi hutang dicatat admin',    'verified', v_admin_id, v_admin_id, '2026-12-22 11:00:00+07', v_admin_id, '2026-12-22 11:00:00+07', '2026-12-22 11:00:00+07'),
    ('d2026000-0000-4000-8000-000000000406', v_wicara_id, v_client_a, v_svc_tw, '2026-12-29',  0, 'hangus', 120000, 'Batal tanpa kabar (dicatat admin)', 'verified', v_admin_id, v_admin_id, '2026-12-29 11:00:00+07', v_admin_id, '2026-12-29 11:00:00+07', '2026-12-29 11:00:00+07'),

    -- Klien B (Demo Bulan Kertas): 3 sesi terverifikasi (Rp600.000) + 1 menunggu (26 Des)
    ('d2026000-0000-4000-8000-000000000407', v_evaluasi_id, v_client_b, v_svc_e, '2026-12-05', 60, 'hadir', 200000, null, 'verified', v_evaluasi_id, v_admin_id, '2026-12-05 13:00:00+07', v_admin_id, '2026-12-05 11:05:00+07', '2026-12-05 13:00:00+07'),
    (v_s_b_12,                               v_evaluasi_id, v_client_b, v_svc_e, '2026-12-12', 60, 'hadir', 200000, 'Koreksi durasi 50 ke 60 menit', 'verified', v_evaluasi_id, v_admin_id, '2026-12-12 13:10:00+07', v_admin_id, '2026-12-12 11:00:00+07', '2026-12-12 13:10:00+07'),
    ('d2026000-0000-4000-8000-000000000409', v_evaluasi_id, v_client_b, v_svc_e, '2026-12-19', 60, 'hadir', 200000, null, 'verified', v_evaluasi_id, v_admin_id, '2026-12-19 13:00:00+07', v_admin_id, '2026-12-19 11:05:00+07', '2026-12-19 13:00:00+07'),
    ('d2026000-0000-4000-8000-000000000410', v_evaluasi_id, v_client_b, v_svc_e, '2026-12-26', 60, 'ganti', 200000, null, 'pending',  v_evaluasi_id, null,       null,                     v_evaluasi_id, '2026-12-26 11:05:00+07', '2026-12-26 11:05:00+07'),

    -- Klien C (Demo Bintang Kertas): 4 sesi terverifikasi (Rp600.000) + 1 menunggu (31 Des)
    ('d2026000-0000-4000-8000-000000000411', v_sensori_id, v_client_c, v_svc_si, '2026-12-03', 45, 'hadir', 150000, null, 'verified', v_sensori_id, v_admin_id, '2026-12-03 16:00:00+07', v_admin_id, '2026-12-03 14:50:00+07', '2026-12-03 16:00:00+07'),
    ('d2026000-0000-4000-8000-000000000412', v_sensori_id, v_client_c, v_svc_si, '2026-12-10', 45, 'hadir', 150000, null, 'verified', v_sensori_id, v_admin_id, '2026-12-10 16:00:00+07', v_admin_id, '2026-12-10 14:50:00+07', '2026-12-10 16:00:00+07'),
    ('d2026000-0000-4000-8000-000000000413', v_sensori_id, v_client_c, v_svc_si, '2026-12-17', 45, 'hadir', 150000, null, 'verified', v_sensori_id, v_admin_id, '2026-12-17 16:00:00+07', v_admin_id, '2026-12-17 14:50:00+07', '2026-12-17 16:00:00+07'),
    ('d2026000-0000-4000-8000-000000000414', v_sensori_id, v_client_c, v_svc_si, '2026-12-24', 45, 'hadir', 150000, null, 'verified', v_sensori_id, v_admin_id, '2026-12-24 16:00:00+07', v_admin_id, '2026-12-24 14:50:00+07', '2026-12-24 16:00:00+07'),
    ('d2026000-0000-4000-8000-000000000415', v_sensori_id, v_client_c, v_svc_si, '2026-12-31', 45, 'hadir', 150000, null, 'pending',  v_sensori_id, null,       null,                     v_sensori_id, '2026-12-31 14:50:00+07', '2026-12-31 14:50:00+07');

  alter table public.sessions enable trigger trg_sessions_before_insert;
  alter table public.sessions enable trigger trg_sessions_before_update;

  -- Riwayat koreksi & verifikasi untuk sesi B 12 Des (50 -> 60 menit) serta 2 notifikasi milik demo.evaluasi
  select to_jsonb(s) into v_after_b12 from public.sessions s where s.id = v_s_b_12;
  v_before_b12 := v_after_b12 || jsonb_build_object(
    'duration_minutes', 50,
    'admin_note', null,
    'status', 'pending',
    'verified_by', null,
    'verified_at', null,
    'updated_by', v_evaluasi_id,
    'updated_at', '2026-12-12 11:00:00+07'::timestamptz
  );

  insert into public.session_revisions (id, session_id, kind, changed_by, changed_at, "before", "after") values
    ('d2026000-0000-4000-8000-000000000501', v_s_b_12, 'correct', v_admin_id, '2026-12-12 13:05:00+07',
      v_before_b12,
      v_after_b12 || jsonb_build_object('status', 'pending', 'verified_by', null, 'verified_at', null, 'updated_at', '2026-12-12 13:05:00+07'::timestamptz)),
    ('d2026000-0000-4000-8000-000000000502', v_s_b_12, 'verify', v_admin_id, '2026-12-12 13:10:00+07',
      v_after_b12 || jsonb_build_object('status', 'pending', 'verified_by', null, 'verified_at', null, 'updated_at', '2026-12-12 13:05:00+07'::timestamptz),
      v_after_b12);

  insert into public.notifications (id, recipient_id, session_id, kind, payload, created_at, read_at) values
    ('d2026000-0000-4000-8000-000000000601', v_evaluasi_id, v_s_b_12, 'session_corrected',
      jsonb_build_object(
        'before', v_before_b12,
        'after', v_after_b12 || jsonb_build_object('status', 'pending', 'verified_by', null, 'verified_at', null, 'updated_at', '2026-12-12 13:05:00+07'::timestamptz)
      ),
      '2026-12-12 13:05:00+07', null),
    ('d2026000-0000-4000-8000-000000000602', v_evaluasi_id, v_s_b_12, 'session_verified',
      jsonb_build_object(
        'before', v_after_b12 || jsonb_build_object('status', 'pending', 'verified_by', null, 'verified_at', null, 'updated_at', '2026-12-12 13:05:00+07'::timestamptz),
        'after', v_after_b12
      ),
      '2026-12-12 13:10:00+07', null);

  -- 3 pembayaran awal tagihan Desember 2026: total uang masuk = Rp1.500.000
  insert into public.payments (
    id, client_id, billing_month, received_on, amount, method, note, recorded_by, created_at, updated_at
  ) values
    ('d2026000-0000-4000-8000-000000000701', v_client_a, '2026-12-01', '2026-12-10', 400000, 'transfer', 'Transfer Desember Demo Awan Kertas', v_finance_id, '2026-12-10 10:00:00+07', '2026-12-10 10:00:00+07'),
    ('d2026000-0000-4000-8000-000000000702', v_client_b, '2026-12-01', '2026-12-19', 600000, 'transfer', 'Transfer Desember Demo Bulan Kertas', v_finance_id, '2026-12-19 10:00:00+07', '2026-12-19 10:00:00+07'),
    ('d2026000-0000-4000-8000-000000000703', v_client_c, '2026-12-01', '2026-12-24', 500000, 'transfer', 'Transfer Desember Demo Bintang Kertas', v_finance_id, '2026-12-24 10:00:00+07', '2026-12-24 10:00:00+07');

  -- Contoh riwayat void; kas aktif tetap Rp1.500.000 sesuai angka Product.
  insert into public.payments (
    id, client_id, billing_month, received_on, amount, method, note, recorded_by,
    created_at, updated_at, voided_at, voided_by, void_reason
  ) values (
    'd2026000-0000-4000-8000-000000000704', v_client_a, '2026-12-01', '2026-12-10',
    100000, 'tunai', 'Contoh pembayaran yang dibatalkan', v_finance_id,
    '2026-12-10 11:00:00+07', '2026-12-10 11:05:00+07', '2026-12-10 11:05:00+07',
    v_finance_id, 'Transaksi contoh tercatat ganda'
  );
end $$;

commit;
