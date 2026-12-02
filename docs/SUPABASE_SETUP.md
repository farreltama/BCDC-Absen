# Menyiapkan Supabase untuk BCDC

Tahap fondasi menghasilkan kontrak proyek. Skema database, migrasi, dan halaman login akan dibuat pada tahap implementasi.

## Yang bisa disiapkan sekarang

1. Masuk ke [dashboard Supabase](https://supabase.com/dashboard) dan pilih **New project**. Buat proyek untuk aplikasi absensi baru, misalnya `bcdc-absensi-dev`. Pilih region yang sesuai untuk klinik dan simpan kata sandi database di pengelola kata sandi.
2. Di **Authentication**, aktifkan metode **Email** dengan kata sandi. Matikan **Allow new users to sign up** agar akun staf dibuat oleh pengelola. [Pengaturan pendaftaran](https://supabase.com/docs/guides/auth/general-configuration)
3. Buka **Connect** pada proyek untuk menyalin **Project URL**. Ambil **Publishable key** dari **Connect** atau **Settings → API Keys**. Saat frontend Vite disiapkan, buat berkas `.env.local` di folder yang berisi `package.json` dan isi dengan nilai proyek sendiri. [Panduan React](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs)

   ```dotenv
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
   ```

   Kedua nilai tersebut boleh dibaca browser. Semua variabel berawalan `VITE_` ikut masuk ke aplikasi pengguna. Simpan kata sandi database, secret key (`sb_secret_…`), dan `service_role` hanya di lingkungan administrasi tepercaya. Frontend hanya memerlukan dua variabel di atas. [Jenis kunci Supabase](https://supabase.com/docs/guides/getting-started/api-keys)

## Setelah migrasi dan aplikasi tersedia

1. Jalankan migrasi dari repo baru pada proyek Supabase yang baru dibuat. Migrasi harus memasang tabel, batasan, hak akses, dan kebijakan RLS sebelum memasukkan data operasional.
2. Di **Authentication → Users → Add user**, buat satu admin dan dua terapis uji dengan alamat email yang dikuasai tim. Melalui **SQL Editor** sebagai pengelola, buat profil aktif untuk setiap **User UID** sesuai skema migrasi. Tetapkan peran `admin` pada akun admin pertama dan `terapis` pada dua akun lainnya. Akun Auth yang belum memiliki profil aktif belum mempunyai akses ke data klinik.
3. Untuk pengembangan lokal, isi **Authentication → URL Configuration → Site URL** dengan alamat aplikasi lokal (usulan Vite `http://localhost:5173`). Saat rilis, gunakan alamat HTTPS Vercel aplikasi baru sebagai **Site URL** produksi. Untuk alur yang memakai tautan email, daftarkan alamat tujuan yang benar-benar dipakai di **Redirect URLs**. [Pengaturan URL](https://supabase.com/docs/guides/auth/redirect-urls)
4. Saat deploy di Vercel, buka **Settings → Environment Variables** pada proyek aplikasi baru. Tambahkan kedua variabel di atas untuk lingkungan yang dituju, lalu lakukan deploy ulang agar build membaca nilainya. Setelah perubahan lokal, mulai ulang server pengembangan. [Variabel lingkungan Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables)
5. Masuk bergantian sebagai admin dan kedua terapis. Gunakan klien fiktif untuk menguji sesi ganda yang sah, pengiriman ulang, pembatasan akses melalui API, dan kecocokan angka rekap dengan detail. [Skenario uji dalam kontrak MVP](MVP_CONTRACT.md#definisi-rekap-dan-uji-penerimaan)
