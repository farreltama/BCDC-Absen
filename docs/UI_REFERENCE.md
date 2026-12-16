# Referensi tampilan Fase 3

Dokumen ini untuk chat Front-end. Aturan dan izin mengikuti [PHASE3_SPEC.md](PHASE3_SPEC.md) (R15, R16, dan [matriks izin](PHASE3_SPEC.md#10-matriks-izin-per-peran)). Sketsa di bawah menunjukkan susunan, bukan ukuran piksel. Semua nama dan angka adalah contoh fiktif. Tata letak mengikuti website lama: header dengan pilihan bulan dan tahun, tab menu bernomor, serta tabel lebar yang bisa digeser.

**Prinsip umum**

- Warna selalu disertai huruf atau label. Sesi **Menunggu** dibedakan dari **Terverifikasi**, misalnya dengan garis putus-putus dan ikon jam.
- Setiap angka laporan bisa diklik untuk membuka daftar sesi atau pembayaran penyusunnya. Bulan dan filter ikut terbawa.
- Pilihan tahun dimulai 2026 dan tidak dibatasi.
- Untuk peran terapis, komponen yang menampilkan nominal **tidak dirender sama sekali**, bukan sekadar disembunyikan. Data uangnya juga tidak diminta dari server.
- Sesi berhari Minggu tidak dibuang. Tampilkan di panel "Di luar kalender".

## Admin: 5 menu

```
┌ BCDC Therapy & Psychology Attendance ─────────── [2027 ▾] [Januari ▾]  admin.uji ⎋ ┐
│ 1. Dashboard │ 2. Klien & Paket │ 3. Absensi (Perlu verifikasi 4) │ 4. Keuangan │ 5. Pengaturan │
```

### 1. Dashboard

```
┌ Kas Masuk ─────┐┌ Pendapatan Diakui ┐┌ Piutang ───────┐┌ Diterima di Muka ┐
│ Rp 6.200.000   ││ Rp 5.475.000      ││ Rp 1.150.000   ││ Rp 1.875.000      │
└────────────────┘└───────────────────┘└────────────────┘└───────────────────┘
[Gelombang 2] Tren tingkat kehadiran · Donat jam per layanan · Jam kerja terapis Weekday vs Sabtu
```

Klik KPI untuk membuka Keuangan dengan bulan yang sama.

### 2. Klien & Paket

```
[Cari klien / paket / telepon]  Status: (Aktif) (Belum lunas) (Selesai) (Semua)   [+ Tambah Paket]
┌ Klien                         ┬ Paket                ┬ Tagihan efektif ┬ Terbayar   ┬ Status bayar ┬ Status paket ┬ Sisa ┐
│ Adi Contoh · 0800-0000-0001   │ TW · 8 sesi · Jan 27 │ Rp 2.000.000    │ Rp 500.000 │ Cicilan      │ Aktif        │ 5/8  │
│   daftar 4 Jan 2027           │ [+ Catat pembayaran] [Jadwal] [Hentikan] [Riwayat bayar ▾]                        │
└───────────────────────────────┴──────────────────────┴─────────────────┴────────────┴──────────────┴──────────────┴──────┘
```

- **+ Tambah Paket**: pilih klien lama (pencarian menampilkan nama, telepon, tanggal daftar) atau "+ Klien baru". Pilih layanan, maka satuan tagih tampil. Untuk `per_jam` atau `per_menit`, isi durasi per sesi. Registrasi dan total dihitung sistem dan hanya-baca.
- **+ Catat pembayaran**: tanggal bayar, nominal transfer, metode, catatan, lalu baris pembagian per paket klien itu. Penghitung "Sisa untuk dibagi: Rp0" wajib nol sebelum Simpan.
- **Jadwal**: kalender bulan dengan isi massal ("setiap Selasa di bulan ini"), penghitung "Terjadwal 6/8", dan pindah jadwal yang mencatat tanggal asal.
- **Hentikan**: tanggal berhenti, konfirmasi bahwa sisa sesi akan Hangus dan tidak ada pengembalian uang.

### 3. Absensi

```
[‹ Januari 2027 ›] [Cari klien atau paket] [Semua terapis ▾]     (Perlu dihubungkan ke paket 12) (Perlu verifikasi 4)
┌ KLIEN & PAKET         ┬ BARIS        ┬──── Weekday (Januari 2027) ────┬─ Sabtu ─┬──────── Ringkasan ─────────┐
│                       │              │ Sl Rb Km Jm │ Sn Sl Rb Km Jm │ 2  9 16 │ Hadir Izin Ganti Hutang Hangus Sisa │
│ Adi Contoh  Sisa 5/8  │ Jadwal awal  │  ·  ●  ·  · │  ·  ·  ●  ·  · │ ·  ·  · │                            │
│ TW · 8 sesi · Jan 27  ├──────────────┼─────────────┼────────────────┼─────────┤   3    0    0     0     0   5/8 │
│ Terapis: A            │ Realisasi    │     H       │        H  ⧗    │         │                            │
└───────────────────────┴──────────────┴─────────────┴────────────────┴─────────┴────────────────────────────┘
```

- **Dua baris per paket**: *Jadwal awal* (pengingat, bukan kuota) dan *Realisasi*. Slot 1 dan 2 hanyalah tata letak dalam sel Realisasi. Bila lebih dari dua sesi, tampilkan "+n".
- **Kolom tanggal**: Senin–Jumat berurutan, lalu **blok Sabtu** terpisah di kanan. Minggu tidak punya kolom.
- **Paket yang tampil**: semua paket aktif di bulan itu, termasuk paket bulan lalu yang masih punya sisa.
- **Isi sel Realisasi**: huruf kode (H Hadir, G Ganti, I Izin, U Hutang, X Hangus) dengan warna kode. Sel Menunggu memakai garis putus-putus dan ⧗. Klik sel untuk membuka modal: daftar sesi hari itu, laporan asli terapis, riwayat koreksi, serta tombol Koreksi, Verifikasi, Tautkan ke Izin/Hutang, dan "Tagihkan tambahan" (konseling saja). Untuk tanggal kosong, tersedia "Catat hasil" dengan lima kode.
- **Panel Perlu verifikasi (n)**: daftar laci di kanan berisi sesi menunggu, dengan filter terapis dan bulan. Aksi sama dengan modal sel.
- **Panel Perlu dihubungkan ke paket (n)**: sesi lama tanpa paket, dengan pilihan paket yang cocok untuk klien dan layanan itu.
- **Kolom Ringkasan** di kanan kalender: Hadir, Izin, Ganti, Hutang, Hangus, Sisa untuk bulan terpilih, **per terapis per klien**. Di bawah tabel ada baris **Total per terapis** dan **Total keseluruhan**. Sisa milik paket ("5/8") dan dijumlah sekali per paket. Setiap angka bisa diklik. Contoh lengkap ada di [S12](PHASE3_ACCEPTANCE.md#s12-ringkasan-absensi-per-terapis-per-klien).

```
Ringkasan per terapis (Januari 2027)
Terapis  Klien   Hadir Izin Ganti Hutang Hangus  Sisa
A        Dara      3    1    1     0      0      4/8
A        Citra     2    0    0     0      0      6/12
Total A            5    1    1     0      0
B        Bima      4    0    0     1      1      3/8
B        Citra     3    0    0     0      1      6/12
Total B            7    0    0     1      2
Total             12    1    1     1      2      13
```

### 4. Keuangan

```
[4 KPI seperti Dashboard]                                [Closing Januari] [+ Adjustment] [Export XLSX · Gel. 2]
┌ Klien ▸           ┬ Kas Masuk ┬ Pendapatan Diakui ┬ Piutang ┬ Diterima di Muka ┐
│ ▾ Adi Contoh      │ 500.000   │ 875.000           │ 375.000 │ 0                │
│    └ TW · 8 sesi  │ 500.000   │ 875.000           │ 375.000 │ 0   [rincian kumulatif ▸] │
└───────────────────┴───────────┴───────────────────┴─────────┴──────────────────┘
```

- Buku besar per klien, bisa dibuka per paket. Rincian kumulatif memuat registrasi, sesi, overtime, pembayaran, void, dan adjustment.
- Bulan yang sudah ditutup menampilkan label **Ditutup · tanggal · oleh** dan semua tombol ubah nonaktif.
- **+ Adjustment**: nominal ±, alasan wajib, bulan rujukan, target (sesi, pembayaran, paket, lainnya).

### 5. Pengaturan

Sub-tab:

- **Layanan & Tarif**: tabel kode, nama, kategori, satuan, tarif, tambahan per menit, toleransi, durasi standar, memakai kuota, ditagih, aktif. Tombol hapus nonaktif bila layanan sudah dipakai paket.
- **Terapis & Akun**: nama, jabatan, bidang, username, status Aktif/Resign dan tanggal, Reset sandi.
- **Akun Admin/Finance**: username, peran, aktif, Reset sandi.
- **Pengaturan Klinik**: biaya registrasi, interval Evaluasi.
- **Simulasi Portal Terapis** (Gelombang 2): pilih terapis, lalu tampil portal versi hanya-baca.

## Terapis: 3 menu

```
┌ BCDC · Portal Terapis ──────────────────────── terapis.a  🔔2  ⎋ ┐
│ Input Sesi │ Sesi Saya │ Notifikasi (2) │
```

**Input Sesi**

```
Klien     [Adi Contoh · 0800-…0001 ▾]
Paket     [TW · 8 sesi · Sisa 5/8 · standar 60 menit · per sesi ▾]
Tanggal   [13/01/2027]     Kode (•) Hadir  ( ) Ganti
Durasi aktual [60] menit   (Konseling saja) Kelebihan [15] menit
                                   [Kirim]
```

Tidak ada tarif, harga, tagihan, atau rupiah. Penolakan kuota atau batas harian memakai pesan umum.

**Sesi Saya**: tabel tanggal, klien, layanan, kode, durasi, status (Menunggu/Terverifikasi/Dikoreksi). Sesi Menunggu bisa Edit atau Hapus. Jadwal awal milik terapis tampil di bagian atas (P1).

**Notifikasi**: daftar "Sesi 20 Jan dikoreksi: durasi 60 → 45 menit" dan "Sesi 20 Jan diverifikasi", tombol Tandai dibaca dan Tandai semua.

## Finance

Menu: **Dashboard**, **Klien & Paket** (baca + Catat pembayaran + Void), **Absensi** (baca), **Keuangan** (baca buku besar). Absensi sama dengan admin, termasuk tanda Menunggu (A9), tetapi tanpa panel Perlu verifikasi, Perlu dihubungkan, dan tanpa tombol di modal sel. Tombol Closing, Adjustment, Tambah Paket, dan menu Pengaturan tidak tampil.

## Warna kode yang disarankan

| Kode | Huruf | Warna sel |
|---|---|---|
| Hadir | H | hijau |
| Ganti | G | biru |
| Izin | I | abu-abu |
| Hutang | U | jingga |
| Hangus | X | merah |
| Menunggu | ⧗ | warna kode dengan garis putus-putus |

Kode layanan (SI, TW, OT, BT, RM, FS, KONS, E) tampil di kolom Klien & Paket dan di modal sel, bukan sebagai warna sel.

## Lampiran: peta lembar lama ke halaman Fase 2

Website publik merespons HTTP 200 saat diperiksa. Uraian kontrol dan warna di bawah mengacu pada enam komponen lembar di commit 0997da2. Workbook hasil ekspor lama hanya memiliki lima tab data. Tab keenam di aplikasi mengelola sinkronisasi. [Website lama](https://attendance-bcdc.vercel.app) · [Komponen lembar](https://github.com/AttendanceBCDC/Attendance-BCDC/tree/0997da28dc3e6fb01fd775595c6331109cbb4c74/src/components/sheets)

| Tab lama | Tata letak, kolom, warna dan interaksi lama | Penerapan pada halaman baru |
|---|---|---|
| Ringkasan & Tren | Kartu angka di atas grafik dan tabel per terapis. Tabel memuat nama, bidang, klien unik, jam sistem, isian terapis, selisih, weekday dan Sabtu. Tautan biru berpindah lembar. Selisih disorot kuning, angka cocok hijau. | **Rekap** mempertahankan pilihan bulan, ringkasan dan tabel per terapis. Klik jumlah sesi atau menit untuk melihat baris penyusunnya. Admin dapat membuka antrean bulan yang sama. |
| Absensi Bulanan | Matriks lebar dapat digeser, dengan nomor, nama dan SPP tetap di kiri. Kepala dua tingkat membagi Senin–Jumat biru muda dan Sabtu nila. Di kanan ada hitungan kode dan total. Di atasnya ada pencarian klien, filter terapis/kode dan legenda. Klik sel berhuruf berwarna membuka pilihan terapis, kode, jam dan catatan. | **Absensi Bulanan** memakai satu baris jadwal dan dua baris hasil. Label kode dan status tetap terbaca tanpa mengandalkan warna. Klik **+n** untuk daftar lengkap. Aksi admin di detail menggunakan alur **Verifikasi** yang sama. Gunakan menit aktual dan tampilkan lintas tahun. |
| Terapis & Selisih | Tabel atas menggabungkan nama, jabatan, bidang, target jam, klien unik, jam sistem, isian dan selisih. Ada aksi edit profil. Tabel bawah dapat difilter per terapis, membandingkan tanggal, terapis, klien, kenyataan sistem, isian, selisih jam dan catatan. Baris selisih kuning, cocok hijau. | **Database** menampung nama, jabatan, bidang, akun dan penugasan. **Verifikasi** menampilkan catatan asli terapis dan perubahan admin. **Rekap** menampilkan hasil akhirnya. Admin memeriksa satu catatan yang sama dari awal sampai akhir. |
| SPP & Kehadiran | Pencarian di atas tabel klien. Kolom program, paket, nominal SPP, status bayar, hadir, sisa, I/G/U/H dan persentase. Aksi edit/simpan per baris. Warna status dan utilisasi membantu memindai tabel. | **SPP/Uang Masuk** menempatkan ringkasan Nilai Jasa, Uang Masuk dan Selisih per klien dan bulan di atas rincian transaksi. Finance atau admin mencatat kas aktual serta void dengan alasan. Pengubahan klien pindah ke **Database**. |
| Pendapatan Dimuka & Accrual | Kartu ringkasan, filter nama dan tabel per klien dengan paket, tarif, tagihan, status bayar yang bisa diubah, kas, sesi diakui, accrual hijau, diterima dimuka biru dan piutang kuning. Angka Rupiah rata kanan dan ada total bawah. | **Pendapatan Jasa** memakai pemilihan bulan layanan, total dan rincian per layanan, klien, terapis. Buka angka untuk melihat harga tersimpan dan status sesi. Ringkasan perbandingan dengan uang masuk berada di **SPP/Uang Masuk**. |
| Sinkron Google Sheets | Panel koneksi dan pemilih berkas Drive, pencarian nama atau isian URL/ID. Panel lembar menampilkan tab dan tabel pratinjau sesuai kolom tab. Tombol sinkron biru, umpan balik berhasil hijau dan peringatan kuning. | **Rekap**, **Absensi Bulanan**, **Pendapatan Jasa** dan **SPP/Uang Masuk** menyediakan data asal sesuai izin. Pertahankan bulan dan konteks tabel saat membuka detail. Sinkronisasi Drive dan format export menunggu keputusan klinik. |

Tiga gambar memberikan rujukan berbeda. `image_1ae36990.png` memperlihatkan lembar Januari dengan baris klien kuning, blok tanggal, dan sel kode berwarna. `image_4f730ca9.png` adalah contoh dashboard kehadiran karyawan dengan kartu dan grafik. `image_c70a29a1.png` memperlihatkan layar pemeriksaan selisih dengan filter di atas tabel dan aksi per baris. Gunakan bentuk tabel dan urutan pemeriksaannya. Nama di gambar tidak digunakan dalam demo. [Gambar sumber](https://github.com/AttendanceBCDC/Attendance-BCDC/tree/0997da28dc3e6fb01fd775595c6331109cbb4c74/public/assets/aistudio)

**Batas penggunaan referensi.** Rumus lama, Rp225.000 per sesi, asumsi cicilan 50%, ambang warna utilisasi, daftar libur hardcode, target jam dan input klaim terapis tidak diterapkan. Warna bantu harus disertai huruf, label atau status. Hak akses, harga dan hitungan mengikuti [kontrak Fase 2](PHASE2_SPEC.md).
