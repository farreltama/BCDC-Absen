# Database & RLS BCDC-Absen

Direktori ini berisi skema Postgres/Supabase, pengujian izin SQL, dan data seed demo untuk BCDC-Absen.

## Urutan Migrasi

Jalankan file migrasi secara berurutan pada SQL Editor Supabase atau melalui Supabase CLI:

1. `supabase/migrations/0001_initial_schema.sql` — Skema inti (`profiles`, `clients`, `service_types`, `therapist_clients`, `sessions`), trigger audit dasar, dan kebijakan RLS awal.
2. `supabase/migrations/0002_access_hardening.sql` — Penguatan hak akses per kolom, penutupan `UPDATE` langsung ke `sessions`, helper `security definer`, kolom `updated_by`, serta RPC `admin_correct_session` dan `admin_verify_session` dengan optimistic locking (`updated_at`).
3. `supabase/migrations/0003_phase2.sql` — Skema Fase 2:
   - Penambahan `username`, `job_title`, `discipline`, dan role `finance` pada `profiles`.
   - Penambahan `code` dan `price_per_session` pada `service_types`, serta indeks unik ternormalisasi pada `clients` dan `service_types`.
   - Penambahan `attendance_code`, `unit_price` (snapshot), dan `admin_note` pada `sessions`, plus aturan durasi per kode dan batas tanggal terapis (`Asia/Jakarta`).
   - Tabel baru: `client_schedules`, `session_revisions`, `notifications`, dan `payments`.
   - Trigger penjaga admin aktif terakhir & perlindungan diri admin (`trg_guard_admin`).
   - Pembaruan RPC `admin_correct_session`, `admin_verify_session` dan penambahan `admin_record_session`, `mark_notifications_read`, `record_payment`, serta `void_payment`.

4. `supabase/migrations/0004_phase3_packages.sql` — Skema Fase 3 (paket, tagihan, pembayaran terbagi, closing, laporan SQL). Rinciannya ada di bagian **Fase 3** di bawah.
5. `supabase/migrations/0005_evaluation_purchases.sql` — Pembelian Evaluasi tersendiri dan saldo kuota pada ringkasan absensi. Evaluasi **hanya** boleh dicatat pada paket Evaluasi. Sesi Evaluasi pada paket terapi ditolak dengan `EVALUATION_PACKAGE_REQUIRED` (submit, record, correct, link) agar tidak ada tagihan ganda. Role `anon` dicabut dari semua tabel, view, sequence, dan fungsi di `public`, termasuk default privileges. Fungsi baru tidak lagi executable oleh PUBLIC, jadi migrasi berikutnya wajib `grant execute ... to authenticated` secara eksplisit.
6. `supabase/migrations/0006_service_role_profiles.sql` — Memberi `service_role` hanya `SELECT, INSERT` pada `public.profiles`. Hak ini dibutuhkan Edge Function `admin-users` saat `create_account` menyisipkan profil lalu membacanya kembali (`insert().select("*")`). Tanpa hak ini, proyek Supabase baru menolak dengan `42501 permission denied for table profiles`. `reset_password` dan `set_active` memakai JWT pemanggil (`authenticated`), sedangkan akun Auth dikelola lewat Auth Admin API, jadi keduanya tidak butuh hak tabel tambahan. GRANT bersifat idempoten (aman bila grant manual sudah dijalankan) dan dilewati bila role `service_role` tidak ada (PGlite/Postgres biasa). Tidak ada hak baru untuk `anon` atau `authenticated`.
7. `supabase/migrations/0007_finance_reconciliation.sql` — `report_finance_month` menambah saldo awal (`receivable_open`, `deferred_open`, per paket dan summary), blok `reconciliation` (`opening_net`, `recognized`, `cash_in`, `closing_net`, `unlinked_recognized`, `unlinked_cash_in`, `difference`), dan `pending_sessions`. Rumus akuntansi dan KPI lama tidak berubah.
8. `supabase/migrations/0008_adjustment_and_future_guards.sql` — Adjustment baru wajib punya paket: error `ADJUSTMENT_PACKAGE_REQUIRED` dan constraint `adjustments_package_required` (`NOT VALID`, data lama tidak disentuh). Untuk `target_type='other'`, `p_target_id` adalah ID paket. Trigger `phase3_admin_future_guard` menolak admin dengan `FUTURE_SERVICE_DATE` untuk hadir/ganti/hangus setelah hari ini (Asia/Jakarta). Pengecekan hanya berjalan saat tanggal, kode, status, atau penghapusan berubah. Seed menonaktifkan trigger ini selama transaksinya karena memuat Januari 2027.
9. `supabase/migrations/0009_client_ledger_by_month.sql` — `report_client_ledger(p_client_id uuid, p_month date default null)` mengembalikan `{client_id, month, packages[{package_id, service_name, start_month, quota, status, opening_balance, debit, credit, closing_balance, receivable, deferred, entries[{date,kind,package_id,description,debit,credit,balance,ref_id,in_month}]}], totals{...}}`. Isinya hanya event sebelum akhir bulan. `p_month` null berarti seluruh riwayat. Versi 1 argumen dihapus, dan pemanggil lama dengan `p_client_id` saja tetap jalan karena `p_month` punya default.

> **Catatan:** Perubahan skema berikutnya menggunakan migrasi baru mulai `0010_...sql`.
>
> **Peringatan demo Desember (A1):** build Fase 2 yang dibekukan hanya berjalan di database **0001–0003**. Jangan terapkan 0004 ke proyek Supabase yang dipakai demo Fase 2. 0004 memindahkan kolom uang keluar dari `sessions` dan `service_types`, serta menutup INSERT langsung ke `sessions`.

## Fase 3 (0004–0005)

Sumber aturan: `docs/PHASE3_SPEC.md` (R1–R16, A1–A14, D1, D2, rumus bagian 4). Semua nominal dalam **Rupiah bulat**. Kolom uang bertipe `integer`, sedangkan total hasil hitung bertipe `bigint`. Semua fungsi `security definer` memakai `set search_path = ''`. Di akhir 0004, EXECUTE dicabut dari PUBLIC, anon, dan authenticated untuk **semua** fungsi `public`, lalu diberikan lagi ke `authenticated` hanya untuk daftar RPC dan helper di bawah. Pesan error selalu berbentuk `KODE: pesan` dengan SQLSTATE `P0001`.

**Hak anon (0005):** role `anon` tidak punya privilege apa pun di schema `public`. Ini mencakup semua tabel, view, sequence, dan fungsi, juga lewat `ALTER DEFAULT PRIVILEGES` untuk objek baru. Akibatnya PostgREST tidak menampilkan objek `public` di OpenAPI `/rest/v1/` untuk anon. Login memakai Supabase Auth, dan semua RPC, termasuk `assert_active_account`, dipanggil sebagai `authenticated`. Default EXECUTE untuk PUBLIC pada fungsi baru juga dicabut, sehingga setiap migrasi berikutnya wajib `grant execute ... to authenticated` secara eksplisit. Hal ini diuji di `tests/database-phase3.test.ts`.

Semua penulisan klinis dan keuangan berjalan berurutan lewat satu advisory lock transaksi (`phase3_lock`). Cakupannya kuota, batas harian, registrasi pertama, tautan Ganti, closing, dan pembayaran.

### Kerahasiaan dan akses (R12)

- **Kolom uang hanya ada di tabel uang**: `service_rates`, `clinic_settings`, `package_billing`, `session_billing`, `package_payments`, `package_payment_allocations`, `adjustments`, dan `payments` (Fase 2). RLS tabel-tabel itu hanya mengizinkan admin dan finance aktif.
- `service_types.price_per_session` dan `sessions.unit_price` dipindah ke `service_rates.rate` dan `session_billing.unit_price`, lalu di-drop.
- View uang (`service_catalog`, `client_packages`, `admin_sessions`) memakai `security_invoker = true` dan inner join ke tabel uang. Bagi terapis, hasilnya selalu kosong.
- Payload notifikasi berisi snapshot `before`/`after` baris `sessions` tanpa `admin_note`. Tabel `sessions` tidak lagi menyimpan nominal. Payload Fase 2 yang memuat `unit_price` dibersihkan.
- Fungsi `report_*` menolak selain admin/finance dengan `FORBIDDEN`.
- **Resign/nonaktif:**
  - `profiles` mendapat `employment_status` (`aktif`/`nonaktif`/`resign`) dan `resigned_on`. Status `resign` wajib disertai tanggal (check `profiles_resignation_check`).
  - Admin mengubahnya lewat UPDATE tabel (grant kolom `employment_status, resigned_on`, policy admin).
  - `is_active_admin/therapist/finance()` mensyaratkan `is_active` dan `employment_status='aktif'`. Akibatnya seluruh RLS dan RPC menolak akun resign. Pemanggilan RPC terapis mengembalikan `THERAPIST_RESIGNED`.
  - Sesi lama tetap ada di laporan.
  - Penjaga admin terakhir (`LAST_ADMIN`, `ADMIN_SELF_PROTECTED`) juga berlaku untuk perubahan status.
- **Login:** setelah sign-in, aplikasi memanggil `assert_active_account()`. Hasilnya baris profil sendiri, atau `THERAPIST_RESIGNED` (terapis nonaktif/resign), atau `FORBIDDEN` (akun lain yang tidak aktif atau tanpa profil).

| Data | Admin | Finance | Terapis aktif |
|---|---|---|---|
| `profiles` | semua | semua (baca) | diri sendiri + profil terkait sesinya |
| `clients`, `therapist_clients` | semua | semua (baca) | klien yang ditugaskan / baris miliknya |
| `packages`, `therapist_packages`, `package_schedules` | semua | baca | paket/jadwal klien yang ditugaskan |
| `sessions`, `therapist_sessions` | semua (termasuk terhapus) | semua termasuk pending, baca (A9) | sesi sendiri yang tidak terhapus |
| `admin_sessions`, `client_packages`, `service_catalog`, tabel uang | semua | baca | kosong |
| `month_closings` | semua | baca | baca |
| `clinic_settings` | baca + update | baca | kosong |
| `notifications` | — | — | milik sendiri |
| `session_revisions` | baca | — | — |

### Tabel dan kolom

| Tabel | Kolom penting | Tulis |
|---|---|---|
| `profiles` (diubah) | + `employment_status`, `resigned_on` | admin: update kolom tersebut |
| `service_types` (diubah) | + `category` (`terapi`/`konseling`/`evaluasi`), `billing_unit` (`per_sesi`/`per_jam`/`per_menit`), `standard_duration_minutes` null, `consumes_quota`, `billable`. − `price_per_session` | hanya RPC `admin_save_service_type`. Tidak ada DELETE, cukup nonaktifkan |
| `service_rates` **uang** | `service_type_id` PK, `rate`, `overtime_rate_per_minute` null, `tolerance_minutes` | lewat `admin_save_service_type` |
| `clinic_settings` **uang** | `id`=true, `registration_fee` (200000), `evaluation_interval_sessions` null, `updated_at`, `updated_by` | admin: `update (registration_fee, evaluation_interval_sessions)` |
| `clients` (diubah) | + `parent_phone` null, `registered_on`. Unique nama dicabut, diganti index unik `clients_name_phone_key` pada `(lower(trim(name)), digit telepon)` bila telepon terisi | admin: insert/update `name, is_active, parent_phone, registered_on`. Duplikat menghasilkan 23505 `clients_name_phone_key`, yang dipetakan aplikasi ke `DUPLICATE_CLIENT` |
| `packages` | `id` (UUID dari caller), `client_id`, `service_type_id`, `quota`, `duration_minutes` null, `start_month` (tanggal 1), `status` (`aktif`/`selesai`/`dihentikan`), `stopped_on`, `forfeited_sessions`, audit | RPC `admin_create_package`, `admin_stop_package`. Admin `update (status)` hanya `aktif`↔`selesai` |
| `package_billing` **uang** | `package_id` PK, `billing_unit`, `unit_rate` (terkunci), `overtime_rate_per_minute`, `tolerance_minutes`, `registration_fee`, `base_total` | hanya `admin_create_package` |
| `package_schedules` | `id`, `package_id`, `scheduled_date`, `therapist_id`, `duration_minutes` (1–120), `moved_from_date`, `moved_by`, `moved_at`, audit | admin: insert, delete, `update (therapist_id, duration_minutes)`; RPC `admin_bulk_schedule`, `admin_move_schedule` |
| `sessions` (diubah) | + `package_id` (null hanya untuk data Fase 2), `schedule_entry_id`, `replaces_session_id` (unik selama aktif, A3), `overtime_minutes`, `scheduled_duration_minutes`, snapshot laporan terapis `reported_*` (tidak bisa diubah), `deleted_at`, `deleted_by`. − `unit_price`. Durasi: `hadir`/`ganti` > 0, `izin`/`hutang`/`hangus` disimpan 0 | hanya RPC. INSERT dan UPDATE langsung ditutup |
| `session_billing` **uang** | `session_id` PK, `unit_price`, `billed_duration_minutes`, `overtime_billed`, `session_value` (sudah termasuk overtime), `overtime_charge` | dihitung trigger/RPC |
| `package_payments` **uang** | `id`, `client_id`, `received_on`, `amount`, `method` (`tunai`/`transfer`/`lainnya`), `note`, `recorded_by`, `voided_at`, `voided_by`, `void_reason`, timestamps | `record_package_payment`, `void_payment` |
| `package_payment_allocations` **uang** | PK (`payment_id`, `package_id`), `amount` > 0 | lewat `record_package_payment` (tidak bisa diubah) |
| `month_closings` | `month` PK, `closed_at`, `closed_by`, `note` | `admin_close_month` |
| `adjustments` **uang** | `id`, `effective_month`, `referenced_month` (FK bulan tertutup), `target_type` (`session`/`package`/`payment`/`other`), `target_id`, `package_id`, `amount_delta` ≠ 0, `reason`, `created_by`, `created_at` | `admin_create_adjustment` |
| `notifications` (diubah) | kind `session_corrected`, `session_verified`. Kind `session_deleted` dicadangkan dan belum dikirim | RPC admin; `mark_notifications_read` |
| `session_revisions` (diubah) | kind + `therapist_edit`, `therapist_delete`, `link` | RPC |
| `client_schedules`, `payments` (Fase 2) | dipensiunkan dan tetap terbaca. Penulisan `client_schedules` dicabut. `record_payment` di-drop. `payments` hanya bisa di-void lewat `void_payment` | — |

**View** (semua `security_invoker = true`):

| View | Isi |
|---|---|
| `therapist_service_types` | `id, code, name, category, billing_unit, standard_duration_minutes, consumes_quota, is_active` |
| `service_catalog` | `service_types` ⋈ `service_rates` |
| `therapist_packages` | `packages` + `remaining_quota` (kuota − `forfeited_sessions` − sesi pemakai kuota pending/verified) |
| `client_packages` | `therapist_packages` ⋈ `package_billing` + `overtime_total`, `evaluation_total`, `effective_total` = base + registrasi + overtime + evaluasi, `paid_total` (tidak void), `remaining_billing`, `payment_status` (`belum_bayar`/`cicilan`/`lunas`) |
| `therapist_sessions` | sesi tidak terhapus (tanpa kolom uang) |
| `admin_sessions` | semua sesi (termasuk terhapus) ⋈ `session_billing` |

### Aturan yang ditegakkan database

- **Kode (R5):** pemakai kuota adalah `hadir`, `ganti`, dan `hangus` pada layanan `consumes_quota`. Pendapatan diakui berasal dari `session_value` sesi verified yang tidak terhapus. `izin`, `hutang`, dan layanan `billable=false` bernilai 0. Terapis hanya boleh mengirim `hadir`/`ganti`.
- **Ganti (D2):**
  - Terapis boleh mengirim atau mengubah Ganti dengan `replaces_session_id` null.
  - Verifikasi, atau `admin_record_session` yang langsung verified, menolak Ganti tanpa tautan dengan `GANTI_NOT_LINKED`.
  - Admin menautkan lewat parameter `p_replaces_session_id` pada **`admin_correct_session`** (dipilih daripada RPC baru). Target tautan harus sesi `izin`/`hutang` verified pada paket dan layanan yang sama, paling banyak satu Ganti aktif (`INVALID_REPLACEMENT`).
  - Kode sesi asal yang sudah punya pengganti tidak bisa diubah, sehingga tidak ada hitung ganda.
  - Hutang yang diubah menjadi Hangus memakai kuota dan diakui sekali.
- **Evaluasi (D1):**
  - Layanan `evaluasi` disimpan sebagai `billable=true` dan `consumes_quota=false`, dengan tarif awal 275000 per sesi.
  - Evaluasi **hanya** dicatat pada paket Evaluasi milik klien, dibuat dengan `admin_create_package` dan layanan Evaluasi (0005). Sesi Evaluasi pada paket terapi/konseling ditolak dengan `EVALUATION_PACKAGE_REQUIRED`. Ini berlaku untuk submit, record, correct, dan link ke paket. Dengan begitu Evaluasi hanya punya satu jalur tagihan dan tidak pernah tertagih ganda. `evaluation_total` pada paket terapi selalu 0 untuk data baru.
  - Paket Evaluasi mengunci tarif saat pembelian dan membatasi realisasi (`hadir`/`ganti`/`hangus`) menurut jumlah sesi yang dibeli (`QUOTA_EXHAUSTED`). Nilainya masuk tagihan dasar paket itu dan tidak memakai kuota terapi. Pendapatan dan jam kerja Evaluasi dihitung seperti biasa. `remaining_quota` adalah sisa sesi Evaluasi yang dibeli.
- **Batas harian (R6):** untuk satu klien dan satu tanggal, semua sesi aktif harus satu layanan (`MIXED_SERVICE`). Akibatnya Evaluasi juga tidak boleh sehari dengan terapi (default Q9). Total menit ≤ 120 (`DAILY_LIMIT`), dihitung dari durasi `hadir`/`ganti` dan durasi jadwal untuk `hangus`. Pesan tidak menyebut terapis lain.
- **Kuota (A2):** ditolak bila paket tidak aktif (`PACKAGE_INACTIVE`/`PACKAGE_STOPPED`) atau kuota habis (`QUOTA_EXHAUSTED`). Sesi pending ikut dihitung.
- **Hangus** memerlukan jadwal awal pada paket, terapis, dan tanggal yang sama (`SCHEDULE_REQUIRED`). Durasi jadwal disalin ke `scheduled_duration_minutes`.
- **Paket:**
  - Tagihan dasar = kuota × `billing_session_charge(satuan, tarif, …, durasi paket)`.
  - Registrasi diambil dari `clinic_settings` hanya untuk paket pertama seumur klien.
  - Penghentian menolak sesi pending (`PACKAGE_HAS_PENDING`) dan tanggal di luar periode (`INVALID_STOP_DATE`). Sisa kuota menjadi `forfeited_sessions` dan diakui pada bulan `stopped_on` (A5), tanpa jam kerja.
- **Durasi tertagih (R7/R8):** durasi paket, atau durasi standar layanan, atau durasi jadwal, atau durasi aktual. Overtime hanya untuk `konseling` verified `hadir`/`ganti` dengan `overtime_minutes` > 0 dan dikonfirmasi `p_overtime_billed=true`. Selain kondisi itu hasilnya `INVALID_OVERTIME`. Tambahan dibatasi oleh `durasi paket + overtime_minutes`.
- **Closing (R13):**
  - `MONTH_CLOSED` untuk sesi, jadwal, paket baru, penghentian, pembayaran, alokasi, dan void yang tanggalnya ada di bulan tertutup.
  - Koreksi sesi verified harus tetap di bulan yang sama (`CROSS_MONTH_CORRECTION`, A4).
  - Closing ditolak bila bulan belum berakhir menurut Asia/Jakarta (`MONTH_NOT_ENDED`) atau masih ada pending (`MONTH_HAS_PENDING`).
- **Adjustment (A8):**
  - Bulan efektif default adalah bulan berjalan Asia/Jakarta, harus terbuka, dan harus setelah bulan rujukan.
  - `session`/`package` mengubah pendapatan diakui paketnya. `payment` mengubah kas paket. Pembayaran yang dibagi ke lebih dari satu paket ditolak (`INVALID_ADJUSTMENT`).
  - `other` hanya masuk ke ringkasan.
- **Akrual (R10):** per paket. Diakui di M = nilai sesi verified bertanggal M + registrasi bila `start_month`=M + sisa hangus bila `stopped_on` di M + adjustment non-payment. Kas M = alokasi pembayaran tidak void dengan `received_on` di M + adjustment payment. Piutang dan diterima di muka dihitung dari kumulatif per paket.

### RPC (tanda tangan final)

| RPC | Parameter | Kembali | Peran | Error |
|---|---|---|---|---|
| `assert_active_account` | — | `profiles` | semua | `FORBIDDEN`, `THERAPIST_RESIGNED` |
| `admin_save_service_type` | `p_id uuid, p_code text, p_name text, p_category text, p_billing_unit text, p_rate integer, p_overtime_rate_per_minute integer default null, p_tolerance_minutes integer default 0, p_standard_duration_minutes integer default null, p_consumes_quota boolean default true, p_billable boolean default true, p_is_active boolean default true` | `service_catalog` | admin | `FORBIDDEN`, `INVALID_PRICE`, `INVALID_OVERTIME`, `INVALID_DURATION`, `INVALID_SERVICE_TYPE`, `SERVICE_IN_USE`, 23505 |
| `admin_create_package` | `p_package_id uuid, p_client_id uuid, p_service_type_id uuid, p_quota integer, p_duration_minutes integer, p_start_month date` | `client_packages` | admin | `FORBIDDEN`, `INVALID_CLIENT`, `CLIENT_INACTIVE`, `INVALID_SERVICE_TYPE`, `SERVICE_INACTIVE`, `INVALID_QUOTA`, `INVALID_DURATION`, `INVALID_BILLING_MONTH`, `MONTH_CLOSED`, 23505 |
| `admin_stop_package` | `p_package_id uuid, p_stopped_on date, p_expected_updated_at timestamptz` | `client_packages` | admin | `FORBIDDEN`, `PACKAGE_NOT_FOUND`, `PACKAGE_STOPPED`, `SESSION_CONFLICT`, `INVALID_STOP_DATE`, `PACKAGE_HAS_PENDING`, `MONTH_CLOSED` |
| `admin_bulk_schedule` | `p_package_id uuid, p_therapist_id uuid, p_duration_minutes integer, p_dates date[]` | `setof package_schedules` | admin | `FORBIDDEN`, `INVALID_SCHEDULE_DATE`, `PACKAGE_NOT_FOUND`, `PACKAGE_INACTIVE`, `INVALID_DURATION`, `INVALID_THERAPIST`, `INVALID_ASSIGNMENT`, `SCHEDULE_OVER_QUOTA`, `MONTH_CLOSED` |
| `admin_move_schedule` | `p_schedule_id uuid, p_new_date date, p_expected_updated_at timestamptz` | `package_schedules` | admin | `FORBIDDEN`, `SCHEDULE_NOT_FOUND`, `SESSION_CONFLICT`, `INVALID_SCHEDULE_DATE`, `PACKAGE_INACTIVE`, `MONTH_CLOSED` |
| `submit_session` | `p_session_id uuid, p_package_id uuid, p_client_id uuid, p_service_type_id uuid, p_service_date date, p_duration_minutes integer, p_attendance_code text default 'hadir', p_overtime_minutes integer default null, p_replaces_session_id uuid default null` | `therapist_sessions` | terapis | `FORBIDDEN`, `THERAPIST_RESIGNED`, `NO_ACTIVE_PACKAGE`, `PACKAGE_NOT_FOUND`, `INVALID_CLIENT`, `INVALID_SERVICE_TYPE`, `INVALID_THERAPIST`, `INVALID_ASSIGNMENT`, `CLIENT_INACTIVE`, `SERVICE_INACTIVE`, `PACKAGE_INACTIVE`, `PACKAGE_STOPPED`, `FUTURE_SERVICE_DATE`, `INVALID_ATTENDANCE_CODE`, `INVALID_DURATION`, `INVALID_OVERTIME`, `INVALID_REPLACEMENT`, `QUOTA_EXHAUSTED`, `EVALUATION_PACKAGE_REQUIRED`, `MIXED_SERVICE`, `DAILY_LIMIT`, `MONTH_CLOSED`, 23505 |
| `update_pending_session` | `p_session_id uuid, p_expected_updated_at timestamptz, p_service_date date, p_duration_minutes integer, p_attendance_code text default null, p_overtime_minutes integer default null, p_replaces_session_id uuid default null` | `therapist_sessions` | terapis pemilik | seperti `submit_session` + `SESSION_NOT_FOUND`, `SESSION_NOT_PENDING`, `SESSION_CONFLICT`. Overtime dan tautan diganti dengan nilai parameter, sedangkan kode NULL mempertahankan nilai lama |
| `delete_pending_session` | `p_session_id uuid, p_expected_updated_at timestamptz` | `therapist_sessions` (baris terhapus lunak) | terapis pemilik | `FORBIDDEN`, `THERAPIST_RESIGNED`, `SESSION_NOT_FOUND`, `SESSION_NOT_PENDING`, `SESSION_CONFLICT`, `MONTH_CLOSED` |
| `admin_record_session` | `p_session_id uuid, p_package_id uuid, p_therapist_id uuid, p_client_id uuid, p_service_type_id uuid, p_service_date date, p_duration_minutes integer, p_attendance_code text, p_overtime_minutes integer default null, p_overtime_billed boolean default false, p_replaces_session_id uuid default null, p_admin_note text default null` | `admin_sessions` (verified) | admin | aturan sesi + `GANTI_NOT_LINKED`, `SCHEDULE_REQUIRED`. Notifikasi `session_verified` |
| `admin_correct_session` | `p_session_id uuid, p_expected_updated_at timestamptz, p_therapist_id uuid, p_package_id uuid, p_service_type_id uuid, p_service_date date, p_duration_minutes integer, p_attendance_code text default null, p_overtime_minutes integer default null, p_overtime_billed boolean default null, p_replaces_session_id uuid default null, p_admin_note text default null` | `admin_sessions` | admin | aturan sesi + `SESSION_NOT_FOUND`, `SESSION_CONFLICT`, `CROSS_MONTH_CORRECTION`, `GANTI_NOT_LINKED`. Parameter NULL mempertahankan nilai lama. Juga dipakai untuk menautkan Ganti. Notifikasi `session_corrected`, termasuk ke terapis lama bila terapis diganti |
| `admin_verify_session` | `p_session_id uuid, p_expected_updated_at timestamptz, p_overtime_billed boolean default null` | `admin_sessions` | admin | `FORBIDDEN`, `SESSION_NOT_FOUND`, `SESSION_CONFLICT`, `SESSION_ALREADY_VERIFIED`, `NO_ACTIVE_PACKAGE`, `GANTI_NOT_LINKED`, `INVALID_OVERTIME`, `MONTH_CLOSED`. Notifikasi `session_verified`, `FUTURE_SERVICE_DATE` (admin, hadir/ganti/hangus, 0008) |
| `admin_link_session_to_package` | `p_session_id uuid, p_expected_updated_at timestamptz, p_package_id uuid` | `admin_sessions` | admin | `FORBIDDEN`, `SESSION_NOT_FOUND`, `SESSION_CONFLICT`, `PACKAGE_NOT_FOUND`, `INVALID_CLIENT`, `INVALID_SERVICE_TYPE`, `EVALUATION_PACKAGE_REQUIRED`, `QUOTA_EXHAUSTED`, `GANTI_NOT_LINKED`, `MONTH_CLOSED` |
| `mark_notifications_read` | `ids uuid[]` | `integer` | terapis | `FORBIDDEN`, `THERAPIST_RESIGNED` |
| `record_package_payment` | `p_payment_id uuid, p_client_id uuid, p_received_on date, p_amount integer, p_method text, p_note text, p_allocations jsonb` (`[{"package_id":…, "amount":…}]`) | `jsonb` (baris + `allocations`) | admin, finance | `FORBIDDEN`, `INVALID_AMOUNT`, `INVALID_PAYMENT_METHOD`, `INVALID_CLIENT`, `INVALID_ALLOCATION` (nol, negatif, ganda, paket klien lain), `ALLOCATION_MISMATCH` (kosong atau jumlah ≠ nominal), `MONTH_CLOSED`, 23505 |
| `void_payment` | `p_payment_id uuid, p_reason text` | `jsonb` | admin, finance | `FORBIDDEN`, `VOID_REASON_REQUIRED`, `PAYMENT_NOT_FOUND`, `PAYMENT_ALREADY_VOIDED`, `MONTH_CLOSED`. Berlaku untuk `package_payments` dan `payments` Fase 2 |
| `admin_close_month` | `p_month date, p_note text default null` | `month_closings` | admin | `FORBIDDEN`, `INVALID_BILLING_MONTH`, `MONTH_ALREADY_CLOSED`, `MONTH_NOT_ENDED`, `MONTH_HAS_PENDING` |
| `admin_create_adjustment` | `p_adjustment_id uuid, p_referenced_month date, p_target_type text, p_target_id uuid, p_amount_delta integer, p_reason text, p_effective_month date default null` | `adjustments` | admin | `FORBIDDEN`, `ADJUSTMENT_REASON_REQUIRED`, `INVALID_BILLING_MONTH`, `MONTH_NOT_CLOSED`, `MONTH_CLOSED`, `INVALID_ADJUSTMENT`, `ADJUSTMENT_PACKAGE_REQUIRED` (0008) |
| `report_finance_month` | `p_month date` | `jsonb` `{month, closed, summary{month,cash_in,recognized,receivable_open,deferred_open,receivable,deferred,remaining_billing,remaining_quota}, reconciliation{...}, pending_sessions, packages[{package_id,client_id,client_name,service_type_id,month,cash_in,recognized,receivable_open,deferred_open,receivable,deferred,remaining_billing,remaining_quota}]}` (0007) | admin, finance | `FORBIDDEN`, `INVALID_BILLING_MONTH` |
| `report_client_ledger` | `p_client_id uuid, p_month date default null` | `jsonb` per paket (0009, lihat daftar migrasi). `kind` bernilai `sesi`/`registrasi`/`hangus_berhenti`/`adjustment`/`pembayaran`. Saldo positif berarti piutang, negatif berarti DdM | admin, finance | `FORBIDDEN` |
| `report_attendance_summary` | `p_month date` | `jsonb` `{month, rows[{therapist_id,therapist_name,client_id,client_name,package_id,hadir,izin,ganti,hutang,hangus,quota,remaining}], totals{hadir,izin,ganti,hutang,hangus,quota,remaining,forfeited}}`. Kode menghitung sesi verified. Totals menghitung kuota sekali per paket dan mencatat sisa hangus akibat penghentian bulan tersebut pada `forfeited`. Paket dengan sisa kuota tanpa realisasi menampilkan satu baris nol dengan terapis dari jadwal atau penugasan | admin, finance | `FORBIDDEN`, `INVALID_BILLING_MONTH` |
| `report_therapist_hours` | `p_month date` | `jsonb` array `{therapist_id,therapist_name,weekday_minutes,saturday_minutes,sunday_minutes,total_minutes}` | admin, finance | `FORBIDDEN`, `INVALID_BILLING_MONTH` |
| `report_therapist_discrepancy` | `p_month date` | `jsonb` array `{therapist_id,therapist_name,reported_minutes,admin_minutes,difference_minutes,sessions[{session_id,service_date,client_id,reported_minutes,admin_minutes,label}]}`. `difference` = admin − laporan (A11). Label: `sesuai`, `dikoreksi`, `menunggu verifikasi`, `tanpa laporan terapis` | admin, finance | `FORBIDDEN`, `INVALID_BILLING_MONTH` |

Helper yang dapat dieksekusi `authenticated` (boolean/angka, tanpa data uang):
- `billing_hourly_charge(p_minutes, p_rate_per_hour, p_rate_per_minute, p_tolerance) → bigint`
- `billing_session_charge(p_unit, p_rate, p_rate_per_minute, p_tolerance, p_minutes) → bigint`
- `is_active_admin/therapist/finance()`, `has_own_session_for_*()`, `phase3_staff()`, `phase3_assigned(uuid)`, `phase3_remaining(uuid)`. Ketiga yang terakhir dipakai RLS dan view.

Fungsi `phase3_*` lain dan fungsi trigger tidak bisa dieksekusi klien.

Kode error baru di luar daftar Back-end `b4f0248`: `SCHEDULE_REQUIRED`, `INVALID_SCHEDULE_DATE`, `INVALID_STOP_DATE`, `PACKAGE_HAS_PENDING`. `REPLACES_REQUIRED` dan `NOT_ASSIGNED` tidak dipakai 0004; penugasan memakai `INVALID_ASSIGNMENT`. Pelanggaran constraint memakai SQLSTATE standar (`23505`, `23514`, `23503`), dan akses tabel ditolak `42501`. UPDATE yang disaring RLS menghasilkan 0 baris tanpa error.

### ERD Fase 3

```mermaid
erDiagram
  profiles ||--o{ therapist_clients : "ditugaskan"
  clients ||--o{ therapist_clients : ""
  clients ||--o{ packages : "membeli"
  service_types ||--|| service_rates : "tarif (uang)"
  service_types ||--o{ packages : ""
  packages ||--|| package_billing : "tagihan terkunci (uang)"
  packages ||--o{ package_schedules : "jadwal awal"
  profiles ||--o{ package_schedules : "terapis"
  packages ||--o{ sessions : "realisasi"
  package_schedules |o--o{ sessions : "schedule_entry_id"
  sessions |o--o| sessions : "replaces_session_id (Ganti)"
  sessions ||--|| session_billing : "nilai sesi (uang)"
  sessions ||--o{ session_revisions : "audit"
  sessions ||--o{ notifications : ""
  profiles ||--o{ notifications : "penerima"
  clients ||--o{ package_payments : "transfer"
  package_payments ||--|{ package_payment_allocations : "dibagi"
  packages ||--o{ package_payment_allocations : ""
  packages |o--o{ adjustments : ""
  month_closings ||--o{ adjustments : "referenced_month"
  profiles {
    text employment_status "aktif | nonaktif | resign"
    date resigned_on
  }
  clinic_settings {
    boolean id PK
    integer registration_fee
    integer evaluation_interval_sessions
  }
```

## Cara Menjalankan Tes

### 1. Suite PGlite Lokal (Otomatis)

Di root repository (memakai Node.js 22+):

```powershell
New-Item -ItemType Directory -Force D:/BCDC-temp | Out-Null
$env:TEMP = 'D:/BCDC-temp'
$env:TMP = $env:TEMP
$env:npm_config_cache = 'D:/BCDC-temp/npm-cache'
npm ci
npm test
npm run build
```

- `tests/database.test.ts` menjalankan migrasi **0001–0003** dan menguji skenario MVP dan Fase 2. Pengujiannya mencakup `supabase/tests/permissions.sql` (dijalankan dua kali), upgrade 0001/0002, serta seed `supabase/seed/demo_desember_2026.sql`.
- `tests/database-phase3.test.ts` menjalankan migrasi Fase 3 dan menguji:
  - vektor `tests/fixtures/billing-golden.json` (salinan identik dari `fase3/backend`);
  - paket, registrasi, dan tarif terkunci;
  - jadwal, batas harian, kuota, Ganti (D2), Hangus, dan Evaluasi (D1);
  - edit dan hapus lunak oleh terapis, serta overtime konseling;
  - pembayaran terbagi dan void, akrual contoh Adi, closing, dan adjustment;
  - penghentian paket;
  - kerahasiaan JWT terapis, akses finance, dan resign (R12);
  - upgrade dari 0003 berisi data, termasuk `supabase/tests/phase3_preflight.sql`.

`supabase start` belum diuji karena Supabase CLI dan image-nya belum terpasang. Image tersebut berukuran beberapa GB dan akan tersimpan di disk Docker Desktop. PGlite menjalankan SQL dan RLS pada mesin Postgres nyata dengan JWT simulasi. Auth hosted, PostgREST, dan konkurensi beberapa koneksi masih memerlukan verifikasi QA.

### Preflight Fase 3

`supabase/tests/phase3_preflight.sql` bersifat read-only. **Bagian A** dijalankan sebelum 0004 pada database 0001–0003: status migrasi, baseline jumlah baris, objek yang diganti 0004 (hasil harus kosong), serta data yang berubah makna. **Bagian B** dijalankan sesudah 0004: RLS di semua tabel, tidak ada kolom uang di tabel terapis, tidak ada fungsi yang bisa dieksekusi anon, daftar fungsi untuk `authenticated`, dan kelengkapan pemindahan uang. **Jangan** menerapkan 0004 ke proyek demo Fase 2 `agnpumpzrxvcgbabafrq`.

### 2. Suite Izin SQL di Proyek Supabase Uji

`permissions.sql` adalah suite Fase 2 untuk database 0001–0003. Akses Fase 3 diuji di `tests/database-phase3.test.ts`.

1. Buat 4 akun Auth fiktif di Supabase Authentication:
   - `admin-test@example.com`
   - `terapis-a-test@example.com`
   - `terapis-b-test@example.com`
   - `finance-test@example.com`
2. Jalankan seluruh isi `supabase/tests/permissions.sql` di SQL Editor.
3. Skrip berjalan di dalam transaksi (`begin; ... rollback;`) sehingga seluruh data uji otomatis dibersihkan di akhir eksekusi.

## Seed Fase 3

Pada database uji terisolasi, terapkan 0001–0005, buat lima akun Auth sesuai `scripts/ci-local-accounts.mjs` di cabang integrasi, lalu jalankan `supabase/seed/phase3_fixture.sql` sebagai pemilik tabel. Skrip mencari akun dari email sintetis dan membuat profil serta data sesuai dataset Product. Database awal harus bebas dari klien dan closing. Menjalankan ulang fixture yang sudah lengkap merupakan no-op. Untuk mengulang skenario dari awal, pakai database uji baru.

Fixture dapat dimuat sebelum Desember berakhir atau sebelum jadwal Januari berlangsung. Pada kondisi itu, skrip memuat laporan awal, penghentian, dan closing bertanggal masa depan sebagai data uji melalui akses pemilik tabel. Setelah tanggalnya tiba, operasi tersebut memakai RPC biasa. `tests/phase3-seed.test.ts` menjalankan seed dua kali dan memeriksa KPI, ringkasan absensi, dan jam kerja terhadap dataset Product.

## Cara Menjalankan Seed Demo (Desember 2026)

Data demo (`supabase/seed/demo_desember_2026.sql`) seluruhnya **fiktif** dan memakai harga contoh (bukan harga resmi klinik).

1. Pastikan migrasi `0001` sampai `0003` sudah dijalankan.
2. Buat 5 akun Auth beserta profilnya terlebih dahulu melalui **Edge Function** manajemen akun (atau lingkungan admin tepercaya) dengan `username` dan `role` berikut:
   - `demo.admin` (`admin`)
   - `demo.finance` (`finance`)
   - `demo.wicara` (`terapis`)
   - `demo.evaluasi` (`terapis`)
   - `demo.sensori` (`terapis`)
3. Jalankan `supabase/seed/demo_desember_2026.sql` di SQL Editor.
   - Jika salah satu dari 5 profil belum ada, skrip akan gagal dengan pesan `DEMO_PREREQ_MISSING`.
   - Skrip bersifat **idempoten**; jalankan ulang kapan saja untuk mereset data demo ke kondisi awal (3 klien, 3 layanan, 3 jadwal awal, 15 sesi Desember 2026 dengan 13 terverifikasi & 2 menunggu, nilai jasa Rp1.800.000, uang masuk Rp1.500.000, dan 2 notifikasi belum dibaca milik `demo.evaluasi`).

Seed dijalankan dengan hak pemilik tabel pada proyek demo. Seluruh data sesi, audit,
notifikasi, pembayaran, jadwal, dan penugasan untuk tiga ID klien demo di-reset dalam
satu transaksi, termasuk tambahan selama presentasi. Trigger sesi dan jadwal dimatikan
sementara dalam transaksi untuk memuat fixture bertanggal sampai 31 Desember sebelum
tanggal tersebut tiba. Trigger diaktifkan kembali sebelum commit. Empat baris pembayaran
terdiri dari tiga transfer aktif dan satu contoh void Rp100.000, sehingga kas aktif tetap
Rp1.500.000. Nama/kode master demo harus tersedia untuk ID fixture yang ditetapkan.

## Kontrak Fase 2 (hanya untuk database 0001–0003)

### Verifikasi upgrade pada proyek berisi data

1. Pastikan status migrasi hosted benar-benar 0001 dan 0002. Jalankan
   `supabase/tests/phase2_preflight.sql` sebagai pemilik tabel. Dua hasil duplikat
   harus kosong, kolom `updated_by` wajib NOT NULL, kedua RPC harus ada, dan trigger
   yang diperiksa harus enabled. Simpan baseline jumlah baris.
2. Buat backup/salinan database untuk uji upgrade. Tempatkan dump, log, dan cache di
   Disk D. Simpan snapshot lima tabel lama beserta seluruh kolomnya. Jadwalkan upgrade
   saat penulisan aplikasi dihentikan agar perbandingan baseline konsisten.
3. Terapkan 0003 terbaru dalam satu transaksi. Supabase migration runner memakai
   transaksi per migrasi. Untuk SQL Editor, bungkus seluruh isi file dengan `BEGIN`
   dan `COMMIT`. Jika terjadi error, jalankan `ROLLBACK` sebelum mencoba lagi.
4. Bandingkan seluruh kolom lama dan jumlah baris dengan backup. Tambahan username,
   kode layanan, attendance_code dan harga mengikuti backfill yang didokumentasikan.
   Perubahan 0003 terbaru mematikan trigger timestamp profil/layanan hanya selama
   backfill sehingga `updated_at` lama terpelihara. Periksa trigger kembali enabled,
   RLS sembilan tabel aktif, dan grant RPC/table sesuai kontrak.
5. Jalankan suite izin di proyek uji dengan empat akun fixture. Suite melakukan
   rollback. Tes PGlite membuktikan upgrade data pending dan verified, mempertahankan
   seluruh kolom lama, serta rollback utuh bila nama ternormalisasi bentrok.
6. Setelah hasil salinan sesuai, gunakan prosedur transaksi yang sama untuk rollout
   hosted yang disetujui. Seed adalah langkah demo terpisah yang mereset data demo.

Perbaikan ada pada 0003 karena mencegah perubahan timestamp saat upgrade pertama.
Jika versi 0003 sebelumnya sudah diterapkan, timestamp sebelum backfill hanya dapat
dipulihkan dari backup yang valid. Jangan menjalankan ulang seluruh 0003 pada skema
yang sudah Fase 2. Audit ini memverifikasi upgrade lokal, sementara keadaan terbaru
dan penerapan hosted perlu dicatat oleh Run/QA.

### Urutan akun demo dan konfigurasi signup

Sesudah migrasi, gunakan admin aktif yang sudah tersedia untuk memanggil Edge Function
`admin-users` dan membuat lima username demo. Periksa akun/profil yang sudah ada terlebih
dahulu dan gunakan akun tersebut bila username, role, serta ID Auth cocok. Seed mencari
profil berdasarkan username dan menggunakan ID yang dikembalikan, sehingga tidak membuat
ulang akun Auth. Seed gagal dengan `DEMO_PREREQ_MISSING` jika profil/role belum sesuai,
atau `DEMO_MASTER_CONFLICT` jika nama/kode master dimiliki ID lain. Seluruh reset berjalan
dalam transaksi. Gunakan proyek demo untuk reset tersebut.

Signup publik dapat dimatikan tanpa menutup API Auth Admin `createUser`. Implementasi
Edge Function saat audit memvalidasi JWT pemanggil dan profil admin aktif, kemudian
membuat client terpisah dengan `SUPABASE_SERVICE_ROLE_KEY` dan memanggil
`admin.auth.admin.createUser({ email, password, email_confirm: true })`. Handler signup
Supabase memeriksa `DisableSignup`, sedangkan handler adminUserCreate memakai otorisasi
admin. Referensi kode upstream adalah
[signup.go](https://github.com/supabase/auth/blob/master/internal/api/signup.go) dan
[admin.go](https://github.com/supabase/auth/blob/master/internal/api/admin.go).

Run/QA dapat membuktikan konfigurasi pada proyek uji dengan mencatat nilai awal,
menetapkan `disable_signup=true`, memastikan signup anonim ditolak dengan
`signup_disabled`, membuat akun fiktif melalui Edge Function menggunakan admin aktif,
kemudian memverifikasi profil dan login akun baru. Ulangi pemanggilan dengan terapis
untuk memastikan respons 403. Verifikasi runtime hosted ini belum dijalankan dalam audit
lokal, dan nilai `disable_signup=false` dari laporan QA perlu dibaca ulang sebelum perubahan.

ERD di bawah mencantumkan seluruh kolom dan tipe tabel. Kolom nullable adalah
`profiles.job_title/discipline`, `client_schedules.therapist_id/start_time/valid_to`,
`sessions.admin_note/verified_by/verified_at`, `session_revisions.before`,
`notifications.read_at`, serta `payments.note/voided_at/voided_by/void_reason`.
Kolom lain wajib terisi. UUID sesi dan pembayaran berasal dari caller. UUID klien,
layanan, jadwal, revision, dan notifikasi memiliki default `gen_random_uuid()`.
ID profil merujuk `auth.users.id`. Semua FK lainnya merujuk ID tabel pada ERD.

Signature RPC publik berikut memakai nama parameter persis untuk PostgREST.

```sql
admin_correct_session(
  p_session_id uuid, p_expected_updated_at timestamptz, p_therapist_id uuid,
  p_client_id uuid, p_service_type_id uuid, p_service_date date,
  p_duration_minutes integer, p_attendance_code text default null,
  p_admin_note text default null
) returns public.sessions

admin_verify_session(
  p_session_id uuid, p_expected_updated_at timestamptz
) returns public.sessions

admin_record_session(
  p_session_id uuid, p_therapist_id uuid, p_client_id uuid,
  p_service_type_id uuid, p_service_date date, p_duration_minutes integer,
  p_attendance_code text default 'hadir', p_admin_note text default null
) returns public.sessions

mark_notifications_read(ids uuid[]) returns integer

record_payment(
  p_payment_id uuid, p_client_id uuid, p_billing_month date, p_received_on date,
  p_amount integer, p_method text, p_note text default null
) returns public.payments

void_payment(p_payment_id uuid, p_reason text) returns public.payments
```

`admin_correct_session` mempertahankan kode dan catatan jika parameter tambahannya
NULL atau dihilangkan. String kosong mengosongkan catatan. Harga diambil server ketika
insert atau mengganti layanan. Verifikasi membekukan semua kolom sesi. Admin record
menghasilkan sesi verified, audit `record`, dan notifikasi `session_verified`.
Setiap koreksi/verifikasi menyimpan snapshot lengkap `before` dan `after` sebagai JSONB
dan payload notifikasi dengan dua key tersebut. Pergantian terapis mengirim notifikasi
koreksi kepada pemilik lama dan pemilik baru. Revisions hanya dibaca admin.

RPC notifikasi hanya mengubah notifikasi belum dibaca milik terapis aktif yang memanggil.
Hasil integer menghitung baris yang baru ditandai. UUID asing/array kosong/NULL memberi
hasil 0. Retry UUID yang sama untuk sesi/pembayaran menghasilkan unique violation,
sehingga caller dapat membaca kembali ID tersebut. Void kedua ditolak.

| Operasi | Prefix pesan error aplikasi, SQLSTATE P0001 |
|---|---|
| Correct / verify | `FORBIDDEN`, `SESSION_NOT_FOUND`, `SESSION_ALREADY_VERIFIED`, `SESSION_CONFLICT` |
| Correct / record, validasi target | `INVALID_THERAPIST`, `INVALID_CLIENT`, `INVALID_SERVICE_TYPE`, `EVALUATION_PACKAGE_REQUIRED` (0005), `INVALID_ASSIGNMENT`, `INVALID_ATTENDANCE_CODE`, `INVALID_DURATION` |
| Record / record_payment / mark_notifications_read | `FORBIDDEN` |
| Void | `FORBIDDEN`, `VOID_REASON_REQUIRED`, `PAYMENT_NOT_FOUND`, `PAYMENT_ALREADY_VOIDED` |
| Insert terapis | `INVALID_ATTENDANCE_CODE`, `FUTURE_SERVICE_DATE` |
| Update/delete profil admin | `ADMIN_SELF_PROTECTED`, `LAST_ADMIN` |
| Tulis jadwal | `INVALID_THERAPIST` |

Constraint memakai SQLSTATE PostgreSQL standar `23502` (NULL), `23503` (FK),
`23505` (duplikat), `23514` (check), dan akses ditolak memakai `42501`.
UPDATE master yang disaring RLS dapat menghasilkan nol baris. Caller perlu memeriksa
hasil tulis. Lock bersaing dapat menghasilkan `40P01` atau `40001`; retry seluruh transaksi
dan muat ulang versi sesi jika diperlukan.

Finance membaca profil dirinya untuk login, sesi verified, klien, layanan, jadwal,
dan payments. Label profil terapis untuk rekap finance memerlukan kontrak API tersendiri.
Terapis membaca sesi sendiri, master yang diizinkan policy, jadwal klien yang ditugaskan,
serta notifikasi miliknya. Profil/role/username baru dikelola melalui server tepercaya.
Helper akses `is_active_admin()`, `is_active_therapist()`, `is_active_finance()` mengembalikan
boolean. Helper `has_own_session_for_client(uuid)`, `has_own_session_for_service(uuid)`,
dan `has_own_session_for_profile(uuid)` juga mengembalikan boolean. Helper internal
`validate_session_target`, `lock_pending_session`, `audit_session_change`, dan fungsi trigger
tidak memiliki grant EXECUTE ke authenticated. Semua security definer memakai search_path kosong.

Migrasi data lama memberi username UUID tanpa tanda hubung, kode layanan `LEGACY_`
diikuti UUID tanpa tanda hubung, dan harga awal 0 karena harga historis belum tersedia.
Admin perlu menetapkan harga resmi sebelum operasional. Duplikat nama setelah lower/trim
harus dibereskan sebelum pembuatan indeks unik. Nama dan kode default dapat diganti melalui
jalur administrasi yang sesuai. Durasi maksimum dan batas input mundur masih menunggu
keputusan Product. PGlite menguji SQL dan RLS dengan JWT simulasi. Auth hosted, PostgREST,
Edge Function, serta konkurensi beberapa koneksi memerlukan verifikasi integrasi QA.

## ERD Fase 2 (0001–0003)

```mermaid
erDiagram
  profiles {
    uuid id PK
    text display_name
    text username UK
    text role "admin | terapis | finance"
    text job_title
    text discipline
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }

  clients {
    uuid id PK
    text name "unique lower(trim(name))"
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }

  service_types {
    uuid id PK
    text code "unique lower(code)"
    text name "unique lower(trim(name))"
    integer price_per_session
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }

  therapist_clients {
    uuid therapist_id PK,FK
    uuid client_id PK,FK
    timestamptz created_at
  }

  client_schedules {
    uuid id PK
    uuid client_id FK
    integer weekday "1..6"
    uuid service_type_id FK
    uuid therapist_id FK
    time start_time
    date valid_from
    date valid_to
    uuid created_by FK
    uuid updated_by FK
    timestamptz created_at
    timestamptz updated_at
  }

  sessions {
    uuid id PK
    uuid therapist_id FK
    uuid client_id FK
    uuid service_type_id FK
    date service_date
    integer duration_minutes
    text attendance_code "hadir | ganti | hutang | izin | hangus"
    integer unit_price
    text admin_note
    text status "pending | verified"
    uuid submitted_by FK
    uuid verified_by FK
    timestamptz verified_at
    uuid updated_by FK
    timestamptz created_at
    timestamptz updated_at
  }

  session_revisions {
    uuid id PK
    uuid session_id FK
    text kind "correct | verify | record"
    uuid changed_by FK
    timestamptz changed_at
    jsonb before
    jsonb after
  }

  notifications {
    uuid id PK
    uuid recipient_id FK
    uuid session_id FK
    text kind "session_corrected | session_verified"
    jsonb payload
    timestamptz created_at
    timestamptz read_at
  }

  payments {
    uuid id PK
    uuid client_id FK
    date billing_month "day = 1"
    date received_on
    integer amount
    text method "tunai | transfer | lainnya"
    text note
    uuid recorded_by FK
    timestamptz created_at
    timestamptz updated_at
    timestamptz voided_at
    uuid voided_by FK
    text void_reason
  }

  profiles ||--o{ therapist_clients : "ditugaskan"
  clients ||--o{ therapist_clients : "memiliki"
  clients ||--o{ client_schedules : "jadwal awal"
  service_types ||--o{ client_schedules : "layanan jadwal"
  profiles ||--o{ client_schedules : "terapis / audit"

  profiles ||--o{ sessions : "therapist / submitted / verified / updated"
  clients ||--o{ sessions : "mengikuti"
  service_types ||--o{ sessions : "jenis layanan"

  sessions ||--o{ session_revisions : "riwayat"
  profiles ||--o{ session_revisions : "diubah oleh"

  sessions ||--o{ notifications : "memicu"
  profiles ||--o{ notifications : "penerima"

  clients ||--o{ payments : "pembayaran"
  profiles ||--o{ payments : "recorded_by / voided_by"
```
