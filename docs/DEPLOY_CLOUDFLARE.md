# Deploy uji di Cloudflare Pages

Panduan ini untuk tahap uji sebelum go-live: Cloudflare Pages Free dan Supabase Free (region Singapore). Deploy, push, dan perubahan proyek Supabase hosted hanya dilakukan atas perintah user.

## Pengaturan build

| Isian di Cloudflare Pages | Nilai |
|---|---|
| Framework preset | None (atau Vite) |
| Build command | `node scripts/check-env.mjs && npm run build` |
| Build output directory | `dist` |
| Node version | 24 (dipakai saat build lokal; `package.json` belum menetapkan `engines`). Set variabel `NODE_VERSION=24`. |

Cukup `npm run build` juga berhasil. Awalan `node scripts/check-env.mjs` membuat build gagal lebih awal jika variabel Supabase kosong atau berisi key yang salah. Pesan galatnya menyebut Vercel, tetapi pemeriksaannya sama untuk Cloudflare.

File `public/_redirects` ikut tersalin ke `dist/_redirects`. Isinya fallback SPA, jadi alamat selain beranda tetap membuka aplikasi dan tidak 404.

Build tidak membutuhkan Vercel. `vercel.json` hanya dipakai Vercel dan diabaikan Cloudflare, jadi file itu dibiarkan.

## Environment variables

Isi di Settings, Environment variables, untuk Production dan Preview:

| Nama | Isi |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) |
| `NODE_VERSION` | `24` |

- Nilai `VITE_*` tertanam di JavaScript yang dibaca browser. **Dilarang** mengisi `service_role`, secret key (`sb_secret_…`), atau kata sandi database.
- Jangan set `VITE_ENABLE_DEMO=true` untuk deploy uji ini.
- Setelah mengubah variabel, jalankan ulang deploy agar nilainya masuk ke build.

## Supabase

1. **CORS Edge Function.** Tambahkan domain Pages, misalnya `https://<nama>.pages.dev`, ke secret `APP_ALLOWED_ORIGINS` pada Edge Function `admin-users`. Pisahkan dengan koma, tanpa garis miring di akhir dan tanpa wildcard:

   ```bash
   supabase secrets set APP_ALLOWED_ORIGINS=https://<nama>.pages.dev --project-ref <project-ref>
   ```

   Tanpa langkah ini, membuat akun dan mengatur ulang kata sandi dari aplikasi akan gagal.
2. **Auth.** Di Authentication, URL Configuration, isi Site URL dengan domain Pages dan tambahkan domain yang sama ke Redirect URLs.
3. Jika nanti memakai domain sendiri, tambahkan domain itu juga ke kedua tempat di atas.

## Batasan paket Free

- Supabase Free tidak punya backup otomatis. Ekspor data secara manual bila perlu disimpan.
- Proyek Supabase Free di-pause setelah 7 hari tidak aktif dan harus diaktifkan lagi dari dashboard.
- Pakai data contoh saja. Jangan memasukkan data klien atau pasien asli selama tahap uji ini.
- Jangan menulis nama, email, nomor telepon, atau data pribadi nyata di dokumen ini maupun di pengaturan deploy.
