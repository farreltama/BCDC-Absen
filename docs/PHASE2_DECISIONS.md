# Keputusan lanjutan untuk BCDC

Pegangan pada kolom tengah dapat dipakai untuk demo. Keputusan final bagian A tetap berlaku sampai BCDC menyetujui revisi. [Spesifikasi bersama](PHASE2_SPEC.md)

| Pertanyaan untuk klinik | Rekomendasi sementara | Dampak jika diubah |
|---|---|---|
| Bagaimana Hutang dilunasi dan dihubungkan dengan sesi asal? | Catat sebagai terlaksana dan hitung nilai jasanya sekali. Tunda pencocokan pelunasan sampai ada contoh transaksi. | Memerlukan relasi antarsesi dan aturan pencegah hitung ganda. |
| Apakah harga kelak berlaku per hari? | Fase 2 menetapkan harga per sesi. Jika dua sesi sah terjadi pada satu hari, masing-masing memakai harga tersimpan. | Harga harian akan memerlukan aturan agregasi dan transisi periode. |
| Bagaimana paket SPP dan status Lunas/Cicilan ditentukan? | Catat kas aktual. Minta contoh paket, periode dan alokasi pembayaran sebelum memberi label pelunasan. | Mempengaruhi tagihan, alokasi, status, dan laporan. |
| Apakah cuti memindahkan hak sesi ke bulan berikutnya? | Tunda carry-over sampai contoh lintas bulan disetujui. | Mengubah saldo paket, jadwal dan rekonsiliasi. |
| Perlukah pembatasan baru untuk Ganti? | Saat ini keputusan final mengizinkan terapis memilih Ganti. Pertahankan sambil mengumpulkan contoh sesi pengganti. | Pembatasan baru perlu revisi form, aturan akses server dan uji. |
| Apakah pola mingguan memenuhi variasi jadwal klien? | Pakai model mingguan yang disepakati, termasuk kedua tanggal batas. Minta contoh jadwal bergantian atau pengecualian satu hari. | Model pengecualian hanya diperlukan jika pola nyata belum terwakili. |
| Apakah rekap perlu subtotal Sabtu? | Grid sudah mengelompokkan Sabtu. Pertahankan satu total rekap bulanan sampai admin mengonfirmasi subtotal. | Jika diminta, subtotal dan rincian perlu filter hari yang sama. |
| Kolom dan format export Excel apa yang dipakai saat tutup bulan? | Minta satu contoh kosong dan identitas pembacanya sebelum menyepakati format. | Menentukan lembar, urutan kolom, filter dan izin ekspor. |
| Berapa batas input mundur, durasi maksimum dan pembulatan? | Catat menit aktual bulat. Pertahankan aturan minimum per kode. Tunda batas tambahan sampai klinik memberi rentang dan pengecualian. | Mempengaruhi input terlambat, sesi panjang, validasi dan audit. |
| Bagaimana kalender libur nasional memengaruhi jadwal? | Terus tampilkan pola mingguan. Minta sumber kalender dan kebijakan klinik sebelum menandai hari libur. | Menentukan pengecualian jadwal, tanpa otomatis menghasilkan Izin atau Hangus. |
| Bagaimana membaca tanda Selisih? | Untuk demo gunakan Nilai Jasa dikurangi Uang Masuk. Positif berarti jasa lebih besar dari kas bulan tagihan. Tampilkan rumus di samping angka. | Jika klinik memilih urutan sebaliknya, balik tanda secara konsisten di UI, laporan dan uji. |
| Siapa boleh membatalkan sesi salah kirim atau membuka kembali sesi terverifikasi? | Koreksi selama menunggu. Pertahankan sesi terverifikasi hanya-baca sampai ada aturan otorisasi dan audit. | Perubahan sesudah verifikasi bisa mengubah laporan periode sebelumnya. |
| Layanan dan harga mana yang berlaku saat operasional? | Minta daftar resmi per layanan dari klinik sebelum Januari. Harga demo hanya contoh. | Admin mengisi master operasional. Riwayat yang sudah diverifikasi memakai harga tersimpan. |
