# Uji penerimaan Fase 3

Acuan aturan: [PHASE3_SPEC.md](PHASE3_SPEC.md). Rumus inti juga ada di `tests/fixtures/billing-golden.json`. Skenario di bawah memperluasnya menjadi alur yang bisa diklik dan dicek lewat API.

**Persiapan umum.** Semua nama fiktif. Tarif memakai nilai awal Pengaturan: terapi (SI, TW, OT, BT, RM, FS) **Rp225.000/sesi**, Evaluasi (E) **Rp275.000/sesi**, Konseling (KONS) **Rp300.000/jam, +Rp5.000/menit, toleransi 0**, registrasi **Rp200.000**. Akun: `admin.uji`, `finance.uji`, `terapis.a`, `terapis.b`. Semua tanggal berada di 2027 kecuali disebut lain. Durasi standar terapi 60 menit. Skenario memakai data terpisah agar angkanya bisa dibandingkan tepat.

Setiap angka laporan harus bisa diklik sampai ke sesi atau pembayaran penyusunnya. Skenario dianggap lulus bila semua hasil pada kolom kanan terpenuhi di UI **dan** lewat API dengan akun peran tersebut.

## S1. Klien baru Adi: lunas, bayar sebagian, paket kedua

| Langkah | Hasil yang diperiksa |
|---|---|
| Admin membuat klien baru **Adi Contoh** (telepon 0800-0000-0001, daftar 4 Jan) dengan paket TW 8 sesi, bulan mulai Januari. | Tagihan dasar 8 × 225.000 = **1.800.000**. Registrasi otomatis **200.000**, tidak bisa diketik admin. Total **2.000.000**, hanya-baca. Status pembayaran **Belum Bayar**. |
| Finance mencatat transfer 2.000.000 tanggal 5 Jan. Terapis A mengirim Hadir 6, 13, 20 Jan, lalu admin memverifikasi. | Status **Lunas**. Januari: Kas Masuk **2.000.000**, Pendapatan Diakui **875.000** (3 × 225.000 + 200.000), Piutang **0**, Diterima di Muka **1.125.000**, Sisa **5/8**. |
| Lima sesi Hadir Februari (3, 10, 17, 24, 26 Feb) diverifikasi. | Februari: Kas **0**, Pendapatan **1.125.000**, Piutang **0**, Diterima di Muka **0**, Sisa **0/8**. |
| **Varian bayar sebagian** (data terpisah): transfer Januari hanya 500.000. | Status **Cicilan**. Januari: Pendapatan **875.000**, Piutang **375.000**, Diterima di Muka **0**. Sisa tagihan paket **1.500.000**. Piutang dan sisa tagihan tampil sebagai dua angka berbeda. |
| Varian berlanjut: transfer 1.500.000 tanggal 10 Feb, 5 sesi Februari. | Februari: Kas **1.500.000**, Pendapatan **1.125.000**, Piutang **0**, Diterima di Muka **0**. Status **Lunas**. |
| Admin membuat **paket kedua** untuk Adi: SI 4 sesi, mulai Maret. | Registrasi **0**, total **900.000**. Pencarian "Adi" menampilkan satu klien dengan dua paket. |
| Klien baru **Bima Contoh** dibuat dengan dua paket di hari yang sama, TW 4 dan SI 4. | Registrasi hanya di paket pertama: TW **1.100.000**, SI **900.000**. |
| Klien lama yang berhenti sejak 2026 mendaftar lagi dengan paket TW 4. | Registrasi **0**, total **900.000**. |
| Admin membuat klien kedua bernama **Adi Contoh** dengan telepon 0800-0000-0099. | Diterima. Pencarian menampilkan dua Adi dengan telepon dan tanggal daftar berbeda. Nama dan telepon yang sama persis memunculkan peringatan input ganda. |

## S2. Hutang tanpa hitung ganda

Paket TW 4 sesi (900.000), klien lama, Januari.

| Langkah | Hasil yang diperiksa |
|---|---|
| Hadir 6 Jan. Admin mencatat **Hutang** 13 Jan. | Hutang: pendapatan **0**, kuota tidak bertambah. Sisa **3/4**. Ringkasan: Hadir 1, Hutang 1. |
| Terapis mengirim **Ganti** 15 Jan. Admin menautkannya ke Hutang 13 Jan, lalu memverifikasi. | Pendapatan Januari **450.000** (Hadir + Ganti), bukan 675.000. Sisa **2/4**. Hutang berstatus terselesaikan dan menunjuk ke Ganti 15 Jan. |
| Admin mencoba menautkan Ganti kedua ke Hutang yang sama. | Ditolak (A3). |
| **Varian Hangus** (paket lain): Hadir 6 Jan, Hutang 13 Jan, lalu admin mengubah Hutang itu menjadi **Hangus**. | Pendapatan Januari **450.000**, diakui **sekali**. Sisa **2/4**. Jam kerja Hangus = durasi jadwal awal, **60 menit**. Ganti tidak bisa lagi ditautkan ke sesi itu. |
| **Varian lintas bulan**: Hutang 27 Jan, Ganti tertaut 3 Feb. | Pendapatan Januari tidak termasuk sesi ini. Februari bertambah **225.000**. |

## S3. Izin dengan pengganti di bulan berikutnya

| Langkah | Hasil yang diperiksa |
|---|---|
| Paket TW 4 sesi. Hadir 5 dan 12 Jan. Admin mencatat **Izin** 26 Jan, lalu memindahkan jadwal awal 26 Jan ke 2 Feb. | Januari: pendapatan **450.000**, Sisa **2/4**. Izin tidak memakai kuota. Jadwal 2 Feb menyimpan tanggal asal 26 Jan dan nama admin pemindah. |
| Terapis mengirim Ganti 2 Feb. Admin menautkan ke Izin 26 Jan, lalu memverifikasi. | Februari: pendapatan **225.000**, Sisa **1/4**. Ringkasan Januari tetap Izin 1. Ringkasan Februari menampilkan Ganti 1. |
| Ganti tanpa tautan diverifikasi. | Ditolak dengan pesan "Ganti harus ditautkan ke sesi Izin atau Hutang". |

## S4. Paket habis dan paket tambahan

| Langkah | Hasil yang diperiksa |
|---|---|
| Paket TW 4 sesi sudah terpakai 4 (Sisa **0/4**). Terapis A mengirim Hadir. | Ditolak dengan pesan umum "Paket tidak punya sisa kuota, hubungi admin". Tidak ada baris tersimpan. |
| Admin membuat paket tambahan TW 2 sesi (registrasi 0, total **450.000**, Belum Bayar). Terapis mengirim ulang. | Diterima sebagai Menunggu. Setelah verifikasi, Piutang bulan itu bertambah **225.000**. |
| Paket tambahan Sisa 1. Terapis mengirim dua sesi berbeda sebelum admin memverifikasi. | Kiriman pertama diterima. Kiriman kedua ditolak karena sesi menunggu ikut dihitung (A2). |

## S5. Klien berhenti di tengah paket

| Langkah | Hasil yang diperiksa |
|---|---|
| Paket TW 8 sesi (klien lama, 1.800.000), lunas 4 Jan. Hadir 6, 13, 20 Jan. Admin menghentikan paket dengan tanggal berhenti **22 Jan**. | Status paket **dihentikan**. Sisa 5 sesi otomatis Hangus. Sisa **0/8**. Pendapatan Januari **1.800.000** (3 sesi + 5 sisa × 225.000). |
| Periksa jam kerja dan kas. | Jam kerja terapis hanya 3 sesi aktual (A5). Tidak ada pengembalian uang, Kas tidak berubah. Diterima di Muka akhir Januari **0**. |
| Varian: paket baru dibayar 900.000. | Piutang akhir Januari **900.000**. |

## S6. Batas harian

Klien **Citra Contoh** punya paket TW dan SI. Tanggal 12 Jan.

| Kiriman | Hasil |
|---|---|
| TW 60 (terapis A) | Diterima |
| TW 60 (terapis B) | Diterima. Total 120 menit. |
| TW 30 (terapis A) | **Ditolak** (180 > 120). Pesan tidak menyebut terapis B atau sesinya. |
| SI 30 (terapis B) di hari yang sama | **Ditolak** (beda jenis layanan) |
| SI 30 pada 13 Jan | Diterima |
| Hari lain: TW 45 + 45 + 30 | Ketiganya diterima (tepat 120). Kalender menampilkan "+1". |

Sesi menunggu ikut dihitung. Sesi yang dihapus terapis tidak dihitung (P4).

## S7. Pembayaran terbagi

Klien Bima: paket TW (1.100.000) dan SI (900.000), keduanya Belum Bayar.

| Langkah | Hasil |
|---|---|
| Transfer **2.000.000** dibagi TW 1.100.000 + SI 900.000. | Diterima. Kedua paket **Lunas**. Kas Masuk bulan itu **2.000.000**. |
| Transfer 2.000.000 dibagi 1.000.000 + 900.000. | **Ditolak** (pembagian 1.900.000 ≠ 2.000.000). Tidak ada baris tersimpan. |
| Pembagian ke paket klien lain. | Ditolak. |
| Void transfer pertama dengan alasan "salah input". | Kedua pembagian ikut batal. Kedua paket kembali **Belum Bayar**. Baris void tetap terlihat dengan alasannya. Void tanpa alasan ditolak. |

## S8. Konseling per jam dan overtime

| Kasus | Hasil |
|---|---|
| Biaya per durasi D | 60 → **300.000**, 75 → **375.000**, 90 → **450.000**, 100 → **500.000**, 120 → **600.000** |
| Paket KONS 4 sesi, durasi per sesi 60 | Tagihan **1.200.000**, hanya-baca |
| Paket KONS 4 sesi, durasi per sesi 90 | Tagihan **1.800.000** |
| Aktual 45 dari paket 60 | Tertagih 60, nilai **300.000**. Jam kerja **45**. |
| Aktual 75, terapis mengisi kelebihan 15 menit, admin mencentang "Tagihkan tambahan" | Nilai sesi **375.000**. Overtime **75.000** menambah tagihan efektif paket menjadi **1.275.000**. Bila paket sudah dibayar 1.200.000, status turun dari Lunas ke **Cicilan**. Jam kerja **75**. |
| Sama, tetapi centang dilepas | Nilai **300.000**, status tetap **Lunas**, jam kerja tetap **75**. |
| Terapi TW dengan aktual 75 | Tidak ada isian kelebihan. Nilai tetap **225.000**. |

## S9. Closing dan adjustment

| Langkah | Hasil |
|---|---|
| Sebelum closing: admin mengoreksi sesi terverifikasi 20 Jan dari 60 ke 45 menit. | Diterima. Riwayat koreksi tercatat dan terapis menerima notifikasi tanpa nominal. |
| Admin mencoba memindahkan sesi 30 Jan ke 2 Feb. | Ditolak (A4). Harus lewat adjustment. |
| Admin melakukan closing Januari pada 5 Feb. | Laporan Januari terkunci. |
| Koreksi sesi Januari, tambah atau ubah jadwal Januari, catat pembayaran bertanggal Januari, atau void pembayaran Januari. | Semua **ditolak** dengan pesan "Bulan Januari sudah ditutup". |
| Ternyata Hadir 27 Jan seharusnya Izin. Admin mencatat adjustment **−225.000** dengan alasan, bulan efektif Februari, rujukan Januari. | Pendapatan Januari tetap seperti saat ditutup. Pendapatan Februari menampilkan baris adjustment **−225.000** yang bisa dibuka sampai alasan dan rujukannya. Adjustment tanpa alasan ditolak. |
| Finance atau terapis mencoba closing atau adjustment. | Ditolak. |

## S10. Terapis tidak melihat nominal

Masuk sebagai `terapis.a`, buka DevTools tab Network, lalu jalankan Input Sesi, Sesi Saya, edit, hapus, dan Notifikasi.

| Pemeriksaan | Hasil |
|---|---|
| Layar | Tidak ada "Rp" atau angka uang. Yang tampil: klien, paket, satuan tagih, durasi standar, sisa kuota, "Kelebihan 15 menit" tanpa rupiah. |
| Respons jaringan | Tidak ada field tarif, harga sesi, tagihan, registrasi, overtime rupiah, atau pembayaran di respons mana pun. |
| Notifikasi koreksi | Berisi perubahan sebelum → sesudah (tanggal, durasi, layanan) tanpa nominal. |
| API langsung dengan JWT terapis: baca tabel atau view tarif, paket (kolom uang), pembayaran, buku besar, RPC keuangan | Ditolak atau 0 baris. |
| Data milik terapis B | Sesi, notifikasi, dan klien yang tidak diizinkan tidak terbaca. |

## S11. Finance hanya-baca di absensi

| Aksi `finance.uji` | Hasil |
|---|---|
| Buka Absensi | Kalender dan Ringkasan sama dengan admin, termasuk tanda sesi menunggu (A9). Tidak ada panel Perlu verifikasi dan tidak ada tombol aksi. |
| API: verifikasi, koreksi, catat sesi, ubah jadwal, hubungkan data lama | Ditolak |
| Catat dan void pembayaran | Diterima |
| Dashboard, Keuangan, buku besar | Bisa dibaca |
| Pengaturan, ubah tarif, buat akun, closing, adjustment | Menu tidak tampil. API ditolak. |

## S12. Ringkasan absensi per terapis per klien

Januari. Semua sesi terverifikasi berdurasi 60 menit kecuali disebut lain. Jadwal awal Hangus 60 menit.

- **Dara Contoh**, TW 8 sesi, terapis A: Hadir 6, 13, 20 Jan (yang 20 Jan dikoreksi admin dari 60 ke 45), Izin 22 Jan, Ganti 27 Jan tertaut Izin. Ada juga satu Hadir 29 Jan yang masih menunggu.
- **Bima Contoh**, SI 8 sesi, terapis B: Hadir 5, 12, 19, 26 Jan, Hutang 14 Jan, Hangus 21 Jan.
- **Citra Contoh**, TW 12 sesi: terapis A Hadir 7 dan 14 Jan. Terapis B Hadir 8, 15, 22 Jan dan Hangus 29 Jan.

| Terapis | Klien | Hadir | Izin | Ganti | Hutang | Hangus | Sisa |
|---|---|---:|---:|---:|---:|---:|---:|
| A | Dara | 3 | 1 | 1 | 0 | 0 | 4/8 |
| A | Citra | 2 | 0 | 0 | 0 | 0 | 6/12 |
| **Total A** | | **5** | **1** | **1** | **0** | **0** | |
| B | Bima | 4 | 0 | 0 | 1 | 1 | 3/8 |
| B | Citra | 3 | 0 | 0 | 0 | 1 | 6/12 |
| **Total B** | | **7** | **0** | **0** | **1** | **2** | |
| **Total** | | **12** | **1** | **1** | **1** | **2** | **13** |

- Sesi menunggu 29 Jan **tidak** dihitung.
- Sisa milik paket, bukan milik terapis. Citra tampil 6/12 di kedua baris, tetapi dijumlah **sekali** di Total (4 + 3 + 6 = 13).
- Pendapatan Januari: Dara 4 × 225.000 = **900.000**, Bima 5 × 225.000 = **1.125.000**, Citra 6 × 225.000 = **1.350.000**. Total **3.375.000**.
- Jam kerja: A = 60 + 60 + 45 + 60 + 60 + 60 = **345 menit**. B = Bima 5 × 60 + Citra 4 × 60 = **540 menit**.
- Setiap angka di tabel dapat diklik dan membuka daftar sesi yang sama jumlahnya.

## S13. Selisih Terapis (data disimpan sejak Gelombang 1)

Memakai data S12. Tampilan laporannya Gelombang 2, tetapi data mentahnya harus tersedia dan bisa dikueri sekarang.

| Terapis | Jam laporan terapis (nilai awal kiriman) | Jam catatan admin | Selisih (admin − laporan, A11) | Sumber selisih |
|---|---:|---:|---:|---|
| A | 360 | 345 | **−15** | Koreksi 20 Jan, 60 → 45 |
| B | 420 | 540 | **+120** | Hangus 21 dan 29 Jan, berlabel "tanpa laporan terapis" |

- Nilai awal kiriman 20 Jan (60 menit) tetap tersimpan setelah koreksi.
- Bila Q7 dijawab bahwa Hangus admin tidak dibandingkan, selisih B menjadi **0**.

## S14. Edit, hapus, dan jadwal awal

| Langkah | Hasil |
|---|---|
| Terapis mengedit durasi sesi menunggu dari 60 ke 50, lalu menghapus sesi menunggu lain. | Diterima. Sesi yang dihapus hilang dari daftar dan kuota, tetapi tetap ada di riwayat (A13). |
| Terapis mencoba mengedit atau menghapus sesi terverifikasi, atau sesi terapis lain. | Ditolak. |
| Paket TW 8 sesi: admin mengisi massal 8 jadwal tiap Selasa (Jan–Feb), lalu menambah jadwal ke-9. | Jadwal ke-9 **ditolak** (melebihi kuota). |
| Jadwal awal tidak memakai kuota dan bukan pendapatan. | Sisa tetap **8/8** dan pendapatan **0** sebelum ada realisasi. |
| Sesi Minggu dari data lama. | Tidak hilang. Muncul di panel "Di luar kalender". |

## S15. Data Fase 2 tanpa paket

| Langkah | Hasil |
|---|---|
| Setelah migrasi, buka Absensi. | Sesi Fase 2 tanpa paket muncul di panel **Perlu dihubungkan ke paket (n)**, tidak masuk Ringkasan dan pendapatan. |
| Admin menghubungkan satu sesi ke paket yang cocok. | Angka n turun 1. Sesi masuk Ringkasan dan kuota paket tersebut. |
