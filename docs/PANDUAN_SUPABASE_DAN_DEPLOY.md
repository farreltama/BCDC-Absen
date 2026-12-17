# Panduan setup Supabase dan deploy uji (Cloudflare Pages)

Panduan ini untuk tahap uji sebelum go-live: Supabase Free (region Singapore) dan Cloudflare Pages Free. Jangan memasukkan data klien atau pasien asli selama tahap ini. Gunakan akun dan data contoh saja.

Aturan utama:
- Jangan pernah membagikan `service_role` key, secret key (`sb_secret_…`), atau password database di chat, di repo, atau di variabel `VITE_*`.
- Kunci hanya dimasukkan lewat dashboard atau form privat. Yang boleh dibagikan ke Run/QA hanya URL proyek dan publishable key.

---

## Bagian A. Setup Supabase

### A1. Buat proyek

1. Login ke supabase.com dengan email klinik.
2. Klik New project. Pilih organisasi, beri nama (misalnya `bcdc-absen-uji`), dan pilih **region Singapore**.
3. Pilih paket **Free**.
4. Isi database password, lalu simpan di password manager. Jangan dikirim ke chat.
5. Tunggu proyek selesai dibuat.

### A2. Ambil URL dan publishable key

1. Buka Project Settings, lalu API Keys (atau halaman API).
2. Salin **Project URL**, bentuknya `https://<project-ref>.supabase.co`.
3. Salin **publishable key**, bentuknya `sb_publishable_…`.
4. Jangan menyalin `service_role` atau secret key untuk frontend. Kunci itu hanya dipakai di sisi server (Edge Function), dan Supabase sudah menyediakannya otomatis di sana.

### A3. Pasang skema database (migrasi 0001–0005)

Cara paling aman adalah lewat Supabase CLI dari folder repo:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

`db push` menjalankan file di `supabase/migrations/` secara berurutan, dan setiap migrasi berjalan dalam satu transaksi.

Alternatif lewat SQL Editor: jalankan satu file per satu sesuai urutan. Bungkus isi setiap file dengan `BEGIN;` di awal dan `COMMIT;` di akhir. Jika ada error, jalankan `ROLLBACK;` sebelum mencoba lagi.

Sebelum atau sesudah migrasi, bisa dijalankan `supabase/tests/phase3_preflight.sql` sebagai pemilik tabel. Skrip ini hanya membaca, tidak mengubah data.

### A4. Matikan pendaftaran publik

Di Authentication, pengaturan provider Email, matikan pendaftaran akun baru oleh publik. Akun hanya dibuat oleh admin lewat aplikasi atau Edge Function. QA akan memverifikasi hasilnya.

### A5. Deploy Edge Function `admin-users`

Edge Function ini dipakai untuk membuat akun, reset kata sandi, dan mengubah status akun. Jalankan dari folder repo:

```bash
npx supabase secrets set APP_ALLOWED_ORIGINS=https://<nama-pages>.pages.dev --project-ref <project-ref>
npx supabase functions deploy admin-users --project-ref <project-ref>
```

- `APP_ALLOWED_ORIGINS` berisi domain aplikasi, dipisahkan koma. Tidak boleh ada garis miring di akhir dan tidak boleh memakai wildcard.
- Nilai `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` disediakan otomatis oleh Supabase. Jangan di-set manual.
- Kalau nanti domain Pages berubah, `APP_ALLOWED_ORIGINS` harus diperbarui.

### A6. Atur Site URL dan Redirect URL

Di Authentication, URL Configuration:
- Site URL: `https://<nama-pages>.pages.dev`
- Redirect URLs: domain yang sama

### A7. Buat admin pertama (langkah ini dilakukan manual satu kali)

Aplikasi tidak bisa membuat admin pertama, karena pembuatan akun butuh admin yang sudah login. Jadi admin pertama dibuat langsung di database:

1. Di Authentication, Users, pilih **Add user**. Isi:
   - Email: `<hex-username>@accounts.bcdc.invalid`. Hex dihitung dari username per karakter ASCII. Contoh: `abc` menjadi `616263@accounts.bcdc.invalid`.
   - Password: minimal 8 karakter, simpan di password manager.
   - Centang auto-confirm (email dikonfirmasi).
2. Salin **User UID** akun tersebut.
3. Buka SQL Editor, lalu jalankan (ganti nilainya):

```sql
insert into public.profiles (id, display_name, role, is_active, username)
values ('<user-uid>', 'Admin Uji', 'admin', true, 'admin.uji');
```

- `username` harus huruf kecil, angka, titik, garis bawah, atau strip, panjang 3–32 karakter.
- Cek hasilnya: `select id, username, role, is_active from public.profiles;`

Setelah itu, login ke aplikasi memakai username `admin.uji`.

### A8. Akun uji dan data contoh (opsional, untuk uji alur lengkap)

Data contoh Fase 3 memakai lima username tetap: `seed.admin`, `seed.finance`, `seed.terapis-a`, `seed.terapis-b`, dan `seed.resign`. Cara pembuatannya:

1. Buat lima akun Auth dengan email hasil konversi dari masing-masing username, centang auto-confirm. Bisa lewat dashboard, atau lewat aplikasi memakai admin yang sudah login.
2. Jalankan `supabase/seed/phase3_fixture.sql` sebagai pemilik tabel di SQL Editor. Skrip ini hanya untuk proyek uji yang masih kosong. Menjalankannya ulang pada data yang sudah lengkap tidak mengubah apa-apa.

Untuk mengulang dari awal, pakai proyek uji baru.

---

## Bagian B. Deploy di Cloudflare Pages

Detail lengkap ada di `docs/DEPLOY_CLOUDFLARE.md` pada cabang `fase3/frontend`. Ringkasannya:

1. Login ke dash.cloudflare.com, lalu buka Workers & Pages, Create, Pages, Connect to Git.
2. Pilih repo `farreltama/BCDC-Absen`. Pilih cabang yang disepakati untuk uji. Jangan memakai `main`.
3. Isi build:
   - Framework preset: None atau Vite
   - Build command: `node scripts/check-env.mjs && npm run build`
   - Build output directory: `dist`
4. Tambahkan environment variables (Production dan Preview):
   - `VITE_SUPABASE_URL` = URL proyek Supabase
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key
   - `NODE_VERSION` = `24`
   - Jangan mengisi `VITE_ENABLE_DEMO=true`.
5. Save and deploy. Catat domain yang diberikan, misalnya `https://<nama>.pages.dev`.
6. Kembali ke Supabase dan lakukan A5 (`APP_ALLOWED_ORIGINS`) dan A6 (Site URL) dengan domain tersebut.

Setiap kali mengubah environment variable, deploy ulang agar nilainya masuk ke build.

---

## Bagian C. Checklist uji setelah deploy

- [ ] Halaman beranda terbuka di HP dan laptop.
- [ ] Membuka alamat selain beranda (misalnya refresh di halaman dalam) tidak 404.
- [ ] Login admin berhasil.
- [ ] Membuat akun terapis dari aplikasi berhasil. Kalau gagal, cek `APP_ALLOWED_ORIGINS` (A5).
- [ ] Login terapis: tidak melihat menu atau nominal keuangan.
- [ ] Akun nonaktif tidak bisa login.
- [ ] Alur utama berjalan: jadwal, catat sesi, verifikasi, paket, pembayaran, tutup bulan (sesuai skenario uji).

---

## Batasan paket Free

- Tidak ada backup otomatis. Ekspor data manual bila perlu disimpan.
- Proyek di-pause setelah 7 hari tidak aktif. Aktifkan lagi dari dashboard.
- Tidak ada jaminan ketersediaan (SLA).
- Hanya data contoh. Jangan memasukkan data klien atau pasien asli.

Sebelum klinik memakai data sungguhan, pindahkan Supabase ke paket **Pro** (ada backup harian), lakukan uji restore backup, dan tetapkan siapa yang memegang akun Supabase dan Cloudflare.
