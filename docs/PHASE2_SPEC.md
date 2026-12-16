# Spesifikasi Fase 2 BCDC-Absen

> **Digantikan sebagian oleh Fase 3.** Acuan yang berlaku adalah [PHASE3_SPEC.md](PHASE3_SPEC.md) (disetujui 14 Des 2026). Bila bertentangan, Fase 3 yang menang.
>
> Bagian yang **tidak berlaku lagi**:
>
> - **Hutang** tidak lagi dihitung sebagai sesi terlaksana atau pendapatan. Hutang adalah kewajiban klinik memberi sesi pengganti (R5).
> - **Jadwal awal mingguan berulang** (`client_schedules`, `valid_from`/`valid_to`) diganti jadwal **tanggal spesifik per paket** (R4).
> - **Tanpa batas harian** diganti batas **maks. 120 menit dan satu jenis layanan per klien per hari** (R6).
> - **Sesi terverifikasi hanya-baca** diganti: boleh dikoreksi sampai bulannya di-closing, lalu lewat adjustment (R13).
> - **Pembayaran per klien dan bulan tagihan** (Nilai Jasa − Uang Masuk) diganti pembayaran **per paket** dan akrual Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka (R9–R10).
> - **Nominal yang terbaca terapis** (harga layanan, `unit_price`) dilarang. Terapis tidak melihat nominal apa pun (R12).

## Cara kerja di klinik

**Terapis dan psikolog** masuk dengan username pribadi. Sesudah melayani klien yang ditugaskan, pilih tanggal layanan, jenis layanan, Hadir atau Ganti, dan menit aktual. Catatan langsung muncul sebagai **Menunggu verifikasi**. Di Sesi Saya, terapis bisa mengikuti hasil pemeriksaan. Buka notifikasi untuk melihat apa yang dikoreksi dan kapan sesi diverifikasi.

**Admin** menyiapkan akun, penugasan, harga, dan jadwal awal di Database. Di Absensi Bulanan, bandingkan baris jadwal dengan hasil hari H. Klik sel untuk melihat semua sesi, termasuk sesi ketiga dan seterusnya. Periksa catatan terapis dari grid atau antrean Verifikasi. Simpan koreksi jika perlu, lalu verifikasi. Untuk hasil yang belum dicatat siapa pun, admin dapat mencatat langsung. Jadwal awal sendiri tidak menambah jumlah sesi atau nilai jasa.

**Finance** memilih bulan layanan untuk melihat nilai jasa yang sudah diverifikasi. Di SPP, catat uang yang benar-benar diterima dan pilih bulan tagihannya. Jika salah catat, batalkan transaksi dengan alasan agar riwayat tetap terlihat. Admin juga dapat menjalankan alur ini. Demo memakai Desember 2026. Operasional dimulai Januari 2027.

## Glosarium hasil hari H

Kolom hitungan berlaku setelah verifikasi. Catatan langsung oleh admin terverifikasi saat disimpan. Harga berasal dari salinan harga pada sesi. Kode layanan seperti TW menjelaskan **layanan apa** yang diberikan atau dijadwalkan. Kode hasil menjelaskan **apa yang terjadi** pada hari itu.

| Kode hasil | Arti dalam pencatatan | Boleh mencatat | Sesi terlaksana | Pendapatan Jasa |
|---|---|---|---:|---:|
| Hadir | Klien menjalani sesi biasa | Terapis sendiri, admin | 1 | 1 × harga sesi |
| Ganti | Klien menjalani sesi pengganti | Terapis sendiri, admin | 1 | 1 × harga sesi |
| Hutang | Sesi terlaksana yang dicatat sebagai Hutang. Pelunasannya masih terbuka. | Admin | 1 | 1 × harga sesi |
| Izin | Klien izin dan sesi tidak berlangsung | Admin | 0 | Rp0 |
| Hangus | Sesi tidak berlangsung dan admin mencatat hasilnya sebagai Hangus | Admin | 0 | 1 × harga sesi |

## Matriks izin

Tanda — berarti akses tersebut tidak diberikan. Kolom menunjukkan tindakan yang diizinkan dengan profil aktif. Finance dapat membaca referensi klien dan layanan untuk laporannya. Menu pengaturan Database khusus admin.

| Menu atau tindakan | Admin | Terapis | Finance |
|---|---|---|---|
| Database, ubah klien, jadwal, penugasan, profil, layanan dan harga | Lihat dan kelola | — | — |
| Buat akun terapis, psikolog, finance atau admin | Ya | — | — |
| Reset kata sandi akun dari aplikasi | Ya | — | — |
| Jadwal awal dan data referensi | Semua | Jadwal dan klien penugasan, layanan untuk input | Baca jadwal, klien, layanan dan harga |
| Input sesi / Sesi Saya | Lihat semua melalui grid | Kirim dan lihat sesi sendiri | — |
| Absensi Bulanan | Lihat semua, buka sel dan catat hasil | Riwayat sendiri melalui Sesi Saya | Baca data sesi terverifikasi untuk laporan |
| Catat kode hasil | Kelima kode, langsung terverifikasi | Hadir atau Ganti, menunggu | — |
| Verifikasi, buka antrean, koreksi atau verifikasi sesi menunggu | Ya | — | — |
| Notifikasi koreksi dan verifikasi | Tindakannya memicu notifikasi | Baca dan tandai milik sendiri | — |
| Rekap dan detail sesi penyusun | Lihat semua, termasuk antrean terpisah | — | Baca hasil terverifikasi |
| Pendapatan Jasa dan rincian | Baca | — | Baca |
| SPP / Uang Masuk | Baca, input, void dengan alasan | — | Baca, input, void dengan alasan |

## Lampiran teknis bersama

Keputusan disepakati 7 Desember 2026. Bagian A–D menjadi acuan kelima tim.

### A. Keputusan user (final, jangan diubah tanpa bertanya)
1. **Alur inti tetap.** Terapis mencatat sesi sendiri. Sesi otomatis muncul di tabel admin sebagai **Menunggu verifikasi**. Admin memeriksa, boleh mengoreksi, lalu memverifikasi. Admin tidak menginput ulang sesi terapis. Admin boleh mencatat sendiri hasil hari H yang tidak dicatat terapis, misalnya Izin atau Hangus.
2. **Login memakai username + kata sandi**, tanpa email asli.
   - Supabase Auth tetap dipakai di belakang. Username dipetakan ke email sintetis internal yang tidak pernah menerima surat (Back-end menentukan formatnya dan mengujinya di hosted).
   - Format username: huruf kecil, `a-z0-9._-`, panjang 3–32, unik.
   - Reset kata sandi dilakukan admin dari aplikasi.
3. **Akun dibuat admin dari menu Database.**
   - Bagian **Terapis & Psikolog** berisi Nama, Jabatan, Bidang, username, dan kata sandi awal. Tidak ada target jam.
   - Setelah disimpan, terapis langsung bisa masuk dan absen.
   - Pembuatan akun dan reset kata sandi wajib lewat server tepercaya (Supabase Edge Function). Kunci service_role/secret tidak boleh ada di browser, repo, atau variabel `VITE_`.
4. **Ada tiga role: `admin`, `terapis`, dan `finance` (baru).**
   - **finance** boleh:
     - membaca klien, jenis layanan + harga, sesi **terverifikasi**, rekap, dan Pendapatan Jasa;
     - **menginput uang masuk** di menu SPP.
   - **finance** tidak boleh memverifikasi, mengoreksi sesi, atau mengubah data master.
   - **admin** boleh semua hal, termasuk melihat dan menginput uang masuk.
5. **Menu Database (Pengaturan Klinik)**, khusus admin, untuk mengatur semua kebutuhan klinik:
   - **Klien**: nama, status aktif, dan **jadwal awal** yang disepakati saat registrasi.
   - **Terapis & Psikolog**: profil sekaligus akun.
   - **Jenis Layanan**: kode singkat (mis. TW, SI, OT, BT, RM, FS, E), nama, **harga per sesi** dalam Rupiah bulat, dan status aktif.
   - **Penugasan** klien ke terapis.
   - **Akun Finance/Admin**: ikut dikelola di sini.
6. **Absensi Bulanan berbentuk tabel seperti Excel**, mengikuti format website/sheet lama.
   - Baris per klien terdiri dari **1 baris Jadwal Awal** sebagai pengingat (dari jadwal yang diset admin) dan **2 baris hasil hari H** (slot 1 dan slot 2).
   - Kolom tanggal mengikuti format lama: Minggu dilewati dan Sabtu dikelompokkan terpisah.
   - Sel menampilkan huruf atau kode berwarna. Klik sel untuk melihat detail, mengoreksi, memverifikasi, atau mencatat hasil.
   - **Lebih dari 2 sesi sah per klien per hari tidak boleh ditolak.** Tampilkan penanda "+n" dan daftar lengkapnya di detail.
7. **Kode hasil hari H: `hadir`, `ganti`, `hutang`, `izin`, `hangus`.**
   - Hadir, Ganti, dan Hutang = **sesi terlaksana**. Izin dan Hangus = tidak terlaksana.
   - Terapis hanya bisa mengirim `hadir` atau `ganti`. Admin bisa mencatat kelima kode.
   - Aturan pelunasan Hutang **belum diputuskan**. Untuk sekarang Hutang hanya dicatat dan dihitung.
8. **Notifikasi di dalam aplikasi untuk terapis** saat sesinya **dikoreksi** (tampilkan perubahan sebelum → sesudah) dan saat sesinya **diverifikasi**.
   - Tampilkan badge jumlah belum dibaca di header, daftar notifikasi, dan tombol tandai dibaca.
   - Tidak ada email atau push notification. Pembaruan cukup dengan polling saat halaman dibuka, saat window fokus, atau tiap ±60 detik.
9. **Harga per sesi di-snapshot ke tiap sesi (`unit_price`)**, supaya perubahan harga tidak mengubah angka bulan lalu.
   - Snapshot diambil saat sesi dibuat dan diperbarui jika admin mengganti jenis layanannya saat koreksi.
   - Snapshot dibekukan saat verifikasi.
10. **Pendapatan Jasa (nilai jasa)**, untuk admin dan finance.
    - Rumus: sesi **terverifikasi** dengan kode hadir/ganti/hutang/hangus × `unit_price`. Izin = 0.
    - Ditampilkan per bulan layanan, dengan rincian per jenis layanan, per klien, dan per terapis.
    - Setiap angka bisa ditelusuri ke sesi penyusunnya.
11. **Menu SPP / Uang Masuk**, untuk admin dan finance.
    - Isian pembayaran: klien, bulan tagihan (YYYY-MM), tanggal diterima, jumlah (Rupiah bulat > 0), metode (tunai/transfer/lainnya), dan catatan.
    - Pembayaran yang salah **dibatalkan (void) dengan alasan**, bukan dihapus.
    - Ringkasan per klien per bulan: Nilai Jasa, Uang Masuk, dan Selisih.
    - **Jangan menebak** aturan paket SPP, tarif paket, status Lunas/Cicilan, atau cuti. Repo lama memakai Rp 225.000/sesi dan cicilan dianggap 50%; itu perilaku lama yang TIDAK dipakai.
12. **Periode.**
    - **Desember 2026** dipakai untuk demo ke pemegang saham dengan data **fiktif**. Jangan memakai nama klien asli dari seed repo lama.
    - **Januari 2027** mulai operasional.
    - Data tersimpan dan bisa dibuka lintas tahun. Filter tahun dimulai 2026 dan tidak dibatasi ±1 tahun.
13. **Tampilan admin mengikuti format website lama** yang dibuat user, terutama Absensi Harian/Bulanan Klien dan Pendapatan Jasa.
    - Referensi: https://attendance-bcdc.vercel.app dan repo github AttendanceBCDC/Attendance-BCDC (commit 0997da2), khususnya `src/components/sheets/*` dan gambar di `public/assets/aistudio/`.
    - Ikuti tata letak dan alurnya, bukan rumus atau logikanya.

### B. Model data yang dipakai bersama
Dimiliki chat Database & RLS. Chat lain membangun berdasarkan model ini. Kalau Database perlu menyimpang, catat nama final di laporan dan di `docs/PHASE2_SPEC.md`.

**Perubahan pada tabel yang sudah ada**
- `profiles`
  - kolom baru: `username` (unik, lowercase, sesuai regex), `job_title` (Jabatan, null), `discipline` (Bidang, null);
  - `role` ∈ {admin, terapis, finance}.
- `service_types`
  - kolom baru: `code` (unik, singkat), `price_per_session` (integer ≥ 0, Rupiah).
- `sessions`
  - kolom baru:
    - `attendance_code` ∈ {hadir, ganti, hutang, izin, hangus}, default `hadir`;
    - `unit_price` (integer snapshot);
    - `admin_note` (catatan koreksi, null).
  - Aturan `duration_minutes`: > 0 untuk hadir/ganti/hutang, ≥ 0 untuk izin/hangus.
  - Insert oleh terapis hanya boleh `hadir`/`ganti`.
  - Sesi lama di-backfill menjadi `hadir`.
  - Tetap **tanpa** unique (therapist, client, date).

**Tabel baru**
- `client_schedules`, untuk jadwal awal mingguan berulang. Kolom:
  - `id`, `client_id`;
  - `weekday` 1–6 (Senin–Sabtu);
  - `service_type_id`, `therapist_id` (null);
  - `start_time` (null);
  - `valid_from` (date), `valid_to` (null);
  - audit.
  - Hanya admin yang menulis. Admin dan finance membaca. Terapis membaca jadwal klien yang ditugaskan kepadanya.
- `session_revisions`, untuk audit koreksi dan verifikasi. Kolom: `session_id`, `kind` (correct/verify/record), `changed_by`, `changed_at`, `before` jsonb, `after` jsonb.
- `notifications`. Kolom: `id`, `recipient_id`, `session_id`, `kind` (session_corrected/session_verified), `payload` jsonb, `created_at`, `read_at`.
  - Dibuat oleh RPC admin.
  - Penerima hanya membaca miliknya sendiri. `read_at` diubah lewat RPC `mark_notifications_read(ids uuid[])`.
- `payments`. Kolom:
  - `id`, `client_id`;
  - `billing_month` (date, tanggal 1);
  - `received_on`;
  - `amount` (integer > 0);
  - `method` ∈ {tunai, transfer, lainnya};
  - `note`, `recorded_by`, timestamps;
  - `voided_at`, `voided_by`, `void_reason`.
  - Admin dan finance bisa insert dan void (lewat RPC). Tidak ada hard delete.

**RPC**
- RPC yang sudah ada tetap dipakai: `admin_correct_session` dan `admin_verify_session` (optimistic lock `updated_at`).
- Keduanya ditambah:
  - penanganan `attendance_code`, `unit_price`, dan `admin_note`;
  - penulisan `session_revisions` dan `notifications`.
- RPC baru: `admin_record_session` (admin mencatat izin/hangus/hutang/ganti/hadir; langsung berstatus verified dengan pemeriksa = admin), `mark_notifications_read`, `record_payment`, dan `void_payment`.

**Akses (RLS)**
- RLS aktif di semua tabel.
- Finance hanya membaca sesi `verified`.
- Terapis tetap hanya membaca sesinya sendiri.

### C. Pembagian kepemilikan file dan cara kerja paralel (WAJIB)
Kelima chat berbagi satu repo D:\BCDC. Setiap chat membuat **git worktree sendiri** dari branch `fase2/spec` (= `integrasi-absensi` + dokumen ini), lalu bekerja hanya di sana dan hanya pada file miliknya:

| Chat | Branch | Worktree | File milik |
|---|---|---|---|
| Product | `fase2/product` | D:\BCDC-wt-product | `docs/**` (kecuali QA_REPORT) |
| Database & RLS | `fase2/database` | D:\BCDC-wt-database | `supabase/migrations/0003+`, `supabase/tests/**`, `supabase/seed/**`, `tests/database.test.ts` |
| Back-end | `fase2/backend` | D:\BCDC-wt-backend | `src/types/**`, `src/services/**`, `src/lib/**`, `supabase/functions/**`, `supabase/config.toml`, `tests/supabase-adapter.test.ts` |
| Front-end | `fase2/frontend` | D:\BCDC-wt-frontend | `src/pages/**`, `src/components/**`, `src/context/**`, `src/utils/**`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html` |
| Run, Deploy & QA | `integrasi-fase2` | D:\BCDC-wt-qa | `.github/**`, `vercel.json`/`vercel.ts`, `scripts/**`, `docs/QA_REPORT.md`, `package.json` scripts |

Perintah membuat worktree: `git -C D:\BCDC worktree add -b <branch> <worktree> fase2/spec`, lalu jalankan `npm ci` di dalamnya.

**Aturan kerja paralel**
- Worktree berbagi refs. Kalau butuh hasil chat lain, cukup `git merge <branch-chat-lain>` ke branch sendiri. Alurnya: Back-end merge `fase2/database`, Front-end merge `fase2/backend`.
- Commit kecil dan sering, dengan pesan jelas dan baris `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, supaya chat lain bisa mengambilnya.
- Jangan mengedit file milik chat lain. Kalau perlu perubahan di sana, tulis permintaan persisnya di laporan akhir (file, perubahan, alasan).
- Kalau hasil chat lain belum ada, kerjakan sesuai model di bagian B dan tandai `// TODO(fase2): menunggu <chat>` seperlunya.
- Jangan push ke `main`, merge ke `main`, atau deploy production tanpa perintah eksplisit user. Push branch non-main dan Vercel **Preview** hanya untuk chat Run, Deploy & QA.
- Rahasia diminta lewat form privat (`request_secret`), tidak pernah lewat chat.
- Setiap chat wajib menjalankan `npm test` dan `npm run build` di worktree-nya sebelum melapor.

### D. Format laporan akhir setiap chat (Bahasa Indonesia, jelas dan detail)
1. Apa yang dikerjakan, per poin tugas.
2. File yang diubah (tautan path absolut) dan commit (hash + pesan).
3. Hasil `npm test` dan `npm run build` (angka tes lulus/gagal, kutip error jika ada).
4. Asumsi yang diambil dan alasannya.
5. Permintaan ke chat lain.
6. Pertanyaan untuk user. Kalau ada keputusan yang benar-benar menghalangi, tanya user lewat pertanyaan singkat. Untuk hal lain, ambil asumsi teraman, catat, lalu lanjut.
