# Kontrak MVP absensi BCDC

**Tujuan.** Klinik menjual **paket** sesi kepada klien. Terapis mencatat sesi yang sudah diberikan. Admin memeriksa, mengoreksi bila perlu, lalu memverifikasi. Sesi terverifikasi memakai kuota paket, membentuk pendapatan akrual, dan bisa ditelusuri dari setiap angka laporan sampai ke sesi penyusunnya.

> Kontrak ini diselaraskan dengan **Fase 3** ([PHASE3_SPEC.md](PHASE3_SPEC.md), disetujui 14 Des 2026). Bila ada yang bertentangan, spesifikasi Fase 3 yang menang. Riwayat Fase 2 ada di [PHASE2_SPEC.md](PHASE2_SPEC.md).

## Cakupan

**Masuk cakupan (Gelombang 1, operasional Januari 2027):**

- Login **username + kata sandi** untuk admin (boleh lebih dari satu), terapis, dan finance. Akun dibuat dan sandinya direset admin dari aplikasi. Terapis nonaktif atau resign diblokir di database.
- **Layanan & tarif**: kode, kategori, satuan tagih (`per_sesi`, `per_jam`, `per_menit`), tarif, tarif tambahan per menit, toleransi, durasi standar. Biaya registrasi dan interval evaluasi disimpan sebagai pengaturan klinik.
- **Klien** dengan nomor telepon orang tua dan tanggal daftar (nama boleh kembar).
- **Paket** dengan tarif terkunci, biaya registrasi sekali seumur klien, status pembayaran otomatis, serta status paket (aktif, selesai, dihentikan).
- **Jadwal awal** bertanggal per paket, boleh dipindah, tidak melebihi kuota.
- **Lima kode hasil**: Hadir, Ganti, Izin, Hutang, Hangus, dengan penautan Ganti ke Izin atau Hutang.
- Batas harian **120 menit, satu jenis layanan per klien per hari**. Tiga durasi (jadwal, aktual, tertagih). Overtime hanya untuk konseling.
- **Pembayaran per paket**, satu transfer boleh dibagi ke beberapa paket, void dengan alasan.
- **Akrual bulanan**: Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka, beserta buku besar per klien.
- Koreksi sesi terverifikasi sampai **closing** bulan. Setelah itu hanya lewat **adjustment**.
- Notifikasi koreksi dan verifikasi untuk terapis, **tanpa nominal**.
- Kalender absensi dua baris per paket dengan **Ringkasan** Hadir, Izin, Ganti, Hutang, Hangus, Sisa.
- Migrasi data Fase 2: sesi tanpa paket muncul di panel "Perlu dihubungkan ke paket".

**Gelombang 2:** grafik dashboard, laporan Selisih Terapis, jam kerja Senin–Jumat vs Sabtu, export Excel 5 lembar, sinkron Google Sheets, Simulasi Portal Terapis, dan pengingat Evaluasi.

**Tetap di luar cakupan:** pengembalian uang, pemindahan paket ke layanan lain, cuti lintas bulan, klaim terpisah di luar laporan terapis, libur nasional otomatis, payment gateway, serta pengingat WhatsApp atau email ke orang tua.

## Alur dan halaman

| Halaman | Pengguna | Pekerjaan yang harus selesai |
| --- | --- | --- |
| Masuk | Semua peran | Masuk dengan username pribadi. Aplikasi membuka menu sesuai peran. |
| Input Sesi | Terapis | Pilih klien, paket aktif (sisa kuota, durasi standar, satuan), tanggal, Hadir atau Ganti, menit aktual, dan menit kelebihan untuk konseling. Tidak ada nominal. Hasilnya **Menunggu verifikasi**. |
| Sesi Saya, Notifikasi | Terapis | Lihat, edit, atau hapus sesi sendiri selama belum diverifikasi. Baca notifikasi koreksi dan verifikasi. |
| Dashboard | Admin, finance | Empat KPI keuangan bulan terpilih. |
| Klien & Paket | Admin (finance baca + catat pembayaran) | Kelola klien, paket, jadwal awal, penghentian paket, dan pembayaran. |
| Absensi | Admin (finance baca) | Kalender per paket, panel Perlu verifikasi dan Perlu dihubungkan, Ringkasan, pencatatan dan koreksi sesi. |
| Keuangan | Admin, finance | KPI, buku besar per klien dan paket. Admin melakukan closing dan adjustment. |
| Pengaturan | Admin | Layanan & Tarif, Terapis & Akun, Akun Admin/Finance, Pengaturan Klinik. |

Rincian izin per aksi ada di [matriks izin](PHASE3_SPEC.md#10-matriks-izin-per-peran).

## Model data minimum

Nama tabel final ditetapkan chat Database (migrasi `0004+`) dan tipe TypeScript chat Back-end (`src/types/phase3.ts`). Kontrak ini menetapkan isi dan relasinya.

| Entitas | Isi dan relasi |
| --- | --- |
| Profil dan akun | `auth.users` + `profiles`: username, nama, jabatan, bidang, `role` (`admin`, `terapis`, `finance`), status aktif, tanggal resign. |
| Layanan | Kode, nama, kategori, satuan tagih, tarif, tarif tambahan per menit, toleransi, durasi standar, tanda memakai kuota dan ditagih (A7), status aktif. Tidak bisa dihapus bila sudah dipakai paket. |
| Pengaturan klinik | Biaya registrasi, interval evaluasi. |
| Klien | Nama, telepon orang tua, tanggal daftar, status aktif, terapis yang diizinkan. |
| Paket | Klien, layanan, bulan mulai, jumlah sesi, **snapshot tarif**, durasi per sesi, biaya registrasi, tagihan dasar, status paket, tanggal berhenti. |
| Jadwal awal | Paket, tanggal, terapis, durasi, tanggal asal dan pemindah bila dipindah. |
| Sesi | UUID, paket, klien, terapis, layanan, tanggal, kode hasil, durasi aktual, durasi tertagih, menit kelebihan, keputusan tagihkan tambahan, tautan ke Izin/Hutang, status (`pending`, `verified`), hapus lunak, pengirim, pemeriksa, dan stempel waktu. |
| Laporan terapis | Nilai awal yang dikirim terapis, **disimpan permanen** untuk Selisih Terapis. |
| Pembayaran | Transfer (klien, tanggal bayar, nominal, metode, catatan, void dan alasannya) dan pembagiannya ke paket. Total pembagian = nominal. |
| Closing dan adjustment | Bulan yang ditutup, oleh siapa dan kapan. Adjustment dengan alasan, bulan efektif, dan rujukan bulan yang ditutup. |
| Audit dan notifikasi | Riwayat koreksi dan verifikasi sesi. Notifikasi untuk terapis tanpa nominal. |

Data uang (tarif, tagihan, pembayaran) berada di tabel atau fungsi yang **tidak bisa dibaca JWT terapis** lewat jalur apa pun.

**Pengiriman ganda.** Form membuat satu UUID untuk satu pengiriman dan memakainya kembali saat klik ganda atau mencoba lagi setelah koneksi terputus. Primary key di Postgres memastikan hanya satu baris tersimpan. Percobaan ulang membaca hasil yang sudah tersimpan sesuai hak akses tanpa menimpa koreksi admin. Tindakan **Input sesi baru** menghasilkan UUID baru, termasuk ketika klien, terapis, tanggal, jenis layanan, dan durasinya sama.

## Tanggung jawab aplikasi dan database

- **React dan TypeScript** menangani login, formulir, validasi untuk membantu pengguna, filter, dan tautan dari angka laporan ke detail.
- **Postgres** adalah sumber kebenaran untuk peran, kuota, batas harian, status pembayaran, closing, dan perhitungan uang. RLS aktif di semua tabel. Akun nonaktif dan pengguna anonim tidak mendapat data.
- Rumus tagihan dan akrual diuji dengan berkas vektor bersama `tests/fixtures/billing-golden.json` di TypeScript **dan** SQL.
- Koreksi dan verifikasi memeriksa versi terakhir yang dibaca (`updated_at`). Jika sesi sudah berubah, admin diminta memuat ulang.

## Definisi laporan

Bulan mengikuti tanggal sesi, dari tanggal 1 sampai sebelum tanggal 1 bulan berikutnya. Hanya sesi **terverifikasi** yang masuk laporan. Sesi menunggu dihitung terpisah.

- **Sesi memakai kuota**: Hadir, Ganti, Hangus. Izin dan Hutang (selama belum terselesaikan) tidak memakai kuota. Untuk Evaluasi, lihat A7.
- **Pendapatan Diakui**: nilai sesi Hadir, Ganti, Hangus + registrasi pada bulan paket dibuat + overtime tertagih + sisa paket yang di-Hangus-kan saat berhenti.
- **Jam kerja**: durasi aktual Hadir, Ganti, Evaluasi + durasi jadwal untuk Hangus.
- **Sisa** = kuota paket − sesi yang memakai kuota sampai akhir bulan terpilih.

Contoh angka lengkap ada di [uji penerimaan Fase 3](PHASE3_ACCEPTANCE.md). Contoh Fase 2 (105 → 130 menit) tetap berlaku untuk alur input, koreksi, dan verifikasi.

## Keputusan terbuka

Pertanyaan untuk klinik dan asumsi sementara dicatat di [PHASE3_DECISIONS.md](PHASE3_DECISIONS.md).

## Dasar referensi

- Repo lama menggunakan Firebase dan tampilan lembar kerja bulanan. Form merekam terapis, kode, dan jam pada salah satu dari dua slot klien per hari. Rekap lama menampilkan jam dan klien unik per terapis. Di MVP baru, status verifikasi menentukan sesi yang masuk rekap. [Form lama](https://github.com/AttendanceBCDC/Attendance-BCDC/blob/0997da28dc3e6fb01fd775595c6331109cbb4c74/src/components/sheets/AttendanceSheet.tsx) · [Perhitungan lama](https://github.com/AttendanceBCDC/Attendance-BCDC/blob/0997da28dc3e6fb01fd775595c6331109cbb4c74/src/utils/analytics.ts)
- Tiga gambar di repo memperlihatkan lembar Januari dengan kode layanan per klien dan tanggal, contoh dashboard kehadiran karyawan dengan kartu ringkasan, serta layar BCDC untuk memeriksa selisih per sesi. Yang diambil untuk MVP ialah pilihan bulan, ringkasan yang mudah dibaca, dan detail yang bisa diperiksa. Workbook Excel asli belum disertakan sebagai berkas, sehingga rumusnya belum diperiksa. [Gambar referensi](https://github.com/AttendanceBCDC/Attendance-BCDC/tree/0997da28dc3e6fb01fd775595c6331109cbb4c74/public/assets/aistudio) · [Situs lama](https://attendance-bcdc.vercel.app)

Urutan implementasi berikutnya dimulai dari skema, RLS, dan uji akses dua terapis. Setelah kontrak data tersebut berjalan, sambungkan alur input, verifikasi, lalu rekap. [Panduan setup Supabase](SUPABASE_SETUP.md)
