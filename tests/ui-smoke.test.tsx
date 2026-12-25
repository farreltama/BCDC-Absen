// Tes render untuk grafik Dashboard (Gelombang 2). Mode demo menolak Fase 3 dan Docker tidak selalu ada,
// jadi komponen presentasi dirender di Node dengan data batas. Memeriksa: tidak ada NaN/undefined di SVG,
// bulan tanpa sesi tidak digambar sebagai 0%, dan warna bukan satu-satunya penanda (legenda memuat kode).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ServiceDonut, TrendChart } from '../src/components/Charts';
import { DeleteDialog, HistoryConfirm } from '../src/components/DeleteDialog';
import { matchesDeleteName } from '../src/utils/deleteName';
import { trendSeries } from '../src/utils/charts';
import type { AttendanceTrendPoint, ServiceHoursRow } from '../src/types/domain';

const point = (month: string, hadir = 0, ganti = 0, izin = 0, hutang = 0, hangus = 0): AttendanceTrendPoint =>
  ({ month, hadir, ganti, izin, hutang, hangus });
const bad = /NaN|undefined|Infinity|\bnull\b/;
const svgOf = (html: string) => html.match(/<svg[\s\S]*?<\/svg>/)?.[0] ?? '';

describe('TrendChart', () => {
  // Rate: 83.3, kosong, 100, 0, kosong, 50. Garis terputus di bulan kosong; Jan dan Jun berdiri sendiri.
  const series = trendSeries([
    point('2026-07-01', 4, 1, 1), point('2026-08-01'), point('2026-09-01', 3), point('2026-10-01', 0, 0, 2, 1),
    point('2026-11-01'), point('2026-12-01', 1, 0, 1),
  ]);
  const html = renderToStaticMarkup(<TrendChart series={series} />);

  it('tidak menghasilkan nilai tak valid di SVG atau tabel', () => {
    expect(html).not.toMatch(bad);
  });
  it('bulan tanpa sesi bukan 0%: garis putus dan teks "tidak ada sesi"', () => {
    expect(series.map((p) => p.rate)).toEqual([83.3, null, 100, 0, null, 50]);
    expect(svgOf(html)).toContain('Agu tidak ada sesi');
    expect(svgOf(html)).toContain('Nov tidak ada sesi');
    expect((svgOf(html).match(/<path /g) ?? []).length).toBe(3); // [Jul] [Sep, Okt] [Des]
    expect((svgOf(html).match(/<circle /g) ?? []).length).toBe(4); // satu titik per bulan berisi
  });
  it('tabel angka memuat setiap bulan dan "-" untuk bulan kosong', () => {
    const rows = html.match(/<tbody>[\s\S]*<\/tbody>/)?.[0] ?? '';
    expect((rows.match(/<tr>/g) ?? []).length).toBe(6);
    expect((rows.match(/<td class="num">-<\/td>/g) ?? []).length).toBe(2);
    expect(rows).toContain('83.3%');
    expect(rows).toContain('0%'); // 0% nyata (ada sesi, tidak ada yang hadir) tetap tampil
  });
  it('satu bulan saja dan tanpa data tidak menghasilkan NaN', () => {
    expect(renderToStaticMarkup(<TrendChart series={trendSeries([point('2026-12-01', 2)])} />)).not.toMatch(bad);
    expect(renderToStaticMarkup(<TrendChart series={[]} />)).not.toMatch(bad);
  });
});

describe('ServiceDonut', () => {
  const row = (code: string, minutes: number): ServiceHoursRow =>
    ({ service_type_id: `id-${code}`, code, name: `Layanan ${code}`, minutes, sessions: minutes ? 1 : 0 });

  it('menampilkan pesan kosong tanpa jam kerja, termasuk bila semua menit 0', () => {
    for (const rows of [[], [row('TW', 0), row('OT', 0)]]) {
      const html = renderToStaticMarkup(<ServiceDonut rows={rows} />);
      expect(html).toContain('Belum ada jam kerja terverifikasi bulan ini.');
      expect(html).not.toContain('<svg');
    }
  });
  it('legenda memuat kode, jam, dan persen sehingga warna bukan satu-satunya penanda', () => {
    const html = renderToStaticMarkup(<ServiceDonut rows={[row('TW', 135), row('OT', 90), row('E', 60), row('SI', 0)]} />);
    expect(html).not.toMatch(bad);
    expect((html.match(/<li>/g) ?? []).length).toBe(3); // layanan 0 menit tidak muncul
    for (const code of ['TW', 'OT', 'E']) expect(html).toContain(`<strong>${code}</strong>`);
    expect(html).toContain('4 j 45 m'); // total 135 + 90 + 60 = 285 menit
    expect(html).toContain('2 j 15 m · 47.4%');
    expect(html).toMatch(/aria-label="Jam kerja per layanan: TW 2 j 15 m, OT 1 j 30 m, E 1 j"/);
  });
  it('satu layanan = satu cincin penuh', () => {
    const html = renderToStaticMarkup(<ServiceDonut rows={[row('TW', 60)]} />);
    const C = 2 * Math.PI * 52;
    expect(html).toContain(`stroke-dasharray="${C} 0"`);
    expect(html).toContain('100%');
  });
  it('tujuh layanan: warna berulang tetapi tiap layanan tetap punya baris legenda sendiri', () => {
    const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c, i) => row(c, 60 + i));
    const html = renderToStaticMarkup(<ServiceDonut rows={rows} />);
    expect(html).not.toMatch(bad);
    expect((html.match(/<li>/g) ?? []).length).toBe(7);
    const shares = [...html.matchAll(/· ([0-9.]+)%/g)].map((m) => Number(m[1]));
    expect(shares.reduce((a, b) => a + b, 0)).toBeGreaterThan(99.5);
    expect(shares.reduce((a, b) => a + b, 0)).toBeLessThan(100.5);
  });
});

describe('DeleteDialog', () => {
  it('memperingatkan bahwa data hilang dan mengunci tombol sampai nama diketik', () => {
    const html = renderToStaticMarkup(
      <DeleteDialog what="Klien" name="Klien Kertas" effect="Ikut hilang." remove={async () => {}} onClose={() => {}} done={() => {}} />,
    );
    expect(html).toContain('tidak bisa dikembalikan');
    expect(html).toContain('Ketik “Klien Kertas” untuk melanjutkan');
    expect(html).toMatch(/<button type="submit" class="primary danger" disabled="">Hapus permanen<\/button>/);
  });
  it('hanya menerima nama lengkap; huruf besar dan spasi ganda diabaikan', () => {
    expect(matchesDeleteName(' klien  kertas ', 'Klien Kertas')).toBe(true);
    for (const typed of ['', ' ', 'Klien', 'Klien Kertas 2']) expect(matchesDeleteName(typed, 'Klien Kertas')).toBe(false);
    expect(matchesDeleteName('', '')).toBe(false);
  });
});

describe('Konfirmasi ulang hapus beserta riwayat', () => {
  const preview = { packages: 2, sessions: 11, schedules: 0, payments: 3, closed_months: ['2026-10-01', '2026-11-01'] };
  it('merinci yang ikut hilang, menyebut bulan tertutup, dan mengunci tombol sampai disetujui', () => {
    const html = renderToStaticMarkup(<HistoryConfirm preview={preview} remove={async () => {}} done={() => {}} />);
    expect(html).toContain('2 paket beserta tagihannya');
    expect(html).toContain('11 sesi absensi');
    expect(html).toContain('3 pembayaran');
    expect(html).not.toContain('0 jadwal');
    expect(html).toContain('Oktober 2026, November 2026');
    expect(html).toMatch(/<button type="submit" class="primary danger" disabled="">Ya, hapus beserta riwayatnya<\/button>/);
  });
  it('tetap memperingatkan bila hitungannya nol (data hanya tercatat sebagai pembuat)', () => {
    const none = { packages: 0, sessions: 0, schedules: 0, payments: 0, closed_months: [] };
    const html = renderToStaticMarkup(<HistoryConfirm preview={none} remove={async () => {}} done={() => {}} />);
    expect(html).toContain('akan hilang selamanya');
    expect(html).not.toContain('sudah ditutup');
  });
});
