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

> **Catatan:** 0001–0003 tidak boleh diedit. Migrasi berikutnya ditulis sebagai `0005_...sql` dan seterusnya.
>
> **Peringatan demo Desember (A1):** build Fase 2 yang dibekukan hanya berjalan di database **0001–0003**. Jangan terapkan 0004 ke proyek Supabase yang dipakai demo Fase 2. 0004 memindahkan kolom uang keluar dari `sessions` dan `service_types`, serta menutup INSERT langsung ke `sessions`.

## Fase 3 (0004): rancangan dan kontrak

Sumber aturan: `docs/PHASE3_SPEC.md` (R1–R15, A1–A14, rumus bagian 4). Semua nominal dalam **Rupiah bulat (`integer`)**. Semua fungsi `security definer` memakai `set search_path = ''`. EXECUTE dicabut dari PUBLIC/anon, lalu diberikan ke `authenticated` hanya untuk RPC publik. Pesan error selalu berbentuk `KODE: pesan`.

### Prinsip kerahasiaan (R12)

- **Kolom uang hanya ada di tabel uang**: `service_rates`, `clinic_settings`, `package_billing`, `session_billing`, `package_payments`, `package_payment_allocations`, `adjustments`, dan `payments` (Fase 2). RLS keenam tabel itu hanya mengizinkan admin dan finance.
- `service_types.price_per_session` dan `sessions.unit_price` (Fase 2) **dipindah** ke `service_rates.rate` dan `session_billing.unit_price`, lalu **di-drop**. Akibatnya tidak ada jalur tabel, view, atau `select *` yang bisa membawa nominal ke JWT terapis.
- View gabungan uang (`service_catalog`, `client_packages`, `admin_sessions`) memakai `security_invoker = true` dan *inner join* ke tabel uang. Bagi JWT terapis, ketiga view itu selalu kosong.
- Payload notifikasi dibangun dari daftar kunci eksplisit tanpa nominal. Payload Fase 2 yang memuat `unit_price` dibersihkan oleh 0004.
- Fungsi laporan (`report_*`) memeriksa peran di dalam fungsi dan menolak terapis dengan `FORBIDDEN`.

### Tabel dan kolom

| Tabel | Kolom penting | Baca | Tulis |
|---|---|---|---|
| `service_types` (diubah) | `code`, `name`, `category` (`terapi`/`konseling`/`evaluasi`), `billing_unit` (`per_sesi`/`per_jam`/`per_menit`), `standard_duration_minutes` null, `consumes_quota` bool, `billable` bool, `is_active` | admin, finance, terapis (layanan aktif atau yang pernah dipakai) | RPC `admin_save_service_type`. Tidak ada DELETE (nonaktifkan saja) |
| `service_rates` **uang** | `service_type_id` PK, `rate`, `overtime_rate_per_minute` null, `tolerance_minutes` | admin, finance | lewat RPC `admin_save_service_type` |
| `clinic_settings` **uang** | `id`=true (satu baris), `registration_fee` (awal 200000), `evaluation_interval_sessions` null, `updated_at`, `updated_by` | admin, finance | admin: `update (registration_fee, evaluation_interval_sessions)` |
| `clients` (diubah) | + `parent_phone` null, + `registered_on` date. Unique nama dicabut, diganti unique `(lower(trim(name)), digit telepon)` bila telepon terisi (`DUPLICATE_CLIENT`) | seperti Fase 2 + finance | admin: insert/update `name, is_active, parent_phone, registered_on` |
| `packages` | `id` (UUID klien), `client_id`, `service_type_id`, `quota` > 0, `duration_minutes` null, `start_month` (tgl 1), `status` (`aktif`/`selesai`/`dihentikan`), `stopped_on`, `forfeited_sessions`, audit | admin, finance; terapis: paket klien yang ditugaskan | RPC `admin_create_package`, `admin_stop_package`; admin: `update (status)` hanya `aktif`↔`selesai` |
| `package_billing` **uang** | `package_id` PK, `billing_unit`, `unit_rate` (tarif terkunci), `overtime_rate_per_minute`, `tolerance_minutes`, `registration_fee`, `base_total` | admin, finance | hanya lewat `admin_create_package` |
| `package_schedules` | `id`, `package_id`, `scheduled_date`, `therapist_id`, `duration_minutes`, `moved_from_date`, `moved_by`, `moved_at`, audit | admin, finance, terapis (klien yang ditugaskan) | admin: insert, delete, `update (therapist_id, duration_minutes)`; RPC `admin_bulk_schedule`, `admin_move_schedule` |
| `sessions` (diubah) | + `package_id` (wajib untuk baris baru), `schedule_entry_id`, `replaces_session_id`, `overtime_minutes`, `scheduled_duration_minutes`, snapshot laporan terapis `reported_attendance_code`, `reported_duration_minutes`, `reported_overtime_minutes`, `reported_service_date`, `reported_at` (tidak bisa diubah), hapus lunak `deleted_at`, `deleted_by`. − `unit_price` | admin, finance (A9, termasuk pending); terapis: sesi sendiri | **hanya lewat RPC**. INSERT langsung dicabut |
| `session_billing` **uang** | `session_id` PK, `unit_price`, `billed_duration_minutes`, `overtime_billed`, `session_value`, `overtime_charge` | admin, finance | dihitung trigger |
| `package_payments` **uang** | `id`, `client_id`, `received_on`, `amount` > 0, `method`, `note`, `recorded_by`, `voided_at`, `voided_by`, `void_reason`, timestamps | admin, finance | RPC `record_package_payment`, `void_payment` |
| `package_payment_allocations` **uang** | `payment_id`, `package_id`, `amount` > 0 (PK `payment_id, package_id`) | admin, finance | lewat `record_package_payment` |
| `month_closings` | `month` PK (tgl 1), `closed_at`, `closed_by`, `note` | semua peran aktif | RPC `admin_close_month` |
| `adjustments` **uang** | `id`, `effective_month`, `referenced_month`, `target_type` (`session`/`package`/`payment`/`other`), `target_id`, `package_id`, `amount_delta`, `reason`, `created_by`, `created_at` | admin, finance | RPC `admin_create_adjustment` |
| `notifications` (diubah) | + kind `session_deleted`. Payload tanpa nominal | penerima (terapis) | RPC admin. `mark_notifications_read` |
| `session_revisions` (diubah) | + kind `therapist_edit`, `therapist_delete`, `link` | admin | trigger/RPC |
| `client_schedules`, `payments` (Fase 2) | **dipensiunkan**: tetap ada dan terbaca untuk riwayat. `record_payment` (billing_month) tidak bisa dieksekusi lagi. Di-drop di migrasi berikut setelah Front-end pindah | seperti Fase 2 | `client_schedules`: admin (sementara); `payments`: hanya `void_payment` |

**View** (semua `security_invoker = true`):

| View | Isi | Untuk |
|---|---|---|
| `therapist_service_types` | `service_types` tanpa uang | semua peran |
| `service_catalog` | `service_types` ⋈ `service_rates` (`rate`, `overtime_rate_per_minute`, `tolerance_minutes`) | admin, finance (terapis: kosong) |
| `therapist_packages` | `packages` + `remaining_quota` (kuota − sesi pemakai kuota yang pending/verified − `forfeited_sessions`) | semua peran sesuai RLS |
| `client_packages` | `therapist_packages` ⋈ `package_billing` + `overtime_total`, `effective_total`, `paid_total`, `remaining_billing`, `payment_status` (`belum_bayar`/`cicilan`/`lunas`) | admin, finance |
| `therapist_sessions` | kolom sesi tanpa uang (daftar `THERAPIST_SESSION_COLUMNS`) | semua peran sesuai RLS |
| `admin_sessions` | `therapist_sessions` ⋈ `session_billing` | admin, finance |

### Aturan yang ditegakkan database

- **Kode (R5):** pemakai kuota = `hadir`, `ganti`, `hangus` pada layanan `consumes_quota`. Pendapatan diakui = `session_value` sesi **verified** dan tidak terhapus. `session_value` bernilai 0 untuk `izin`, `hutang`, dan layanan `billable = false`.
- **Ganti:** wajib `replaces_session_id` ke sesi `izin`/`hutang` pada paket yang sama, paling banyak satu pengganti aktif (A3). Sesi yang punya pengganti tidak bisa diubah kodenya (mencegah hitung ganda).
- **Batas harian (R6), trigger:** untuk satu klien dan satu tanggal, semua sesi aktif harus satu layanan (`MIXED_SERVICE`), dan total durasi `hadir`+`ganti` ≤ 120 menit (`DAILY_LIMIT`). Pesan tidak menyebut terapis lain. Dicek dengan advisory lock per klien+tanggal.
- **Kuota (A2):** sesi pemakai kuota ditolak bila paket tidak `aktif` (`PACKAGE_INACTIVE`/`PACKAGE_STOPPED`) atau kuota habis (`QUOTA_EXHAUSTED`). Sesi pending ikut dihitung. Baris paket dikunci `for update`.
- **Paket:** tagihan dasar `per_sesi` = N × tarif, `per_jam` = N × biayaPerJam(durasi), `per_menit` = N × durasi × tarif. Registrasi diambil dari `clinic_settings` hanya bila klien belum punya paket lain (sekali seumur klien). Baris klien dikunci.
- **Durasi tertagih (R7):** durasi paket (atau durasi standar layanan, atau durasi aktual). Bila `overtime_billed` dan layanan `konseling`: max(aktual, durasi paket).
- **Closing (R13):** setelah `month_closings` berisi bulan M, trigger menolak (`MONTH_CLOSED`) perubahan sesi, jadwal, pembayaran, alokasi, void, paket baru, dan penghentian paket yang tanggalnya di M. Koreksi sesi verified hanya di bulan yang sama (A4, `CROSS_MONTH_CORRECTION`). Closing ditolak bila bulan belum berakhir (`MONTH_NOT_ENDED`) atau masih ada sesi pending (`MONTH_HAS_PENDING`).
- **Akrual (R10)** dihitung per paket di `report_finance_month`. Pendapatan diakui di bulan M = Σ `session_value` sesi verified bertanggal M + registrasi bila `start_month` = M + `forfeited_sessions` × nilai satu sesi bila `stopped_on` di M (A5) + Σ adjustment paket itu dengan `effective_month` = M.

### RPC (tanda tangan final)

Semua RPC mengembalikan baris view/tabel yang disebut, atau `jsonb` untuk laporan dan pembayaran.

| RPC | Parameter | Kembali | Peran | Error |
|---|---|---|---|---|
| `admin_save_service_type` | `p_id uuid, p_code text, p_name text, p_category text, p_billing_unit text, p_rate integer, p_overtime_rate_per_minute integer default null, p_tolerance_minutes integer default 0, p_standard_duration_minutes integer default null, p_consumes_quota boolean default true, p_billable boolean default true, p_is_active boolean default true` | `service_catalog` | admin | `FORBIDDEN`, `INVALID_PRICE`, `INVALID_OVERTIME`, `INVALID_DURATION`, `INVALID_SERVICE_TYPE`, 23505 (kode/nama ganda) |
| `admin_create_package` | `p_package_id uuid, p_client_id uuid, p_service_type_id uuid, p_quota integer, p_duration_minutes integer, p_start_month date` | `client_packages` | admin | `FORBIDDEN`, `INVALID_CLIENT`, `CLIENT_INACTIVE`, `SERVICE_INACTIVE`, `INVALID_SERVICE_TYPE`, `INVALID_QUOTA`, `INVALID_DURATION`, `INVALID_BILLING_MONTH`, `MONTH_CLOSED`, 23505 (id ganda) |
| `admin_stop_package` | `p_package_id uuid, p_stopped_on date, p_expected_updated_at timestamptz` | `client_packages` | admin | `FORBIDDEN`, `PACKAGE_NOT_FOUND`, `PACKAGE_STOPPED`, `SESSION_CONFLICT`, `MONTH_CLOSED` |
| `admin_bulk_schedule` | `p_package_id uuid, p_therapist_id uuid, p_duration_minutes integer, p_dates date[]` | `setof package_schedules` | admin | `FORBIDDEN`, `PACKAGE_NOT_FOUND`, `INVALID_THERAPIST`, `NOT_ASSIGNED`, `INVALID_DURATION`, `SCHEDULE_OVER_QUOTA`, `MONTH_CLOSED` |
| `admin_move_schedule` | `p_schedule_id uuid, p_new_date date, p_expected_updated_at timestamptz` | `package_schedules` | admin | `FORBIDDEN`, `SCHEDULE_NOT_FOUND`, `SESSION_CONFLICT`, `MONTH_CLOSED` |
| `submit_session` | `p_session_id uuid, p_package_id uuid, p_client_id uuid, p_service_type_id uuid, p_service_date date, p_duration_minutes integer, p_attendance_code text default 'hadir', p_overtime_minutes integer default null, p_replaces_session_id uuid default null` | `therapist_sessions` | terapis | `FORBIDDEN`, `INVALID_ATTENDANCE_CODE`, `FUTURE_SERVICE_DATE`, `INVALID_ASSIGNMENT`, `CLIENT_INACTIVE`, `SERVICE_INACTIVE`, `PACKAGE_NOT_FOUND`, `PACKAGE_INACTIVE`, `PACKAGE_STOPPED`, `QUOTA_EXHAUSTED`, `DAILY_LIMIT`, `MIXED_SERVICE`, `REPLACES_REQUIRED`, `INVALID_REPLACEMENT`, `INVALID_OVERTIME`, `INVALID_DURATION`, `MONTH_CLOSED`, 23505 (id ganda) |
| `update_pending_session` | `p_session_id uuid, p_expected_updated_at timestamptz, p_service_date date, p_duration_minutes integer, p_attendance_code text default null, p_overtime_minutes integer default null, p_replaces_session_id uuid default null` | `therapist_sessions` | terapis pemilik | sama seperti `submit_session` + `SESSION_NOT_FOUND`, `SESSION_NOT_PENDING`, `SESSION_CONFLICT` |
| `delete_pending_session` | `p_session_id uuid, p_expected_updated_at timestamptz` | `therapist_sessions` | terapis pemilik | `FORBIDDEN`, `SESSION_NOT_FOUND`, `SESSION_NOT_PENDING`, `SESSION_CONFLICT`, `MONTH_CLOSED` |
| `admin_record_session` | `p_session_id uuid, p_package_id uuid, p_therapist_id uuid, p_client_id uuid, p_service_type_id uuid, p_service_date date, p_duration_minutes integer, p_attendance_code text, p_overtime_minutes integer default null, p_overtime_billed boolean default false, p_replaces_session_id uuid default null, p_admin_note text default null` | `admin_sessions` (langsung verified) | admin | `FORBIDDEN`, `INVALID_THERAPIST`, `INVALID_ASSIGNMENT` + aturan sesi |
| `admin_correct_session` | `p_session_id uuid, p_expected_updated_at timestamptz, p_therapist_id uuid, p_package_id uuid, p_service_type_id uuid, p_service_date date, p_duration_minutes integer, p_attendance_code text default null, p_overtime_minutes integer default null, p_overtime_billed boolean default null, p_replaces_session_id uuid default null, p_admin_note text default null` | `admin_sessions` | admin | + `SESSION_NOT_FOUND`, `SESSION_CONFLICT`, `CROSS_MONTH_CORRECTION`, `MONTH_CLOSED`. Notifikasi `session_corrected` |
| `admin_verify_session` | `p_session_id uuid, p_expected_updated_at timestamptz, p_overtime_billed boolean default null` | `admin_sessions` | admin | `FORBIDDEN`, `SESSION_NOT_FOUND`, `SESSION_ALREADY_VERIFIED`, `SESSION_CONFLICT`, `NO_ACTIVE_PACKAGE` (sesi belum tertaut paket), `MONTH_CLOSED`. Notifikasi `session_verified` |
| `admin_link_session_to_package` | `p_session_id uuid, p_expected_updated_at timestamptz, p_package_id uuid` | `admin_sessions` | admin | `FORBIDDEN`, `SESSION_NOT_FOUND`, `SESSION_CONFLICT`, `PACKAGE_NOT_FOUND`, `INVALID_CLIENT`, `INVALID_SERVICE_TYPE`, `QUOTA_EXHAUSTED`, `MONTH_CLOSED` |
| `mark_notifications_read` | `ids uuid[]` | `integer` | terapis | `FORBIDDEN` |
| `record_package_payment` | `p_payment_id uuid, p_client_id uuid, p_received_on date, p_amount integer, p_method text, p_note text, p_allocations jsonb` (`[{"package_id":…, "amount":…}]`) | `jsonb` (baris pembayaran + `allocations`) | admin, finance | `FORBIDDEN`, `INVALID_CLIENT`, `INVALID_AMOUNT`, `INVALID_PAYMENT_METHOD`, `INVALID_ALLOCATION`, `ALLOCATION_MISMATCH`, `MONTH_CLOSED`, 23505 (id ganda) |
| `void_payment` | `p_payment_id uuid, p_reason text` | `jsonb` | admin, finance | `FORBIDDEN`, `VOID_REASON_REQUIRED`, `PAYMENT_NOT_FOUND`, `PAYMENT_ALREADY_VOIDED`, `MONTH_CLOSED`. Berlaku untuk `package_payments` dan `payments` Fase 2 |
| `admin_close_month` | `p_month date, p_note text default null` | `month_closings` | admin | `FORBIDDEN`, `INVALID_BILLING_MONTH`, `MONTH_ALREADY_CLOSED`, `MONTH_NOT_ENDED`, `MONTH_HAS_PENDING` |
| `admin_create_adjustment` | `p_adjustment_id uuid, p_referenced_month date, p_target_type text, p_target_id uuid, p_amount_delta integer, p_reason text, p_effective_month date default null` (null = bulan berjalan Asia/Jakarta) | `adjustments` | admin | `FORBIDDEN`, `ADJUSTMENT_REASON_REQUIRED`, `MONTH_NOT_CLOSED`, `MONTH_CLOSED`, `INVALID_ADJUSTMENT` |
| `report_finance_month` | `p_month date` | `jsonb` `{month, closed, summary{month,cash_in,recognized,receivable,deferred}, packages[{package_id,client_id,client_name,service_type_id,month,cash_in,recognized,receivable,deferred,remaining_billing,remaining_quota}]}` | admin, finance | `FORBIDDEN`, `INVALID_BILLING_MONTH` |
| `report_client_ledger` | `p_client_id uuid` | `jsonb` array `{date,kind,package_id,description,debit,credit,balance,ref_id}` (saldo kumulatif per paket; positif = piutang) | admin, finance | `FORBIDDEN` |
| `report_attendance_summary` | `p_month date` | `jsonb` `{month, rows[{therapist_id,therapist_name,client_id,client_name,package_id,hadir,izin,ganti,hutang,hangus,quota,remaining}], totals{…}}` | admin, finance | `FORBIDDEN`, `INVALID_BILLING_MONTH` |
| `report_therapist_hours` | `p_month date` | `jsonb` array `{therapist_id,therapist_name,weekday_minutes,saturday_minutes,sunday_minutes,total_minutes}` | admin, finance | `FORBIDDEN` |
| `report_therapist_discrepancy` | `p_month date` | `jsonb` array `{therapist_id,therapist_name,reported_minutes,admin_minutes,difference_minutes,sessions[{session_id,service_date,client_id,reported_minutes,admin_minutes,label}]}` (`difference` = admin − laporan, A11) | admin, finance | `FORBIDDEN` |

Fungsi bantu murni (tanpa akses data, boleh dieksekusi siapa saja): `billing_hourly_charge(p_minutes, p_rate_per_hour, p_rate_per_minute, p_tolerance) → integer`, `billing_session_charge(p_unit, p_rate, p_rate_per_minute, p_tolerance, p_minutes) → integer`.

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

`tests/database.test.ts` menjalankan seluruh migrasi secara berurutan pada mesin Postgres PGlite, mengeksekusi `supabase/tests/permissions.sql` dua kali (memastikan idempotensi), menguji skenario MVP & Fase 2 (snapshot harga, 5 kode kehadiran, pembayaran + void, notifikasi, jadwal, perlindungan admin), serta memverifikasi idempotensi `supabase/seed/demo_desember_2026.sql`.

### 2. Suite Izin SQL di Proyek Supabase Uji

1. Buat 4 akun Auth fiktif di Supabase Authentication:
   - `admin-test@example.com`
   - `terapis-a-test@example.com`
   - `terapis-b-test@example.com`
   - `finance-test@example.com`
2. Jalankan seluruh isi `supabase/tests/permissions.sql` di SQL Editor.
3. Skrip berjalan di dalam transaksi (`begin; ... rollback;`) sehingga seluruh data uji otomatis dibersihkan di akhir eksekusi.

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

## Kontrak final untuk integrasi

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
| Correct / record, validasi target | `INVALID_THERAPIST`, `INVALID_CLIENT`, `INVALID_SERVICE_TYPE`, `INVALID_ASSIGNMENT`, `INVALID_ATTENDANCE_CODE`, `INVALID_DURATION` |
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

## Entity Relationship Diagram (ERD)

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
