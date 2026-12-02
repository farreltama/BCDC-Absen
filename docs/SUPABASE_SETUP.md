# Setup Supabase MVP BCDC

## Proyek dan migrasi

1. Buat proyek Supabase untuk pengembangan. Aktifkan Email/Password di Authentication dan nonaktifkan pendaftaran publik. Buat akun staf di Authentication > Users; setiap orang memakai akun sendiri.
2. Jalankan `supabase/migrations/0001_initial_schema.sql`, lalu `supabase/migrations/0002_access_hardening.sql` secara berurutan di SQL Editor proyek, atau jalankan migrasi dengan Supabase CLI yang terhubung ke proyek. Migrasi kedua membatasi grants kolom dan operasi, menutup UPDATE sesi langsung, serta memperbaiki kebijakan baca riwayat.

   Migrasi kedua menambah `sessions.updated_by` untuk menyimpan identitas pengubah terakhir, sesuai permintaan audit. Kolom ini adalah tambahan atas daftar minimum di `MVP_CONTRACT.md`. Untuk baris lama sebelum migrasi, identitas koreksi historis tidak bisa direkonstruksi; backfill menggunakan `submitted_by`.
3. Melalui SQL Editor tepercaya, buat profil dengan `id` persis sama dengan UID dari Authentication. Contoh (ganti UID dengan UID akun yang baru dibuat):

   ```sql
   insert into public.profiles (id, display_name, role)
   values ('<uid-admin>'::uuid, 'Admin BCDC', 'admin');
   ```

   Gunakan role `terapis` untuk akun terapis. Pembuatan profil dan perubahan role hanya dilakukan melalui lingkungan administrasi tepercaya. Akun tanpa profil aktif tidak memperoleh akses operasional. Admin aplikasi dapat mengubah nama dan status aktif, tetapi tidak bisa mengubah role melalui API browser.
4. Admin masuk lalu mengisi klien, jenis layanan, dan penugasan klien ke terapis. Jangan menghapus master yang sudah digunakan; gunakan status nonaktif agar riwayat tetap utuh.

## Variabel lingkungan

Salin `.env.example` ke `.env.local` pada root proyek dan isi:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Kedua nilai ini digunakan di browser. Jangan letakkan secret key, `service_role`, atau kata sandi database pada variabel `VITE_`, repository, atau kode frontend. Jika diperlukan untuk otomasi administrasi, simpan hanya di server tepercaya. Pada Vercel, set dua variabel publik tersebut sebagai environment variables lalu deploy ulang. Atur Site URL dan Redirect URLs di Authentication sesuai alamat aplikasi.

## Data uji dan pemeriksaan izin

Buat tiga akun Auth fiktif `admin-test@example.com`, `terapis-a-test@example.com`, dan `terapis-b-test@example.com` dengan kata sandi yang hanya disimpan di pengelola kata sandi. Jalankan [skrip pemeriksaan](../supabase/tests/permissions.sql) di SQL Editor setelah kedua migrasi. Skrip membuat profil, satu klien dan satu layanan fiktif, dua penugasan, serta tiga sesi pada tanggal yang sama. Transaksi di-rollback pada akhir skrip.

Skrip memeriksa sesi ganda sah, UUID duplikat, pemisahan baca A/B, larangan mengirim atas nama B, larangan menaikkan role, larangan UPDATE sesi langsung, larangan RPC verifikasi terapis, koreksi dan verifikasi admin, konflik versi, dan akses anonim. Setelah itu ulangi dengan tiga login nyata melalui API Supabase/browser untuk memastikan JWT dan pengaturan proyek sesuai. Uji profil nonaktif dengan menonaktifkan salah satu profil uji lalu mencoba akses dari JWT akun itu; aktifkan kembali setelah selesai.

Rekap dan detail membaca `sessions` dengan JWT pengguna dan RLS. Bulan dihitung dari `service_date`, awal bulan inklusif hingga awal bulan berikutnya eksklusif. Sesi sah dengan klien dan tanggal sama tidak memiliki batasan unik; hanya UUID `sessions.id` yang mencegah pengiriman ulang ganda.
