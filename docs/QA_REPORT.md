# Laporan QA Fase 3

Acuan utama: `docs/PHASE3_ACCEPTANCE.md` (skenario S1–S15, `fase3/product`). Aturan dan keputusan: `docs/PHASE3_SPEC.md` (R1–R16, A1–A14) dan `docs/PHASE3_DECISIONS.md`. Dokumen ini mencatat cara uji dan hasilnya. Hasil ditandai `[x]` hanya dengan bukti (ID sesi, tangkapan layar, atau respons API). Kolom "390" berarti lebar 390 px.

## 1. Status lingkungan

| Item | Status | Catatan |
|---|---|---|
| Repo GitHub `farreltama/BCDC-Absen` | Privat | Sejak 14 Des 2026 |
| Cabang `integrasi-fase3` | Dibuat dari `integrasi-fase2` (`0b40f0f`). Berisi `fase3/product` (merge) | Belum di-push. Push hanya setelah semua merge lulus |
| `integrasi-fase2` dan `demo-fase2` | Dibekukan (A1) | Jangan diubah |
| Proyek Supabase hosted `agnpumpzrxvcgbabafrq` | Tidak bisa dijangkau (DNS tidak ditemukan, 16 Des) | Milik demo Fase 2 (A1). Jangan pernah dipakai untuk 0004 |
| Proyek Supabase Fase 3 | Belum ada | Perlu proyek terpisah. Tanyakan user lewat Main sebelum Tahap B |
| Vercel Preview | Butuh login | Env Preview Fase 3 belum diisi |
| Env Vercel Production | Belum diisi | Menunggu perintah eksplisit user |
| Validasi env sebelum build | `scripts/check-env.mjs` via `vercel.json` | Preview dan Production gagal bila env kosong atau salah format |
| Berkas lokal worktree | `.agents/`, `skills-lock.json`, `supabase/.temp/` dikecualikan lewat `.git/info/exclude` | Tidak masuk commit. `.gitignore` repo tidak diubah |

## 2. Pemeriksaan otomatis

| Pemeriksaan | Perintah | Di mana | Keterangan |
|---|---|---|---|
| Typecheck | `npm run typecheck` | CI job `check` | Setiap push dan PR |
| Fixture penagihan | `npm run check:fixture` | CI job `check` | Melewati bila fixture belum ada. Ganti ke `check:fixture:required` setelah `tests/fixtures/billing-golden.json` masuk dari Back-end |
| Tes unit dan database | `npm test` | CI job `check` | |
| Build | `npm run build` | CI job `check` | |
| Kerahasiaan nominal, Supabase lokal | `npm run qa:confidentiality` | CI job `confidentiality-local` | Hanya berjalan setelah `supabase/migrations/0004_*.sql` ada. Tidak memakai kredensial hosted |
| Kerahasiaan nominal, hosted | `npm run qa:confidentiality` dengan `QA_*` | Manual | Hanya untuk proyek Fase 3 yang sudah disetujui user |

Catatan job lokal: job membuat akun terapis sementara dengan kata sandi acak per run lewat Admin API lokal. Profil dan penugasan terapis harus datang dari seed. Ini belum diuji karena Docker tidak tersedia di mesin lokal. Hasil pertama di GitHub Actions harus dicek.

Skrip kerahasiaan hanya memakai GET. RPC didaftarkan untuk ditinjau manual, tidak dipanggil.

## 3. Checklist per skenario

Setiap skenario di `PHASE3_ACCEPTANCE.md` diuji di desktop dan 390 px. Kolom "Bukti" wajib diisi saat lulus.

| Skenario | Peran utama | Desktop | 390 | Bukti |
|---|---|---|---|---|
| S1. Klien baru, lunas, bayar sebagian, paket kedua (registrasi hanya sekali) | Admin, Finance | [ ] | [ ] | |
| S2. Hutang tanpa hitung ganda (kuota tidak bertambah) | Admin, Terapis | [ ] | [ ] | |
| S3. Izin dengan pengganti di bulan berikutnya | Admin, Terapis | [ ] | [ ] | |
| S4. Paket habis dan paket tambahan (ditolak bila kuota 0) | Terapis, Admin | [ ] | [ ] | |
| S5. Klien berhenti di tengah paket (sisa Hangus, A5) | Admin | [ ] | [ ] | |
| S6. Batas harian 2 jam, satu jenis layanan | Terapis | [ ] | [ ] | |
| S7. Pembayaran terbagi ke beberapa paket | Finance | [ ] | [ ] | |
| S8. Konseling per jam dan overtime (hanya konseling psikolog) | Admin, Terapis | [ ] | [ ] | |
| S9. Closing dan adjustment; finance atau terapis ditolak | Admin | [ ] | [ ] | |
| S10. Terapis tidak melihat nominal (layar dan teks) | Terapis | [ ] | [ ] | |
| S11. Finance hanya-baca di absensi | Finance | [ ] | [ ] | |
| S12. Ringkasan absensi per terapis per klien | Admin | [ ] | [ ] | |
| S13. Selisih Terapis tersimpan sejak Gelombang 1 | Admin | [ ] | [ ] | |
| S14. Edit, hapus, dan jadwal awal (jadwal ke-9 ditolak) | Admin, Terapis | [ ] | [ ] | |
| S15. Data Fase 2 tanpa paket muncul di "Perlu dihubungkan ke paket" | Admin | [ ] | [ ] | |

### 3.1 Keputusan yang wajib diuji tambahan

| # | Pemeriksaan | Aturan | Desktop | 390 | Bukti |
|---|---|---|---|---|---|
| D1 | Evaluasi (kode E) ditagih Rp275.000 per sesi, tanpa kuota paket | R14, Keputusan D1 | [ ] | [ ] | |
| D2 | Ganti yang belum ditautkan ke Izin atau Hutang tidak bisa diverifikasi. Pesan `GANTI_NOT_LINKED` | Keputusan D2, P2, A3 | [ ] | [ ] | |
| R12 | Terapis resign atau nonaktif diblokir di database, bukan hanya di UI. Sesi lamanya tetap ada di laporan | R12 | [ ] | [ ] | |

Konflik yang belum diselesaikan: `PHASE3_SPEC.md` (A7 dan Q2) dan `PHASE3_DECISIONS.md` masih menulis Evaluasi "tidak ditagih terpisah". Keputusan D1 membalik itu. Teks dokumen perlu diperbarui oleh Product sebelum D1 dinyatakan lulus. Kolom "ditagih" di tanda per layanan dipakai untuk mengatur ini tanpa mengubah kode.

### 3.2 Akses dan kerahasiaan

| # | Skenario | Cara uji | Desktop | 390 | Bukti |
|---|---|---|---|---|---|
| N-1 | Anon tidak membaca tabel apa pun | `qa:confidentiality`, bagian anon | [ ] | [ ] | |
| N-2 | Profil nonaktif tidak membaca data | `qa:confidentiality` dengan `QA_INACTIVE_*` | [ ] | [ ] | |
| N-3 | Terapis tidak menemukan nominal di tabel, view, RPC, atau notifikasi | `qa:confidentiality`, bagian terapis | [ ] | [ ] | |
| N-4 | RPC terapis tidak mengembalikan nominal | Tinjau manual daftar RPC dari skrip | [ ] | [ ] | |
| N-5 | Notifikasi terapis tidak memuat nominal | Login terapis, buka notifikasi | [ ] | [ ] | |
| N-6 | Signup publik ditolak | `POST /auth/v1/signup` tanpa token | [ ] | [ ] | |
| N-7 | Finance tidak bisa verifikasi sesi | Login finance, cari tombol verifikasi | [ ] | [ ] | |

## 4. Prosedur migrasi ke Supabase hosted

Migrasi maju saja. 0003 tidak diedit. Migrasi Fase 3 ditulis sebagai `0004` dan seterusnya oleh chat Database.

**Aturan A1:** proyek `agnpumpzrxvcgbabafrq` tidak boleh menerima 0004. Ia milik demo Fase 2.

1. Pastikan `integrasi-fase3` sudah berisi merge `fase3/database` dan 0003 versi perbaikan (`65ddcdd` atau lebih baru).
2. Jalankan preflight read-only dari cabang Database. Nama berkas belum dikonfirmasi (`phase3_preflight.sql` atau `phase2_preflight.sql`).
3. Ambil backup sebelum apa pun. Folder backup di Disk D.
4. Terapkan migrasi yang belum tercatat. Jangan pakai `--include-all` tanpa meninjau daftarnya.
5. Jalankan `permissions.sql` (sudah aman dijalankan berulang) dan seed.
6. Verifikasi pascamigrasi: bandingkan jumlah baris dengan backup, lalu jalankan `qa:confidentiality`.

Pembatalan: karena maju saja, pemulihan dilakukan dari backup ke proyek baru atau dengan migrasi korektif. Migrasi yang sudah diterapkan tidak dihapus dari riwayat.

## 5. Hasil

- Belum ada uji terhadap Supabase hosted atau Preview untuk Fase 3.
- Hasil lokal dicatat di laporan serah terima chat Run, Deploy & QA, bukan di sini.
- Tahap B menunggu SHA dari Database, Back-end, dan Front-end.
