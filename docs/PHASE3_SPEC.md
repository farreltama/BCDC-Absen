# Spesifikasi Fase 3 BCDC-Absen (PRD + Aturan Bisnis Tambahan)

**Status: DISETUJUI user, 14 Des 2026.** Keputusan hari itu: repo dijadikan **privat**, A1 disetujui (demo Desember memakai build Fase 2 yang dibekukan), dan tarif PRD dipakai sebagai harga **per sesi** (Evaluasi Rp275.000 per sesi).

Dokumen ini menjadi acuan bersama kelima chat kerja. Isinya meluruskan Fase 2 dengan dua dokumen dari user: **PRD BCDC** (6 halaman, memetakan website lama) dan **Aturan Bisnis Tambahan** (2 halaman). **TRD website lama belum dilampirkan**, jadi butir teknis bisa berubah saat TRD masuk.

> **Kerahasiaan.** Repo `farreltama/BCDC-Absen` sudah **privat** (14 Des 2026). Tetap jangan menyalin teks PRD atau Aturan Bisnis mentah ke repo, dan jangan memasukkan data pribadi (email pemilik, nama atau telepon klien asli). Tarif di bawah adalah nilai awal yang bisa diubah admin.

**Pembaruan 16 Desember 2026.** Cabang `fase3/product` menjadi satu-satunya sumber spesifikasi. D1 menetapkan Evaluasi Rp275.000 per unit sebagai paket Evaluasi tersendiri (ditegaskan 17 Desember), di luar kuota terapi dan dihitung jam kerja. D2 menetapkan admin menautkan Ganti sebelum verifikasi.

## 0. Prioritas sumber

Kalau dua sumber bertentangan, yang lebih atas menang:

1. **Aturan Bisnis Tambahan** (15 butir, catatan FYI, permintaan ringkasan absensi).
2. **PRD** (deskripsi alur website lama).
3. **`PHASE2_SPEC.md` bagian A** (keputusan Fase 2).

Keputusan user yang tetap berlaku: React + TypeScript + Supabase + Vercel, login **username + kata sandi**, akun dibuat admin dari aplikasi, **boleh beberapa admin**, notifikasi koreksi dan verifikasi untuk terapis, pencegahan kirim ganda memakai UUID, dan RLS di database.

## 1. Perubahan dari Fase 2

| Topik | Fase 2 | Fase 3 | Sumber |
|---|---|---|---|
| Pusat data | Sesi per klien | **Paket klien** (layanan, jumlah sesi, tarif terkunci, tagihan, pembayaran) | PRD |
| Jadwal awal | Pola mingguan per klien (`client_schedules`) | **Tanggal spesifik per paket**, boleh dipindah, isi massal untuk hari yang sama | PRD, Aturan 1 |
| Hutang | Dihitung terlaksana dan pendapatan | **Kewajiban klinik** memberi sesi pengganti. Belum pendapatan | Aturan 2 |
| Batas harian | Tidak dibatasi | **Maks. 2 jam, satu jenis layanan per klien per hari** | Aturan 3 |
| Hangus | Billable saja | Billable **dan** jam kerja terapis (durasi dari jadwal awal) | Aturan 6 |
| Pembayaran | Per klien dan bulan tagihan | **Per paket**, satu transfer bisa dibagi ke beberapa paket | Aturan 10, PRD |
| Keuangan | Nilai Jasa − Uang Masuk | **Akrual**: Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka | PRD |
| Sesi terverifikasi | Hanya baca | **Boleh dikoreksi selama bulannya belum di-closing** | Aturan 15 |
| Closing bulan | Tidak ada | Ada, plus **adjustment** | Aturan 15 |
| Nominal untuk terapis | Kolom harga masih terbaca terapis | **Terapis tidak boleh melihat nominal apa pun** | Aturan 14 |
| Finance | Hanya baca sesi terverifikasi | Catat pembayaran, lihat laporan keuangan, **jadwal dan absensi hanya-baca**, tanpa akses verifikasi | Aturan 14 |
| Terapis | Kirim sesi | Kirim, **edit, dan hapus selama belum diverifikasi** | PRD, Aturan 14 |
| Nama klien | Unik per nama | **Boleh kembar**, dibedakan nomor telepon orang tua dan tanggal daftar | Aturan 9 |
| Kode E | "Evaluasi" di data demo | **Evaluasi**, sesi tersendiri, dihitung jam kerja | FYI |
| Menu admin | Rekap, Absensi, Verifikasi, Pendapatan Jasa, SPP, Database | **Dashboard, Klien & Paket, Absensi, Keuangan, Pengaturan** | PRD |

Pertentangan yang sudah terselesaikan oleh urutan prioritas:

- PRD menagihkan kelebihan menit di terapi per sesi bila admin mencentang. **Aturan 12 menang**: overtime hanya untuk **konseling psikolog**.
- PRD menampilkan nominal overtime di portal terapis. **Aturan 13 menang**: terapis hanya mengisi menit kelebihan, tanpa melihat rupiah.
- PRD menghitung Hutang sebagai pendapatan. **Aturan 2 menang**.
- PRD membatasi 2 sesi per paket per hari. **Aturan 3 menang**: batasnya 2 jam, satu jenis layanan, per klien per hari.
- PRD memakai Google Sign-In untuk admin dan satu pemilik klinik. **Keputusan user menang**: username + sandi dan boleh beberapa admin.

## 2. Istilah

- **Layanan**: jenis terapi atau konseling dengan kode (SI, TW, OT, BT, RM, FS, KONS, E=Evaluasi), kategori, satuan tagih, dan tarif.
- **Paket**: pembelian N sesi satu layanan oleh satu klien pada bulan mulai tertentu. Tarif **dikunci** saat paket dibuat.
- **Jadwal awal**: tanggal sesi yang disepakati saat paket dibuat. Hanya pengingat. Tidak mengurangi kuota dan bukan pendapatan.
- **Realisasi**: sesi yang benar-benar tercatat (dari laporan terapis yang diverifikasi, atau dicatat langsung oleh admin).
- **Laporan terapis**: apa yang pertama kali dikirim terapis. **Disimpan permanen** walau admin mengoreksi, karena dipakai laporan Selisih Terapis.
- **Kuota**: jumlah sesi paket. **Sisa** = kuota dikurangi sesi yang memakai kuota.

## 3. Aturan final

### R1. Layanan dan tarif (Pengaturan)
Atribut layanan: kode, nama, kategori (`terapi` | `konseling` | `evaluasi`), satuan tagih (`per_sesi` | `per_jam` | `per_menit`), tarif, tarif tambahan per menit, toleransi menit, durasi standar (menit), status aktif.

Nilai awal dari PRD, dikonfirmasi user sebagai tarif per sesi (admin bisa mengubahnya):

| Kode | Layanan | Tarif | Satuan |
|---|---|---:|---|
| SI, TW, OT, BT, RM, FS | terapi | Rp225.000 | per sesi |
| KONS | Konseling Psikolog | Rp300.000 | per jam, +Rp5.000/menit, toleransi 0 |
| E | Evaluasi | Rp275.000 (angka PRD untuk kode E, per sesi) | per sesi |

- Layanan yang sudah dipakai paket **tidak bisa dihapus**, hanya dinonaktifkan. Layanan nonaktif tidak muncul di form paket baru.
- Mengubah tarif **tidak mengubah paket lama** (tarif terkunci per paket).
- Biaya registrasi (nilai awal Rp200.000) dan interval evaluasi (angka sesi, boleh kosong) disimpan sebagai **pengaturan klinik** yang bisa diubah admin. Jangan ditulis permanen di kode.

### R2. Klien
Nama, **nomor telepon orang tua**, tanggal daftar, status aktif, terapis yang diizinkan. Nama boleh kembar. Pencarian klien menampilkan nama + telepon + tanggal daftar. Pasangan nama + telepon sebaiknya unik untuk menangkap input ganda.

### R3. Paket
- Klien lama: pilih klien yang ada. Klien baru: buat klien lalu paket pertama.
- **Biaya registrasi** dikenakan **sekali seumur klien** pada paket pertamanya, termasuk bila klien berhenti lama lalu mendaftar lagi. Paket berikutnya Rp0. Aturan ini diputuskan sistem dari riwayat paket klien, bukan ketikan admin.
- Tagihan dasar:
  - `per_sesi`: N × tarif.
  - `per_jam`: N × `biayaPerJam(durasiPerSesi)` (rumus di bagian 4).
  - `per_menit`: N × durasiPerSesi × tarif per menit.
- Durasi per sesi diisi admin untuk `per_jam` dan `per_menit`. Total tagihan **hanya-baca, dihitung sistem**.
- Total tagihan efektif = tagihan dasar + registrasi + overtime terkonfirmasi.
- Status pembayaran **dihitung otomatis** dari total terbayar: Belum Bayar (0), Cicilan (0 < terbayar < efektif), Lunas (≥ efektif). Overtime yang baru ditagihkan bisa menurunkan Lunas menjadi Cicilan.
- Status paket (terpisah dari status pembayaran): `aktif` | `selesai` | `dihentikan`.
- **Paket habis tetapi klien masih terapi**: admin **wajib mencatat paket atau sesi tambahan lebih dulu** (agar tercatat sebagai piutang). Sistem **menolak** laporan sesi bila tidak ada paket aktif dengan sisa kuota.
- **Berhenti di tengah paket**: sisa sesi otomatis **Hangus**, tanpa pengembalian uang dan tanpa pemindahan layanan. Admin mengisi tanggal berhenti.

### R4. Jadwal awal
- Per paket, berupa **tanggal spesifik** dengan terapis dan durasi. Admin bisa mengisi satu per satu atau sekaligus untuk hari yang sama dalam satu bulan.
- Total jadwal awal lintas bulan **tidak boleh melebihi kuota paket**.
- Jadwal boleh **dipindah**. Simpan tanggal asal dan siapa yang memindahkan.
- Tidak ada masa berlaku otomatis dan sisa sesi tidak otomatis bisa dipakai di bulan depan. Kalender kesepakatan adalah acuannya.

### R5. Kode hasil sesi

| Kode | Siapa yang boleh mencatat | Memakai kuota | Pendapatan diakui | Jam kerja terapis |
|---|---|:---:|:---:|---|
| Hadir | terapis, admin | ya | ya | durasi aktual |
| Ganti | terapis, admin (wajib tertaut sebelum verifikasi) | ya | ya | durasi aktual |
| Izin | admin | **tidak** | tidak | tidak |
| Hutang | admin | **tidak** (sampai terselesaikan) | **tidak** (sampai terselesaikan) | tidak |
| Hangus | admin | ya | ya | **durasi dari jadwal awal** |

- **Izin**: hanya untuk kasus tertentu, diputuskan admin. Klien boleh menentukan jadwal pengganti kapan saja sesuai kesepakatan baru, **termasuk bulan berikutnya**. Sesi pengganti (Ganti) **harus tertaut** ke sesi Izin, dan jadwal awalnya boleh dipindahkan.
- **Hutang**: klinik masih punya kewajiban memberi sesi pengganti. **Bukan piutang dan bukan tagihan ke klien.** Terselesaikan bila (a) sesi pengganti terlaksana, nilainya diakui **pada sesi pengganti**, atau (b) admin mengubahnya menjadi **Hangus**. **Dilarang hitung ganda**: sesi Hutang yang terselesaikan lewat pengganti tidak menambah pendapatan sendiri.
- **Hangus**: dinyatakan admin bila sesi tidak bisa dipakai lagi atau tidak memenuhi kualifikasi. Tetap diakui sebagai pendapatan.
- Terapis hanya boleh mengirim **Hadir** atau **Ganti**. **D2, diputuskan 16 Desember 2026:** terapis mengirim Ganti tanpa tautan. Admin wajib menautkan ke Izin/Hutang sebelum verifikasi. Verifikasi Ganti tanpa tautan ditolak.
- Sesi menunggu verifikasi tidak memakai kuota dan tidak masuk rekap, kecuali untuk **pengecekan sisa kuota saat kirim** (A2).

### R6. Batas harian
Untuk satu klien pada satu tanggal, **semua sesi** (terapis mana pun, semua paket) harus **satu jenis layanan** dan **total durasi ≤ 120 menit**. Pengiriman kedua yang sah tetap diterima, mis. dua sesi 60 menit. Dua sesi yang identik tetap boleh selama batas ini tidak terlewati (tidak ada unique klien + tanggal). Penolakan tidak boleh membocorkan data terapis lain, cukup pesan umum.

### R7. Tiga durasi
Simpan terpisah: **durasi jadwal**, **durasi aktual** (dasar jam kerja), dan **durasi tertagih**.

- Durasi lebih pendek dari paket tetap ditagih sebesar durasi paket (45 menit dari paket 60 menit → tagih 60).
- Durasi tertagih = max(aktual, durasi paket) bila overtime ditagihkan. Bila tidak, = durasi paket.
- Overtime hanya berlaku untuk konseling psikolog (R8). Untuk layanan lain, durasi tertagih **selalu** sama dengan durasi paket. Untuk satuan `per_sesi`, nilai sesi tetap satu tarif sesi berapa pun durasinya.

### R8. Overtime (hanya konseling psikolog)
1. Terapis/psikolog hanya mengisi **menit kelebihan**, tanpa nominal.
2. Sistem menghitung biaya tambahan otomatis.
3. Setelah sesi, **admin mengonfirmasi** ke terapis apakah benar ada overtime lalu mencatatnya (centang "Tagihkan tambahan" di verifikasi).
4. Hanya **admin dan finance** yang melihat nominal.
5. Terapi biasa tidak pernah memakai overtime.

### R9. Pembayaran
- **Catat pembayaran**: satu transfer (klien, tanggal bayar aktual, nominal, metode, catatan) dibagi ke satu atau beberapa paket. **Jumlah pembagian harus sama dengan nominal transfer**, ditolak jika tidak.
- Satu paket boleh punya banyak pembayaran (DP, cicilan, pelunasan lintas bulan).
- Pembayaran salah dibatalkan (**void** dengan alasan), tidak dihapus.
- Yang boleh mencatat: admin dan finance.

### R10. Akrual lintas bulan
Dihitung **per paket**, lalu dijumlahkan, untuk bulan M:

- **Kas Masuk M** = pembayaran (tidak void) dengan tanggal bayar di bulan M.
- **Pendapatan Diakui M** = nilai sesi realisasi di bulan M (Hadir, Ganti, Hangus) + biaya registrasi pada bulan paket dibuat + overtime tertagih + sisa paket yang di-Hangus-kan karena berhenti (bulan tanggal berhenti, lihat A5).
- **Piutang akhir M** = max(0, kumulatif Pendapatan Diakui − kumulatif Kas Masuk) per paket.
- **Diterima di Muka akhir M** = max(0, kumulatif Kas Masuk − kumulatif Pendapatan Diakui) per paket.
- Piutang paket A tidak boleh tertutup oleh kelebihan bayar paket B.
- **Tampilan (rekonsiliasi Gelombang 1, 0007–0009):** Kas Masuk dan Pendapatan Diakui adalah **mutasi bulan M**. Piutang, Diterima di Muka (DdM), dan Sisa Tagihan adalah **saldo per akhir M**. Saldo awal (posisi akhir bulan sebelumnya) ditampilkan, dan berlaku: **Piutang awal − DdM awal + Diakui − Kas = Piutang akhir − DdM akhir** (dihitung dari mutasi paket). Adjustment lama tanpa paket ikut di kartu Mutasi tetapi tidak di saldo paket, sehingga ditampilkan terpisah. Sejak 0008 adjustment baru wajib punya paket (`ADJUSTMENT_PACKAGE_REQUIRED`).
- **Sisa Tagihan** = nilai paket + registrasi + extra − Kas kumulatif. Ini info penagihan, bukan piutang akuntansi.
- Dashboard menampilkan jumlah sesi pending bertanggal di M: angka bisa berubah sampai sesi diverifikasi atau bulan ditutup.
- **Buku besar per klien** (`report_client_ledger(klien, M)`): hanya event sebelum akhir M, dikelompokkan per paket (layanan, bulan mulai, kuota). Isinya saldo awal, mutasi M (Debit = diakui, Kredit = kas), saldo berjalan, dan saldo akhir. Saldo akhir per paket sama dengan Piutang/DdM laporan bulanan.

### R11. Jam kerja terapis dan Selisih Terapis
- **Jam kerja** = durasi aktual untuk Hadir, Ganti, Evaluasi, ditambah durasi jadwal awal untuk Hangus. Izin dan Hutang tidak dihitung. Pisahkan **Senin–Jumat** dan **Sabtu**.
- **Selisih Terapis** per terapis per bulan: jam dari **laporan terapis** (nilai awal yang dikirim) dibanding jam dari **catatan admin** (terapis diambil otomatis dari nama terapis pada absensi klien). Harus bisa ditelusuri ke sesi sumber, termasuk label "tanpa laporan terapis" (mis. Hangus dari admin).

### R12. Role dan kerahasiaan
- **Admin**: akses penuh.
- **Terapis**: hanya portal (input sesi, sesi sendiri, edit dan hapus selama belum diverifikasi, notifikasi). **Tidak melihat nominal uang apa pun**, termasuk tarif layanan, harga sesi, tagihan, dan isi notifikasi. Boleh melihat satuan tagih, durasi standar, dan sisa kuota paket.
- **Finance**: mencatat pembayaran, melihat laporan keuangan, melihat jadwal dan absensi **hanya baca**, **tanpa** akses verifikasi.
- **Terapis nonaktif atau resign**: admin mengisi status dan tanggal resign. Akses portal diblokir **di database**, bukan hanya di UI. Sesi lamanya tetap ada di laporan.
- Terapis hanya melihat klien dan paket aktif yang diizinkan untuknya, serta sesi miliknya sendiri. Ia tidak melihat absensi terapis lain.
- Pembatasan dilakukan **di database** (tabel atau fungsi terpisah untuk data uang, bukan sekadar menyembunyikan di UI). Kolom harga tidak boleh bisa dibaca JWT terapis lewat jalur apa pun (tabel, view, RPC, payload notifikasi).

### R13. Koreksi dan closing
- Sesi terverifikasi **boleh dikoreksi** (tanggal, durasi, jenis layanan) selama bulannya **belum di-closing**.
- **Closing bulan** oleh admin: laporan bulan itu final dan terkunci (sesi, pembayaran, jadwal, realisasi).
- Setelah closing, perubahan hanya lewat **adjustment** (alasan wajib, jejak audit, merujuk bulan yang ditutup). Sejak 0008 setiap adjustment baru wajib terhubung ke satu paket.
- Sejak 0008 admin juga ditolak (`FUTURE_SERVICE_DATE`) saat mencatat, mengoreksi, atau memverifikasi sesi **hadir/ganti/hangus** bertanggal setelah hari ini (Asia/Jakarta), sama seperti terapis. Izin dan hutang tetap boleh bertanggal ke depan untuk admin. Data lama tidak diubah.

### R14. Evaluasi (kode E)
Dijalankan di akhir setiap paket dan boleh berkala tiap kelipatan sesi tertentu (angka diatur admin di pengaturan klinik). Dicatat sebagai sesi tersendiri dan dihitung ke jam kerja. **D1, diputuskan 16 Desember 2026, ditegaskan 17 Desember 2026:** Evaluasi dibeli sebagai **paket Evaluasi tersendiri** (layanan E, Rp275.000 per unit, kuota = jumlah Evaluasi yang dibeli). Mencatat Evaluasi pada paket terapi atau konseling **ditolak server** (`EVALUATION_PACKAGE_REQUIRED`). Evaluasi tidak mengurangi kuota paket terapi dan tetap dihitung jam kerja. Registrasi tetap mengikuti aturan sekali seumur klien. Q2 terbuka hanya untuk durasi standar dan frekuensi berkala.

### R15. Absensi: tampilan dan ringkasan
- Kalender per paket per bulan, **dua baris**: Jadwal awal dan Realisasi. Yang tampil adalah semua paket aktif pada bulan itu, **termasuk paket dari bulan sebelumnya yang masih punya sisa kuota**. Kolom Senin–Jumat, lalu blok Sabtu, tanpa Minggu. Sesi di hari Minggu tidak boleh hilang, tampilkan di panel "Di luar kalender".
- Slot 1 dan 2 hanyalah tata letak sel. Bila ada lebih dari dua sesi, tampilkan "+n". Batas sesungguhnya adalah R6.
- Panel **Perlu verifikasi (n)** dan panel **Perlu dihubungkan ke paket** (sesi lama tanpa paket).
- Filter terapis dan pencarian klien atau paket.
- **Ringkasan di kanan kalender** (permintaan user): kolom **Hadir, Izin, Ganti, Hutang, Hangus, Sisa** untuk bulan terpilih, **per terapis per klien**, dengan **total** di bagian akhir. Setiap angka bisa dibuka sampai ke sesi penyusunnya. **Sisa** = kuota paket − sesi yang memakai kuota hingga akhir bulan terpilih (kumulatif), mis. "Sisa 6/8".

### R16. Menu
- **Admin**: Dashboard, Klien & Paket, Absensi, Keuangan, Pengaturan (Layanan & Tarif, Terapis & Akun, Akun Admin/Finance, Pengaturan Klinik, Simulasi Portal Terapis).
- **Klien & Paket** punya filter status paket **Aktif, Belum lunas, Selesai, Semua**, serta pencarian klien atau paket. **Terapis & Akun** menyimpan status aktif atau resign beserta tanggalnya.
- **Finance**: Dashboard keuangan, Klien & Paket (baca + catat pembayaran), Absensi (baca), Keuangan.
- **Terapis**: Input Sesi, Sesi Saya, Notifikasi.
- Antrean verifikasi menjadi panel di Absensi. Halaman lama boleh tetap sebagai tab.

## 4. Rumus dan vektor uji (wajib lulus di TypeScript dan SQL)

Satu berkas vektor bersama, `tests/fixtures/billing-golden.json`, dibaca oleh tes TypeScript **dan** tes PGlite supaya dua implementasi tidak berbeda.

**Biaya per jam** (`biayaPerJam(D)`, tarif 300.000/jam, +5.000/menit, toleransi 0):

```
jamPenuh      = floor(D / 60)
sisa          = D mod 60
menitTertagih = max(0, sisa − toleransi)
tambahan      = menitTertagih × tarifPerMenit
jika sisa > 0 dan tambahan > tarifPerJam → tambahan = tarifPerJam
total         = jamPenuh × tarifPerJam + tambahan
```

| Durasi | Total |
|---:|---:|
| 60 | 300.000 |
| 75 | 375.000 |
| 90 | 450.000 |
| 100 | 500.000 |
| 120 | 600.000 |

**Contoh Adi** (klien baru, TW 8 sesi, Rp225.000, registrasi Rp200.000): total tagihan **Rp2.000.000**. Adi melunasi pada Januari, menjalani 3 sesi di Januari dan 5 sesi di Februari.

| | Januari 2027 | Februari 2027 |
|---|---:|---:|
| Kas Masuk | 2.000.000 | 0 |
| Pendapatan Diakui | 875.000 (3×225.000 + 200.000) | 1.125.000 |
| Piutang akhir | 0 | 0 |
| Diterima di Muka akhir | 1.125.000 | 0 |
| Sisa kuota | 5 | 0 |

Varian bayar sebagian: Januari baru bayar Rp500.000, 3 sesi → Pendapatan Diakui 875.000, **Piutang 375.000**, sisa tagihan paket 1.500.000 (dua angka ini berbeda, jangan dicampur).

**Hutang tanpa hitung ganda** (paket 4 sesi, Rp225.000): sesi ke-2 dicatat Hutang → diakui 0 dan kuota terpakai tidak bertambah. Pengganti dicatat Ganti tertaut → diakui 225.000 pada tanggal pengganti. Total tetap 225.000, bukan 450.000. Jika Hutang diubah Hangus → diakui 225.000 sekali.

**Durasi lebih pendek**: paket 60 menit (per jam), aktual 45 → tertagih 60 (Rp300.000), jam kerja 45.

**Overtime konseling**: aktual 75, dikonfirmasi dan ditagihkan → tertagih 375.000. Tidak ditagihkan → 300.000. Jam kerja tetap 75.

**Hangus**: jadwal awal 60 menit → jam kerja 60 menit, pendapatan = nilai satu sesi.

**Batas harian**: TW 60 (terapis A) + TW 60 (terapis B) → diterima. Tambah TW 30 → ditolak (180 > 120). TW 60 + SI 30 pada hari yang sama → ditolak (beda jenis).

**Pembayaran terbagi**: transfer 2.000.000 → 1.100.000 + 900.000 diterima. 1.000.000 + 900.000 ditolak.

**Registrasi**: klien baru dengan dua paket di hari yang sama → registrasi hanya di paket pertama. Klien yang berhenti lalu daftar lagi → Rp0.

**Closing**: setelah Januari ditutup, koreksi sesi Januari ditolak. Adjustment dicatat dengan bulan efektif berjalan dan rujukan ke Januari. Laporan Januari tidak berubah.

## 5. Asumsi sementara (user atau klinik boleh mengubah)

| No | Asumsi | Alasan |
|---|---|---|
| A1 | **Disetujui user.** Prioritas Gelombang 1 adalah operasional Januari 2027. Demo Desember memakai build Fase 2 yang dibekukan, atau Preview Supabase dengan data fiktif Fase 3 bila sempat. Mode demo browser Fase 3 **tidak diperbarui** | Menghindari dua implementasi aturan uang |
| A2 | Terapis boleh mengirim laporan hanya untuk paket **aktif** yang masih punya sisa kuota. Sesi menunggu verifikasi **dihitung sebagai terpakai** untuk pengecekan ini | Mencegah kuota terlampaui oleh pengiriman bersamaan |
| A3 | Satu Izin atau Hutang punya paling banyak **satu** Ganti | Menyederhanakan penautan |
| A4 | Koreksi tanggal sesi terverifikasi harus tetap di bulan yang sama. Pindah bulan memakai adjustment | Bulan yang berbeda berarti dua laporan |
| A5 | Saat paket dihentikan, sisa kuota di-Hangus-kan, nilainya diakui di **bulan tanggal berhenti**, dan **tanpa jam kerja terapis** kecuali admin mencatat Hangus per sesi | **Pengecualian sementara yang menyimpang dari aturan umum Hangus = jam kerja**, khusus sisa paket dihentikan, sampai Q3 dijawab |
| A6 | Overtime: bila admin mengonfirmasi, tagihan berlaku. Admin masih boleh melepas centang untuk membebaskan biaya | PRD punya centang tersebut |
| A7 | Evaluasi memakai layanan dengan kategori `evaluasi`, **tidak memakai kuota**, **ditagih Rp275.000 per sesi**, dihitung jam kerja. Perilaku ini disimpan sebagai **tanda per layanan** (`memakai_kuota`, `ditagih`) agar mudah diubah | D1 diputuskan 16 Desember 2026. Q2 hanya untuk durasi standar dan frekuensi berkala |
| A8 | Adjustment muncul di bulan **berjalan** dengan rujukan ke bulan yang ditutup. Bulan yang ditutup tidak dibuka lagi | Aturan 15 tidak menyebut buka kembali |
| A9 | Finance melihat kalender absensi yang sama dengan admin secara hanya-baca, termasuk tanda sesi menunggu, tanpa panel verifikasi dan tanpa tombol aksi | "Hanya baca" |
| A10 | "Tingkat kehadiran" = (Hadir + Ganti) ÷ (Hadir + Ganti + Izin + Hutang + Hangus) pada bulan itu | PRD tidak mendefinisikannya |
| A11 | Selisih Terapis = jam catatan admin − jam laporan terapis. Rumus ditampilkan di layar | Tanda belum ditentukan |
| A12 | Simulasi Portal Terapis = tampilan **hanya-baca** milik admin atas data terapis terpilih. Tidak ada token terapis dan tidak ada penyimpanan | Menghindari penyamaran akun |
| A13 | Sesi yang dihapus terapis (belum diverifikasi) dihapus **lunak** dan tetap tercatat di riwayat | Jejak audit |
| A14 | Data Fase 2 yang sudah ada (tanpa paket) tidak dibuang. Ia muncul di panel "Perlu dihubungkan ke paket" | PRD butir data lama |

## 6. Gelombang

**Gelombang 1 (inti operasional):** R1–R10, R12–R13, R15 (kalender, ringkasan, panel), empat KPI keuangan, buku besar per klien, notifikasi, migrasi data Fase 2, closing dan adjustment.

**Gelombang 2 (setelah Gelombang 1 diverifikasi user):** grafik Dashboard (tren kehadiran, donat jam per layanan), laporan Selisih Terapis (data sudah disimpan sejak Gelombang 1), tabel jam kerja Weekday vs Sabtu, **Export Excel 5 lembar**, **sinkron Google Sheets**, Simulasi Portal Terapis, pengingat Evaluasi.

Export Excel dan Google Sheets perlu format yang divalidasi pengguna klinik lebih dulu. Google Sheets memakai OAuth dengan cakupan **sesempit mungkin** (`drive.file`), bukan akses penuh seperti website lama.

## 7. Pertanyaan terbuka untuk klinik (bahasa awam, siap diteruskan)

1. ~~Harga resmi per layanan~~ **Terjawab user (14 Des):** tarif PRD berlaku per sesi, Evaluasi Rp275.000 per sesi (D1 ditegaskan 16 Desember, ditagih di luar kuota terapi). Konseling tetap per jam seperti di PRD.
2. **Q2, sebagian diputuskan 16 Desember:** Evaluasi Rp275.000 per sesi, di luar kuota terapi, dihitung jam kerja. Berapa menit durasi standar dan setiap berapa sesi Evaluasi berkala dilakukan?
3. Kalau klien berhenti di tengah paket dan sisa sesinya hangus, kapan pendapatannya dicatat: di bulan klien berhenti, atau mengikuti tanggal jadwal awal? Apakah terapis tetap dibayar untuk sesi yang hangus karena klien berhenti?
4. Kalau ada kesalahan di bulan yang sudah ditutup, apakah koreksinya boleh muncul di laporan bulan berikutnya dengan catatan "koreksi bulan Januari"?
5. Kalau admin sudah mencatat konseling kelebihan waktu sebagai overtime, apakah biayanya selalu ditagihkan, atau admin masih boleh membebaskannya?
6. Pada ringkasan absensi, "Sisa" maksudnya sisa sesi dari seluruh paket sampai akhir bulan itu, atau sisa jadwal yang belum jalan di bulan itu saja?
7. Apakah sesi Hangus yang dicatat admin (tanpa laporan terapis) ikut dibandingkan di laporan Selisih Terapis?
8. Apakah orang bagian keuangan perlu melihat sesi yang masih menunggu verifikasi, atau cukup yang sudah terverifikasi?
9. Aturan "2 jam per hari satu jenis terapi": apakah sesi konseling psikolog dan Evaluasi pada hari yang sama dengan terapi juga dilarang?
10. Seberapa cepat butuh dipakai: demo Desember memakai versi lama, atau harus sudah mengikuti aturan paket yang baru?
11. Aturan koreksi menyebut sesi terverifikasi "boleh dikoreksi selama masih di bulan yang sama". Maksudnya (a) boleh dikoreksi sampai bulan itu ditutup (closing), atau (b) hanya selama kalender masih di bulan itu, sehingga mulai tanggal 1 bulan berikutnya koreksi harus lewat adjustment walau belum closing? Spesifikasi sementara memakai (a).

### Catatan audit Product (14 Des 2026)

Spesifikasi dibandingkan ulang dengan kedua dokumen sumber. Perubahan yang dibuat hanya perbaikan salah baca atau butir yang terlewat. Tidak ada keputusan user yang diubah.

- R5: rujukan pengecekan kuota saat kirim diperbaiki dari A3 menjadi **A2**.
- R7: ditegaskan bahwa overtime hanya untuk konseling. Layanan lain selalu ditagih sebesar durasi paket, dan `per_sesi` tetap satu tarif per sesi.
- R12: ditambahkan status **nonaktif/resign** yang memblokir portal di database. Terapis hanya melihat klien dan paket yang diizinkan, sesuai PRD.
- R15: kalender juga menampilkan paket dari bulan sebelumnya yang masih punya sisa kuota, sesuai PRD.
- R16: ditambahkan filter status paket (Aktif, Belum lunas, Selesai, Semua) dan status resign terapis, sesuai PRD.
- Bagian 7: ditambahkan Q11 (arti "selama masih di bulan yang sama" pada aturan koreksi).
- Gambar ringkasan pada sumber memperlihatkan "Sisa 6/8" di samping Hadir 4. Angka contoh ini tidak konsisten dengan rumus Sisa, jadi rumus R15 tetap dipakai sampai Q6 dijawab.

## 8. Cara kerja (worktree dan cabang)

Setiap chat bekerja di worktree dan cabang sendiri dari **`integrasi-fase2`** (commit `0b40f0f` atau yang terbaru). Tidak ada chat yang mengedit file milik chat lain. Permintaan lintas area ditulis di laporan.

| Chat | Cabang | Worktree | File milik |
|---|---|---|---|
| Product | `fase3/product` | `D:\BCDC-wt-product` | `docs/**` kecuali `QA_REPORT.md` |
| Database & RLS | `fase3/database` | `D:\BCDC-wt-database` | `supabase/migrations/0004+`, `supabase/tests/**`, `supabase/seed/**`, `tests/database.test.ts` |
| Back-end | `fase3/backend` | `D:\BCDC-wt-backend` | `src/types/**`, `src/services/**`, `src/lib/**`, `src/domain/**`, `supabase/functions/**`, `tests/fixtures/**`, `tests/supabase-adapter.test.ts` |
| Front-end | `fase3/frontend` | `D:\BCDC-wt-frontend` | `src/pages/**`, `src/components/**`, `src/context/**`, `src/utils/**`, `src/App.tsx`, `src/index.css`, `index.html` |
| Run, Deploy & QA | `integrasi-fase3` | `D:\BCDC-wt-qa` | `.github/**`, `vercel.json`, `scripts/**`, `docs/QA_REPORT.md`, `package.json` (bagian scripts) |

Worktree lama masih berada di cabang `fase2/*`. Pastikan bersih (commit atau stash), lalu `git switch -c fase3/<area> integrasi-fase2` di dalamnya.

Urutan ketergantungan: **Database → Back-end → Front-end**, dengan Product berjalan paralel. Back-end mengambil skema lewat `git merge fase3/database`, Front-end lewat `git merge fase3/backend`. Migrasi **maju saja**: 0003 jangan diedit, tulis `0004+`. Cek `docs/QA_REPORT.md` apakah ada Supabase hosted yang sudah menerapkan 0003.

Aturan umum: hanya chat Run, Deploy & QA yang boleh push cabang `integrasi-fase3` (untuk Vercel Preview). Tidak ada merge ke `main` atau deploy Production tanpa perintah user. Rahasia hanya lewat form privat. Secret atau service_role tidak boleh masuk frontend. Hemat token: kerjakan langsung, hindari membaca ulang berkas besar dan jangan mengulang penjelasan. Jalankan `npm test` dan `npm run build` sebelum melapor. Commit diakhiri baris `Co-Authored-By:` sesuai model yang kamu pakai.

## 9. Format laporan akhir

1. Apa yang dikerjakan per poin tugas, 2. file dan commit, 3. hasil `npm test` dan `npm run build` (angka dan kutipan error), 4. asumsi yang diambil, 5. permintaan ke chat lain, 6. pertanyaan untuk user. Tanya user hanya bila keputusan benar-benar menghalangi. Selain itu, ambil asumsi paling aman, catat, lalu lanjut.

## 10. Matriks izin per peran

Tanda: **✓** boleh, **baca** hanya melihat, **—** tidak boleh. Semua batas ditegakkan di database (RLS, RPC, atau view terpisah), bukan hanya disembunyikan di UI. "Nominal" berarti tarif, harga sesi, tagihan, biaya registrasi, rupiah overtime, pembayaran, dan angka keuangan.

| Area | Aksi | Admin | Terapis | Finance |
|---|---|:---:|:---:|:---:|
| Dashboard | KPI keuangan dan grafik | ✓ | — | ✓ |
| Klien & Paket | Lihat daftar klien, paket, status pembayaran | ✓ | — ¹ | baca |
| | Tambah atau ubah klien (nama, telepon orang tua, terapis yang diizinkan) | ✓ | — | — |
| | **Buat paket** atau paket tambahan | ✓ | — | — |
| | Hentikan paket (tanggal berhenti, sisa jadi Hangus) | ✓ | — | — |
| | **Catat pembayaran** (termasuk dibagi ke beberapa paket) | ✓ | — | ✓ |
| | Void pembayaran dengan alasan | ✓ | — | ✓ |
| Jadwal awal | **Lihat jadwal** | ✓ | baca ² | baca |
| | Isi, isi massal, atau pindahkan jadwal | ✓ | — | — |
| Absensi | Lihat kalender dan Ringkasan | ✓ | — | baca (A9) |
| | Kirim sesi Hadir atau Ganti | ✓ | ✓ ³ | — |
| | Catat Izin, Hutang, Hangus | ✓ | — | — |
| | Edit atau hapus sesi yang belum diverifikasi | ✓ | ✓ milik sendiri | — |
| | Isi menit kelebihan konseling | ✓ | ✓ tanpa rupiah | — |
| | **Verifikasi** dan centang "Tagihkan tambahan" | ✓ | — | — |
| | Tautkan Ganti ke Izin atau Hutang | ✓ | — ⁴ | — |
| | Koreksi sesi terverifikasi (bulan belum ditutup) | ✓ | — | — |
| | Hubungkan data lama ke paket | ✓ | — | — |
| Keuangan | Lihat 4 KPI dan buku besar per klien | ✓ | — | ✓ |
| | **Closing** bulan | ✓ | — | — |
| | **Adjustment** setelah closing | ✓ | — | — |
| | Export Excel, sinkron Google Sheets (Gelombang 2) | ✓ | — | — ⁵ |
| | Selisih Terapis dan jam kerja (Gelombang 2) | ✓ | — | baca ⁵ |
| Nominal | **Lihat nominal** di layar, jaringan, notifikasi, tabel | ✓ | — | ✓ |
| | Lihat satuan tagih, durasi standar, sisa kuota paket | ✓ | ✓ | ✓ |
| Pengaturan | Layanan & Tarif, Pengaturan Klinik | ✓ | — | — |
| | Buat akun, reset sandi, nonaktifkan atau resign (terapis, admin, finance) | ✓ | — | — |
| | Simulasi Portal Terapis (Gelombang 2, hanya-baca, A12) | ✓ | — | — |
| Notifikasi | Baca dan tandai dibaca | — | ✓ milik sendiri | — |

1. Terapis hanya melihat klien dan paket aktif yang diizinkan, lewat form Input Sesi: nama klien, layanan, satuan, durasi standar, sisa kuota. Tanpa nominal.
2. Asumsi Product (P1): terapis hanya membaca jadwal awal yang menyebut dirinya sebagai terapis (tanggal, klien, durasi), tanpa nominal.
3. Hanya untuk paket aktif yang diizinkan dan masih punya sisa kuota (A2), serta lolos batas harian (R6).
4. **P2 diputuskan melalui D2 (16 Desember 2026).** Terapis mengirim Ganti tanpa tautan. Admin wajib menautkannya ke Izin atau Hutang sebelum verifikasi. Verifikasi tanpa tautan ditolak.
5. Asumsi Product (P3): ekspor tetap khusus admin seperti website lama. Finance boleh membaca jam kerja dan Selisih Terapis karena menjadi dasar gaji. Keduanya bisa diubah di `PHASE3_DECISIONS.md`.
