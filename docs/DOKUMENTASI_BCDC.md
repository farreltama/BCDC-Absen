# Dokumentasi Aplikasi BCDC-Absen

Aplikasi absensi dan keuangan layanan terapi untuk klinik BCDC. Dokumen ini menjelaskan **apa yang dilakukan aplikasi, siapa memakainya, aturan yang dijalankannya, dan cara memasangnya**.

- Aturan lengkap beserta asumsi ada di [PHASE3_SPEC.md](PHASE3_SPEC.md).
- Pertanyaan yang masih terbuka ada di [PHASE3_DECISIONS.md](PHASE3_DECISIONS.md).
- Kontrak teknis database ada di [`supabase/README.md`](../supabase/README.md).

Versi dokumen: Fase 3 Gelombang 1, 16 Desember 2026. Semua nama dan angka di dokumen ini adalah contoh fiktif.

---

## 1. Tentang aplikasi

Sebelumnya absensi klinik dicatat manual di Excel. Aplikasi ini menggantikannya dengan alur berikut:

1. **Admin** mendaftarkan klien, membuat **paket** terapi (misalnya 8 sesi Terapi Wicara), dan menyusun jadwal awal.
2. **Terapis** melaporkan sesi yang sudah dijalankan lewat portalnya.
3. **Admin** memeriksa laporan itu, mengoreksi bila perlu, lalu memverifikasi.
4. **Finance** mencatat pembayaran dari orang tua.
5. Aplikasi menghitung rekap absensi, jam kerja terapis, tagihan, dan laporan keuangan bulanan. Setiap angka bisa ditelusuri sampai ke sesi asalnya.
6. Di akhir bulan, admin melakukan **closing** sehingga laporan bulan itu terkunci.

Target pemakaian: operasional mulai **Januari 2027**. Demo Desember 2026 masih memakai versi Fase 2.

---

## 2. Pengguna dan hak akses

| Peran | Fungsi utama | Batasan |
|---|---|---|
| **Admin** | Mengelola semua data: klien, paket, jadwal, verifikasi sesi, pembayaran, closing, pengaturan tarif, dan akun | Boleh lebih dari satu admin. Admin aktif terakhir tidak bisa menonaktifkan dirinya sendiri |
| **Terapis** | Melaporkan sesi Hadir/Ganti, melihat sesi miliknya, mengedit atau menghapus sesi yang belum diverifikasi, membaca notifikasi | **Tidak pernah melihat nominal uang**, termasuk tarif, tagihan, pembayaran, dan isi notifikasi. Hanya melihat klien yang ditugaskan kepadanya |
| **Finance** | Mencatat dan membatalkan pembayaran, melihat laporan keuangan, membaca jadwal dan absensi | Tidak bisa memverifikasi, mengoreksi sesi, atau mengubah pengaturan |

**Akun.** Login memakai **username dan kata sandi**. Akun dibuat admin dari menu Pengaturan; tidak ada pendaftaran mandiri. Terapis yang **resign** atau dinonaktifkan langsung diblokir di database, tetapi sesi lamanya tetap muncul di laporan.

### Menu per peran

| Admin | Finance | Terapis |
|---|---|---|
| Dashboard | Dashboard keuangan | Input Sesi |
| Klien & Paket | Klien & Paket (baca + catat pembayaran) | Sesi Saya |
| Absensi (kalender + Perlu verifikasi) | Absensi (hanya baca) | Notifikasi |
| Keuangan | Keuangan | |
| Pengaturan: Layanan & Tarif, Terapis & Akun, Akun Admin/Finance, Pengaturan Klinik | | |

---

## 3. Istilah

| Istilah | Arti |
|---|---|
| **Layanan** | Jenis terapi, misalnya SI, TW, OT, BT, RM, FS, KONS (konseling psikolog), atau E (Evaluasi) |
| **Paket** | Pembelian sejumlah sesi satu layanan oleh satu klien. Tarifnya **dikunci** saat paket dibuat |
| **Kuota / Sisa** | Jumlah sesi dalam paket / kuota dikurangi sesi yang sudah memakai kuota |
| **Jadwal awal** | Tanggal sesi yang disepakati. Hanya pengingat: tidak memotong kuota dan bukan pendapatan |
| **Realisasi** | Sesi yang benar-benar tercatat, dari laporan terapis atau dicatat admin |
| **Laporan terapis** | Isi asli yang dikirim terapis. Tetap disimpan walau admin mengoreksi, sebagai dasar laporan Selisih Terapis |
| **Closing** | Penguncian laporan satu bulan oleh admin |
| **Adjustment** | Penyesuaian setelah closing, dengan alasan wajib dan rujukan ke bulan yang ditutup |

### Kode hasil sesi

| Kode | Arti | Dicatat oleh | Memakai kuota | Jadi pendapatan | Jam kerja terapis |
|---|---|---|:---:|:---:|---|
| **Hadir** | Sesi berjalan normal | terapis, admin | ya | ya | durasi aktual |
| **Ganti** | Sesi pengganti untuk Izin atau Hutang | terapis, admin | ya | ya | durasi aktual |
| **Izin** | Klien berhalangan dengan alasan yang diterima | admin | tidak | tidak | tidak |
| **Hutang** | Klinik masih berutang satu sesi pengganti | admin | tidak, sampai selesai | tidak, sampai selesai | tidak |
| **Hangus** | Sesi tidak bisa dipakai lagi | admin | ya | ya | durasi jadwal awal |

- Sesi **Ganti** wajib ditautkan oleh admin ke sesi Izin atau Hutang sebelum diverifikasi. Satu Izin atau Hutang hanya bisa punya satu Ganti.
- **Hutang** selesai bila sesi penggantinya berjalan (pendapatan diakui pada sesi pengganti) atau bila admin mengubahnya menjadi Hangus. Nilainya tidak pernah dihitung dua kali.

---

## 4. Alur kerja utama

### 4.1 Mendaftarkan klien dan paket (admin)
1. Buat klien: nama, nomor telepon orang tua, tanggal daftar, dan terapis yang diizinkan. Nama boleh kembar; telepon orang tua membedakannya.
2. Buat paket: layanan, jumlah sesi, durasi per sesi, dan bulan mulai. Total tagihan dihitung otomatis dan tidak bisa diketik manual.
3. **Biaya registrasi** (awal Rp200.000) otomatis masuk ke paket **pertama** klien saja, termasuk bila klien kembali setelah lama berhenti.
4. Isi jadwal awal: satu per satu atau sekaligus untuk hari yang sama dalam sebulan. Total jadwal tidak boleh melebihi kuota. Jadwal boleh dipindah; tanggal asalnya tetap tercatat.

### 4.2 Melaporkan sesi (terapis)
1. Pilih klien dan paket aktif. Tampilan hanya menunjukkan layanan, durasi standar, dan sisa kuota, tanpa nominal.
2. Isi tanggal, durasi aktual, dan kode (**Hadir** atau **Ganti**). Untuk konseling psikolog, isi juga **menit kelebihan** bila ada.
3. Kirim. Status sesi menjadi **Menunggu verifikasi**. Selama belum diverifikasi, terapis masih bisa mengedit atau menghapusnya.
4. Pengiriman ganda karena klik dua kali atau koneksi putus aman, karena setiap sesi memakai ID unik.

Pengiriman ditolak bila:
- paket tidak aktif atau kuotanya habis (sesi yang menunggu verifikasi ikut dihitung);
- **batas harian** terlampaui: untuk satu klien pada satu tanggal, semua sesi harus **satu jenis layanan** dan total durasinya **maksimal 120 menit**, siapa pun terapisnya. Dua sesi sah di hari yang sama tetap diterima.

### 4.3 Verifikasi (admin)
1. Buka **Absensi → Perlu verifikasi**.
2. Periksa sesi. Bila perlu, koreksi tanggal, durasi, layanan, atau terapisnya. Tautkan sesi Ganti ke Izin atau Hutang.
3. Untuk konseling dengan menit kelebihan, centang **Tagihkan tambahan** bila overtime-nya sudah dikonfirmasi.
4. Verifikasi. Terapis menerima notifikasi bila sesinya dikoreksi atau diverifikasi.
5. Admin juga bisa mencatat Izin, Hutang, atau Hangus secara langsung.
6. Sesi yang sudah diverifikasi masih bisa dikoreksi selama bulannya belum di-closing.

### 4.4 Pembayaran (admin, finance)
1. Catat satu transfer: klien, tanggal bayar sebenarnya, nominal, metode, dan catatan.
2. Bagi nominal ke satu atau beberapa paket. **Jumlah pembagian harus sama persis dengan nominal transfer.**
3. Status bayar paket dihitung otomatis: **Belum bayar**, **Cicilan**, atau **Lunas**.
4. Pembayaran yang salah tidak dihapus, melainkan **dibatalkan (void)** dengan alasan.

### 4.5 Klien berhenti (admin)
Admin menghentikan paket dan mengisi tanggal berhenti. Sisa sesi otomatis menjadi **Hangus**, tanpa pengembalian uang dan tanpa pemindahan ke layanan lain.

### 4.6 Paket habis
Bila klien masih terapi tetapi paketnya habis, admin **harus membuat paket baru lebih dulu**. Tanpa itu, aplikasi menolak laporan sesi berikutnya.

### 4.7 Closing bulanan (admin)
1. Closing baru bisa dilakukan setelah bulannya berakhir dan **tidak ada sesi yang masih menunggu verifikasi**.
2. Setelah closing, sesi, jadwal, dan pembayaran bulan itu terkunci.
3. Kesalahan yang ditemukan kemudian dicatat sebagai **adjustment** di bulan berjalan, dengan alasan dan rujukan ke bulan yang ditutup. Laporan bulan yang ditutup tidak berubah.

---

## 5. Aturan perhitungan

### 5.1 Tarif awal
Tarif bisa diubah admin di **Pengaturan → Layanan & Tarif**. Perubahan tarif tidak memengaruhi paket yang sudah dibuat.

| Layanan | Tarif | Satuan | Memakai kuota paket |
|---|---:|---|:---:|
| Terapi (SI, TW, OT, BT, RM, FS) | Rp225.000 | per sesi | ya |
| Konseling Psikolog (KONS) | Rp300.000 + Rp5.000/menit kelebihan | per jam | ya |
| Evaluasi (E) | Rp275.000 | per sesi | **tidak** |

Evaluasi dilakukan di akhir paket dan dapat dijadwalkan berkala. Evaluasi dibeli sebagai **paket Evaluasi tersendiri** (layanan E, Rp275.000 per unit). Admin membuat paket E lebih dulu; mencatat Evaluasi pada paket terapi atau konseling ditolak server (`EVALUATION_PACKAGE_REQUIRED`). Evaluasi tidak mengurangi kuota paket terapi, tetapi dihitung sebagai jam kerja terapis.

### 5.2 Tiga jenis durasi
Setiap sesi menyimpan **durasi jadwal**, **durasi aktual** (dasar jam kerja), dan **durasi tertagih**.
- Sesi yang lebih pendek tetap ditagih sesuai durasi paket. Contoh: aktual 45 menit dari paket 60 menit tetap ditagih 60 menit, tetapi jam kerjanya 45 menit.
- **Overtime hanya berlaku untuk konseling psikolog.** Terapis hanya mengisi menit kelebihan, sistem yang menghitung rupiahnya. Contoh: aktual 75 menit dan ditagihkan menjadi Rp375.000; tidak ditagihkan tetap Rp300.000.

Rumus konseling per jam: jam penuh × Rp300.000, ditambah sisa menit × Rp5.000, dengan tambahan maksimal satu jam.

| Durasi | 60 | 75 | 90 | 100 | 120 |
|---|---:|---:|---:|---:|---:|
| Biaya | 300.000 | 375.000 | 450.000 | 500.000 | 600.000 |

### 5.3 Laporan keuangan (akrual)
Dihitung per paket, lalu dijumlahkan per bulan:

| Angka | Arti |
|---|---|
| **Kas Masuk** | Uang yang diterima di bulan itu, sesuai tanggal bayar |
| **Pendapatan Diakui** | Nilai sesi Hadir, Ganti, dan Hangus di bulan itu, ditambah registrasi di bulan paket dibuat, overtime yang ditagihkan, sisa paket yang di-Hangus-kan karena berhenti, dan adjustment |
| **Piutang** | Layanan yang sudah diberikan tetapi belum dibayar |
| **Diterima di Muka** | Uang yang sudah dibayar untuk sesi yang belum berjalan |

Kelebihan bayar di satu paket tidak menutup piutang paket lain.

**Contoh.** Klien baru, paket TW 8 sesi, ditambah registrasi, total Rp2.000.000. Dibayar lunas di Januari, 3 sesi di Januari dan 5 sesi di Februari.

| | Januari | Februari |
|---|---:|---:|
| Kas Masuk | 2.000.000 | 0 |
| Pendapatan Diakui | 875.000 | 1.125.000 |
| Piutang | 0 | 0 |
| Diterima di Muka | 1.125.000 | 0 |
| Sisa kuota | 5 | 0 |

### 5.4 Jam kerja terapis
Jam kerja = durasi aktual Hadir, Ganti, dan Evaluasi, ditambah durasi jadwal awal untuk Hangus. Izin dan Hutang tidak dihitung. Jam kerja dipisah menjadi Senin–Jumat dan Sabtu.

---

## 6. Tampilan dan laporan

- **Absensi:** kalender per paket per bulan dengan dua baris, **Jadwal awal** dan **Realisasi**. Kolomnya Senin–Jumat ditambah blok Sabtu. Paket dari bulan sebelumnya yang masih punya sisa ikut tampil, dan sesi hari Minggu muncul di panel "Di luar kalender".
- **Ringkasan absensi:** kolom Hadir, Izin, Ganti, Hutang, Hangus, dan Sisa per terapis per klien, lengkap dengan total. Setiap angka bisa dibuka sampai ke sesi penyusunnya.
- **Klien & Paket:** filter status Aktif, Belum lunas, Selesai, dan Semua, serta pencarian klien atau paket.
- **Keuangan:** empat angka akrual per bulan dan buku besar per klien.
- **Gelombang 2 (belum dikerjakan):** grafik dashboard, laporan Selisih Terapis, export Excel, sinkronisasi Google Sheets, dan Simulasi Portal Terapis.

---

## 7. Keamanan dan kerahasiaan

- Hak akses ditegakkan **di database** (Row Level Security dan fungsi RPC), bukan sekadar menyembunyikan tombol. Terapis tidak bisa membaca data orang lain walaupun memanggil API secara langsung.
- **Nominal uang disimpan di tabel terpisah** yang hanya bisa dibaca admin dan finance. Untuk terapis, tampilan yang memuat uang selalu kosong, dan isi notifikasi tidak memuat nominal.
- Semua perubahan sesi tercatat di riwayat revisi. Sesi yang dihapus terapis hanya ditandai terhapus, tidak benar-benar dihilangkan.
- Front-end hanya memakai **URL proyek** dan **publishable key** Supabase. Service-role key hanya ada di Edge Function dan tidak pernah masuk ke browser atau repo.
- Data klien adalah data anak yang menjalani terapi, sehingga tergolong sensitif menurut UU PDP. Gunakan server di region Singapura, batasi jumlah admin, dan pastikan ada persetujuan orang tua.

---

## 8. Arsitektur teknis

```
Browser (React SPA)  ──HTTPS──►  Supabase
   │                               ├─ Auth (username → email internal)
   │                               ├─ Postgres + RLS + RPC + view   ← semua aturan bisnis & uang
   │                               └─ Edge Function admin-users     ← buat/reset/nonaktifkan akun
   └─ di-host di Vercel (atau Cloudflare Pages)
```

| Lapisan | Teknologi | Lokasi kode |
|---|---|---|
| Tampilan | React 19, TypeScript, Vite 6, Tailwind CSS 4, ikon lucide-react | `src/pages`, `src/components` |
| Aturan hitung (pratinjau di form) | TypeScript murni, diuji dengan vektor bersama | `src/domain` |
| Akses data | `@supabase/supabase-js` | `src/services/billingService.ts`, `dataService.ts` |
| Tipe data | Tipe domain dan tipe hasil generate dari database | `src/types` |
| Database | Postgres (Supabase), migrasi `0001`–`0004` | `supabase/migrations` |
| Manajemen akun | Supabase Edge Function (Deno) | `supabase/functions/admin-users` |
| Tes | Vitest; PGlite untuk tes SQL | `tests`, `*.test.ts` |
| CI | GitHub Actions | `.github/workflows/ci.yml` |

**Prinsip penting:**
- Angka uang yang tersimpan selalu dihitung oleh **database**. Perhitungan TypeScript hanya untuk pratinjau di form.
- TypeScript dan SQL diuji dengan vektor uji yang sama (`tests/fixtures/billing-golden.json`), sehingga keduanya tidak bisa menghasilkan angka berbeda.
- Semua penulisan sesi dan pembayaran lewat **RPC**. Insert langsung ke tabel sesi ditutup.

---

## 9. Model data

```mermaid
erDiagram
  clients ||--o{ packages : membeli
  service_types ||--|| service_rates : "tarif (uang)"
  packages ||--|| package_billing : "tagihan terkunci (uang)"
  packages ||--o{ package_schedules : "jadwal awal"
  packages ||--o{ sessions : realisasi
  sessions |o--o| sessions : "Ganti → Izin/Hutang"
  sessions ||--|| session_billing : "nilai sesi (uang)"
  clients ||--o{ package_payments : transfer
  package_payments ||--|{ package_payment_allocations : dibagi
  packages ||--o{ package_payment_allocations : ""
  profiles ||--o{ sessions : terapis
  profiles ||--o{ therapist_clients : ditugaskan
  clients ||--o{ therapist_clients : ""
```

| Kelompok | Tabel / view |
|---|---|
| Akun | `profiles` (peran, status kerja aktif/nonaktif/resign, `resigned_on`), `therapist_clients` |
| Master | `clients`, `service_types`, `clinic_settings` |
| Paket dan jadwal | `packages`, `package_schedules` |
| Sesi | `sessions`, `session_revisions`, `notifications` |
| **Uang** (admin dan finance saja) | `service_rates`, `package_billing`, `session_billing`, `package_payments`, `package_payment_allocations`, `adjustments` |
| Closing | `month_closings` |
| View tanpa uang | `therapist_service_types`, `therapist_packages`, `therapist_sessions` |
| View dengan uang | `service_catalog`, `client_packages`, `admin_sessions` |
| Laporan (RPC) | `report_finance_month`, `report_client_ledger`, `report_attendance_summary`, `report_therapist_hours`, `report_therapist_discrepancy` |

Daftar lengkap kolom, RPC, dan kode error ada di [`supabase/README.md`](../supabase/README.md).

---

## 10. Pemasangan

### 10.1 Kebutuhan
- Node.js 22 atau lebih baru.
- Proyek Supabase. Untuk operasional, gunakan paket **Pro** supaya proyek tidak dijeda dan ada backup harian.
- Supabase CLI. Docker juga dibutuhkan untuk Supabase lokal dan `npm run gen:types`.

### 10.2 Menjalankan di komputer
```bash
npm ci
cp .env.example .env.local   # isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:5173
npm test                     # seluruh tes
npm run build                # build produksi
npm run gen:types            # perbarui tipe dari database lokal (butuh Docker)
```

### 10.3 Variabel lingkungan
| Nama | Isi | Tempat |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | `.env.local`, hosting |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) | `.env.local`, hosting |
| `APP_ALLOWED_ORIGINS` | Alamat aplikasi, dipisah koma | Secret Edge Function (`supabase secrets set`) |

Jangan pernah mengisi `service_role`, secret key, atau kata sandi database ke variabel `VITE_*`.

### 10.4 Menyiapkan database baru
1. Buat proyek Supabase (region Singapura). Aktifkan Email/Password dan **matikan pendaftaran publik**.
2. Jalankan preflight `supabase/tests/phase3_preflight.sql`, lalu migrasi `0001` sampai `0004` berurutan.
3. Deploy Edge Function `admin-users` dan isi `APP_ALLOWED_ORIGINS`.
4. Buat admin pertama secara manual sesuai panduan di `supabase/functions/admin-users/README.md`. Admin berikutnya dan semua akun lain dibuat dari aplikasi.
5. Isi tarif layanan dan biaya registrasi di Pengaturan.

**Peringatan:** migrasi `0004` mengubah struktur uang. Jangan menerapkannya ke database yang masih dipakai build Fase 2. Selalu backup sebelum migrasi.

### 10.5 Deploy
1. Isi dua variabel `VITE_*` di pengaturan hosting.
2. Build command: `npm run build`. Output: `dist`.
3. Tambahkan alamat aplikasi ke Site URL dan Redirect URLs di Supabase Auth, serta ke `APP_ALLOWED_ORIGINS`.
4. Paket gratis Vercel (Hobby) hanya untuk penggunaan non-komersial. Untuk klinik, gunakan Vercel Pro atau Cloudflare Pages.

### 10.6 Sebelum dipakai klinik
- [ ] Supabase Pro dan backup harian aktif
- [ ] Simulasi pemulihan backup berhasil
- [ ] Akun Supabase, hosting, GitHub, dan domain atas nama klinik
- [ ] Uji kerahasiaan: terapis tidak bisa membaca nominal apa pun
- [ ] Skenario di `PHASE3_ACCEPTANCE.md` lulus dengan data fiktif
- [ ] Penanggung jawab perawatan aplikasi ditunjuk
- [ ] Uji coba 1–2 bulan dengan Excel tetap berjalan sebagai cadangan

---

## 11. Status dan hal yang belum final

| Hal | Status |
|---|---|
| Gelombang 1 Fase 3 (paket, jadwal, sesi, verifikasi, pembayaran, akrual, closing, kerahasiaan) | Kode selesai di cabang masing-masing dan sedang digabungkan. Belum diuji di Supabase sungguhan |
| Gelombang 2 (grafik, Selisih Terapis, export Excel, Google Sheets, Simulasi Portal) | Belum dimulai |
| Data seed Fase 3 | Sedang disusun |
| Proyek Supabase untuk Fase 3 | Belum dibuat |

Pertanyaan yang masih menunggu jawaban klinik (lengkapnya di `PHASE3_DECISIONS.md`):
- **Q2**: durasi standar Evaluasi dan berapa sesi sekali Evaluasi berkala dilakukan.
- **Q3**: Hangus karena klien berhenti dicatat di bulan berhenti atau di tanggal jadwal awal, dan apakah terapis tetap dibayar.
- **Q6**: arti "Sisa" di ringkasan absensi.
- **Q8 / Q9 / Q11**: akses finance ke sesi yang belum diverifikasi, batas 2 jam untuk konseling dan Evaluasi, dan batas waktu koreksi.
