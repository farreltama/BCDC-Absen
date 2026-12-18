# Checklist UAT Gelombang 2 Fase 3

Untuk build `fase3/gelombang2` (digabung dengan `fase3/finance-rekonsiliasi`). Acuan: [CATATAN_GELOMBANG2.md](CATATAN_GELOMBANG2.md) (21 keputusan) dan [PHASE3_SPEC.md](PHASE3_SPEC.md) §6. Checklist Gelombang 1 (akun, closing, pembayaran, kerahasiaan) ada di `UAT_GELOMBANG1.md` dan tidak diulang di sini.

Pemeriksaan di bawah adalah uji **manual di layar**. Logika angkanya sudah dibuktikan tes otomatis (lihat §8). Yang tidak bisa dibuktikan tes: tampilan sebenarnya, ukuran di HP, dan perilaku Excel/Google Sheets.

## 0. Syarat sebelum mulai

1. **Migrasi 0010, 0011, 0012 sudah diterapkan** ke proyek Supabase uji (selain 0007–0009 dari rekonsiliasi). Tanpa 0010 grafik gagal dimuat, tanpa 0011 Simulasi Portal tidak menampilkan notifikasi, tanpa 0012 pengingat Evaluasi gagal. Urutan: `db push` dulu, baru deploy tampilan.
2. **Data fiktif saja.** Nama klien berakhiran "Contoh", telepon `0800-0000-00xx`. Sandi tidak ditulis di dokumen, chat, atau tangkapan layar.
3. **Tanggal.** Terapis tidak bisa mengirim sesi bertanggal setelah hari ini, dan sejak 0008 admin juga tidak bisa mencatat atau memverifikasi Hadir/Ganti/Hangus bertanggal masa depan. Pakai tanggal **sampai hari ini** (Okt–Des 2026). Sesi seed bertanggal Januari 2027 tidak bisa diverifikasi sebelum tanggalnya tiba.
4. **Perangkat.** Setiap baris diuji di **laptop** (lebar ≥1280 px) dan **HP** (atau mode perangkat 390 px).
5. **Bukti.** Isi kolom Bukti (jam uji, ID sesi, atau nama berkas tangkapan layar). `[x]` tanpa bukti dianggap belum lulus.
6. **Closing bersifat permanen.** Jangan men-closing bulan di proyek ini kecuali sengaja menguji.

### 0.1 Data awal yang disarankan (satu kali, Desember 2026)

Terapis A dan B, klien **Citra Contoh** dan **Dara Contoh**, tiap klien satu paket TW 8 sesi mulai Desember, dan satu paket Evaluasi (E) 1 unit untuk Citra. Catat sesi pada tanggal 1–19 Desember (Senin–Sabtu). Sertakan: satu sesi **Hadir 60 menit**, satu **Hadir 45 menit** hari Sabtu, satu **Izin**, satu **Hutang**, satu **Hangus** oleh admin untuk terapis B, satu sesi dengan durasi **dikoreksi admin** (60 → 45), dan dua sesi biasa yang dibiarkan **menunggu**.

## 1. Dashboard: grafik (admin, finance)

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| G1 | Tren kehadiran | Buka Dashboard, pilih Desember 2026. | Kartu "Tren kehadiran": 6 bulan berakhir Desember. Teks keterangan menyebut "Hadir + Ganti dibagi semua hasil sesi terverifikasi". | [ ] | [ ] | |
| G2 | Bulan tanpa sesi | Lihat bulan yang tidak punya sesi terverifikasi. | Titik tidak digambar dan garis **terputus**. Teks aksesibilitas/tabel menyebut "tidak ada sesi", **bukan 0%**. | [ ] | [ ] | |
| G3 | Rumus kehadiran | Klik "Lihat angka" pada grafik tren. | Setiap bulan: Hadir+Ganti, Semua hasil, Kehadiran. Hitung manual satu bulan: (Hadir+Ganti) ÷ (Hadir+Ganti+Izin+Hutang+Hangus). Bulan kosong menampilkan "-". 0% hanya bila ada sesi tetapi tidak ada yang hadir. | [ ] | [ ] | |
| G4 | Angka cocok dengan Absensi | Bandingkan jumlah Hadir/Izin/Ganti/Hutang/Hangus bulan terpilih di tabel dengan Absensi → Ringkasan (total). | Sama. Sesi menunggu tidak dihitung di keduanya. | [ ] | [ ] | |
| G5 | Jam kerja per layanan | Lihat donat "Jam kerja per layanan". | Legenda memuat **kode layanan**, jam, dan persen (warna bukan satu-satunya penanda). Total di tengah = jumlah jam di legenda. Layanan 0 menit tidak muncul. | [ ] | [ ] | |
| G6 | Total jam cocok | Jumlahkan jam per terapis di bagian "jam kerja" (§2) dengan total donat. | Sama persis. | [ ] | [ ] | |
| G7 | Bulan kosong | Pilih bulan tanpa data (mis. Juni 2027 bila diizinkan, atau bulan sebelum paket pertama). | Donat menampilkan "Belum ada jam kerja terverifikasi bulan ini." Tidak ada angka NaN atau grafik rusak. | [ ] | [ ] | |
| G8 | Tampilan HP | Buka Dashboard di 390 px. | Grafik tidak terpotong, teks tidak bertumpuk, tabel angka bisa digulir. | — | [ ] | |
| G9 | Hak akses | Masuk sebagai terapis. | Terapis tidak melihat grafik atau menu Dashboard admin. | [ ] | [ ] | |

## 2. Jam kerja dan Selisih Terapis (admin, finance hanya membaca)

Rumus: **Selisih = catatan admin − laporan terapis** (A11). Hangus dari admin berlabel "Tanpa laporan terapis" dan ikut dibandingkan (Q7 belum dijawab klinik).

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| S1 | Jam kerja per terapis | Dashboard → bagian jam kerja. | Kolom Senin–Jumat dan Sabtu per terapis. Kolom **Minggu hanya muncul bila ada menit** (sesi Minggu tidak hilang). | [ ] | [ ] | |
| S2 | Aturan menit | Hitung manual satu terapis dari sesi terverifikasi. | Hadir/Ganti = durasi aktual. Hangus = durasi jadwal. **Izin dan Hutang = 0.** Evaluasi dihitung. | [ ] | [ ] | |
| S3 | Selisih koreksi | Pada sesi A yang dikoreksi 60 → 45, lihat Selisih terapis A. | Selisih **−15** (catatan admin 45, laporan terapis 60). Tanda +/− tampil dan rumus tertulis di layar. | [ ] | [ ] | |
| S4 | Selisih Hangus admin | Pada Hangus 60 menit yang dicatat admin untuk terapis B. | Baris berlabel **"Tanpa laporan terapis"**, selisih **+60** untuk terapis tersebut. | [ ] | [ ] | |
| S5 | Finance hanya membaca | Masuk sebagai finance. | Bagian terlihat, tanpa tombol ubah. | [ ] | [ ] | |
| S6 | Terapis tidak melihat | Masuk sebagai terapis A. | Tidak ada jam kerja atau Selisih terapis lain, tidak ada rupiah. | [ ] | [ ] | |

## 3. Export Excel dan CSV (hanya admin)

Lokasi: **Keuangan → Laporan**. Lima lembar: *Ringkasan, Absensi, Sesi, Keuangan Paket, Jam & Selisih Terapis*. Nama berkas: `BCDC-laporan-<tahun>-<bulan>.xlsx`. **Format belum divalidasi klinik** (spesifikasi §6): catat usulan perubahan kolom di kolom Bukti.

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| E1 | Hanya admin | Cek Keuangan → Laporan sebagai admin, lalu finance. | Tombol "Export Excel (5 lembar)" dan "CSV untuk Google Sheets" **hanya** untuk admin. | [ ] | [ ] | |
| E2 | Unduh dan buka | Tekan Export Excel untuk Desember 2026, buka di **Microsoft Excel**. | Berkas terbuka tanpa peringatan perbaikan. Lima lembar berurutan sesuai daftar di atas. | [ ] | — | |
| E3 | Buka di aplikasi lain | Buka berkas yang sama di **Google Sheets** (File → Impor) dan **LibreOffice**. | Terbuka dengan lima lembar dan isi sama. (Pengembang hanya menguji Excel. Catat bila ada perbedaan.) | [ ] | — | |
| E4 | Angka sama dengan layar | Lembar *Ringkasan* vs kartu Keuangan bulan itu. | Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka, Sisa Tagihan, saldo awal, dan **Selisih rekonsiliasi = 0** sama. | [ ] | — | |
| E5 | Total dari server | Lembar *Keuangan Paket*, baris Total. | Total = ringkasan di layar. **Boleh berbeda** dari jumlah baris paket bila ada adjustment tanpa paket (keputusan 4). | [ ] | — | |
| E6 | Format | Lihat kolom rupiah, judul, lebar kolom. | Angka berformat "Rp" dan bisa dijumlahkan Excel (bukan teks). Baris judul beku pada lembar bertabel. Angka negatif berwarna merah. | [ ] | — | |
| E7 | Teks tidak jadi rumus | Buat klien fiktif bernama `=1+1` dan satu lagi `+cmd`, catat satu sesi untuk masing-masing, ekspor, lihat lembar *Sesi*/*Absensi*. | Nama muncul **apa adanya sebagai teks**. Tidak ada angka 2, tidak ada peringatan keamanan Excel. | [ ] | — | |
| E8 | CSV | Tekan "CSV untuk Google Sheets". | Berkas ZIP berisi 5 CSV. Impor satu ke Google Sheets (File → Impor): huruf beraksen terbaca benar. Sel teks berawalan `= + - @` tidak menjadi rumus. | [ ] | — | |
| E9 | Label CSV berapostrof | Lihat lembar Ringkasan hasil impor CSV. | Label "+ Pendapatan Diakui" dan "= Piutang − DdM akhir" **tampil dengan apostrof di depan** (`'+ …`). Ini perilaku yang diketahui (pengaman rumus), catat sebagai kosmetik. | [ ] | — | |
| E10 | Bulan kosong dan bulan ditutup | Ekspor bulan tanpa data, lalu bulan yang sudah di-closing. | Berkas tetap terbentuk. Baris "Status bulan" menyebut "Ditutup <tanggal>" untuk bulan closing, dan sesi menunggu dihitung di "Sesi menunggu verifikasi". | [ ] | — | |
| E11 | Gagal dengan pesan | Putuskan koneksi internet, tekan Export. | Muncul pesan galat dalam bahasa Indonesia, tombol aktif kembali. | [ ] | [ ] | |

## 4. Simulasi Portal Terapis (admin, hanya baca)

Lokasi: **Pengaturan → Simulasi Portal Terapis**. Finance dan terapis tidak punya menu Pengaturan.

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| P1 | Pilih terapis | Pilih terapis A. | Tiga bagian: Input Sesi, Sesi Saya, Notifikasi. Hanya klien yang ditugaskan kepada A. | [ ] | [ ] | |
| P2 | Paket di Input Sesi | Lihat paket tiap klien. | Hanya paket aktif yang masih bersisa kuota, dengan "Durasi standar … menit" dan satuan tagih. | [ ] | [ ] | |
| P3 | Tanpa nominal | Periksa seluruh layar simulasi. | **Tidak ada "Rp" atau angka uang.** "Kelebihan 15 menit" tanpa rupiah. | [ ] | [ ] | |
| P4 | Jaringan | DevTools → Network, pilih terapis, buka tiap respons. | Permintaan simulasi hanya membawa kolom aman terapis. Tidak ada tarif, tagihan, pembayaran, `session_value`, atau `unit_price`. | [ ] | — | |
| P5 | Hanya baca | Cari tombol aksi. | Tidak ada tombol kirim, edit, hapus, atau tandai dibaca. Pemilih terapis satu-satunya kontrol. | [ ] | [ ] | |
| P6 | Sesi hanya milik terapis | Bandingkan "Sesi Saya" dengan sesi terapis B. | Sesi B tidak muncul di simulasi A. | [ ] | [ ] | |
| P7 | Notifikasi | Koreksi satu sesi A (60 → 45) lalu buka Notifikasi di simulasi. | Muncul "Sesi dikoreksi admin" dengan perubahan sebelum → sesudah, **tanpa nominal**. | [ ] | [ ] | |
| P8 | Tidak menandai dibaca | Setelah P7, masuk sebagai terapis A. | Notifikasi masih **belum dibaca** (admin tidak bisa menandai dibaca atas nama terapis). | [ ] | [ ] | |
| P9 | Finance tidak melihat notifikasi | Masuk sebagai finance. | Finance tidak punya akses ke notifikasi terapis. | [ ] | [ ] | |

## 5. Pengingat Evaluasi (admin, finance)

Lokasi: kartu **Pengingat Evaluasi** di Dashboard. Aturan sementara (Q2 belum dijawab klinik): **Akhir paket** dan **Berkala** (hanya bila interval diisi).

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| V1 | Akhir paket | Habiskan kuota satu paket TW (mis. paket kecil 2 sesi, kedua sesi terverifikasi ≤ 90 hari lalu), tanpa Evaluasi. | Klien muncul dengan lencana **Akhir paket**, jumlah di judul kartu bertambah, dan teks "Paket TW sudah habis (sesi terakhir …). Belum ada Evaluasi sesudahnya." | [ ] | [ ] | |
| V2 | Belum ada paket Evaluasi | Klien V1 tanpa paket E. | Langkah berikutnya meminta **membuat paket Evaluasi** (D1: Evaluasi paket tersendiri). Sisa unit Evaluasi 0. | [ ] | [ ] | |
| V3 | Sudah beli paket | Buat paket E 1 unit untuk klien itu. | Langkah berikutnya berubah menjadi "Ada 1 sisa paket Evaluasi. Jadwalkan dan catat Evaluasi." Pengingat masih tampil. | [ ] | [ ] | |
| V4 | Pengingat hilang | Catat sesi Evaluasi pada paket E (tanggal ≥ sesi terakhir paket TW). | Klien **hilang** dari daftar. | [ ] | [ ] | |
| V5 | Data lama tidak mengganggu | Cari klien yang paketnya selesai **lebih dari 90 hari** lalu. | Tidak muncul (batas 90 hari). | [ ] | [ ] | |
| V6 | Interval berkala | Pengaturan → Pengaturan Klinik: isi interval Evaluasi, mis. 3. Catat 3 sesi Hadir/Ganti terverifikasi pada klien dengan paket berkuota. | Klien muncul dengan lencana **Berkala** dan teks "3 sesi dan belum pernah dievaluasi. Aturan klinik: setiap 3 sesi." (atau "… sejak Evaluasi <tanggal>" bila pernah dievaluasi). Kosongkan interval: pengingat Berkala hilang. | [ ] | [ ] | |
| V7 | Tidak otomatis | Setelah pengingat muncul. | Sistem **tidak** membuat paket atau sesi Evaluasi sendiri. | [ ] | [ ] | |
| V8 | Kosong | Saat tidak ada klien yang perlu dievaluasi. | "Tidak ada klien yang perlu dievaluasi saat ini." | [ ] | [ ] | |
| V9 | Hak akses | Masuk sebagai terapis. | Terapis tidak melihat kartu ini. Isi kartu tanpa rupiah. | [ ] | [ ] | |

## 6. Verifikasi massal (admin)

Lokasi: **Absensi → Perlu verifikasi**. Hanya sesi biasa yang ikut: tanpa kelebihan menit, Ganti sudah tertaut, punya paket, dan bulannya belum ditutup.

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| B1 | Tombol muncul | Siapkan ≥ 2 sesi menunggu biasa. | Tertulis "n sesi biasa siap diverifikasi" dan tombol "Verifikasi n sesi". | [ ] | [ ] | |
| B2 | Sesi tertentu tidak ikut | Tambahkan: sesi dengan kelebihan menit, Ganti tanpa tautan, sesi di bulan yang sudah di-closing. | Ketiganya **tidak** dihitung di n. Teks menyebut "k sesi lain perlu dicek satu per satu". | [ ] | [ ] | |
| B3 | Konfirmasi dua langkah | Tekan "Verifikasi n sesi". | Muncul "Ya, verifikasi n sesi" dan "Batal". "Batal" membatalkan tanpa perubahan. | [ ] | [ ] | |
| B4 | Hasil | Tekan "Ya, verifikasi". | "n sesi terverifikasi." Daftar menunggu berkurang. Pendapatan Diakui bulan itu naik sesuai nilai sesi (cek di Keuangan). | [ ] | [ ] | |
| B5 | Gagal sebagian | Sertakan sesi bertanggal masa depan yang ditulis lama (bila ada) atau ubah data sehingga satu sesi ditolak. | Yang gagal dilaporkan ("m sesi gagal: <pesan>"), sisanya tetap terverifikasi. | [ ] | [ ] | |
| B6 | Sesi tidak tersentuh | Sesi yang tidak ikut (B2) setelah verifikasi massal. | Masih berstatus menunggu dan tetap bisa diperiksa satu per satu. | [ ] | [ ] | |
| B7 | Kelebihan menit tidak lepas | Verifikasi satu sesi konseling dengan kelebihan menit secara manual. | Pilihan "tagihkan tambahan" tetap muncul dan tidak otomatis dilepas oleh verifikasi massal. | [ ] | [ ] | |
| B8 | Hak akses | Masuk sebagai finance dan terapis. | Tidak ada tombol verifikasi massal. | [ ] | [ ] | |

## 7. Sisa desain v2 (admin dan finance)

| # | Pemeriksaan | Langkah | Hasil yang diharapkan | Laptop | HP | Bukti |
|---|---|---|---|---|---|---|
| D1 | Periode bersama | Ganti bulan di Dashboard, lalu buka Absensi, lalu Keuangan. | Bulan yang sama dipakai di semua halaman. Berpindah halaman tidak mengembalikan ke bulan ini. | [ ] | [ ] | |
| D2 | Kartu vs bulan lalu | Lihat kartu Kas Masuk dan Pendapatan Diakui. | Tertera **nilai bulan lalu apa adanya**, cocok dengan laporan bulan lalu. Tidak ada persen selisih yang dihitung di layar. Bila gagal dimuat, baris itu hilang tanpa merusak kartu. | [ ] | [ ] | |
| D3 | Label Mutasi/Saldo | Lihat kartu Keuangan. | Kas dan Diakui berlabel **Mutasi**. Piutang, Diterima di Muka, Sisa Tagihan Paket berlabel **Saldo per akhir bulan**. | [ ] | [ ] | |
| D4 | Rekonsiliasi | Lihat blok Rekonsiliasi. | Piutang awal − DdM awal + Diakui − Kas = Piutang akhir − DdM akhir, **selisih 0**. Bila selisih ≠ 0, peringatan "Tidak seimbang" tampil. | [ ] | [ ] | |
| D5 | Adjustment wajib paket | Buat adjustment di bulan yang sudah ditutup. | Harus memilih satu paket. Tidak ada pilihan "Tanpa paket". Tanpa paket ditolak (`ADJUSTMENT_PACKAGE_REQUIRED`). | [ ] | [ ] | |
| D6 | Buku besar per paket | Keuangan → buku besar satu klien, pilih bulan. | Per paket: saldo awal, mutasi bulan, saldo akhir. Saldo akhir sama dengan Piutang/DdM paket itu di laporan bulanan. Subtotal klien tampil. | [ ] | [ ] | |

## 8. Pemetaan ke tes otomatis

| Area | Dicakup tes otomatis | Masih perlu UAT manual |
|---|---|---|
| Rumus kehadiran A10, bulan kosong = null | `src/utils/charts.test.ts:8`, `:14` | G1–G4 (tampilan dan kecocokan dengan Absensi) |
| Irisan donat | `src/utils/charts.test.ts:26`, `:33`, `:42` | G5–G7 |
| Render grafik tanpa NaN, garis putus, legenda berkode | `tests/ui-smoke.test.tsx` | G8 (HP) |
| Jam per layanan = jam per terapis | `tests/database-gelombang2.test.ts:65` | G6 |
| Tren kosong, panjang, rentang | `tests/database-gelombang2.test.ts:81` | G2 |
| RPC baru: terapis ditolak, finance boleh | `tests/database-gelombang2.test.ts:96`; probe QA (anon tidak punya hak execute) | G9, S5, S6 |
| Tanpa nominal di laporan baru | `tests/database-gelombang2.test.ts:107`, `:182` | S6, P3, V9 |
| Jam Weekday/Sabtu/Minggu, tanda Selisih | `src/utils/hours.test.ts:5`, `:14` | S1–S4 |
| Penulis XLSX: sel angka/teks, tanpa rumus, ZIP valid | `src/utils/xlsx.test.ts:25`, `:38`; QA memvalidasi dengan exceljs dan openpyxl | E2, E3 (Excel, Google Sheets, LibreOffice) |
| Pemetaan lima lembar, angka dari server | `src/utils/exportWorkbook.test.ts:73`, `:78` | E4–E6 |
| CSV dan penetral rumus | `src/utils/csv.test.ts:11`; `src/utils/exportWorkbook.test.ts:116` | E7–E9 |
| Simulasi: tanpa kolom uang, data milik terapis | `src/utils/portalSimulation.test.ts:71`, `:79`, `:85` | P1–P6 |
| Kebijakan notifikasi admin, finance, terapis | `tests/database-gelombang2.test.ts:113` | P7–P9 |
| Pengingat Evaluasi: akhir paket, 90 hari, berkala | `tests/database-gelombang2.test.ts:138`; `src/utils/evaluation.test.ts` | V1–V8 |
| Penyaring sesi biasa untuk verifikasi massal | `src/utils/calendar.test.ts:62` | B1–B8 |
| KPI lama tidak berubah | `tests/phase3-seed.test.ts` (Des dan Jan) | D3, D4 |

## 9. Temuan audit yang perlu diketahui penguji

| # | Temuan | Keparahan | Catatan untuk UAT |
|---|---|---|---|
| T1 | Label CSV "+ Pendapatan Diakui" dan "= Piutang − DdM akhir" tampil dengan apostrof di depan setelah diimpor. | Rendah (kosmetik) | Lihat E9. |
| T2 | CSV tidak membuang karakter kontrol (XLSX membuangnya). | Rendah | Tidak berdampak pada rumus. |
| T3 | Teks berisi karakter CR di tengah berubah menjadi LF setelah dibaca parser XML. | Rendah | Tidak berdampak pada keamanan. |
| T4 | Tombol export hanya disembunyikan dari finance di tampilan. Finance tetap bisa memanggil RPC laporan yang sama (hak baca). | Info | Tidak ada data tambahan yang bocor. |
| T5 | Sesi pending seed 19 Jan 2027 tidak bisa diverifikasi admin sampai tanggalnya (`FUTURE_SERVICE_DATE`). | Sedang (hanya demo) | Pakai sesi bertanggal ≤ hari ini. |
