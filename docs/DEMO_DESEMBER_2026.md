# Demo pemegang saham · Desember 2026

Pertanyaan untuk dibuktikan dalam sepuluh menit adalah bagaimana admin menelusuri nilai jasa satu klien sampai ke catatan terapis dan membandingkannya dengan uang yang diterima.

## Data awal untuk Database

Gunakan tiga klien fiktif bernama **Demo Awan Kertas (A)**, **Demo Bulan Kertas (B)** dan **Demo Bintang Kertas (C)**. Siapkan satu admin dan satu finance demo serta tiga akun klinis di bawah. Semua harga berikut adalah **contoh, bukan harga resmi**. Gunakan ID tetap per baris saat menyiapkan ulang demo.

| Username klinis | Nama fiktif | Jabatan dan bidang | Jenis layanan dan harga | Penugasan dan jadwal awal |
|---|---|---|---|---|
| demo.wicara | Demo Pita Jingga | Terapis wicara, bahasa dan komunikasi | TW · Terapi Wicara · Rp120.000 | A, Selasa 09.00, 1–31 Des |
| demo.evaluasi | Demo Pita Hijau | Psikolog, evaluasi perkembangan | E · Evaluasi · Rp200.000 | B, Sabtu 10.00, 5–26 Des |
| demo.sensori | Demo Pita Ungu | Terapis okupasi, integrasi sensori | SI · Sensori Integrasi · Rp150.000 | C, Kamis 14.00, mulai 3 Des, tanpa tanggal akhir |

Setiap tanggal di bawah adalah satu baris tersendiri, kecuali dua sesi A pada 1 Desember yang memakai dua ID. Harga pada sesi sama dengan harga contoh layanan. Semua tanggal pada tabel berada di Desember 2026.

| Klien | Tanggal layanan | Hasil dan menit | Keadaan awal |
|---|---|---|---|
| A | 1 (dua sesi) | Hadir 30 dan Hadir 30 | Keduanya terverifikasi. Sesi ketiga dibuat saat demo. |
| A | 8 / 15 / 22 / 29 | Izin 0 / Ganti 45 / Hutang 30 / Hangus 0 | Semua terverifikasi. Admin mencatat Izin, Hutang dan Hangus. |
| B | 5 / 12 / 19 | Hadir 60 pada setiap tanggal | Semua terverifikasi. Sesi 12 Des pernah dikoreksi dari 50 ke 60 menit. Simpan riwayat dan dua notifikasi milik demo.evaluasi. |
| B | 26 | Ganti 60 | Menunggu |
| C | 3 / 10 / 17 / 24 | Hadir 45 pada setiap tanggal | Semua terverifikasi |
| C | 31 | Hadir 45 | Menunggu |

Siapkan tiga transfer untuk tagihan Desember, masing-masing A Rp400.000 diterima 10 Desember, B Rp600.000 pada 19 Desember dan C Rp500.000 pada 24 Desember. Kondisi awal berisi 15 catatan (13 terverifikasi dan 2 menunggu), nilai jasa Rp1.800.000 dan uang masuk Rp1.500.000. Mulai dengan badge demo.wicara kosong, misalnya dengan menandai notifikasi awalnya sudah dibaca.

## Urutan presentasi

| Waktu | Peran dan langkah | Yang terlihat |
|---|---|---|
| 0–2 menit | Admin membuka Absensi Bulanan, memilih Desember dan menunjuk Selasa 1 Des pada klien A. Buka Database untuk menunjukkan jadwal, penugasan, harga TW dan akun terapis. | Dua hasil tercatat di bawah jadwal awal. Sabtu milik B terlihat di kelompok tersendiri. |
| 2–4 menit | Masuk sebagai demo.wicara. Kirim sesi ketiga A untuk 1 Des, TW, Hadir, 45 menit. Kembali sebagai admin dan buka sel A. | Grid menampilkan +1 dengan 3 sesi di detail. Sesi baru Menunggu, total jasa A masih Rp600.000. |
| 4–6 menit | Admin mengoreksi 45 menjadi 50 menit dan memverifikasi. Terapis melihat notifikasi setelah halaman dimuat ulang, lalu menandai keduanya dibaca. | Dua kejadian berbeda tercatat. Badge terapis 2 → 0. Antrean admin kembali berisi dua sesi akhir bulan. |
| 6–8 menit | Finance membuka Pendapatan Jasa, menelusuri Rp720.000 milik A hingga ke sesi. Bandingkan dengan rekap terlaksana. | A memiliki 5 sesi terlaksana, 185 menit. Hangus menambah Rp120.000 meski durasinya nol. B dan C masing-masing Rp600.000. Total klinik **Rp1.920.000**. |
| 8–10 menit | Di SPP, finance mencatat tambahan tunai Rp100.000 untuk A pada 30 Des, lalu void dengan alasan “transaksi contoh tercatat ganda”. Buka detail transaksi. | Uang masuk A Rp400.000 → Rp500.000 → Rp400.000. Selisih jasa dikurangi kas Rp320.000 → Rp220.000 → Rp320.000. Uang masuk klinik kembali Rp1.500.000 dan selisih Rp420.000. |

Saat berpindah ke Januari 2027, jadwal C tetap berulang. Tanpa sesi atau pembayaran baru, rekap Januari kosong dan Desember tetap dapat dibuka.
