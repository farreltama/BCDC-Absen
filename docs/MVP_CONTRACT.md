# Kontrak MVP absensi BCDC

**Tujuan.** Terapis mencatat layanan yang sudah diberikan. Admin memeriksa catatan tersebut dan menggunakan sesi terverifikasi sebagai dasar rekap bulanan. Satu baris mewakili satu sesi antara satu klien dan satu terapis.

## Cakupan yang berlaku pada Fase 2

Admin membuat akun dari aplikasi dan mereset sandi. Semua peran masuk dengan username dan kata sandi. Database mencakup jadwal awal klien, penugasan, serta harga Rupiah per jenis layanan. Terapis menerima notifikasi koreksi dan verifikasi. Finance membaca rekap terverifikasi dan Pendapatan Jasa. Admin serta finance mencatat dan membatalkan uang masuk di menu SPP.

Aturan paket SPP, status Lunas/Cicilan, cuti lintas bulan, klaim terpisah, pelunasan Hutang, dan libur nasional tetap di luar cakupan. Daftar layanan resmi dan pembatasan input memerlukan keputusan klinik. Rincian izin, audit, dan tabel tambahan mengikuti [spesifikasi Fase 2](PHASE2_SPEC.md). Contoh angka dan penolakan akses tersedia di [uji penerimaan](PHASE2_ACCEPTANCE.md).

## Alur dan halaman

| Halaman | Pengguna | Pekerjaan yang harus selesai |
| --- | --- | --- |
| Masuk | Admin, terapis dan finance | Masuk dengan akun pribadi. Aplikasi membuka halaman sesuai peran pada profil aktif. |
| Input sesi | Terapis | Pilih klien, jenis layanan, Hadir atau Ganti, tanggal layanan, dan durasi aktual dalam menit. Identitas terapis berasal dari akun yang masuk. Setelah tersimpan, tampilkan status **Menunggu verifikasi**. |
| Sesi saya | Terapis | Lihat riwayat sesi sendiri, termasuk hasil koreksi admin dan status terakhir. |
| Data master | Admin | Kelola nama dan status aktif klien, terapis, jenis layanan, serta penugasan klien ke terapis. Data yang telah dipakai tetap tersedia di riwayat. |
| Verifikasi | Admin | Buka sesi yang menunggu, periksa terapis, klien, layanan, tanggal, dan menit. Admin dapat menyimpan koreksi sambil mempertahankan status menunggu, lalu memverifikasi data yang diperiksa. |
| Rekap bulanan dan detail | Admin dan finance | Pilih bulan, lihat total dan rincian per terapis. Klik angka untuk membuka sesi penyusunnya. Untuk admin, bagian **Menunggu verifikasi** membuka antrean dengan filter bulan yang sama. |

## Model data minimum

| Entitas | Isi dan relasi |
| --- | --- |
| `auth.users` | Akun Supabase Auth. Setiap orang memakai satu akun. |
| `profiles` | `id` sama dengan ID akun Auth, `display_name`, `role` (`admin`, `terapis`, `finance`), `is_active`. Profil berperan terapis juga menjadi data master terapis. |
| `clients` dan `service_types` | Masing-masing menyimpan `id`, nama, dan status aktif. Jenis layanan dipilih per sesi. |
| `therapist_clients` | Pasangan unik `therapist_id` dan `client_id` untuk hak memilih klien. Satu klien dapat ditugaskan kepada beberapa terapis. |
| `sessions` | `id` (UUID), `therapist_id`, `client_id`, `service_type_id`, `service_date` (tanggal), `duration_minutes` (menit bulat positif untuk sesi terlaksana, boleh nol untuk Izin/Hangus), `status` (`pending` atau `verified`). Simpan pula `submitted_by`, `created_at`, `updated_at`, `verified_by`, dan `verified_at`. |

Kolom inti sesi wajib terisi. Foreign key menjaga hubungan ke data master. Penonaktifan klien, layanan, atau terapis mempertahankan sesi lama. Untuk input terapis, status awal adalah `pending` dengan kedua kolom verifikasi kosong. Catatan hari H yang dibuat langsung oleh admin tersimpan sebagai terverifikasi. Saat verifikasi, database mengisi admin pemeriksa dan waktu server dalam satu transaksi. Jika admin mengoreksi terapis, `submitted_by` tetap mencatat pengirim awal dan hak baca sesi mengikuti `therapist_id` terkini.

**Pengiriman ganda.** Form membuat satu UUID untuk satu pengiriman dan memakainya kembali saat klik ganda atau mencoba lagi setelah koneksi terputus. Primary key di Postgres memastikan hanya satu baris tersimpan. Percobaan ulang membaca hasil yang sudah tersimpan sesuai hak akses tanpa menimpa koreksi admin. Tindakan **Input sesi baru** menghasilkan UUID baru, termasuk ketika klien, terapis, tanggal, jenis layanan, dan durasinya sama.

## Tanggung jawab aplikasi dan database

- **React dan TypeScript** menangani login, formulir, validasi untuk membantu pengguna, status pengiriman, filter, dan tautan dari rekap ke detail.
- **Supabase Auth** memeriksa identitas. **Postgres** menjadi sumber kebenaran untuk peran, relasi, durasi, status, dan rekap. Aktifkan Row Level Security (RLS) pada seluruh tabel aplikasi. Akses memerlukan profil aktif. Akun tanpa profil dan pengguna anonim tidak mendapat data operasional.
- **Terapis** dapat membaca profil sendiri, layanan untuk input, klien yang ditugaskan, serta sesi dengan `therapist_id = auth.uid()`. Nama klien dan layanan pada riwayat sendiri tetap terbaca setelah penugasan berakhir atau master dinonaktifkan. Saat membuat sesi, database mengecek penugasan, klien dan layanan aktif, identitas pengirim dan terapis, serta status awal.
- **Admin** dapat membaca seluruh sesi dan mengelola master. Koreksi dan verifikasi mensyaratkan peran admin dan status `pending`. Database memeriksa versi yang terakhir dibaca (`updated_at` dari server) saat menyimpan. Jika sesi sudah berubah, admin diminta memuat ulang sebelum melanjutkan.
- **Hak tulis** dibatasi juga pada kolom dan operasi. Terapis dapat membuat sesi, membaca hasilnya, dan menandai notifikasi pribadi sebagai dibaca. Identitas pengirim, stempel waktu, dan identitas pemeriksa ditetapkan oleh database. Penetapan peran dilakukan melalui administrasi tepercaya. Kueri rekap dan detail menggunakan hak pengguna pemanggil serta tunduk pada RLS.

## Definisi rekap dan uji penerimaan

Bulan mengikuti `service_date`, dari tanggal pertama bulan terpilih sampai sebelum tanggal pertama bulan berikutnya. Untuk rekap sesi terlaksana, hitung baris terverifikasi berkode Hadir, Ganti atau Hutang, jumlah menitnya, dan jumlah klien unik per terapis dari baris yang sama. Tampilkan menit atau konversi total menit ke jam dan menit. Hitung jumlah `pending` secara terpisah. Detail mewarisi bulan, status, dan terapis dari angka yang dibuka. Rincian klien unik mengelompokkan sesi menurut ID klien. Bulan kosong menampilkan nol.

1. Masuk sebagai admin dan dua terapis, A dan B. Tugaskan satu klien kepada keduanya. Pada tanggal yang sama, A mengirim dua sesi sah masing-masing 30 menit dan B satu sesi 45 menit. Kirim ulang salah satu permintaan dengan UUID yang sama. Antrean harus berisi **3 sesi**.
2. Verifikasi ketiganya, lalu tambahkan satu sesi A berdurasi 20 menit yang masih menunggu. Rekap harus menunjukkan **3 sesi, 105 menit, dan 1 klien unik untuk masing-masing terapis**. Bagian menunggu menunjukkan **1 sesi**. Buka tiap angka dan cocokkan dengan baris detail.
3. Koreksi 20 menjadi 25 menit. Total terverifikasi tetap 105 menit sampai verifikasi dilakukan. Setelah itu hasilnya **4 sesi, 130 menit, dan 0 menunggu**. Verifikasi pada bulan berikutnya tetap memperbarui rekap bulan layanan.
4. Uji melalui API Supabase dengan akun sebenarnya. A hanya mendapat sesi A. Membaca atau mengubah sesi B, mengirim atas nama B, memverifikasi sendiri, dan menaikkan peran sendiri harus gagal menghasilkan akses atau perubahan. Ulangi pembacaan tanpa login dan dengan profil nonaktif.

## Asumsi sementara dan keputusan lanjutan

| Hal yang perlu dikonfirmasi BCDC | Pegangan untuk MVP |
| --- | --- |
| Siapa yang boleh memilih klien dan siapa yang menyiapkan akun? | Admin mengatur penugasan banyak-ke-banyak. Admin membuat akun dengan username dan kata sandi awal melalui Database. |
| Siapa yang boleh memperbaiki kesalahan setelah dikirim atau setelah diverifikasi? | Setelah dikirim, koreksi dilakukan admin selama sesi menunggu. Sesi terverifikasi menjadi hanya-baca. Prosedur pembukaan kembali dan pembatalan menunggu keputusan BCDC. |
| Apa daftar layanan resmi, durasi lazim, dan batas tanggal input? | Admin mengisi jenis layanan yang dikonfirmasi BCDC. Terapis memasukkan menit aktual. Pembulatan, batas input mundur, dan pembatasan hari praktik memerlukan aturan dari BCDC. |
| Bagaimana memperlakukan SPP, tarif, pembayaran dan status lunas, cuti lintas bulan, klaim terpisah, serta jadwal awal klien? | Harga per sesi, jadwal awal dan pencatatan uang masuk berlaku sejak Fase 2. Paket, status pelunasan, cuti dan klaim tetap terbuka. Kebutuhan ekspor menunggu contoh dari admin. |

## Dasar referensi

- Repo lama menggunakan Firebase dan tampilan lembar kerja bulanan. Form merekam terapis, kode, dan jam pada salah satu dari dua slot klien per hari. Rekap lama menampilkan jam dan klien unik per terapis. Di MVP baru, status verifikasi menentukan sesi yang masuk rekap. [Form lama](https://github.com/AttendanceBCDC/Attendance-BCDC/blob/0997da28dc3e6fb01fd775595c6331109cbb4c74/src/components/sheets/AttendanceSheet.tsx) · [Perhitungan lama](https://github.com/AttendanceBCDC/Attendance-BCDC/blob/0997da28dc3e6fb01fd775595c6331109cbb4c74/src/utils/analytics.ts)
- Tiga gambar di repo memperlihatkan lembar Januari dengan kode layanan per klien dan tanggal, contoh dashboard kehadiran karyawan dengan kartu ringkasan, serta layar BCDC untuk memeriksa selisih per sesi. Yang diambil untuk MVP ialah pilihan bulan, ringkasan yang mudah dibaca, dan detail yang bisa diperiksa. Workbook Excel asli belum disertakan sebagai berkas, sehingga rumusnya belum diperiksa. [Gambar referensi](https://github.com/AttendanceBCDC/Attendance-BCDC/tree/0997da28dc3e6fb01fd775595c6331109cbb4c74/public/assets/aistudio) · [Situs lama](https://attendance-bcdc.vercel.app)

Urutan implementasi berikutnya dimulai dari skema, RLS, dan uji akses dua terapis. Setelah kontrak data tersebut berjalan, sambungkan alur input, verifikasi, lalu rekap. [Panduan setup Supabase](SUPABASE_SETUP.md)
