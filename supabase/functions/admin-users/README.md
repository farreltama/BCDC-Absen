# Admin akun Fase 2

Login menggunakan `signIn(username, password)`. Username di-trim dan diubah ke lowercase, lalu setiap karakter ASCII diubah menjadi dua digit heksadesimal. Email internal berbentuk `<hex-username>@accounts.bcdc.invalid`. Contoh `abc` menjadi `616263@accounts.bcdc.invalid`. Encoding mempertahankan keunikan dan mendukung titik berulang pada username. Domain `.invalid` dicadangkan dan tidak menerima email. Username maksimal 32 karakter menghasilkan local part maksimal 64 karakter.

Akun dibuat dengan `email_confirm: true`. Admin pertama harus dibuat oleh pengelola dengan pemetaan email yang sama dan profil `admin` aktif. Akun Auth lama harus diselaraskan emailnya dengan username hasil migrasi sebelum login username digunakan. Migrasi SQL hanya melakukan backfill username profil, tanpa mengubah email Auth. Kata sandi minimal 8 karakter, maksimal 256. Reset dilakukan admin melalui aplikasi.

## Konfigurasi runtime

Supabase menyediakan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` pada Edge Function. Nilai service role hanya dibaca oleh entry point Deno. Isi `APP_ALLOWED_ORIGINS` dengan origin aplikasi yang dipisahkan koma, tanpa trailing slash atau wildcard. Sertakan origin preview hanya ketika dipakai untuk pengujian.

### Daftar secret dan variabel

| Nama | Sumber | Keterangan |
| --- | --- | --- |
| `APP_ALLOWED_ORIGINS` | Diisi manual lewat `supabase secrets set` | Wajib. Origin aplikasi dipisahkan koma, tanpa trailing slash atau wildcard. |
| `SUPABASE_URL` | Disediakan runtime Supabase | Jangan di-set manual. |
| `SUPABASE_ANON_KEY` | Disediakan runtime Supabase | Dipakai untuk memvalidasi JWT pemanggil. |
| `SUPABASE_SERVICE_ROLE_KEY` | Disediakan runtime Supabase | Hanya dibaca di sisi function. Jangan pernah masuk frontend, `.env` Vite, atau repo. |

Tidak ada secret yang perlu masuk ke Vercel atau ke variabel `VITE_*`. Frontend hanya membutuhkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.

Jalankan oleh chat Run, Deploy & QA dari checkout integrasi setelah migrasi database terpasang. Ganti placeholder project dan origin dengan konfigurasi lingkungan tujuan.

```powershell
$env:TEMP = 'D:/BCDC-cache/tmp'
$env:TMP = $env:TEMP
$env:npm_config_cache = 'D:/BCDC-cache/npm'
$env:DENO_DIR = 'D:/BCDC-cache/deno'
supabase secrets set APP_ALLOWED_ORIGINS=https://bcdc-absen.vercel.app --project-ref <project-ref>
supabase functions deploy admin-users --project-ref <project-ref>
```

`verify_jwt = false` pada config function mengizinkan handler melakukan validasi JWT sendiri dengan `auth.getUser(token)`, kemudian memeriksa profil admin aktif. Ini mendukung signing key asimetris Supabase. Permintaan tanpa JWT valid ditolak sebelum operasi privileged. Pembaruan status aktif memakai JWT pemanggil agar trigger perlindungan admin tetap mengenali `auth.uid()`.

Pembuatan Auth user diikuti insert profil. Jika insert profil gagal, handler menghapus Auth user yang baru dibuat. Jika rollback juga gagal, respons meminta pengelola menyelesaikan pemulihan sebelum mencoba lagi. Handler tidak mencatat token, password, atau service key ke log.

## Kontrak integrasi

- `listClientSchedules(clientId?)` memiliki alias `listClientSchedule(clientId?)` untuk pemanggil Front-end.
- `correctSession` menerima kode dan catatan. Nilai `null` atau parameter kosong mempertahankan catatan lama, sedangkan string kosong menghapus isi catatan sesuai RPC Database.
- `verifySession(id, expectedUpdatedAt)` mengikuti RPC dua parameter. Simpan koreksi terlebih dahulu dan gunakan `updated_at` hasil koreksi untuk verifikasi.
- `recordSession` dan `recordPayment` memerlukan UUID dari pemanggil. Retry membaca hasil yang sudah tersimpan, termasuk sesi yang dikoreksi dan pembayaran yang dibatalkan.
- Nilai jasa memakai sesi terverifikasi dan snapshot harga. Selisih adalah nilai jasa dikurangi uang masuk aktif pada bulan tagihan. Semua sesi dan transaksi pembentuk angka tersedia pada ringkasan.
- Helper konfigurasi murni tersedia di `src/lib/supabaseConfig.ts`, diekspor juga dari `src/lib/supabase.ts`. Skrip QA sebaiknya mengimpor modul murni agar tidak bergantung pada `import.meta.env` Vite.
- Data demo lokal memakai storage versi 2 dan akun `demo.admin`, `demo.wicara`, `demo.okupasi`, `demo.finance`, seluruhnya dengan password `demo12345`. Data ini fiktif dengan periode Desember 2026. Fixture lokal minimal berbeda dari seed demonstrasi lengkap Database. Demo hanya diaktifkan pada DEV dengan `VITE_ENABLE_DEMO=true` dan tanpa konfigurasi Supabase valid.

Tes unit memeriksa pemetaan email, validasi, otorisasi, CORS, rollback, RPC, pagination, retry, laporan dan mode demo. Uji hosted pembuatan akun, login, reset, serta CORS perlu dilakukan QA pada project Supabase tujuan setelah deployment.
