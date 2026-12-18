# Dataset minimum Fase 3

Acuan adalah [spesifikasi](PHASE3_SPEC.md), keputusan D1/D2, dan [uji penerimaan](PHASE3_ACCEPTANCE.md). Dataset ini untuk lingkungan uji Fase 3. Demo Desember yang dibekukan tetap memakai build Fase 2 sesuai A1.

Semua identitas dan kontak di bawah adalah fiktif. Telepon berupa placeholder uji, jangan dihubungi. Tarif memakai keputusan PRD, terapi Rp225.000/sesi, Evaluasi Rp275.000/sesi, Konseling Rp300.000/jam ditambah Rp5.000/menit, toleransi nol. Registrasi Rp200.000 sekali per klien. Durasi terapi 60 menit. Durasi Evaluasi 60 menit adalah **asumsi dataset**, Q2 masih terbuka.

## Akun dan klien

Buat akun melalui jalur administrasi tepercaya. Sandi diberikan saat setup lingkungan, jangan disimpan dalam seed. Gunakan pemetaan ID tetap agar pengulangan seed tidak menggandakan data.

| Kunci | Username | Nama fiktif | Peran dan keadaan |
|---|---|---|---|
| ADM | seed.admin | Demo Admin Kertas | Admin aktif |
| FIN | seed.finance | Demo Finance Kertas | Finance aktif |
| TA | seed.terapis-a | Demo Terapis Jingga | Terapis aktif, bidang terapi wicara |
| TB | seed.terapis-b | Demo Psikolog Ungu | Terapis aktif, bidang evaluasi dan konseling |
| TR | seed.resign | Demo Terapis Abu | Terapis nonaktif, resign 30 November 2026 |

| ID | Nama fiktif | Telepon uji | Tanggal daftar | Penugasan |
|---|---|---|---|---|
| A | Adi Contoh | 0800-0000-0001 | 1 Desember 2026 | TA |
| B | Adi Contoh | 0800-0000-0002 | 1 Desember 2026 | TA, TB |
| C | Citra Contoh | 0800-0000-0003 | 1 Desember 2026 | TA |
| D | Dara Contoh | 0800-0000-0004 | 4 Januari 2027 | TB |

Pencarian Adi menghasilkan dua klien dengan telepon berbeda. TR tidak diberi penugasan aktif dan login/akses operasionalnya ditolak.

## Paket dan pembayaran

Buat paket berurutan seperti tabel. Harga dikunci saat dibuat. Untuk klien B, buat B-TW sebelum B-SI. Untuk D, buat D-K sebelum D-E. Registrasi hanya pada paket pertama. Tagihan efektif di bawah mencakup overtime yang terkonfirmasi.

| Paket | Klien | Dibuat | Layanan, kuota dan durasi | Registrasi | Tagihan efektif | Terbayar | Status akhir Januari |
|---|---|---|---|---:|---:|---:|---|
| A-TW | A | 1 Des 2026 | TW, 8 sesi, 60 menit | Rp200.000 | Rp2.000.000 | Rp2.000.000 | selesai, Lunas |
| B-TW | B | 1 Des 2026 | TW, 4 sesi, 60 menit | Rp200.000 | Rp1.100.000 | Rp1.100.000 | aktif, Lunas |
| B-SI | B | 1 Des 2026 | SI, 4 sesi, 60 menit | Rp0 | Rp900.000 | Rp900.000 | aktif, Lunas |
| C-TW | C | 1 Des 2026 | TW, 8 sesi, 60 menit | Rp200.000 | Rp2.000.000 | Rp900.000 | dihentikan, Cicilan |
| D-K | D | 4 Jan 2027 | KONS, 4 sesi, 60 menit | Rp200.000 | Rp1.475.000 | Rp1.200.000 | aktif, Cicilan |
| D-E | D | 4 Jan 2027 | E, 1 sesi terpisah, 60 menit | Rp0 | Rp275.000 | Rp0 | selesai, Belum Bayar |

D-E adalah pembelian Evaluasi tersendiri. Realisasi E menambah pendapatan dan jam kerja tanpa mengurangi kuota terapi atau konseling. Penanda selesai menunjukkan pembelian Evaluasi sudah dilayani. Jangan mengurangi kuota D-K untuk E.

| Transfer | Tanggal diterima | Klien | Nominal | Alokasi |
|---|---|---|---:|---|
| PAY-A | 2 Des 2026 | A | Rp2.000.000 | A-TW Rp2.000.000 |
| PAY-B | 2 Des 2026 | B | Rp2.000.000 | B-TW Rp1.100.000 + B-SI Rp900.000 |
| PAY-C | 2 Des 2026 | C | Rp900.000 | C-TW Rp900.000 |
| PAY-D | 4 Jan 2027 | D | Rp1.200.000 | D-K Rp1.200.000 |

Semua transfer memakai metode transfer, pelaku FIN, catatan “Pembayaran fiktif Fase 3”. Tidak ada void pada kondisi dasar.

## Jadwal dan realisasi

Setiap tanggal dalam daftar adalah satu jadwal spesifik dengan terapis dan durasi 60 menit. Setiap realisasi memakai ID berbeda. Semua hasil berikut sudah diverifikasi ADM, dengan pengecualian eksplisit catatan menunggu. Hasil Izin, Hutang dan Hangus dibuat admin. Simpan laporan awal untuk Hadir/Ganti dan audit verifikasinya.

| Paket | Terapis | Jadwal awal dan realisasi |
|---|---|---|
| A-TW | TA | Hadir 2, 9, 16 Des 2026 serta 6, 13, 20, 27, 29 Jan 2027. Total 8 jadwal dan 8 realisasi, aktual masing-masing 60 menit. |
| B-TW | TA | Izin 28 Des 2026. Pindahkan jadwal ini ke 5 Jan 2027, simpan tanggal asal dan ADM pemindah. Realisasi 5 Jan adalah Ganti tertaut ke Izin 28 Des. Jadwal 12 Jan menghasilkan Hutang yang belum terselesaikan. Dua jadwal lain 19 dan 26 Jan. Pada 19 Jan tersimpan satu laporan Hadir 60 menit yang masih menunggu. Pada 26 Jan belum ada realisasi. |
| B-SI | TB | Hadir 6 Jan, Hangus 13 Jan, aktual Hadir 60 menit dan jam kerja Hangus dari jadwal 60 menit. Jadwal 20 dan 27 Jan belum mempunyai realisasi. |
| C-TW | TA | Hadir 5, 12, 19 Jan. Lima jadwal lain 21, 22, 25, 26, 28 Jan. Hentikan paket pada 20 Jan. Lima sisa otomatis Hangus melalui operasi penghentian sesuai A5. |
| D-K | TB | Hadir 5 Jan aktual 45 menit, tertagih 60 menit. Hadir 12 Jan aktual 75 menit, kelebihan 15 menit dikonfirmasi dan ditagihkan admin. Jadwal 19 dan 26 Jan belum mempunyai realisasi. |
| D-E | TB | Hadir Evaluasi pada 7 Jan, aktual 60 menit, nilai Rp275.000, tanpa pengurangan kuota D-K. |

Untuk Ganti, buat laporan tanpa tautan, kemudian admin menautkan sebelum verifikasi sesuai D2. Izin asal tetap ada dalam riwayat Desember. Kuota jadwal B-TW tetap empat karena perpindahan memperbarui satu jadwal. Hutang belum terselesaikan tidak menambah pendapatan.

Lima sisa C-TW diakui Rp1.125.000 pada 20 Januari melalui penghentian paket. Sesuai pengecualian sementara A5, tidak menambah jam kerja TA. Jangan sekaligus membuat lima Hangus per sesi yang menambah pendapatan lagi. Detail ringkasan perlu menandai “sisa paket dihentikan” secara terpisah dari hasil per terapis.

## Hasil keuangan kondisi dasar

Kas adalah per bulan tanggal diterima. Piutang dan Diterima di Muka dihitung kumulatif **per paket** sampai akhir bulan, lalu dijumlahkan.

| Bulan/paket | Kas Masuk | Pendapatan Diakui | Piutang akhir | Diterima di Muka akhir |
|---|---:|---:|---:|---:|
| Des A-TW | Rp2.000.000 | Rp875.000 | Rp0 | Rp1.125.000 |
| Des B-TW | Rp1.100.000 | Rp200.000 | Rp0 | Rp900.000 |
| Des B-SI | Rp900.000 | Rp0 | Rp0 | Rp900.000 |
| Des C-TW | Rp900.000 | Rp200.000 | Rp0 | Rp700.000 |
| **Desember total** | **Rp4.900.000** | **Rp1.275.000** | **Rp0** | **Rp3.625.000** |
| Jan A-TW | Rp0 | Rp1.125.000 | Rp0 | Rp0 |
| Jan B-TW | Rp0 | Rp225.000 | Rp0 | Rp675.000 |
| Jan B-SI | Rp0 | Rp450.000 | Rp0 | Rp450.000 |
| Jan C-TW | Rp0 | Rp1.800.000 | Rp1.100.000 | Rp0 |
| Jan D-K | Rp1.200.000 | Rp875.000 | Rp0 | Rp325.000 |
| Jan D-E | Rp0 | Rp275.000 | Rp275.000 | Rp0 |
| **Januari total** | **Rp1.200.000** | **Rp4.750.000** | **Rp1.375.000** | **Rp1.450.000** |

### Saldo awal, Sisa Tagihan, dan rekonsiliasi (0007)

Saldo awal adalah posisi akhir bulan sebelumnya. Berlaku: Piutang awal − DdM awal + Diakui − Kas = Piutang akhir − DdM akhir.

| Bulan | Piutang awal | DdM awal | Diakui | Kas | Piutang akhir | DdM akhir | Sisa Tagihan Paket | Selisih | Sesi pending |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desember 2026 | Rp0 | Rp0 | Rp1.275.000 | Rp4.900.000 | Rp0 | Rp3.625.000 | Rp1.100.000 | 0 | 0 |
| Januari 2027 | Rp0 | Rp3.625.000 | Rp4.750.000 | Rp1.200.000 | Rp1.375.000 | Rp1.450.000 | Rp1.650.000 | 0 | 1 |

Desember: 0 − 0 + 1.275.000 − 4.900.000 = −3.625.000 = 0 − 3.625.000. Januari: 0 − 3.625.000 + 4.750.000 − 1.200.000 = −75.000 = 1.375.000 − 1.450.000. Sisa Tagihan Desember Rp1.100.000 seluruhnya dari C-TW. Buku besar per klien untuk bulan yang sama memberi saldo akhir per paket yang identik dengan tabel di atas.

D-K Januari = registrasi Rp200.000 + Rp300.000 + Rp375.000. C-TW Januari = tiga Hadir Rp675.000 + penghentian Rp1.125.000. Piutang C-TW mencakup registrasi Desember yang belum sepenuhnya tertutup kas.

## Ringkasan absensi kondisi dasar

Urutan kolom adalah Hadir, Izin, Ganti, Hutang, Hangus. Angka kode menghitung realisasi terverifikasi pada bulan layanan. Sisa adalah akhir bulan kumulatif per paket.

| Bulan | Terapis/klien/paket | Hadir | Izin | Ganti | Hutang | Hangus | Sisa |
|---|---|---:|---:|---:|---:|---:|---|
| Des | TA / A / A-TW | 3 | 0 | 0 | 0 | 0 | 5/8 |
| Des | TA / B / B-TW | 0 | 1 | 0 | 0 | 0 | 4/4 |
| Des | TB / B / B-SI | 0 | 0 | 0 | 0 | 0 | 4/4 |
| Des | TA / C / C-TW | 0 | 0 | 0 | 0 | 0 | 8/8 |
| **Des total** | | **3** | **1** | **0** | **0** | **0** | **21/24** |
| Jan | TA / A / A-TW | 5 | 0 | 0 | 0 | 0 | 0/8 |
| Jan | TA / B / B-TW | 0 | 0 | 1 | 1 | 0 | 3/4 |
| Jan | TA / C / C-TW | 3 | 0 | 0 | 0 | 0 | 0/8 |
| **Jan total TA** | | **8** | **0** | **1** | **1** | **0** | |
| Jan | TB / B / B-SI | 1 | 0 | 0 | 0 | 1 | 2/4 |
| Jan | TB / D / D-K | 2 | 0 | 0 | 0 | 0 | 2/4 |
| Jan | TB / D / D-E | 1 | 0 | 0 | 0 | 0 | di luar kuota terapi |
| **Jan total TB** | | **4** | **0** | **0** | **0** | **1** | |
| **Jan total realisasi** | | **12** | **0** | **1** | **1** | **1** | **7/28, Evaluasi di luar kuota** |

Label “di luar kuota terapi” berarti “di luar kuota terapi”. UI memakai bahasa Indonesia “di luar kuota”. Lima sisa penghentian C-TW ditampilkan pada rincian penghentian paket, tanpa atribusi terapis. Bila implementasi ringkasan menyertakan agregat penghentian, tampilkan subtotal terpisah **5 Hangus penghentian**, sehingga total Hangus seluruh jenis = 6 dan total realisasi per terapis tetap 1. Asumsi penyajian ini mengikuti A5 sampai Q3 dijawab.

Jam kerja Desember TA 180 menit, TB 0. Januari TA 540 menit, TB 300 menit, total 840 menit. Semua tanggal realisasi berada Senin–Jumat, subtotal Sabtu nol. Laporan menunggu B-TW 19 Januari tidak masuk ringkasan. Untuk kiriman berikutnya kapasitas B-TW adalah 2, sedangkan Sisa pada ringkasan tetap 3.

## Urutan seed dan pemeriksaan

1. Siapkan akun, klien, master tarif, kemudian paket sesuai urutan registrasi.
2. Buat jadwal, pembayaran dan realisasi menggunakan operasi yang mempertahankan audit. Proses Ganti, overtime dan penghentian lewat aturan yang sama dengan aplikasi.
3. Simpan kondisi dasar yang cocok dengan angka tabel. Tutup Desember setelah seluruh data Desember lengkap. Januari tetap terbuka. Penolakan koreksi Desember harus bisa diperlihatkan.
4. Gunakan lingkungan uji terisolasi dan ID tetap. Seed ulang tidak menambah transaksi pada data operasional.
5. Varian S1 pada salinan dataset hanya mengubah PAY-A menjadi Rp500.000. Desember A-TW menjadi piutang Rp375.000, uang muka Rp0, sisa 5/8, sisa tagihan Rp1.500.000. Ini persis S1 dengan Januari–Februari digeser ke Desember–Januari.
6. Varian S7 mencoba transfer Rp2.000.000 dengan pembagian Rp1.000.000 + Rp900.000. Harus ditolak tanpa perubahan. Void PAY-B pada salinan sebelum closing mengurangi kas Desember Rp2.000.000, menjadikan piutang Desember B-TW Rp200.000 dan kedua paket Belum Bayar.
7. Varian Hutang terselesaikan memakai salinan kondisi dasar. Ganti B-TW pada 26 Jan ditautkan ke Hutang 12 Jan dan diverifikasi. Pendapatan Januari bertambah Rp225.000, uang muka berkurang Rp225.000, sisa B-TW menjadi 2/4. Riwayat Hutang tetap satu dan berstatus terselesaikan.
8. Setiap varian dimulai dari kondisi dasar baru. Angka varian tidak dijumlahkan ke tabel kondisi dasar.

## Alur demo Fase 3 sekitar sepuluh menit

Admin memperlihatkan dua Adi dan paket lintas bulan (2 menit). Buka Desember dan Januari untuk menelusuri Izin serta Ganti tertaut (2 menit). Terapis A memperlihatkan laporan menunggu tanpa nominal, lalu admin menunjukkan perbedaan Sisa 3 dan kapasitas input 2 (2 menit). Finance membuka alokasi PAY-B dan empat KPI sampai ke paket sumbernya (2 menit). Admin menunjukkan overtime, Evaluasi Rp275.000, penghentian C-TW dan Desember yang sudah ditutup (2 menit).
