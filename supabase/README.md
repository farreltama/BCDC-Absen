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

> **Catatan:** Jangan mengedit `0001` atau `0002`. Perubahan skema berikutnya harus ditulis sebagai migrasi bernomor `0004_...sql`.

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
