# Catatan Gelombang 2 (Fase 3)

Branch `fase3/gelombang2`, dibuat dari `fase3/finance-rekonsiliasi` (81adf79). Rumus akuntansi **tidak diubah**. Semua angka uang tetap dihitung di database. Terapis tidak pernah menerima nominal. User menyerahkan pilihan kepada pengembang selama tidur, jadi setiap pilihan di bawah memakai rekomendasi dan dicatat di sini.

## Keputusan

| # | Butir | Keputusan | Alasan | Alternatif yang tidak dipilih |
|---|---|---|---|---|
| 1 | Export Excel: library | Penulis XLSX sendiri (`src/utils/xlsx.ts`, ±250 baris, tanpa dependensi). ZIP "stored" + XML inline-string. | Tidak ada paket baru, jadi tidak ada advisory keamanan. SheetJS `xlsx` di npm (0.18.5) punya advisory aktif yang tidak diperbaiki di npm. `exceljs` menarik banyak dependensi transitif. Berkas dibuka dengan benar di Microsoft Excel (diperiksa lewat COM: angka, format Rp, teks `=SUM` tetap teks). | `xlsx` (advisory), `exceljs` (berat, transitif). |
| 2 | Export Excel: lazy-load | Modul pemetaan dan penulis dimuat dengan `import()` saat tombol ditekan (chunk 11 kB). | Bundle utama tidak membesar berarti (+0,6 kB untuk tombol). | Impor statis. |
| 3 | Export Excel: lima lembar | Ringkasan, Absensi, Sesi, Keuangan Paket, Jam & Selisih Terapis. | Spesifikasi hanya menyebut "5 lembar". Workbook lama punya lima tab data (Ringkasan & Tren, Absensi Bulanan, Terapis & Selisih, SPP & Kehadiran, Pendapatan Dimuka & Accrual). Lima lembar ini memetakan isi yang sama ke data Fase 3. **Format belum divalidasi klinik** (spesifikasi §6). | Meniru nama tab lama persis. |
| 4 | Export Excel: angka | Semua nominal disalin dari RPC (`report_finance_month`, dll.). Baris Total memakai ringkasan server, bukan penjumlahan di klien. | Aturan "uang dihitung di DB". Total ringkasan sudah memuat adjustment tanpa paket, jadi bisa berbeda dari jumlah baris paket. | Menjumlahkan di klien. |
| 5 | Export Excel: izin | Tombol hanya untuk admin (P3), di Keuangan > Laporan. Finance tidak melihat tombol. | PHASE3_DECISIONS P3 dan matriks izin §10. | Membuka untuk finance. |
| 6 | Dua metode layanan baru | `getMonthlyTherapistHours` dan `getMonthlyTherapistDiscrepancy` membungkus RPC yang sudah ada (0004), tanpa migrasi. | Kontrak sudah ada di `database.ts`. | Query langsung ke tabel (dilarang). |
| 7 | Grafik Dashboard: gambar | SVG buatan sendiri (`Charts.tsx`), tanpa library grafik. Setiap grafik punya tabel angka ("Lihat angka") dan legenda berisi kode, jam, dan persen, jadi warna bukan satu-satunya penanda. | Tidak menambah dependensi, ringan, bisa dibaca pembaca layar. | Recharts/Chart.js. |
| 8 | Grafik Dashboard: sumber data | Migrasi baru `0010_dashboard_reports.sql`: `report_service_hours(p_month)` dan `report_attendance_trend(p_month, p_months default 6)`. Hanya jumlah dan menit, tanpa nominal, hanya admin/finance. | Jam kerja memakai fungsi `phase3_work_minutes` yang sama dengan laporan terapis, jadi aturan Hangus/Izin tidak digandakan di klien. Total menit per layanan = total menit per terapis (diuji). | Menghitung jam di klien dari daftar sesi. |
| 9 | Tingkat kehadiran | Rumus A10 di `src/utils/charts.ts`: (Hadir+Ganti) ÷ (Hadir+Ganti+Izin+Hutang+Hangus). Bulan tanpa sesi = kosong (garis putus), bukan 0%. | A10 dan jujur terhadap data kosong. | Menampilkan 0%. |
| 10 | Jangka tren | 6 bulan berakhir di bulan terpilih. | Cukup untuk melihat arah tanpa memadatkan grafik di HP. | 12 bulan. |
| 11 | Jam kerja dan Selisih Terapis: tempat | Dua bagian di Dashboard (`TherapistReports`), di bawah grafik. Admin dan finance (finance hanya membaca, matriks §10). | Sesuai tab "Ringkasan & Tren" dan "Terapis & Selisih" di website lama. | Halaman terpisah di Pengaturan. |
| 12 | Jam kerja dan Selisih Terapis: data | Memakai `report_therapist_hours` dan `report_therapist_discrepancy` apa adanya (0004), tanpa migrasi. Kolom Minggu hanya tampil bila ada menit, supaya sesi hari Minggu tidak hilang. | RPC sudah cocok dan sudah diuji. | RPC baru. |
| 13 | Selisih Terapis: tanda | Selisih = catatan admin − laporan terapis (A11), ditampilkan dengan tanda +/−. Rumus tertulis di layar. Hangus dari admin berlabel "Tanpa laporan terapis" dan ikut dibandingkan (Q7 belum dijawab: asumsi ikut). | A11, R11. | Mengecualikan Hangus admin sampai Q7 dijawab. |
| 14 | Simulasi Portal Terapis: tempat | Tab ke-5 di Pengaturan ("Simulasi Portal Terapis"), khusus admin (R16, matriks §10). | R16 menaruhnya di Pengaturan. | Menu tersendiri. |
| 15 | Simulasi: cara kerja | Admin memilih terapis. Tampilan hanya-baca dengan tiga bagian (Input Sesi, Sesi Saya, Notifikasi). Tanpa token terapis, tanpa penyimpanan, tanpa tombol aksi (A12). Data berasal dari tampilan yang dapat dibaca admin, lalu **dipotong ke kolom aman terapis** (`THERAPIST_*_COLUMNS`) dan dilewatkan `stripMoney`. | Satu pagar kerahasiaan yang sama dengan portal asli. Diuji: baris sumber yang berisi tarif, tagihan, dan jumlah tidak menghasilkan satu pun nama kolom uang. | Menyamar sebagai terapis (menyalahi A12). |
| 16 | Simulasi: notifikasi | Migrasi baru `0011_portal_simulation.sql`: policy `notifications_admin_read` (admin boleh SELECT). Menandai dibaca tetap hanya untuk penerima (admin ditolak `FORBIDDEN`). Terapis tetap hanya melihat miliknya, finance tidak melihat apa pun (diuji). | Tanpa ini admin tidak bisa menampilkan notifikasi terapis. Payload notifikasi bebas nominal (sudah diuji di Gelombang 1). | Menyembunyikan notifikasi dari simulasi. |
| 17 | Pengingat Evaluasi: aturan (Q2 belum dijawab) | Migrasi `0012_evaluation_due.sql`, `report_evaluation_due()`. **Akhir paket**: paket terapi/konseling (aktif atau selesai) kuotanya habis, sesi terakhir ≤ 90 hari lalu, dan belum ada Evaluasi pada/ sesudah sesi terakhir. **Berkala**: hanya bila `clinic_settings.evaluation_interval_sessions` diisi. Satu baris per klien aktif bila Hadir/Ganti terverifikasi (layanan berkuota) sejak Evaluasi terakhir ≥ interval. | Q2 (durasi standar dan frekuensi Evaluasi) belum dijawab, jadi aturan konservatif: tanpa interval tidak ada pengingat berkala. Batas 90 hari mencegah banjir pengingat dari data lama. | Mengingatkan semua paket lama tanpa batas. |
| 18 | Pengingat Evaluasi: tindakan | Hanya menampilkan dan menunjukkan langkah (D1: paket Evaluasi tersendiri; "Buat paket Evaluasi" bila sisa 0). Tidak membuat paket atau sesi otomatis. Tampil di Dashboard untuk admin dan finance. | Evaluasi punya harga; pembuatannya harus keputusan admin. | Membuat paket Evaluasi otomatis. |
| 19 | Sisa desain v2: dikerjakan | (a) **Periode bersama**: bulan/tahun disimpan satu tempat (`usePeriod` memakai store bersama), jadi berpindah halaman tidak mengembalikan bulan. Pemilih tetap di tiap halaman, bukan di bar atas. (b) **KPI vs bulan lalu**: kartu Kas Masuk dan Pendapatan Diakui menampilkan nilai bulan lalu apa adanya dari laporan bulan lalu (tanpa selisih yang dihitung di klien). Bila gagal dimuat, baris itu hilang. (c) **Verifikasi massal**: tab "Perlu verifikasi" punya tombol "Verifikasi n sesi" untuk sesi biasa (tanpa kelebihan menit, Ganti sudah tertaut, ada paket, bulan belum ditutup), dengan langkah konfirmasi, memanggil RPC verifikasi biasa satu per satu dan melaporkan yang gagal. Sesi lain tetap diperiksa manual. | Murah, tidak mengubah aturan, dan semua validasi tetap di server. Pemilih di bar atas butuh restrukturisasi header HP. | Selisih persen KPI (menghitung di klien); verifikasi massal tanpa konfirmasi. |
| 20 | Sisa desain v2: ditunda | Panel detail klien (tabel + panel samping), bar komposisi pembayaran (alokasi per paket), toggle di Pengaturan beserta kunci "Dipakai N paket", font Figtree/Bahnschrift lokal, pemilih periode di bar atas, side sheet verifikasi dengan tab Semua/Biasa/Perlu dicek. | Butuh state seleksi atau data baru, restrukturisasi header, atau berkas font berlisensi yang harus diunduh dari pihak ketiga. Bukan inti MVP. Tampilan kartu yang ada sudah memuat informasi yang sama. | — |
| 21 | Google Sheets | **Koneksi akun tidak dibuat** (butuh akun Google klinik oleh user). Disediakan tombol "CSV untuk Google Sheets": ZIP berisi lima CSV (UTF-8 BOM, sel teks berawalan `= + - @` diberi tanda `'` agar tidak jadi rumus) yang diimpor lewat File > Impor. | Spesifikasi §6 meminta cakupan OAuth sesempit mungkin, dan itu butuh proyek OAuth dan persetujuan. CSV memberi manfaat yang sama tanpa rahasia atau akun. | Sinkron otomatis dengan akun layanan (rahasia di klien dilarang). |

## Tambahan 25 Desember 2026

| No | Topik | Keputusan | Alasan | Alternatif |
|---|---|---|---|---|
| 22 | Hapus klien, layanan, akun terapis, akun admin/finance | Migrasi `0014_delete_unused_master_data.sql`: `admin_delete_client`, `admin_delete_service_type`, `admin_delete_account` (admin saja). Data tanpa riwayat dihapus permanen beserta daftar terapis, tarif, atau login-nya. Data dengan riwayat ditolak (`HAS_HISTORY`) dan dialog menawarkan Nonaktifkan. "Riwayat" ditentukan foreign key, bukan daftar manual. Akun sendiri tidak bisa dihapus. | Sesi, pembayaran, dan bulan yang sudah ditutup tidak boleh kehilangan induknya. Satu transaksi SQL: tidak ada hapus setengah jalan dan Edge Function tidak perlu dideploy ulang. | Menghapus berantai sampai transaksi; menghapus lewat Edge Function. |
| 23 | Peringatan hapus dan nonaktif | Dialog merah, nama harus diketik lengkap. Nonaktifkan layanan kini memakai konfirmasi. Menonaktifkan klien menampilkan peringatan. | Permintaan user. | Konfirmasi Ya/Tidak. |
| 24 | Data nonaktif | Pengaturan punya filter Status (awal: Aktif). Klien nonaktif tidak tampil di Status "Aktif" dan berlabel Nonaktif di status lain. | Data simulasi yang hanya bisa dinonaktifkan tidak lagi memenuhi daftar. | Selalu tampil. |
| 25 | Teks Dashboard | Dihapus dari Dashboard: keterangan metode akrual, kotak Rekonsiliasi, keterangan Tren kehadiran, dan rumus Selisih Terapis (mengubah keputusan 13). Halaman Keuangan tetap menampilkan Rekonsiliasi dan peringatan "Tidak seimbang". | Permintaan user. Rekonsiliasi masih dibutuhkan sebelum closing. | Menghapus juga dari Keuangan. |

## Rancangan sinkron Google Sheets (belum dibuat)

Titik integrasi: `src/utils/exportWorkbook.ts` (`buildMonthlySheets`) sudah menghasilkan lima lembar sebagai baris sel murni, jadi lapisan sinkron cukup memetakan `SheetData[]` ke `spreadsheets.values.update`.

1. **Akun dan cakupan.** Klinik membuat satu proyek Google Cloud dan klien OAuth (aplikasi web). Cakupan hanya `https://www.googleapis.com/auth/drive.file` (berkas yang dibuat atau dipilih aplikasi), bukan akses Drive penuh.
2. **Tempat token.** Alur kode otorisasi dijalankan oleh **Edge Function Supabase** (`supabase/functions/sheets-sync`), bukan browser. Client secret dan refresh token disimpan sebagai rahasia fungsi atau di tabel khusus admin yang tidak dapat dibaca JWT mana pun. Frontend tidak pernah memegang rahasia.
3. **Alur.** Admin menekan "Hubungkan Google" sekali, lalu memilih atau membuat satu spreadsheet. Tombol "Sinkron bulan ini" memanggil fungsi tersebut dengan `{year, month}`. Fungsi memverifikasi JWT admin aktif, memanggil RPC laporan yang sama dengan export, lalu menulis satu tab per lembar (nama tab = nama lembar, ditimpa penuh agar idempoten).
4. **Izin.** Hanya admin (P3). Finance dan terapis ditolak di fungsi, bukan hanya di UI.
5. **Yang perlu dari user.** Akun Google klinik, persetujuan layar OAuth, dan keputusan apakah satu berkas per bulan atau satu berkas dengan tab per bulan.

## Asumsi

- Excel hanya diuji di Microsoft Excel (COM) dan parser ZIP/XML Python. LibreOffice dan Google Sheets belum dicoba.
- Lembar "Sesi" memuat Nilai sesi (rupiah) karena hanya admin yang mengekspor.

## Ditunda

- Sinkron Google Sheets otomatis (butuh akun Google klinik). Pengganti: CSV. Rancangan di atas.
- Format Excel belum divalidasi klinik (spesifikasi §6). Nama lembar dan urutan kolom mudah diubah di `exportWorkbook.ts`.
- Panel detail klien, bar komposisi pembayaran, toggle Pengaturan, font lokal, pemilih periode di bar atas, side sheet verifikasi (lihat keputusan 20).
- Q2 (durasi standar dan frekuensi Evaluasi) dan Q7 (Hangus admin di Selisih Terapis) menunggu klinik. Aturan sementara ada di keputusan 13 dan 17.
- Mode demo tidak mendukung Gelombang 2 (A1): metode baru menolak dengan pesan "tidak tersedia di mode demo".
- Pemeriksaan visual grafik dan tabel dengan data nyata belum dilakukan di browser (demo menolak Fase 3). QA diminta membuka Dashboard pada Supabase Preview.
- `scripts/confidentiality-check.mjs` belum diperluas ke RPC baru. Tes database memastikan terapis mendapat `FORBIDDEN` pada semua RPC laporan baru.
