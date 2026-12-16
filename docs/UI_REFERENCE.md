# Referensi tampilan Fase 3

Dokumen ini untuk chat Front-end. Aturan dan izin mengikuti [PHASE3_SPEC.md](PHASE3_SPEC.md) (R15, R16, dan [matriks izin](PHASE3_SPEC.md#10-matriks-izin-per-peran)). Sketsa di bawah menunjukkan susunan, bukan ukuran piksel. Semua nama dan angka adalah contoh fiktif. Tata letak mengikuti website lama: header dengan pilihan bulan dan tahun, tab menu bernomor, serta tabel lebar yang bisa digeser.

**Prinsip umum**

- Warna selalu disertai huruf atau label. Sesi **Menunggu** dibedakan dari **Terverifikasi**, misalnya dengan garis putus-putus dan ikon jam.
- Setiap angka laporan bisa diklik untuk membuka daftar sesi atau pembayaran penyusunnya. Bulan dan filter ikut terbawa.
- Pilihan tahun dimulai 2026 dan tidak dibatasi.
- Untuk peran terapis, komponen yang menampilkan nominal **tidak dirender sama sekali**, bukan sekadar disembunyikan. Data uangnya juga tidak diminta dari server.
- Sesi berhari Minggu tidak dibuang. Tampilkan di panel "Di luar kalender".

## Admin: 5 menu

```text
BCDC | Tahun [2027] | Bulan [Januari] | admin.uji
[Dashboard] [Klien & Paket] [Absensi] [Keuangan] [Pengaturan]
```

### 1. Dashboard

```text
[Kas Masuk] [Pendapatan Diakui] [Piutang] [Diterima di Muka]
Klik angka untuk membuka transaksi penyusunnya.
Gelombang 2: tren kehadiran, jam per layanan, Weekday/Sabtu.
```

Klik KPI untuk membuka Keuangan dengan bulan yang sama.

### 2. Klien & Paket

```text
[Cari nama / telepon / tanggal daftar / paket] [+ Tambah Paket]
Klien       Paket       Tagihan       Terbayar    Bayar    Paket   Sisa
Adi Contoh  TW 8 sesi   Rp2.000.000   Rp500.000   Cicilan  Aktif   5/8
[Catat pembayaran] [Jadwal] [Hentikan] [Riwayat]
```

- **+ Tambah Paket**: pilih klien lama (pencarian menampilkan nama, telepon, tanggal daftar) atau "+ Klien baru". Pilih layanan, maka satuan tagih tampil. Untuk `per_jam` atau `per_menit`, isi durasi per sesi. Registrasi dan total dihitung sistem dan hanya-baca.
- **+ Catat pembayaran**: tanggal bayar, nominal transfer, metode, catatan, lalu baris pembagian per paket klien itu. Penghitung "Sisa untuk dibagi: Rp0" wajib nol sebelum Simpan.
- **Jadwal**: kalender bulan dengan isi massal ("setiap Selasa di bulan ini"), penghitung "Terjadwal 6/8", dan pindah jadwal yang mencatat tanggal asal.
- **Hentikan**: tanggal berhenti, konfirmasi bahwa sisa sesi akan Hangus dan tidak ada pengembalian uang.

### 3. Absensi

```text
[Januari 2027] [Cari klien/paket] [Terapis]
[Perlu verifikasi (4)] [Perlu dihubungkan ke paket (12)]
Klien/Paket | Baris       | Senin-Jumat | Sabtu | Ringkasan
Adi / TW    | Jadwal awal | tanggal    | tanggal| H I G U X Sisa
            | Realisasi   | H H H      |        | 3 0 0 0 0 5/8
[Di luar kalender: sesi Minggu]
[Total per terapis] [Total keseluruhan]
```

- **Dua baris per paket**: *Jadwal awal* (pengingat, bukan kuota) dan *Realisasi*. Slot 1 dan 2 hanyalah tata letak dalam sel Realisasi. Bila lebih dari dua sesi, tampilkan "+n".
- **Kolom tanggal**: Senin–Jumat berurutan, lalu **blok Sabtu** terpisah di kanan. Minggu tidak punya kolom.
- **Paket yang tampil**: semua paket aktif di bulan itu, termasuk paket bulan lalu yang masih punya sisa.
- **Isi sel Realisasi**: huruf kode (H Hadir, G Ganti, I Izin, U Hutang, X Hangus) dengan warna kode. Sel Menunggu memakai garis putus-putus dan ⧗. Klik sel untuk membuka modal: daftar sesi hari itu, laporan asli terapis, riwayat koreksi, serta tombol Koreksi, Verifikasi, Tautkan ke Izin/Hutang, dan "Tagihkan tambahan" (konseling saja). Untuk tanggal kosong, tersedia "Catat hasil" dengan lima kode.
- **Panel Perlu verifikasi (n)**: daftar laci di kanan berisi sesi menunggu, dengan filter terapis dan bulan. Aksi sama dengan modal sel.
- **Panel Perlu dihubungkan ke paket (n)**: sesi lama tanpa paket, dengan pilihan paket yang cocok untuk klien dan layanan itu.
- **Kolom Ringkasan** di kanan kalender: Hadir, Izin, Ganti, Hutang, Hangus, Sisa untuk bulan terpilih, **per terapis per klien**. Di bawah tabel ada baris **Total per terapis** dan **Total keseluruhan**. Sisa milik paket ("5/8") dan dijumlah sekali per paket. Setiap angka bisa diklik. Contoh lengkap ada di [S12](PHASE3_ACCEPTANCE.md#s12-ringkasan-absensi-per-terapis-per-klien).

```text
Terapis  Klien   Hadir Izin Ganti Hutang Hangus Sisa
A        Dara       3    1    1     0      0    4/8
A        Citra      2    0    0     0      0    6/12
Total A            5    1    1     0      0
B        Bima       4    0    0     1      1    3/8
B        Citra      3    0    0     0      1    6/12
Total B            7    0    0     1      2
Total             12    1    1     1      2    13
```

### 4. Keuangan

```text
[4 KPI] [Closing bulan] [+ Adjustment]
Klien/Paket | Kas     | Diakui  | Piutang | Diterima di Muka
Adi / TW    | 500.000 | 875.000 | 375.000 | 0
[Buka buku besar] [Rincian kumulatif]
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

```text
Portal Terapis | terapis.a
[Input Sesi] [Sesi Saya] [Notifikasi (2)]
```

**Input Sesi**

```text
Klien [Adi Contoh] Paket [TW | Sisa 5/8 | Standar 60 menit]
Tanggal [13/01/2027] Kode [Hadir / Ganti]
Durasi aktual [60] menit | Kelebihan konseling [15] menit
Ganti: admin menghubungkan ke Izin/Hutang sebelum verifikasi.
[Kirim]
```

Tidak ada tarif, harga, tagihan, atau rupiah. Penolakan kuota atau batas harian memakai pesan umum.

**Sesi Saya**: tabel tanggal, klien, layanan, kode, durasi, status (Menunggu/Terverifikasi/Dikoreksi). Sesi Menunggu bisa Edit atau Hapus. Jadwal awal milik terapis tampil di bagian atas (P1).

**Notifikasi**: daftar "Sesi 20 Jan dikoreksi: durasi 60 → 45 menit" dan "Sesi 20 Jan diverifikasi", tombol Tandai dibaca dan Tandai semua.

### Detail pemeriksaan Ganti dan Evaluasi

Ganti yang belum tertaut menampilkan status **Perlu tautan Izin/Hutang**. Admin memilih sumber yang memenuhi syarat di detail sesi. Tombol Verifikasi aktif setelah tautan valid, dan server tetap menolak verifikasi tanpa tautan. Portal terapis cukup menyediakan pilihan kode Ganti.

Evaluasi dicatat pada paket Evaluasi tersendiri (Rp275.000 per unit, tampil hanya untuk admin dan finance). Memilih paket terapi untuk sesi Evaluasi memunculkan pesan "Evaluasi harus dicatat pada paket Evaluasi" (`EVALUATION_PACKAGE_REQUIRED`). Kuota terapi tidak berkurang, jam kerja aktual bertambah. Portal terapis menampilkan layanan serta durasinya. Durasi standar dan frekuensi berkala menunggu Q2. Pada konfirmasi penghentian paket, jelaskan pengecualian sementara A5 atas jam kerja Hangus sampai Q3 dijawab.

## Finance

Menu: **Dashboard**, **Klien & Paket** (baca + Catat pembayaran + Void), **Absensi** (baca), **Keuangan** (baca buku besar). Absensi sama dengan admin, termasuk tanda Menunggu (A9), tetapi tanpa panel Perlu verifikasi, Perlu dihubungkan, dan tanpa tombol di modal sel. Tombol Closing, Adjustment, Tambah Paket, dan menu Pengaturan tidak tampil.

Sketsa per halaman finance mengikuti susunan berikut.

```text
Dashboard     [Kas] [Diakui] [Piutang] [Diterima di Muka]
Klien & Paket [Cari klien] [Detail paket] [Catat pembayaran] [Void]
Absensi       [Bulan] [Terapis] [Kalender dua baris] [Ringkasan]
Keuangan      [Bulan] [Buku besar klien] [Rincian paket]
```

Pada Ringkasan, sesi menunggu tidak mengurangi Sisa akhir bulan. Pada Input Sesi, kapasitas yang dapat dikirim memperhitungkan sesi menunggu sesuai A2.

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
