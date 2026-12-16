# Dokumentasi Proses Pengembangan BCDC-Absen

Dokumen ini merangkum **cara proyek ini dikerjakan**: siapa mengerjakan apa, urutan kerja, aturan yang berlaku, keputusan yang sudah diambil, status terakhir, dan langkah berikutnya. Aturan bisnis lengkap ada di [PHASE3_SPEC.md](PHASE3_SPEC.md). Dokumen ini tidak mengulangnya.

Terakhir diperbarui: 16 Desember 2026.

---

## 1. Ringkasan proyek

| Hal | Isi |
|---|---|
| Tujuan | Menggantikan absensi manual Excel di klinik BCDC. Terapis menginput sesi, admin memverifikasi, finance mencatat pembayaran, dan admin melihat rekap serta keuangan bulanan. |
| Repo | `github.com/farreltama/BCDC-Absen` (**privat** sejak 14 Des 2026) |
| Repo lama | `github.com/AttendanceBCDC/Attendance-BCDC` (Firebase). Hanya referensi; jangan diubah. |
| Teknologi | React + TypeScript + Vite (front-end), Supabase (Postgres, Auth, RLS, Edge Function), hosting Vercel |
| Peran | Admin, Terapis, Finance |
| Target | Demo Desember 2026 memakai versi Fase 2 yang dibekukan. Operasional Januari 2027 memakai Fase 3. |

### Dokumen sumber

| Dokumen | Fungsi | Lokasi |
|---|---|---|
| PRD BCDC (PDF) | Kebutuhan produk dan harga per sesi | Lampiran chat, **tidak** disimpan di repo |
| Aturan Bisnis BCDC (PDF) | Koreksi dan tambahan atas PRD; acuan terbaru bila bertentangan | Lampiran chat, **tidak** disimpan di repo |
| TRD website lama | Belum dilampirkan | — |
| `docs/PHASE3_SPEC.md` | Spesifikasi resmi Fase 3 (R1–R16, rumus, asumsi) | cabang `fase3/product` |
| `docs/PHASE3_DECISIONS.md` | Pertanyaan untuk klinik (Q), asumsi (A, P), keputusan (D) | cabang `fase3/product` |
| `docs/PHASE3_ACCEPTANCE.md` | Skenario uji penerimaan dengan angka konkret | cabang `fase3/product` |
| `docs/UI_REFERENCE.md` | Sketsa menu dan halaman per peran | cabang `fase3/product` |
| `supabase/README.md` | Kontrak database: tabel, view, RPC, kode error, ERD | cabang `fase3/database` |
| `docs/QA_REPORT.md` | Checklist QA dan prosedur migrasi hosted | cabang `integrasi-fase3` |

---

## 2. Riwayat fase

| Fase | Isi | Status |
|---|---|---|
| Fase 1 (MVP) | Login, data klien/terapis, input sesi, verifikasi admin, rekap bulanan | Selesai (`integrasi-absensi`) |
| Fase 2 | Login username, akun dibuat admin lewat Edge Function, peran finance, kode Hadir/Izin/Ganti/Hutang/Hangus, grid Absensi Bulanan, notifikasi | Selesai dan terintegrasi di `integrasi-fase2`. Build demo dibekukan di `demo-fase2`. |
| Fase 3 | Paket klien dan kuota, tarif terkunci, pembayaran dibagi ke beberapa paket, akuntansi akrual (Kas Masuk, Pendapatan Diakui, Piutang, Diterima di Muka), Hutang sebagai kewajiban klinik, batas 2 jam/hari, closing bulan dan adjustment, kerahasiaan nominal dari terapis | **Gelombang 1 sedang dikerjakan** |
| Fase 3 Gelombang 2 | Grafik, Selisih Terapis, export Excel, Google Sheets, Simulasi Portal Terapis | Menunggu lampu hijau user |

---

## 3. Struktur kerja: lima chat per area

Pekerjaan dibagi ke lima chat T3. Masing-masing punya **worktree** (folder) dan **cabang** sendiri, supaya tidak saling menimpa.

| Chat | Tanggung jawab | Worktree | Cabang | Model |
|---|---|---|---|---|
| Product & Business Rules | Spesifikasi, keputusan, skenario uji, sketsa UI | `D:\BCDC-wt-product` | `fase3/product` | GPT-6 Astra, medium |
| Database & RLS | Migrasi SQL, RLS, RPC, view, tes database | `D:\BCDC-wt-database` | `fase3/database` | GPT-6.2 Sol, medium |
| Back-end | Tipe domain, aturan hitung murni, adaptor Supabase, pesan error | `D:\BCDC-wt-backend` | `fase3/backend` | Claude Sonnet 5.5, medium |
| Front-end | Halaman, navigasi per peran, form | `D:\BCDC-wt-frontend` | `fase3/frontend` | Claude Sonnet 5.5, medium |
| Run, Deploy & QA | CI, penggabungan, uji kerahasiaan, Preview Vercel | `D:\BCDC-wt-qa` | `integrasi-fase3` | Claude Haiku 5.5, medium |
| Main (koordinator) | Membagi tugas, meneruskan pesan antar-chat, audit lintas cabang, bicara dengan user | `D:\BCDC` | — | — |

**Aturan model:** user meminta model **tidak tinggi** (tanpa Opus) dan **tidak boleh diganti** oleh chat mana pun. Pernah terjadi model berpindah sendiri ke Opus setelah run GPT gagal karena limit. Bila hal itu terlihat, Main menghentikan run, mengembalikan model lewat konfigurasi thread, lalu mengirim ulang tugas.

---

## 4. Alur kerja

```
Product (spesifikasi final)
   │  kirim SHA ke semua chat
   ▼
Database (migrasi 0004 + tes)  ──►  Back-end (sesuaikan nama, gen:types)  ──►  Front-end (halaman)
   │                                     │                                          │
   └──────────────── semua kirim SHA ke QA dan Main ───────────────────────────────┘
                                         ▼
                 QA: merge berurutan product → database → backend → frontend
                     lalu typecheck, tes, build, uji kerahasiaan, Preview
```

1. **Satu sumber spesifikasi:** `fase3/product`. Setiap chat lain me-merge cabang ini ke cabangnya sendiri, bukan membaca dari folder lain.
2. **Kontrak database lebih dulu.** Back-end memakai nama tabel, view, RPC, dan kode error persis seperti di `supabase/README.md`. Setelah migrasi ada, `npm run gen:types` membuat tipe TypeScript dari database, sehingga salah nama ketahuan saat build.
3. **Pesan SHA.** Setelah commit dan tes lulus, setiap chat mengirim SHA commit lewat `t3_thread_send` ke chat berikutnya, ke QA, dan ke Main.
4. **QA hanya me-merge SHA yang diumumkan resmi**, bukan commit yang kebetulan terlihat di cabang.

### Aturan bersama

- Hanya chat **QA** yang boleh push, dan hanya cabang `integrasi-fase3`, setelah semua pemeriksaan lulus.
- **Tidak ada** merge ke `main` dan **tidak ada** deploy production tanpa perintah eksplisit user.
- Migrasi `0004` **tidak boleh** diterapkan ke proyek Supabase demo Fase 2 (asumsi A1).
- Jangan pernah menaruh service-role key atau secret di front-end atau di chat. Kredensial diminta lewat form privat.
- Cache dan file sementara disimpan di Disk D.
- Folder lokal `.agents/`, `skills-lock.json`, dan `supabase/.temp/` dikecualikan lewat `.git/info/exclude` dan tidak boleh ikut commit.
- Hemat token. Laporan akhir mengikuti format bagian 9 di `PHASE3_SPEC.md`.

---

## 5. Keputusan yang sudah diambil

| No | Keputusan | Sumber | Tanggal |
|---|---|---|---|
| — | Bangun ulang dari nol; Supabase + React + Vercel | User | 7 Des |
| A1 | Demo Desember memakai Fase 2 yang dibekukan; Fase 3 untuk operasional Januari | User | 14 Des |
| Q1 | Harga di PRD adalah harga **per sesi** (Terapi Rp225.000, Evaluasi Rp275.000, Konseling Rp300.000/jam + Rp5.000/menit) | User | 14 Des |
| — | Repo GitHub dijadikan privat | User | 14 Des |
| D1 | Evaluasi ditagih Rp275.000 per sesi, **tidak** memakai kuota paket terapi, tetap dihitung jam kerja | Usulan Main, disetujui user | 16 Des |
| D2 | Terapis mengirim Ganti tanpa tautan; admin **wajib** menautkannya ke Izin/Hutang sebelum verifikasi (error `GANTI_NOT_LINKED`) | Usulan Main, disetujui user | 16 Des |
| — | `fase3/product` menjadi satu-satunya sumber spesifikasi | Usulan Main, disetujui user | 16 Des |

Pertanyaan yang masih menunggu jawaban klinik (Q2–Q11) dan asumsi sementara (A2–A14, P1–P4) ada di `PHASE3_DECISIONS.md`. Tabel itu bisa langsung diteruskan ke klinik. Yang paling memengaruhi angka: **Q2** (durasi dan frekuensi Evaluasi), **Q3** (Hangus karena klien berhenti), dan **Q6** (arti "Sisa").

---

## 6. Status per 16 Desember 2026

| Cabang | Commit | Status |
|---|---|---|
| `fase3/product` | `e069be2` | Spesifikasi final, D1 dan D2 sudah masuk |
| `fase3/database` | `14cb07d` | Spesifikasi sudah di-merge. Migrasi `0004_phase3_packages.sql`, `phase3_preflight.sql`, dan tes database **sedang ditulis, belum di-commit** |
| `fase3/backend` | `b4f0248` | Sudah sesuai kontrak README; 164/164 tes, build lulus. `gen:types` menunggu 0004 |
| `fase3/frontend` | `d91df60` | Tugas 1–7 selesai, termasuk input Evaluasi; 174/174 tes, build lulus. **Belum pernah dilihat di layar** karena mode demo tidak mendukung Fase 3 |
| `integrasi-fase3` | `717a604` | Spesifikasi sudah masuk; CI dan job uji kerahasiaan lokal sudah disiapkan; menunggu SHA Database |

Belum ada yang di-push untuk Fase 3. `main` belum disentuh.

---

## 7. Hal yang masih terbuka

| Hal | Kenapa penting | Siapa |
|---|---|---|
| **Proyek Supabase untuk Fase 3** | Proyek lama `agnpumpzrxvcgbabafrq` tidak bisa dijangkau (16 Des), kemungkinan dijeda oleh paket gratis. Tanpa proyek, tampilan dan koneksi Fase 3 tidak bisa diuji. Saran: proyek baru, region Singapura, didaftarkan dengan email klinik. | User |
| **Docker Desktop** | `gen:types` dan uji kerahasiaan dengan Supabase lokal butuh Docker. Tanpa Docker, keduanya hanya berjalan di GitHub Actions. | User |
| Migrasi `0004` | Kunci semua langkah berikutnya | Database |
| Konfirmasi kebutuhan Front-end di 0004 | Akses baca terapis dan finance, kolom resign terapis (R12), kode error `THERAPIST_RESIGNED` dan `GANTI_NOT_LINKED` | Database |
| Jawaban klinik Q2–Q11 | Aturan uang dan jam kerja | User → klinik |
| TRD website lama | Pembanding desain teknis | User (opsional) |

---

## 8. Rencana deploy (hasil diskusi 16 Des)

Teknologi sekarang dinilai **sudah cukup** untuk klinik. Data BCDC bersifat relasional (klien, paket, sesi, pembayaran, closing) dan cocok dengan Postgres. Firebase dan Oracle ditimbang dan tidak disarankan: Firebase sulit untuk laporan dan kerahasiaan per kolom, dan Oracle terlalu rumit. Mengganti platform berarti menulis ulang Fase 2 dan 3.

Yang perlu disiapkan sebelum dipakai klinik:

1. **Supabase Pro** (± US$25/bulan) untuk operasional: tidak dijeda dan ada backup harian. Paket gratis cukup untuk pengembangan saja.
2. **Hosting:** Vercel Hobby hanya untuk penggunaan non-komersial. Pilihannya Vercel Pro (± US$20/bulan per anggota) atau Cloudflare Pages (paket gratis boleh untuk bisnis).
3. **Data sensitif:** data terapi anak dilindungi UU PDP. Gunakan region Singapura, batasi akun admin, dan siapkan persetujuan orang tua. Konsultasikan dengan pihak yang paham regulasi.
4. **Akun platform atas nama klinik:** Supabase, hosting, GitHub, dan domain.
5. **Uji pemulihan backup** minimal sekali sebelum go-live.
6. **Penanggung jawab perawatan** yang jelas.
7. **Masa uji coba** 1–2 bulan dengan Excel tetap berjalan sebagai cadangan.

Perkiraan biaya: ± US$25/bulan (Supabase Pro + Cloudflare Pages) sampai ± US$45/bulan (Supabase Pro + Vercel Pro), ditambah domain. Harga perlu dicek ulang sebelum berlangganan.

---

## 9. Pelajaran dari proses sejauh ini

| Masalah | Akibat | Perbaikan yang sudah diterapkan |
|---|---|---|
| Cabang area tidak berangkat dari cabang spesifikasi | Ada dua versi spesifikasi; tambahan audit tidak terlihat chat lain | `fase3/product` jadi satu sumber; semua chat me-merge |
| Back-end menebak nama sebelum Database selesai | Empat ketidakcocokan (tarif, sesi admin, `clinic_settings`, kode error) | Kontrak README jadi acuan; `gen:types` ditambahkan |
| README menyebut file migrasi yang belum ada | Membingungkan pembaca | README hanya boleh menyebut file yang ada |
| Model berpindah ke Opus saat limit GPT habis | Boros biaya, melanggar keputusan user | Model dikunci ulang; Main memeriksa model sebelum mengirim tugas |
| Banyak run gagal dalam hitungan detik | Token terbuang | Kirim ulang hanya setelah limit pulih |
| Laporan chat kadang memakai informasi basi | QA sempat melaporkan konflik yang sudah selesai | Main memeriksa ulang klaim dengan `git` sebelum meneruskan |

---

## 10. Cara melanjutkan pekerjaan

- **Cek posisi semua cabang:**
  ```bash
  git worktree list
  for b in fase3/product fase3/database fase3/backend fase3/frontend integrasi-fase3; do
    echo "$b $(git log -1 --format='%h %s' $b)"; done
  ```
- **Tes dan build** (di worktree mana pun): `npm test` dan `npm run build`, memakai Node 22.
- **Membuat tipe dari database** (butuh Docker dan 0004): `npm run gen:types`.
- **Uji kerahasiaan nominal:** `npm run qa:confidentiality`, dengan kredensial `QA_*` atau Supabase lokal.
- **Menghubungi chat lain:** kirim pesan singkat berisi SHA dan tugas. Sebutkan cabang, worktree, batasan push/deploy, dan "jangan ubah model".
