# Catatan rekonsiliasi tampilan Finance (Gelombang 1)

Branch `fase3/finance-rekonsiliasi`, dibuat dari `integrasi-fase3` (174c973). Rumus akuntansi **tidak diubah**. Yang diubah adalah tampilan, saldo awal, rekonsiliasi, validasi data baru, dan buku besar. Migrasi baru: `0007_finance_reconciliation.sql`, `0008_adjustment_and_future_guards.sql`, `0009_client_ledger_by_month.sql`.

## Keputusan

| # | Keputusan | Alasan | Alternatif yang tidak dipilih |
|---|---|---|---|
| 1 | Saldo awal = posisi per paket di akhir bulan sebelumnya, dengan `max(0, …)` yang sama seperti saldo akhir. | Saldo awal bulan M harus identik dengan saldo akhir bulan M−1 (diuji). | Menghitung saldo awal dari total klien. Ditolak karena akan menetting antar paket. |
| 2 | Adjustment lama tanpa paket tetap masuk kartu Kas/Diakui, tetapi rekonsiliasi hanya memakai mutasi paket. Nominal tanpa paket ditampilkan terpisah (`unlinked_*`). Disetujui user di Langkah 1. | KPI lama tidak berubah, dan rekonsiliasi tetap jujur (selisih selalu 0). | (a) Mengeluarkannya dari kartu, yang mengubah angka lama. (b) Memasukkannya ke rekonsiliasi, yang membuat selisih ≠ 0 selamanya. |
| 3 | Rumus rekonsiliasi: Piutang awal − DdM awal + Diakui − Kas = Piutang akhir − DdM akhir, dihitung di database (`reconciliation.difference`). | Semua perhitungan tetap di database. UI hanya menampilkan dan memberi peringatan bila selisih ≠ 0. | Menghitung di UI. |
| 4 | Kartu baru "Sisa Tagihan Paket" = Σ `remaining_billing`, berlabel saldo dengan keterangan "Info penagihan, bukan piutang akuntansi". | Angka kontrak − bayar sering disangka piutang. | Menyembunyikannya. |
| 5 | `pending_sessions` = sesi pending, tidak dihapus, dengan `service_date` di bulan M. | Hanya sesi bulan itu yang bisa mengubah angka bulan itu. | Menghitung semua pending lintas bulan. |
| 6 | **Semua** adjustment baru wajib punya paket, termasuk `target_type='other'` (pada jenis ini `p_target_id` = ID paket). Error baru `ADJUSTMENT_PACKAGE_REQUIRED`. Constraint `CHECK (package_id is not null) NOT VALID`. | Tujuannya agar tidak ada lagi nominal di luar saldo paket. Jalur `other` tanpa paket di UI adalah sumber utamanya. | Hanya mewajibkan untuk `payment`/`package`. Ditolak karena `other` tetap bisa membuat data tanpa paket. |
| 7 | UI adjustment: pilihan "Tanpa paket" dihapus. Paket wajib dipilih dan dikirim sebagai `target_type='package'`. | Sejalan dengan keputusan 6. | — |
| 8 | Admin ditolak `FUTURE_SERVICE_DATE` untuk hadir/ganti/hangus dengan `service_date` > hari ini (Asia/Jakarta). Aturannya dipasang sebagai trigger baru `phase3_admin_future_guard` yang hanya aktif untuk admin aktif (JWT). | Berlaku untuk semua jalur (record, correct, verify, link) tanpa mengedit migrasi lama. Terapis sudah diatur di 0004. | Mengubah setiap RPC. Itu butuh edit fungsi lama dan lebih rawan. |
| 9 | Guard hanya mengecek saat tanggal, kode, status, atau penghapusan berubah. | Baris lama bertanggal masa depan tidak tersentuh kecuali diubah. Mengoreksi ke tanggal ≤ hari ini selalu boleh. | Mengecek setiap update. Itu akan memblokir koreksi durasi pada data lama. |
| 10 | Izin/hutang untuk admin tetap seperti sekarang. **Perilaku saat ini:** admin boleh mencatat izin/hutang bertanggal masa depan (tidak ada cek tanggal selain tanggal valid dan aturan bulan/paket). Terapis tidak bisa mencatat izin/hutang sama sekali (`INVALID_ATTENDANCE_CODE`). | Keputusan user. | — |
| 11 | Seed `phase3_fixture.sql` menonaktifkan `phase3_admin_future_guard` hanya di dalam transaksinya, lalu menyalakannya lagi. | Fixture sengaja memuat Januari 2027 sebagai data uji masa depan. Cara ini sama dengan yang sudah dipakai seed untuk guard terapis. | Mengubah tanggal fixture, yang akan mengubah semua angka dokumen. |
| 12 | `report_client_ledger(p_client_id, p_month date default null)`. Versi 1 argumen di-drop. Isinya hanya event sebelum akhir M, dikelompokkan per paket dengan saldo awal (event sebelum M), mutasi M, saldo berjalan, saldo akhir, receivable/deferred per paket, dan total klien. `p_month` null berarti seluruh riwayat. | Saldo akhir per paket = Piutang/DdM laporan bulanan (diuji). Default parameter menjaga pemanggil lama. | Membuat fungsi baru dengan nama lain. Itu menambah kontrak. |
| 13 | UI buku besar: per paket ada judul (layanan, bulan mulai, kuota), baris saldo awal, mutasi bulan, dan baris saldo akhir (Debit/Kredit bulan). Riwayat sebelum bulan dilipat di "Riwayat sebelum …", dan subtotal klien di bawah. | Bisa dicocokkan langsung dengan tabel per paket tanpa banjir baris lama. | Menampilkan seluruh riwayat terbuka. |
| 14 | `src/types/database.ts` disunting manual hanya pada entri `report_client_ledger` (`"p_month"?: string`), mengikuti format CLI 3.7.0. | Docker tidak berjalan di mesin ini, dan disk C sempit. CI `gen:types` yang memverifikasi. | Menjalankan `supabase start` lokal. |
| 15 | Nama field uang baru dimasukkan ke `MONEY_FIELD_NAMES` (`receivable_open`, `deferred_open`, `opening_net`, `closing_net`, `unlinked_*`, `opening_balance`, `closing_balance`). `difference` tidak dimasukkan karena juga dipakai untuk menit. | Pagar kerahasiaan terapis. Fungsi laporan tetap hanya untuk admin/finance (`phase3_require_staff`). | — |

## Query untuk Supabase hosted (hanya SELECT, dijalankan user di SQL Editor)

```sql
-- (1) Adjustment lama tanpa paket (tidak diubah oleh migrasi; tampil terpisah di rekonsiliasi)
select a.id, a.effective_month, a.referenced_month, a.target_type, a.target_id,
  a.amount_delta, a.reason, a.created_at, pr.username as dibuat_oleh
from public.adjustments a
left join public.profiles pr on pr.id = a.created_by
where a.package_id is null
order by a.effective_month, a.created_at;
```

```sql
-- (2) Sesi verified hadir/ganti/hangus bertanggal setelah hari ini (Asia/Jakarta)
select s.id, c.name as klien, s.service_date, s.attendance_code, s.status,
  s.verified_at, pv.username as diverifikasi_oleh, b.session_value
from public.sessions s
join public.clients c on c.id = s.client_id
left join public.profiles pv on pv.id = s.verified_by
left join public.session_billing b on b.session_id = s.id
where s.deleted_at is null and s.status = 'verified'
  and s.attendance_code in ('hadir','ganti','hangus')
  and s.service_date > (now() at time zone 'Asia/Jakarta')::date
order by s.service_date;
```

Perbaikannya lewat UI: admin mengoreksi tanggal ke tanggal sebenarnya (≤ hari ini) atau menghapus sesi. Mengubah tanggal ke tanggal lain di masa depan akan ditolak.

## Urutan deploy yang aman

1. User: `npx supabase migration list --linked` untuk memastikan 0001–0005 tercatat. 0006 mungkin belum tercatat, karena grant manual tidak mencatat migrasi. 0006 idempoten, jadi aman diterapkan ulang.
2. User: `npx supabase db push --linked`, yang menerapkan 0006 (bila perlu), 0007, 0008, dan 0009.
3. Setelah itu baru merge/push `integrasi-fase3`, yaitu deploy UI.

**Apakah UI baru aman bila jalan sebelum `db push`?** Sebagian.
- Kartu KPI tetap tampil. Saldo awal akan kosong (`undefined`), dan baris rekonsiliasi disembunyikan karena UI memeriksa `reconciliation` sebelum merender.
- **Buku besar akan gagal** (RPC `report_client_ledger` dengan `p_month` belum ada) dan menampilkan pesan error.
- Form adjustment tetap bekerja.
- Jadi **jangan** deploy UI sebelum `db push`.

**Sebaliknya (DB baru, UI lama):**
- Laporan bulanan tetap jalan, karena field tambahan diabaikan.
- Modal buku besar UI lama akan error, karena bentuk data berubah dari array menjadi objek.
- Adjustment "Tanpa paket" ditolak `ADJUSTMENT_PACKAGE_REQUIRED`.
- Karena itu, deploy UI **segera** setelah `db push`.

## Angka seed Desember 2026 (dari PGlite)

Saldo awal: Piutang Rp0, DdM Rp0. Mutasi: Diakui Rp1.275.000, Kas Rp4.900.000. Saldo akhir: Piutang Rp0, DdM Rp3.625.000. Sisa Tagihan Paket: Rp1.100.000. Rekonsiliasi: 0 − 0 + 1.275.000 − 4.900.000 = −3.625.000, selisih 0. Sesi pending: 0.
