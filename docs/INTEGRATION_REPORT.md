# Hasil integrasi absensi — 2 Desember 2026

Branch hasil: `integrasi-absensi`, dibuat dari `main` (`123f66e`).

## Merge berurutan

1. `ui-absensi` (`8a48d7b`) digabung tanpa konflik; build TypeScript/Vite lulus.
2. Setelah build pertama selesai, `verifikasi-absensi` (`376b6b7`) digabung tanpa
   konflik; build dan empat tes awal lulus.
3. Perbaikan integrasi ditambahkan di branch hasil; branch sumber tidak diubah.

## Penyesuaian kontrak

- Produksi wajib menggunakan Supabase; fallback demo otomatis dihapus. Demo
  hanya boleh diaktifkan eksplisit dalam pengembangan.
- UI sudah memakai adapter Supabase untuk input, riwayat, master, antrean dan
  rekap. Koreksi/verifikasi memakai RPC dengan versi `updated_at` server.
- Retry membaca UUID tersimpan tanpa menimpa koreksi. Pengiriman baru tetap
  mempunyai UUID berbeda meskipun seluruh isi sesinya sama.
- Daftar master, penugasan dan sesi membaca seluruh halaman API agar Max Rows
  tidak memotong data atau rekap secara diam-diam.
- Callback Auth menunda API sampai kunci internal Auth dilepas untuk mencegah
  login tertahan. Error pembacaan profil diteruskan ke UI.
- `updated_by` dipertahankan sebagai tambahan audit atas kolom minimum kontrak.
  Backfill memakai pengirim awal, bukan bukti pengoreksi historis.

## Pemeriksaan

- `npm test`: 12 tes lulus (4 rekap, 2 pagination, 4 adapter, 2 database).
- Build produksi akhir lulus. Vite memberi warning bundle JavaScript 530 kB
  (gzip 146 kB), melewati rekomendasi 500 kB; ini tidak menggagalkan build.
- Adapter menggunakan Supabase JS dengan respons HTTP uji: login/profil aktif,
  kolom INSERT, retry hasil terkoreksi, dan RPC dengan presisi timestamp penuh.
- PGlite menjalankan kedua migrasi dan `supabase/tests/permissions.sql` memakai
  role authenticated/anon. Skema Auth dan klaim identitas disimulasikan; ekstensi
  pgcrypto dilewati karena gen_random_uuid tersedia bawaan Postgres.
- Database: A dua sesi 30, B satu sesi 45, retry UUID ditolak; antrean tiga sesi.
  Setelah verifikasi dan tambahan pending 20: 105 menit, pending 1, satu klien
  unik per terapis. Koreksi 25 tetap menghasilkan 105; setelah verifikasi menjadi
  4 sesi/130 menit/pending 0. Semua angka per terapis cocok dengan detail.
- Konflik versi ditolak, sesi terverifikasi hanya-baca, isolasi A/B dan audit
  lulus. Riwayat bertahan setelah master nonaktif/penugasan dilepas; input baru
  ditolak. Skrip izin juga menguji anon, profil nonaktif, pemalsuan terapis,
  eskalasi role, dan larangan verifikasi oleh terapis.
- Pagination diuji pada 1.205 baris dengan batas server 100; kegagalan halaman
  selanjutnya ditampilkan sebagai error, bukan rekap parsial.

## Blocker dan batas pemeriksaan

1. URL dan publishable key Supabase belum tersedia di workspace. Migrasi pada
   proyek hosted belum dijalankan atau diverifikasi dari sesi ini.
2. Akun uji admin/A/B belum tersedia. Login UI, API dengan JWT asli, serta browser
   end-to-end belum diuji. Tes lokal bukan pengganti pemeriksaan hosted tersebut.
3. Docker CLI ada tetapi daemon tidak berjalan, sehingga stack Supabase lokal
   belum bisa dijalankan. Tes Postgres embedded berhasil tanpa Docker.
4. Pagination belum memakai snapshot transaksi lintas halaman; jika ada perubahan
   bersamaan saat pembacaan, segarkan sebelum mencocokkan angka.

Setup tersisa: proyek Supabase, kedua migrasi berurutan, Email/Password tanpa
signup publik, profil admin/A/B, master dan penugasan, variabel frontend, serta
URL Auth sesuai lingkungan. Ikuti [checklist setup](SUPABASE_SETUP.md).

Tidak ada deploy, push, atau perubahan database hosted dilakukan.
