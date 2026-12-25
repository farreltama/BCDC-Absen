import type { DeletePreview } from '../types/domain';
import { MONTH_NAMES_ID } from './recap';

const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** Konfirmasi hapus: nama harus diketik lengkap. Huruf besar dan spasi ganda diabaikan. */
export const matchesDeleteName = (typed: string, name: string) => plain(typed) !== '' && plain(typed) === plain(name);

/** Rincian riwayat yang ikut terhapus, tanpa baris yang nol. `closed`: nama bulan tertutup yang terdampak. */
export function deleteSummary(preview: DeletePreview): { items: string[]; closed: string } {
  const items = (
    [
      [preview.packages, 'paket beserta tagihannya'],
      [preview.sessions, 'sesi absensi'],
      [preview.schedules, 'jadwal'],
      [preview.payments, 'pembayaran'],
    ] as const
  )
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${count} ${label}`);
  const closed = preview.closed_months
    .map((m) => `${MONTH_NAMES_ID[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`)
    .join(', ');
  return { items, closed };
}
