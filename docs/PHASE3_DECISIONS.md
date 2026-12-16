# Keputusan terbuka Fase 3

Tabel ini bisa diteruskan langsung ke klinik. Isi kolom **Jawaban** dan **Tanggal**. Selama kosong, aplikasi memakai **rekomendasi sementara**. Acuan aturan: [PHASE3_SPEC.md](PHASE3_SPEC.md).

## Pertanyaan untuk klinik

| No | Pertanyaan | Rekomendasi sementara | Dampak bila jawabannya berbeda | Jawaban | Tanggal |
|---|---|---|---|---|---|
| Q1 | Berapa harga resmi tiap layanan? | — | — | **Terjawab.** Terapi Rp225.000 per sesi, Evaluasi ditagih Rp275.000 per sesi di luar kuota terapi (D1), Konseling Rp300.000 per jam + Rp5.000 per menit. Admin bisa mengubahnya di Pengaturan. | 14 dan 16 Des 2026 |
| Q2 | Berapa menit durasi standar Evaluasi dan setiap berapa sesi Evaluasi berkala dilakukan? | Durasi dan interval diatur admin setelah klinik menentukan angkanya. | Mengubah jadwal dan pengingat Evaluasi berkala. | **Sebagian diputuskan (D1).** Evaluasi ditagih Rp275.000 per sesi, di luar kuota terapi, dihitung jam kerja. Durasi dan frekuensi masih terbuka. | 16 Des 2026 |
| Q3 | Bila klien berhenti di tengah paket dan sisa sesinya hangus, pendapatannya dicatat kapan: di bulan klien berhenti, atau mengikuti tanggal jadwal awal? Apakah terapis tetap dibayar untuk sesi hangus karena berhenti? | Dicatat di bulan klien berhenti. Terapis tidak dihitung jam kerjanya, kecuali admin mencatat Hangus per sesi. | Mengikuti jadwal awal membuat pendapatan tersebar ke beberapa bulan. Bila terapis dibayar, jam kerja dan dasar gaji bertambah. | | |
| Q4 | Bila ada kesalahan di bulan yang sudah ditutup, bolehkah koreksinya muncul di laporan bulan berikutnya dengan catatan "koreksi bulan Januari"? | Ya. Bulan yang ditutup tidak dibuka lagi. Koreksi muncul sebagai adjustment di bulan berjalan. | Bila bulan lama boleh dibuka kembali, perlu izin khusus dan jejak audit pembukaan, dan laporan lama bisa berubah. | | |
| Q5 | Bila admin sudah mencatat kelebihan waktu konseling sebagai overtime, apakah biayanya selalu ditagihkan, atau admin masih boleh membebaskannya? | Admin boleh membebaskan dengan melepas centang "Tagihkan tambahan". | Bila selalu ditagihkan, centang dihapus dan setiap overtime menambah tagihan. | | |
| Q6 | Pada ringkasan absensi, "Sisa" maksudnya sisa sesi dari seluruh paket sampai akhir bulan itu, atau sisa jadwal yang belum jalan di bulan itu saja? | Sisa seluruh paket sampai akhir bulan itu, misalnya "Sisa 6/8". | Bila yang dimaksud sisa jadwal bulan itu, rumus dan angka kolom Sisa berubah. Contoh di gambar permintaan (Hadir 4, Sisa 6/8) belum cocok dengan kedua arti ini. | | |
| Q7 | Apakah sesi Hangus yang dicatat admin (tanpa laporan terapis) ikut dibandingkan di laporan Selisih Terapis? | Ya, ditampilkan dengan label "tanpa laporan terapis". | Bila tidak, baris tersebut dikeluarkan dan selisih terapis mengecil. | | |
| Q8 | Apakah bagian keuangan perlu melihat sesi yang masih menunggu verifikasi, atau cukup yang sudah terverifikasi? | Finance melihat kalender yang sama dengan admin, termasuk tanda sesi menunggu, tanpa tombol aksi. | Bila cukup yang terverifikasi, sesi menunggu disembunyikan dari finance di database. | | |
| Q9 | Aturan "maksimal 2 jam per hari, satu jenis terapi": apakah konseling psikolog dan Evaluasi pada hari yang sama dengan terapi juga dilarang? | Ya, berlaku untuk semua layanan tanpa kecuali. | Bila konseling atau Evaluasi dikecualikan, batas harian perlu daftar pengecualian per layanan. | | |
| Q10 | Seberapa cepat aplikasi ini dibutuhkan: demo Desember memakai versi lama, atau sudah harus mengikuti aturan paket baru? | Demo Desember memakai versi Fase 2 yang dibekukan. Aturan paket mulai operasional Januari 2027 (A1). | — | **Terjawab** lewat A1: demo memakai versi Fase 2 yang dibekukan. | 14 Des 2026 |
| Q11 | Sesi yang sudah diverifikasi "boleh dikoreksi selama masih di bulan yang sama". Maksudnya sampai bulan itu ditutup admin, atau hanya selama kalender masih di bulan itu? | Sampai bulan itu ditutup admin (closing). | Bila hanya selama kalender, mulai tanggal 1 bulan berikutnya koreksi bulan lalu harus lewat adjustment walau belum ditutup. | | |

## Asumsi sementara

Asumsi ini sudah dipakai di aplikasi. Klinik cukup menjawab **setuju** atau menulis perubahannya.

| No | Asumsi | Rekomendasi sementara | Dampak bila berubah | Jawaban | Tanggal |
|---|---|---|---|---|---|
| A1 | Prioritas pertama adalah operasional Januari 2027. Demo Desember memakai versi Fase 2. | Berlaku | — | **Disetujui user** | 14 Des 2026 |
| A2 | Terapis hanya bisa melapor untuk paket aktif yang masih punya sisa. Laporan yang belum diverifikasi ikut dihitung saat mengecek sisa. | Berlaku | Bila laporan menunggu tidak dihitung, kuota bisa terlampaui saat dua terapis mengirim bersamaan. | | |
| A3 | Satu Izin atau Hutang hanya punya satu sesi pengganti. | Berlaku | Bila boleh lebih, satu Izin bisa menghasilkan beberapa Ganti dan aturan kuota perlu dirinci. | | |
| A4 | Mengoreksi tanggal sesi terverifikasi harus tetap di bulan yang sama. Pindah bulan memakai adjustment. | Berlaku | Bila boleh pindah bulan, dua laporan bulanan berubah sekaligus. | | |
| A5 | Saat paket dihentikan, sisa sesi menjadi Hangus, pendapatannya dicatat di bulan berhenti, dan tidak masuk jam kerja terapis. | **Pengecualian sementara yang menyimpang dari aturan umum Hangus = jam kerja**, khusus paket dihentikan, sampai Q3 dijawab | Lihat Q3. | | |
| A6 | Overtime yang dikonfirmasi admin ditagihkan, tetapi admin masih boleh membebaskannya. | Berlaku sampai Q5 dijawab | Lihat Q5. | | |
| A7 | Evaluasi dibeli sebagai paket Evaluasi tersendiri (Rp275.000 per unit), tidak memakai kuota terapi, dan dihitung jam kerja. | **Diputuskan melalui D1** | Perubahan memengaruhi tagihan, pendapatan dan kuota. | Menggantikan asumsi Evaluasi gratis. Q2 tersisa durasi standar dan frekuensi berkala. | 16 Des 2026 |
| A8 | Koreksi setelah closing muncul sebagai adjustment di bulan berjalan. Bulan yang ditutup tidak dibuka lagi. | Berlaku sampai Q4 dijawab | Lihat Q4. | | |
| A9 | Finance melihat kalender absensi yang sama dengan admin, hanya baca, termasuk sesi menunggu. | Berlaku sampai Q8 dijawab | Lihat Q8. | | |
| A10 | Tingkat kehadiran = (Hadir + Ganti) ÷ (Hadir + Ganti + Izin + Hutang + Hangus) dalam bulan itu. | Berlaku | Grafik kehadiran di Dashboard (Gelombang 2) berubah. | | |
| A11 | Selisih Terapis = jam catatan admin − jam laporan terapis. Positif berarti admin mencatat lebih banyak. | Berlaku | Bila dibalik, hanya tanda plus/minus yang berubah. | | |
| A12 | Simulasi Portal Terapis hanya tampilan baca untuk admin, tanpa masuk sebagai terapis. | Berlaku | Bila admin perlu bertindak atas nama terapis, dibutuhkan fitur penyamaran yang berisiko audit. | | |
| A13 | Sesi yang dihapus terapis sebelum diverifikasi tetap tercatat di riwayat. | Berlaku | Bila dihapus permanen, jejak audit hilang. | | |
| A14 | Data lama tanpa paket tidak dibuang. Data itu muncul di panel "Perlu dihubungkan ke paket". | Berlaku | Bila dibuang, riwayat 2026 hilang dari laporan. | | |

## Asumsi tambahan dari Product

| No | Asumsi | Rekomendasi sementara | Dampak bila berubah | Jawaban | Tanggal |
|---|---|---|---|---|---|
| P1 | Terapis boleh melihat jadwal awal di mana dia ditunjuk sebagai terapis (tanggal, klien, durasi), tanpa nominal. | Berlaku | Bila tidak boleh, portal terapis tidak menampilkan jadwal sama sekali. | | |
| P2 | Terapis mengirim Ganti tanpa tautan. Admin wajib menautkan ke Izin/Hutang sebelum verifikasi. | **Diputuskan melalui D2** | Mengubah alur portal dan pemeriksaan sebelum verifikasi. | Verifikasi Ganti tanpa tautan ditolak. | 16 Des 2026 |
| P3 | Export Excel dan Google Sheets hanya untuk admin. Finance boleh membaca jam kerja dan Selisih Terapis. | Berlaku | Bila finance perlu export, tombol dan izinnya ditambahkan. | | |
| P4 | Batas harian 120 menit ikut menghitung sesi yang masih menunggu, tetapi tidak menghitung sesi yang sudah dihapus. | Berlaku | Bila sesi menunggu tidak dihitung, dua kiriman bersamaan bisa melewati 120 menit. | | |

## Keputusan user

| No | Keputusan | Akibat di aplikasi | Tanggal |
|---|---|---|---|
| D1 | Evaluasi dibeli sebagai **paket Evaluasi tersendiri** (layanan E, Rp275.000 per unit, kuota = jumlah Evaluasi yang dibeli). Mencatat Evaluasi pada paket terapi atau konseling **ditolak server** (`EVALUATION_PACKAGE_REQUIRED`). Evaluasi tidak mengurangi kuota paket terapi dan tetap dihitung jam kerja. | Admin membuat paket E sebelum mencatat Evaluasi. Server menolak Evaluasi pada paket lain dengan `EVALUATION_PACKAGE_REQUIRED`. Durasi standar dan frekuensi berkala tetap menunggu Q2. | 16 Des 2026, ditegaskan 17 Des 2026 |
| D2 | Terapis mengirim Ganti tanpa tautan. Admin wajib menautkannya ke Izin atau Hutang sebelum verifikasi. | Verifikasi Ganti tanpa tautan ditolak. | 16 Des 2026 |
