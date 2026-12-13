# Laporan QA Fase 3

Acuan: `docs/PHASE3_SPEC.md` (`fase3/spec`, disetujui 14 Des 2026). Aturan R1–R16 dan asumsi A1–A14 ada di spesifikasi. Dokumen ini hanya mencatat cara uji dan hasilnya. Hasil dicatat `[x]` dengan bukti (ID sesi, tangkapan layar, atau respons API). Kolom bukti tidak boleh kosong saat status lulus.

Kolom "390" berarti lebar 390 px (ponsel). Setiap item diuji di kedua lebar, kecuali ditulis lain.

## 1. Status lingkungan

| Item | Status | Catatan |
|---|---|---|
| Repo GitHub `farreltama/BCDC-Absen` | Privat | Sejak 14 Des 2026 |
| Cabang `integrasi-fase3` | Dibuat dari `integrasi-fase2` (`0b40f0f`) | Belum ada merge Fase 3 |
| `integrasi-fase2` dan `demo-fase2` | Dibekukan (A1) | Jangan diubah |
| Proyek Supabase hosted | Ada: `agnpumpzrxvcgbabafrq` | Migrasi 0001–0003 belum terverifikasi di sana |
| Pengaturan Auth hosted | `disable_signup=false` (dicek 8 Des) | Harus dimatikan sebelum QA. Lihat bagian 4 |
| Vercel CLI | Logout di mesin ini | Login dengan token lewat `request_secret`, hanya saat Tahap B |
| Env Vercel Preview | Hanya `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` untuk `integrasi-fase2` | Untuk `integrasi-fase3` belum diisi |
| Env Vercel Production | Belum diisi | Menunggu perintah eksplisit user |
| Node (CI dan Vercel) | CI Node 22. Versi Vercel belum diverifikasi | Verifikasi saat CLI login |
| Validasi env sebelum build | `scripts/check-env.mjs` di `vercel.json` | Preview dan Production gagal bila env kosong atau salah format |
| Fixture penagihan | `tests/fixtures/billing-golden.json` belum ada di cabang mana pun | `npm run check:fixture` melewatinya sampai di-merge |

## 2. Pemeriksaan otomatis

| Pemeriksaan | Perintah | Kapan |
|---|---|---|
| Typecheck | `npm run typecheck` | Setiap push dan PR (CI) |
| Fixture penagihan | `npm run check:fixture` | CI. Ganti ke `check:fixture:required` setelah merge Database dan Back-end |
| Tes unit dan database | `npm test` | CI |
| Build | `npm run build` | CI dan sebelum melapor |
| Kerahasiaan terapis, anon, profil nonaktif | `npm run qa:confidentiality` | Manual, terhadap Supabase hosted uji |

Skrip kerahasiaan memerlukan variabel `QA_*`. Isinya diberikan lewat form privat, tidak lewat chat. Skrip ini hanya GET. RPC dicatat untuk ditinjau manual karena argumennya tidak diketahui dan sebagian bisa mengubah data.

## 3. Checklist per peran

### 3.1 Admin

| # | Skenario | Aturan | Desktop | 390 | Bukti |
|---|---|---|---|---|---|
| A-1 | Membuat klien dan mengisi jadwal awal | R2, R4 | [ ] | [ ] | |
| A-2 | Membuat paket: layanan, jumlah sesi, tarif terkunci | R3 | [ ] | [ ] | |
| A-3 | Mengubah tarif layanan. Paket lama tetap pada tarif lamanya | R1, R3 | [ ] | [ ] | |
| A-4 | Tarif Evaluasi Rp275.000 per sesi | R14 | [ ] | [ ] | |
| A-5 | Mencatat pembayaran (DP, cicilan, pelunasan), satu transfer dibagi ke beberapa paket | R9 | [ ] | [ ] | |
| A-6 | Status pembayaran dihitung otomatis: Belum Bayar, Cicilan, Lunas | R9 | [ ] | [ ] | |
| A-7 | Overtime muncul untuk konseling psikolog saja, dan tagihannya bisa dilepas centang | R8, A6 | [ ] | [ ] | |
| A-8 | Koreksi sesi lalu verifikasi. Versi `updated_at` yang kedaluwarsa ditolak | R13 | [ ] | [ ] | |
| A-9 | Closing bulan: laporan terkunci, koreksi ditolak | R13 | [ ] | [ ] | |
| A-10 | Akrual lintas bulan: Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka | R10 | [ ] | [ ] | |
| A-11 | Dashboard dan Keuangan menampilkan angka yang sama dengan rincian | R15, R16 | [ ] | [ ] | |
| A-12 | Data Fase 2 tanpa paket muncul di "Perlu dihubungkan ke paket" | A14 | [ ] | [ ] | |
| A-13 | Tingkat kehadiran memakai rumus A10 | A10, R15 | [ ] | [ ] | |
| A-14 | Membuat akun dan reset sandi lewat Edge Function `admin-users` | Fase 2, D6 | [ ] | [ ] | |

### 3.2 Finance

| # | Skenario | Aturan | Desktop | 390 | Bukti |
|---|---|---|---|---|---|
| F-1 | Membuka Keuangan dan melihat semua angka akrual | R10 | [ ] | [ ] | |
| F-2 | Mencatat pembayaran sesuai hak akses finance | R9, R12 | [ ] | [ ] | |
| F-3 | Tidak bisa mengubah verifikasi sesi atau tarif | R12, R13 | [ ] | [ ] | |
| F-4 | Tidak bisa membuka closing bulan yang sudah terkunci | R13 | [ ] | [ ] | |

### 3.3 Terapis A dan B

| # | Skenario | Aturan | Desktop | 390 | Bukti |
|---|---|---|---|---|---|
| T-1 | Mencatat sesi hadir dan ganti. Status langsung menunggu verifikasi | R5 | [ ] | [ ] | |
| T-2 | Mencatat izin, hangus, dan hutang. Terapis tidak bisa mengirimnya sendiri | R5, Fase 2 C5 | [ ] | [ ] | |
| T-3 | Batas harian: 2 jam, satu jenis layanan, per klien per hari | R6 | [ ] | [ ] | |
| T-4 | Tiga durasi sesuai R7 | R7 | [ ] | [ ] | |
| T-5 | Hanya menginput menit kelebihan. Rupiah tidak tampil | R11, R12, Aturan 13 | [ ] | [ ] | |
| T-6 | Jam kerja dan Selisih Terapis hanya tampil untuk dirinya sendiri | R11 | [ ] | [ ] | |
| T-7 | Tidak melihat data terapis lain (isolasi A/B) | R12 | [ ] | [ ] | |
| T-8 | Tidak melihat nominal pada tabel, view, RPC, atau notifikasi | R12 | [ ] | [ ] | |

### 3.4 Akses negatif dan kerahasiaan

| # | Skenario | Cara uji | Hasil | Bukti |
|---|---|---|---|---|
| N-1 | Anon tidak membaca tabel apa pun | `qa:confidentiality`, bagian anon | [ ] | |
| N-2 | Profil nonaktif tidak membaca data | `qa:confidentiality` dengan `QA_INACTIVE_*` | [ ] | |
| N-3 | Terapis tidak menemukan nominal di seluruh tabel dan view | `qa:confidentiality`, bagian terapis | [ ] | |
| N-4 | RPC terapis tidak mengembalikan nominal | Tinjau manual daftar RPC dari skrip | [ ] | |
| N-5 | Notifikasi terapis tidak memuat nominal | Login terapis, buka halaman notifikasi | [ ] | |
| N-6 | Signup publik ditolak | Permintaan `POST /auth/v1/signup` tanpa token | [ ] | |

## 4. Prosedur migrasi ke Supabase hosted

Aturan dasar: migrasi maju saja. 0003 tidak diedit. Migrasi baru ditulis sebagai `0004` dan seterusnya.

**Langkah 0: pastikan versi 0003 yang benar.** Cabang yang diterapkan harus sudah berisi perbaikan backfill (commit `65ddcdd` atau yang lebih baru di `fase2/database`). Jika `integrasi-fase2` belum berisi commit itu, berhenti dan merge dulu.

**Langkah 1: cek status hosted.** Jalankan `supabase/tests/phase3_preflight.sql` (read-only, dari cabang Database). Catat versi migrasi yang sudah ada.

**Langkah 2: jika 0003 versi lama sudah pernah diterapkan**, jangan jalankan ulang seluruh 0003. Ambil backup dulu, lalu ikuti bagian khusus di `supabase/README.md`. Timestamp asli memerlukan backup.

**Langkah 3: backup.** Ambil snapshot database sebelum migrasi apa pun:

```
supabase db dump --linked -f <folder-backup-di-D>/pre-0004.sql
```

Folder backup harus di Disk D. Password database diminta lewat form privat.

**Langkah 4: terapkan migrasi berurutan.** `supabase db push --linked`, hanya migrasi yang belum tercatat. Jangan pakai `--include-all` tanpa meninjau daftarnya.

**Langkah 5: jalankan `permissions.sql`.** Skrip sudah menghitung ID fixture dan bulan secara eksplisit, sehingga aman dijalankan lebih dari sekali.

**Langkah 6: verifikasi pascamigrasi.** Jalankan `phase3_preflight.sql` lagi dan bandingkan jumlah baris tabel utama dengan snapshot. Lalu jalankan `npm run qa:confidentiality`.

**Pembatalan (rollback).** Karena migrasi maju saja, pembatalan dilakukan dengan memulihkan backup ke proyek baru atau dengan migrasi korektif. Migrasi yang sudah diterapkan tidak diubah atau dihapus dari riwayat.

## 5. Hasil

Belum ada uji yang dijalankan terhadap Preview atau Supabase hosted untuk Fase 3. Hasil `npm test`, `npm run build`, dan `npm run check:fixture` dicatat di laporan serah terima chat Run.
