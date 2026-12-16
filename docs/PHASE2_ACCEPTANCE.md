# Uji penerimaan Fase 2

> **Digantikan sebagian oleh Fase 3.** Acuan yang berlaku adalah [PHASE3_SPEC.md](PHASE3_SPEC.md) (disetujui 14 Des 2026). Bila bertentangan, Fase 3 yang menang. Skenario pengganti ada di [PHASE3_ACCEPTANCE.md](PHASE3_ACCEPTANCE.md).
>
> Bagian yang **tidak berlaku lagi**:
>
> - **Hutang** tidak lagi dihitung sebagai sesi terlaksana atau pendapatan. Hutang adalah kewajiban klinik memberi sesi pengganti (R5).
> - **Jadwal awal mingguan berulang** (`client_schedules`, `valid_from`/`valid_to`) diganti jadwal **tanggal spesifik per paket** (R4).
> - **Tanpa batas harian** diganti batas **maks. 120 menit dan satu jenis layanan per klien per hari** (R6).
> - **Sesi terverifikasi hanya-baca** diganti: boleh dikoreksi sampai bulannya di-closing, lalu lewat adjustment (R13).
> - **Pembayaran per klien dan bulan tagihan** (Nilai Jasa − Uang Masuk) diganti pembayaran **per paket** dan akrual Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka (R9–R10).
> - **Nominal yang terbaca terapis** (harga layanan, `unit_price`) dilarang. Terapis tidak melihat nominal apa pun (R12).

Jalankan tiap skenario pada data fiktif yang dapat diulang. Skenario 1–3 berurutan. Skenario lainnya memakai data terpisah agar saldo dan jumlah notifikasi dapat dibandingkan tepat. Gunakan dua akun terapis aktif, satu admin dan satu finance. Untuk uji akses, periksa hasil sebagai pengguna yang bersangkutan melalui antarmuka dan API. Hasil di bawah adalah kriteria lulus.

| No. | Tindakan | Hasil yang diperiksa |
|---|---|---|
| 1 | Admin membuat profil Terapis Demo A di Database dengan username `demo.terapis-a`, jabatan, bidang dan sandi awal. Tugaskan Klien Uji A. Terapis masuk dengan username itu dan mengirim Hadir, TW, 1 Desember 2026, 30 menit. | Identitas pengirim sesuai akun. Grid admin dan antrean masing-masing menunjukkan satu catatan Menunggu dengan ID yang sama. Rekap terverifikasi masih 0. |
| 2 | Untuk terapis, klien, layanan dan tanggal yang sama, buat dua sesi baru masing-masing 30 dan 45 menit. Ulangi pengiriman sesi terakhir dengan ID yang sama. | Tersimpan tepat 3 ID. Dua slot hasil dan **+1** tampil. Klik sel untuk melihat ketiganya. Antrean berisi 3, jumlah durasi 105 menit. |
| 3 | Admin mengoreksi sesi terakhir dari 45 menjadi 50 menit. Terapis memuat ulang notifikasi. Admin lalu memverifikasi sesi itu. | Sesudah koreksi, status masih Menunggu. Satu notifikasi menyebut **45 → 50 menit** dan sesinya. Sesudah verifikasi, ada notifikasi kedua untuk ID yang sama. Rekap berisi 1 sesi dan 50 menit, antrean tersisa 2. Tandai notifikasi pertama dibaca, lalu kedua. Badge berubah 2 → 1 → 0 dan tetap 0 setelah login ulang. |
| 4 | TW berharga Rp120.000 saat sesi dibuat pada 30 November. Verifikasi sesi. Pada Desember admin mengganti harga TW menjadi Rp150.000 lalu terapis membuat sesi baru yang diverifikasi. | November tetap Rp120.000, Desember Rp150.000. Detail masing-masing menunjukkan harga tersimpan pada sesi. Sebagai variasi, ubah layanan sesi menunggu dari TW ke SI seharga Rp170.000. Setelah verifikasi, detail memakai Rp170.000. |
| 5 | Pada Desember catat satu hasil setiap kode untuk satu klien dengan harga Rp120.000 per sesi. Verifikasi semua. Gunakan 30 menit untuk tiga sesi terlaksana dan 0 untuk dua lainnya. Tambahkan satu Hadir 30 menit yang masih menunggu. | Hadir Rp120.000 + Ganti Rp120.000 + Hutang Rp120.000 + Hangus Rp120.000 + Izin Rp0 = **Rp480.000**. Rekap terlaksana **3 sesi, 90 menit, 1 klien**, dengan 1 catatan menunggu di sisi admin. Jumlah per layanan, klien dan terapis masing-masing cocok dengan total dan ID sesi penyusunnya. |
| 6 | Untuk klien skenario 5, finance mencatat Rp300.000 transfer pada 28 Desember dan Rp100.000 tunai pada 2 Januari, keduanya untuk tagihan Desember. Batalkan transaksi kedua dengan alasan “salah pilih klien”. | Dengan konvensi uji **Selisih = Nilai Jasa − Uang Masuk**, kas Desember Rp400.000 → Rp300.000, selisih Rp80.000 → Rp180.000. Baris Rp100.000 tetap ada bersama alasan, pelaku, dan waktu void. Ringkasan klien lain dan Januari tetap sama. |
| 7 | Finance membaca laporan dan mencatat uang masuk. Dengan identitas yang sama coba baca sesi menunggu, verifikasi ID yang diketahui, koreksi sesi, atau ubah harga master. | Pembayaran sah tersimpan. Pembacaan tidak mengembalikan sesi menunggu. Upaya tulis ditolak, status, harga dan audit sesi tetap sama ketika diperiksa admin. |
| 8 | Terapis A mencoba mengirim Izin, Hangus, lalu Hutang. Dengan ID yang diketahui, coba baca dan tandai notifikasi Terapis B serta baca transaksi klien A dan klien lain. | Ketiga pengiriman ditolak tanpa baris baru. Terapis tidak memperoleh notifikasi orang lain maupun data uang masuk. Waktu dibaca milik B tetap kosong. B masih bisa membuka notifikasinya sendiri. |
| 9 | Admin menetapkan jadwal TW tiap Selasa, berlaku 8 hingga 22 Desember 2026. Lihat grid Desember dan Januari sebagai admin. | Baris Jadwal Awal tampil pada 8, 15 dan 22 Desember, kosong pada 1 dan 29 Desember serta semua Selasa Januari. Jadwal saja menyumbang 0 sesi dan Rp0. Jadwal Sabtu 12 Desember muncul di kelompok Sabtu, tanpa kolom Minggu. |

Tanggal batas dianggap inklusif. Tanda selisih dan rekomendasi operasional lain dicatat dalam [daftar keputusan terbuka](PHASE2_DECISIONS.md).
