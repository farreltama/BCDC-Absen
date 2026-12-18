# Checklist UAT Gelombang 1 Fase 3

Situs: https://bcdc-absen.pages.dev (Cloudflare Pages, build `integrasi-fase3` @ `174c973`). Backend: proyek Supabase **uji** (Free tier). Acuan aturan: [PHASE3_SPEC.md](PHASE3_SPEC.md) §6. Acuan angka: [PHASE3_ACCEPTANCE.md](PHASE3_ACCEPTANCE.md) S1–S15.

Checklist ini untuk uji **manual** di situs live. Bagian yang sudah dibuktikan tes otomatis ada di §6 dan tidak perlu diulang, kecuali disebut "cek di layar".

## 0. Aturan main

- **Data fiktif saja.** Pakai nama berakhiran "Contoh" (Adi Contoh, Bima Contoh, dst.) dan telepon `0800-0000-00xx`. Jangan memasukkan nama, telepon, atau data klien asli.
- **Sandi tidak ditulis** di dokumen ini, di chat, atau di tangkapan layar. Simpan di pengelola sandi.
- **Proyek uji saja.** Closing bulan bersifat permanen untuk bulan itu. Lakukan hanya di proyek uji.
- **Perangkat.** Setiap baris diuji di **laptop** (Chrome/Edge, lebar ≥1280 px) dan **HP** (atau DevTools mode perangkat 390 px). Tandai kedua kolom.
- **Bukti.** Isi kolom Bukti dengan ID sesi/pembayaran, jam uji, atau nama berkas tangkapan layar. Kotak `[x]` tanpa bukti dianggap belum lulus.

### 0.1 Tanggal uji (penting)

Skenario di PHASE3_ACCEPTANCE memakai **Januari–Februari 2027**. Database menolak sesi bertanggal masa depan yang dikirim terapis (`FUTURE_SERVICE_DATE`, `0004_phase3_packages.sql:678`). Selama tanggal itu belum lewat, geser tanggalnya:

| Di dokumen penerimaan | Pakai saat UAT |
|---|---|
| Januari 2027 ("bulan 1") | **Oktober 2026** |
| Februari 2027 ("bulan 2") | **November 2026** |
| Maret 2027 ("bulan 3") | **Desember 2026** (hanya tanggal yang sudah lewat) |

Sebelum mulai, admin memastikan **Oktober dan November 2026 belum di-closing** di proyek uji (Keuangan → Closing). Angka rupiah tidak berubah karena pergeseran tanggal.

**Membaca KPI.** Kartu Keuangan bulanan menjumlahkan **semua** paket di bulan itu, termasuk data uji lama. Cocokkan angka skenario di **buku besar per klien / rincian per paket**, bukan di kartu total, kecuali bulan itu hanya berisi data skenario. Rumus kartu: lihat `D:\BCDC\ANALISIS_KEUANGAN_AKRUAL.md` bagian B (Kas Masuk = alokasi bayar non-void bertanggal di bulan itu; Pendapatan Diakui = nilai sesi realisasi + registrasi + overtime tertagih + Hangus; Piutang = max(0, pendapatan kumulatif − kas kumulatif) per paket; Diterima di Muka = max(0, kas kumulatif − pendapatan kumulatif) per paket).

## 1. Persiapan akun (admin)

| # | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|
| P1 | Admin masuk. Bila gagal, jalankan §1.1 dulu. | Masuk ke Dashboard admin, tanpa banner "Mode Demo". | [ ] | [ ] | |
| P2 | Pengaturan → Terapis & Akun: buat `finance.uji` (finance), `terapis.a` (terapis, wicara), `terapis.b` (terapis, psikolog). Sandi diberikan langsung ke penguji, tidak lewat chat. | Ketiga akun tersimpan dan aktif. | [ ] | [ ] | |
| P3 | Pengaturan → Layanan & Tarif: cek tarif awal. | Terapi (SI, TW, OT, BT, RM, FS) Rp225.000/sesi, Evaluasi (E) Rp275.000/sesi, KONS Rp300.000/jam + Rp5.000/menit, toleransi 0. Registrasi Rp200.000. | [ ] | [ ] | |
| P4 | Buat akun `terapis.r` (terapis), lalu ubah ke **resign** dengan tanggal resign hari ini. | Status tersimpan dengan tanggal. Tanpa tanggal, resign ditolak. | [ ] | [ ] | |

### 1.1 Cek login gagal (400 di `/auth/v1/token`)

Gejala yang pernah dilaporkan: login admin gagal dengan HTTP 400. Ikuti urutan ini dan catat hasil tiap langkah:

1. Buka jendela **Incognito/Private** (tanpa autofill dan tanpa ekstensi), lalu buka situs.
2. Ketik username secara manual, **huruf kecil semua**, tanpa spasi di awal/akhir. Username, **bukan** alamat email.
3. Ketik sandi secara manual (jangan tempel dari autofill). Periksa Caps Lock.
4. Bila masih gagal, buka DevTools → Network → klik permintaan `token?grant_type=password` → tab Response. Catat **hanya** isi `error`/`error_description` (misalnya `invalid_credentials`). Jangan menyalin header `Authorization` atau isi request.
5. Arti umum: `invalid_credentials` berarti username/sandi tidak cocok atau akun belum ada. `email_not_confirmed` berarti akun belum dikonfirmasi. Pesan lain dicatat apa adanya.
6. Bila username dan sandi pasti benar, minta admin lain mereset sandi lewat aplikasi (Terapis & Akun → reset sandi), lalu ulangi dari langkah 1.

| # | Hasil | Catatan |
|---|---|---|
| L1 | [ ] Login berhasil di Incognito dengan ketik manual | |
| L2 | [ ] Isi `error` dari Network (bila gagal) | |

## 2. Admin

| # | Skenario | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| A1 | S1 | Buat klien **Adi Contoh** (0800-0000-0001), paket TW 8 sesi, mulai Oktober. | Tagihan dasar 1.800.000, registrasi 200.000 otomatis (tidak bisa diketik), total 2.000.000 hanya-baca, status Belum Bayar. | [ ] | [ ] | |
| A2 | S1 | Buat paket kedua Adi: SI 4 sesi, mulai Desember. | Registrasi 0, total 900.000. Pencarian "Adi" menampilkan satu klien dengan dua paket. | [ ] | [ ] | |
| A3 | S1 | Buat **Bima Contoh** dengan TW 4 dan SI 4 di hari yang sama. | TW 1.100.000 (dengan registrasi), SI 900.000. | [ ] | [ ] | |
| A4 | S1 | Buat klien kedua **Adi Contoh** dengan 0800-0000-0099. Lalu coba nama + telepon yang sama persis dengan A1. | Diterima. Pencarian menampilkan dua Adi. Nama+telepon sama persis memunculkan peringatan input ganda. | [ ] | [ ] | |
| A5 | S2, D2 | Paket TW 4 (klien lama). Hadir 6 Okt, catat **Hutang** 13 Okt. Terapis mengirim **Ganti** 15 Okt. Coba verifikasi Ganti **tanpa** tautan. | Ditolak: "Ganti harus ditautkan ke sesi Izin atau Hutang". | [ ] | [ ] | |
| A6 | S2 | Tautkan Ganti 15 Okt ke Hutang 13 Okt, lalu verifikasi. Coba tautkan Ganti kedua ke Hutang yang sama. | Pendapatan Oktober paket ini 450.000 (bukan 675.000). Sisa 2/4. Tautan kedua ditolak. | [ ] | [ ] | |
| A7 | S3 | Paket TW 4: Hadir 5 dan 12 Okt, catat Izin 26 Okt, pindahkan jadwal 26 Okt ke 2 Nov. Terapis kirim Ganti 2 Nov, admin tautkan ke Izin lalu verifikasi. | Okt: pendapatan 450.000, Sisa 2/4. Jadwal 2 Nov menyimpan tanggal asal dan nama admin. Nov: pendapatan 225.000, Sisa 1/4. | [ ] | [ ] | |
| A8 | S4 | Paket TW 4 dengan Sisa 0/4: buat paket tambahan TW 2 sesi. | Registrasi 0, total 450.000, Belum Bayar. | [ ] | [ ] | |
| A9 | S5 | Paket TW 8 lunas, Hadir 6, 13, 20 Okt, hentikan paket tanggal 22 Okt. | Status dihentikan, sisa 5 otomatis Hangus, Sisa 0/8, pendapatan Okt paket ini 1.800.000. Jam kerja terapis hanya 3 sesi. Kas tidak berubah. | [ ] | [ ] | |
| A10 | S6 | Klien **Citra Contoh** (TW dan SI). Jalankan urutan pada §4 T5 bersama terapis A dan B. | Lihat T5. Kalender menampilkan "+1" bila lebih dari dua sesi per sel. | [ ] | [ ] | |
| A11 | S8 | Paket KONS 4 sesi durasi 60. Sesi aktual 75, terapis isi kelebihan 15 menit. Admin centang "Tagihkan tambahan". Lalu ulangi dengan centang dilepas. | Dicentang: nilai sesi 375.000, overtime 75.000, tagihan efektif 1.275.000. Bila sudah dibayar 1.200.000, status turun ke Cicilan. Centang dilepas: nilai 300.000, tetap Lunas. Jam kerja 75 di kedua kasus. | [ ] | [ ] | |
| A12 | S8 | Terapi TW dengan aktual 75. | Tidak ada isian kelebihan. Nilai tetap 225.000. | [ ] | [ ] | |
| A13 | S9 | Sebelum closing: koreksi sesi terverifikasi 20 Okt dari 60 ke 45. Coba pindahkan sesi 30 Okt ke 2 Nov. | Koreksi diterima, riwayat tercatat, terapis menerima notifikasi tanpa nominal. Pemindahan ditolak (harus lewat adjustment). | [ ] | [ ] | |
| A14 | S9 | Closing **Oktober 2026**. Lalu coba: koreksi sesi Oktober, tambah jadwal Oktober, catat pembayaran bertanggal Oktober, void pembayaran Oktober. | Semua ditolak: "Bulan Oktober sudah ditutup". | [ ] | [ ] | |
| A15 | S9 | Adjustment **−225.000** dengan alasan, bulan efektif November, rujukan Oktober. Coba juga adjustment tanpa alasan. **Setelah build rekonsiliasi (0008) ter-deploy:** adjustment wajib memilih satu paket, dan pilihan "Tanpa paket" tidak ada lagi. Tanpa paket ditolak (ADJUSTMENT_PACKAGE_REQUIRED). | Pendapatan Oktober tetap seperti saat closing. November menampilkan baris −225.000 yang bisa dibuka sampai alasan dan rujukan. Tanpa alasan ditolak. | [ ] | [ ] | |
| A16 | S12 | Absensi → Ringkasan Oktober. Bandingkan dengan tabel S12 (data Dara/Bima/Citra, bila disiapkan). | Angka per terapis per klien sama. Sesi menunggu tidak dihitung. Sisa paket dijumlah sekali di Total. Setiap angka bisa diklik ke daftar sesi. | [ ] | [ ] | |
| A17 | S14 | Paket TW 8: isi massal 8 jadwal tiap Selasa, lalu tambah jadwal ke-9. | Jadwal ke-9 ditolak. Sisa tetap 8/8 dan pendapatan 0 sebelum ada realisasi. | [ ] | [ ] | |
| A18 | S15 | Absensi → panel **Perlu dihubungkan ke paket (n)**. Hubungkan satu sesi lama ke paket yang cocok. | Sesi Fase 2 tanpa paket muncul di panel dan tidak masuk Ringkasan/pendapatan. Setelah dihubungkan, n turun 1 dan sesi masuk Ringkasan serta kuota paket. | [ ] | [ ] | |
| A19 | D1 | Coba catat sesi Evaluasi pada paket **terapi**. Lalu buat paket Evaluasi (E) dan catat sesi di sana. | Pada paket terapi ditolak (`EVALUATION_PACKAGE_REQUIRED`). Paket E Rp275.000/unit, sesi diterima. | [ ] | [ ] | |
| A20 | R12 | Login sebagai `terapis.r` (resign, P4). | Login ditolak atau semua aksi ditolak. Sesi lamanya tetap muncul di laporan admin. | [ ] | [ ] | |

## 3. Finance (`finance.uji`)


> **Catatan setelah build rekonsiliasi (branch `fase3/finance-rekonsiliasi`, migrasi 0007–0009) ter-deploy.** Kartu Kas Masuk dan Pendapatan Diakui berlabel *Mutasi*; Piutang, Diterima di Muka, dan Sisa Tagihan Paket berlabel *Saldo*. Tambahan yang diuji: saldo awal per paket, blok Rekonsiliasi (selisih harus 0), peringatan sesi pending di bulan itu, dan buku besar per paket dengan saldo awal, mutasi, serta saldo akhir. Sesi pending bertanggal masa depan tidak bisa diverifikasi admin (FUTURE_SERVICE_DATE) sampai tanggalnya tiba.

| # | Skenario | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| F1 | S1 | Catat transfer 2.000.000 tanggal 5 Okt untuk paket TW Adi (A1). Setelah terapis A Hadir 6, 13, 20 Okt diverifikasi admin, buka buku besar Adi. | Status Lunas. Oktober: Kas 2.000.000, Pendapatan 875.000, Piutang 0, Diterima di Muka 1.125.000, Sisa 5/8. | [ ] | [ ] | |
| F2 | S1 | Lima Hadir November diverifikasi. | November: Kas 0, Pendapatan 1.125.000, Piutang 0, Diterima di Muka 0, Sisa 0/8. | [ ] | [ ] | |
| F3 | S1 varian | Paket terpisah: transfer Oktober hanya 500.000. Lalu transfer 1.500.000 tanggal 10 Nov. | Okt: Cicilan, Pendapatan 875.000, Piutang 375.000, Diterima di Muka 0, Sisa tagihan 1.500.000 (dua angka berbeda). Nov: Kas 1.500.000, Pendapatan 1.125.000, Piutang 0, Lunas. | [ ] | [ ] | |
| F4 | S7 | Klien Bima (A3): transfer 2.000.000 dibagi TW 1.100.000 + SI 900.000. | Diterima, kedua paket Lunas, Kas bulan itu bertambah 2.000.000. | [ ] | [ ] | |
| F5 | S7 | Transfer 2.000.000 dibagi 1.000.000 + 900.000. Lalu coba bagi ke paket klien lain. | Keduanya ditolak, tidak ada baris tersimpan. | [ ] | [ ] | |
| F6 | S7 | Void transfer F4 dengan alasan "salah input". Coba void tanpa alasan. | Kedua pembagian batal, kedua paket kembali Belum Bayar, baris void tetap terlihat dengan alasan. Tanpa alasan ditolak. | [ ] | [ ] | |
| F7 | S11 | Buka Absensi. | Kalender dan Ringkasan sama dengan admin, termasuk tanda sesi menunggu. Tidak ada panel Perlu verifikasi dan tidak ada tombol aksi. | [ ] | [ ] | |
| F8 | S11 | Cari menu Pengaturan, ubah tarif, buat akun, closing, adjustment. | Menu tidak tampil. | [ ] | [ ] | |
| F9 | KPI | Buka Dashboard dan Keuangan bulan uji. Klik tiap kartu. | Empat kartu (Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka) bisa dibuka sampai sesi/pembayaran penyusun. Jumlah rincian = angka kartu. | [ ] | [ ] | |

## 4. Terapis (`terapis.a`, `terapis.b`)

Untuk semua langkah terapis: buka **DevTools → Network** di laptop, dan perhatikan layar di HP.

| # | Skenario | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| T1 | S10 | Buka Input Sesi, Sesi Saya, edit, hapus, Notifikasi. | **Tidak ada "Rp" atau angka uang** di layar mana pun. Yang tampil: klien, paket, satuan tagih, durasi standar, sisa kuota, "Kelebihan 15 menit" tanpa rupiah. | [ ] | [ ] | |
| T2 | S10 | Di Network, buka respons tiap permintaan ke `/rest/v1/` dan `/rpc/`. Cari kata `price`, `rate`, `amount`, `total`, `fee`, `payment`. | Tidak ada field tarif, harga sesi, tagihan, registrasi, overtime rupiah, atau pembayaran. | [ ] | — | |
| T3 | S10 | Notifikasi koreksi (dari A13). | Berisi sebelum → sesudah (tanggal, durasi, layanan) tanpa nominal. | [ ] | [ ] | |
| T4 | S10 | `terapis.a` mencari klien atau sesi milik `terapis.b`. | Tidak terbaca. | [ ] | [ ] | |
| T5 | S6 | 12 Okt, Citra: A kirim TW 60, B kirim TW 60, A kirim TW 30, B kirim SI 30. Lalu SI 30 pada 13 Okt. Hari lain: TW 45 + 45 + 30. | TW 60 dua kali diterima (total **120 menit**). TW 30 **ditolak** (180 > 120), pesan tidak menyebut terapis B. SI 30 hari sama ditolak (beda layanan). SI 30 tanggal 13 diterima. 45 + 45 + 30 diterima (tepat 120). | [ ] | [ ] | |
| T6 | S4 | Paket Sisa 0/4: kirim Hadir. Setelah paket tambahan (A8) Sisa 1: kirim dua sesi berbeda sebelum diverifikasi. | Pertama ditolak "Paket tidak punya sisa kuota, hubungi admin". Pada paket tambahan: kiriman pertama diterima, kedua ditolak. | [ ] | [ ] | |
| T7 | S14 | Edit durasi sesi menunggu 60 → 50. Hapus sesi menunggu lain. Coba edit/hapus sesi terverifikasi. | Edit dan hapus sesi menunggu diterima. Sesi terhapus hilang dari daftar dan kuota. Sesi terverifikasi tidak bisa diedit/dihapus. | [ ] | [ ] | |
| T8 | — | Coba kirim sesi bertanggal besok. | Ditolak (tanggal tidak valid). | [ ] | [ ] | |

## 5. Akses dan keamanan

| # | Pemeriksaan | Cara | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| K1 | Akun nonaktif ditolak | Admin menonaktifkan `terapis.b`, lalu `terapis.b` mencoba login. | Login ditolak atau tidak ada data terbaca. Aktifkan kembali setelah uji. | [ ] | [ ] | |
| K2 | Akun resign ditolak | Lihat A20. | Ditolak di database. | [ ] | [ ] | |
| K3 | Refresh di rute dalam | Saat sudah login, tekan refresh di halaman Absensi dan Keuangan. | Halaman tetap terbuka, tidak 404. | [ ] | [ ] | |
| K4 | Logout | Keluar, lalu tekan tombol Back browser. | Tidak bisa melihat data tanpa login ulang. | [ ] | [ ] | |
| K5 | Tampilan HP | Semua halaman utama per peran di 390 px. | Tidak ada teks terpotong, tabel bisa digulir, tombol bisa disentuh. | — | [ ] | |

## 6. Pemetaan skenario ke tes otomatis

Tes berjalan di CI (`check` dan `confidentiality-local`) dan lokal (`npm test`, 202/202). Baris "Otomatis" tetap perlu cek tampilan di layar sesuai tabel di atas.

| Skenario | Tercakup tes otomatis | Masih perlu UAT manual |
|---|---|---|
| S1 registrasi sekali, total terkunci | `tests/database-phase3.test.ts:95`, golden `package_totals`/`registration` (`src/domain/domain.test.ts:70`, `:111`) | A1–A4 (UI hanya-baca, pencarian, peringatan input ganda) |
| S1 akrual Adi lintas bulan | `tests/database-phase3.test.ts:231`, `src/domain/domain.test.ts:171`, `tests/phase3-seed.test.ts:16` | F1–F3 (kartu dan buku besar) |
| S2 Hutang + Ganti, Hangus | `tests/database-phase3.test.ts:116` (`GANTI_NOT_LINKED`, `INVALID_REPLACEMENT`, Hangus) | A5, A6 |
| S3 Izin + pengganti, pindah jadwal | Sebagian: `tests/database-phase3.test.ts:116` (tautan Ganti) | A7 (pindah jadwal dengan tanggal asal) |
| S4 kuota habis, paket tambahan | `tests/database-phase3.test.ts:116` (`QUOTA_EXHAUSTED`) | A8, T6 (pesan umum, sesi menunggu dihitung) |
| S5 paket dihentikan | `tests/database-phase3.test.ts:268` | A9 |
| S6 batas 120 menit/hari | `tests/database-phase3.test.ts:116` (`DAILY_LIMIT`, `MIXED_SERVICE`), golden `daily_limit` | T5, A10 (pesan tanpa nama terapis lain, kalender "+1") |
| S7 pembayaran dibagi, void | `tests/database-phase3.test.ts:211`, golden `payment_split` | F4–F6 |
| S8 konseling per jam, overtime | `tests/database-phase3.test.ts:75`, `:195`, `src/domain/domain.test.ts:27`, `:83` | A11, A12 |
| S9 closing, adjustment | `tests/database-phase3.test.ts:231` (`MONTH_CLOSED`, `ADJUSTMENT_REASON_REQUIRED`, `FORBIDDEN` untuk non-admin) | A13–A15 |
| S10 terapis tanpa nominal | `tests/database-phase3.test.ts:281`, CI `confidentiality-local` (25 tabel/view, 102 baris, 0 temuan) | T1–T4 (layar dan Network di browser nyata) |
| S11 finance hanya-baca | `tests/database-phase3.test.ts:308`, `src/utils/nav.test.ts:5`, `:11` | F7, F8 |
| S12 ringkasan per terapis | `tests/phase3-seed.test.ts:16`, `src/utils/calendar.test.ts:45` | A16 (klik angka sampai sesi) |
| S13 data selisih terapis | Sebagian: revisi sesi di `tests/database-phase3.test.ts:179` | Laporan tampil di Gelombang 2. Tidak diuji di UAT ini |
| S14 edit/hapus, jadwal awal | `tests/database-phase3.test.ts:116` (`SCHEDULE_OVER_QUOTA`), `:179` | A17, T7 |
| S15 data Fase 2 tanpa paket | `tests/database-phase3.test.ts:353` (upgrade 0003) | A18 |
| D1 Evaluasi paket sendiri | `tests/database-phase3.test.ts:116` (`EVALUATION_PACKAGE_REQUIRED`), `src/domain/domain.test.ts:134` | A19 |
| R12 resign diblokir di DB | `tests/database-phase3.test.ts:334` | A20, K2 |
| Anon tanpa akses | `tests/database-phase3.test.ts:403`, cek live (OpenAPI 401, `profiles` 401) | — |
| Akun nonaktif | CI `confidentiality-local` (profil nonaktif) | K1 |

## 7. Hasil cek otomatis dan publik (19 Des 2026)

| Pemeriksaan | Hasil |
|---|---|
| `npm run typecheck` | 0 error |
| Lint | Tidak ada script `lint` di `package.json` |
| `npm test` | 202/202 lulus (11 file) |
| `npm run build` | Lulus, bundle utama 507,39 kB (peringatan >500 kB) |
| `npm run check:fixture:required` | Valid, 14 bagian, 45 kasus |
| Seed fixture + kerahasiaan (CI run 50272407618, `174c973`) | Lulus. Terapis: 25 tabel/view, 102 baris, 0 temuan nominal. Anon: 0 tabel. Profil nonaktif: diperiksa |
| Halaman login live | Tampil, tanpa banner "Mode Demo", tanpa "Konfigurasi diperlukan". Teks "Mode Demo" tidak ada di bundle |
| SPA fallback | `/absensi`, `/keuangan`, `/klien`, `/pengaturan`, `/dashboard`, rute acak: HTTP 200 + `index.html` |
| Bundle JS (13 berkas) | Tanpa `service_role`, tanpa JWT. Hanya URL proyek uji dan publishable key. `sb_secret_` hanya kode bawaan supabase-js |
| Edge Function `admin-users` | Preflight dari `bcdc-absen.pages.dev` 204, dari origin lain 403. Tanpa JWT 401. Origin asing 403 |
| Signup publik di proyek uji | **Masih aktif** (`disable_signup=false`). Lihat temuan Q1 |

## 8. Temuan

| # | Temuan | Reproduksi | Keparahan | Pemilik |
|---|---|---|---|---|
| Q1 | Signup publik aktif di proyek Supabase uji. Siapa pun yang membaca publishable key dari bundle bisa membuat akun Auth. Data tetap aman karena akun tanpa profil tidak punya akses, tetapi spesifikasi meminta signup mati. | `GET https://<ref>.supabase.co/auth/v1/settings` dengan publishable key → `disable_signup: false`. | Sedang | User (dashboard Supabase → Authentication → nonaktifkan "Allow new users to sign up") |
| Q2 | Tanggal di PHASE3_ACCEPTANCE (Januari–Maret 2027) belum bisa dipakai terapis karena sesi masa depan ditolak (`0004_phase3_packages.sql:678`). | Login terapis, kirim sesi bertanggal 6 Jan 2027 → ditolak. | Rendah (dokumen) | Product (dokumen sudah diakali lewat §0.1) |
| Q3 | Bundle utama 507 kB, melewati batas peringatan 500 kB. Waktu muat awal di HP bisa terasa lambat. | `npm run build`. | Rendah | Front-end |
| Q4 | Tidak ada script `lint`, jadi pemeriksaan gaya/kesalahan umum tidak berjalan di CI. | `package.json` tidak memuat `lint`. | Rendah | Run/QA (perlu keputusan alat) |
| Q5 | Vercel project `bcdc-absen` masih terhubung ke repo dan gagal build di setiap push. Ini bukan jalur deploy yang dipakai. | GitHub checks pada `174c973`: Vercel failure. | Rendah | User (lepas atau biarkan) |
