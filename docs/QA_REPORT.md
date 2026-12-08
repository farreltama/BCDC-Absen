# Laporan & Checklist QA Fase 2 — BCDC-Absen

Dokumen ini menjadi acuan verifikasi Fase 2 pada Vercel Preview dan proyek Supabase hosted sebelum merge ke `main` dan deploy Production.
Acuan skenario: `docs/PHASE2_ACCEPTANCE.md`, `docs/DEMO_DESEMBER_2026.md`, dan `docs/PHASE2_SPEC.md`.

## 1. Status Kesiapan Lingkungan (Tahap A)

| Item | Status | Catatan |
|---|---|---|
| CI GitHub Actions (`.github/workflows/ci.yml`) | Siap | Node 22, `npm ci`, `npm run typecheck`, `npm test`, `npm run build` pada `push` dan `pull_request` |
| Validasi env build Vercel (`vercel.json`, `scripts/check-env.mjs`) | Siap | Gagal jika `VITE_SUPABASE_URL` atau `VITE_SUPABASE_PUBLISHABLE_KEY` kosong/tidak valid; build lokal & CI tetap lulus |
| Proyek Supabase hosted | Menunggu input user | Perlu project ref / URL proyek dan `SUPABASE_ACCESS_TOKEN` via `request_secret` |
| Vercel CLI & Env Preview | Menunggu input user | CLI v68.7.0 terpasang; perlu token Vercel via `request_secret` untuk set env **Preview** |
| Merge branch Fase 2 (`product` → `database` → `backend` → `frontend`) | Selesai | Branch `integrasi-fase2`, commit `7fdc2b7`; 61/61 test dan build lokal lulus |

---

## 2. Checklist QA Per Role (Desktop & Mobile 390px)

Gunakan status `[ ]` / `[x]` dan catat bukti (ID sesi, screenshot, atau respons API) saat eksekusi di **Vercel Preview**.

### A. Autentikasi & Akses Umum

| No. | Pengujian | Desktop | Mobile (390px) | Catatan / Bukti |
|---|---|---|---|---|
| A1 | Login dengan **username + kata sandi** (tanpa input email asli) untuk `admin`, `terapis`, `finance` | [ ] | [ ] | |
| A2 | Signup publik dinonaktifkan (tidak ada alur daftar mandiri; gagal via API anon) | [ ] | [ ] | |
| A3 | Profil nonaktif (`is_active = false`) tidak dapat mengakses data / RPC | [ ] | [ ] | |
| A4 | Pengunjung anonim tidak dapat membaca atau menulis tabel mana pun | [ ] | [ ] | |
| A5 | Navigasi lintas tahun (Desember 2026 ↔ Januari 2027) tanpa batas ±1 tahun | [ ] | [ ] | |

### B. Role `admin`

| No. | Pengujian | Desktop | Mobile (390px) | Catatan / Bukti |
|---|---|---|---|---|
| B1 | Menu **Database**: tambah/ubah klien, status aktif, dan **jadwal awal** (`client_schedules`) | [ ] | [ ] | |
| B2 | Menu **Database**: tambah/ubah jenis layanan (`code`, nama, `price_per_session` Rupiah bulat, aktif) | [ ] | [ ] | |
| B3 | Menu **Database**: buat akun **Terapis & Psikolog** (nama, jabatan, bidang, username, sandi awal) via Edge Function `admin-users` | [ ] | [ ] | |
| B4 | Menu **Database**: buat akun **Finance / Admin** dan reset kata sandi akun dari aplikasi | [ ] | [ ] | |
| B5 | Menu **Database**: atur **penugasan** klien ke terapis | [ ] | [ ] | |
| B6 | **Absensi Bulanan** (grid Excel): tampil 1 baris Jadwal Awal + 2 baris hasil hari H, Minggu dilewati, Sabtu dikelompokkan terpisah | [ ] | [ ] | |
| B7 | Sel dengan > 2 sesi hari yang sama menampilkan penanda `+n` dan daftar lengkap saat diklik | [ ] | [ ] | |
| B8 | Catat hasil hari H langsung dari sel untuk kelima kode (`hadir`, `ganti`, `hutang`, `izin`, `hangus`); langsung berstatus `verified` | [ ] | [ ] | |
| B9 | **Antrean Verifikasi**: koreksi sesi terapis (ubah durasi / layanan / `attendance_code` / `admin_note`) dan verifikasi; pastikan snapshot `unit_price` diperbarui saat layanan diganti sebelum verifikasi dan dibekukan setelah verifikasi | [ ] | [ ] | |
| B10 | **Pendapatan Jasa**: lihat total per bulan, rincian per layanan, per klien, per terapis, dan telusuri hingga sesi penyusun | [ ] | [ ] | |
| B11 | **SPP / Uang Masuk**: lihat, input pembayaran baru, dan **void** pembayaran dengan alasan (tidak ada hard delete) | [ ] | [ ] | |

### C. Role `terapis`

| No. | Pengujian | Desktop | Mobile (390px) | Catatan / Bukti |
|---|---|---|---|---|
| C1 | Login langsung menggunakan username + sandi awal yang dibuat admin | [ ] | [ ] | |
| C2 | Melihat jadwal awal dan klien yang ditugaskan kepadanya | [ ] | [ ] | |
| C3 | Mengirim sesi dengan kode `hadir` atau `ganti`; otomatis berstatus **Menunggu verifikasi** | [ ] | [ ] | |
| C4 | Pengiriman ulang sesi dengan ID yang sama bersifat idempoten (tidak membuat duplikat) | [ ] | [ ] | |
| C5 | Penolakan akses: gagal mengirim kode `izin`, `hangus`, atau `hutang` | [ ] | [ ] | |
| C6 | Isolasi data: tidak bisa membaca/mengubah sesi terapis lain, notifikasi terapis lain, maupun data SPP/pembayaran | [ ] | [ ] | |
| C7 | **Notifikasi**: menerima notifikasi koreksi (sebelum → sesudah) dan verifikasi; badge belum dibaca tampil di header | [ ] | [ ] | |
| C8 | Tandai notifikasi dibaca (`mark_notifications_read`); badge berkurang dan tetap `0` setelah login ulang | [ ] | [ ] | |

### D. Role `finance`

| No. | Pengujian | Desktop | Mobile (390px) | Catatan / Bukti |
|---|---|---|---|---|
| D1 | Membaca referensi klien, jadwal, jenis layanan + harga, dan sesi **terverifikasi** | [ ] | [ ] | |
| D2 | Tidak melihat sesi berstatus `pending` / menunggu verifikasi | [ ] | [ ] | |
| D3 | **Pendapatan Jasa**: membaca nilai jasa per bulan, rincian layanan/klien/terapis, dan menelusuri ke sesi penyusun | [ ] | [ ] | |
| D4 | **SPP / Uang Masuk**: input pembayaran (klien, bulan tagihan `YYYY-MM`, tanggal diterima, jumlah > 0, metode, catatan) | [ ] | [ ] | |
| D5 | **SPP / Uang Masuk**: void pembayaran dengan alasan; baris tetap tampil bersama pelaku, waktu, dan alasan void; ringkasan Nilai Jasa / Uang Masuk / Selisih terupdate | [ ] | [ ] | |
| D6 | Penolakan akses: gagal verifikasi sesi, koreksi sesi, ubah harga layanan, ubah jadwal, atau buat/reset akun | [ ] | [ ] | |

---

## 3. Checklist Skenario Penerimaan (1–9) & Demo Desember 2026

| Skenario | Deskripsi Singkat | Status | Bukti / Catatan |
|---|---|---|---|
| Skenario 1 | Admin buat `demo.terapis-a` + penugasan Klien Uji A; terapis kirim `hadir` TW 1 Des 30 menit | [ ] | |
| Skenario 2 | 2 sesi tambahan (30 & 45 menit) + kirim ulang ID sama → tepat 3 ID, badge `+1`, antrean 105 menit | [ ] | |
| Skenario 3 | Koreksi 45 → 50 menit, cek notif koreksi, verifikasi, cek notif verifikasi, tandai dibaca (badge 2 → 1 → 0) | [ ] | |
| Skenario 4 | Snapshot `unit_price`: Nov Rp120.000 tetap saat harga Des naik Rp150.000; ganti layanan TW → SI Rp170.000 sebelum verifikasi | [ ] | |
| Skenario 5 | 5 kode dalam 1 bulan @ Rp120.000 + 1 menunggu → Nilai Jasa Rp480.000; rekap terlaksana 3 sesi, 90 menit | [ ] | |
| Skenario 6 | SPP: Rp300.000 (28 Des) + Rp100.000 (2 Jan, tagihan Des) lalu void Rp100.000 → Kas Rp300.000, Selisih Rp180.000 | [ ] | |
| Skenario 7 | Finance baca laporan & input kas; ditolak saat baca sesi menunggu, verifikasi, koreksi, atau ubah harga | [ ] | |
| Skenario 8 | Terapis A ditolak kirim `izin`/`hangus`/`hutang`, ditolak baca/tandai notif Terapis B & data SPP | [ ] | |
| Skenario 9 | Jadwal awal TW Selasa 8–22 Des tampil di 8, 15, 22 Des; kosong di 1, 29 Des & Jan; Sabtu di kelompok Sabtu | [ ] | |
| Demo Des 2026 | Seed fiktif A/B/C (15 catatan awal: Rp1.800.000 jasa, Rp1.500.000 kas) & urutan presentasi 0–10 menit berjalan lancar | [ ] | |

---

## 4. Checklist Pra-Rilis Hosted & Production

- [ ] Migrasi `0001`, `0002`, dan `0003+` diterapkan ke Supabase hosted tanpa error
- [ ] Auth Email/Password aktif, signup publik mati, konfirmasi email dimatikan
- [ ] Edge Function `admin-users` ter-deploy beserta secret yang dibutuhkan
- [ ] `supabase/tests/permissions.sql` lulus di Supabase hosted
- [ ] Env `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY` terisi di Vercel **Preview**
- [ ] QA browser di Vercel Preview (Desktop & 390px) lulus 100%
- [ ] Perintah eksplisit user diterima sebelum mengisi env **Production**, merge ke `main`, dan deploy Production
