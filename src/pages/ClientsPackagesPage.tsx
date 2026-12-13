import { useCallback, useMemo, useState } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, useResource } from '../components/Clinic';
import { formatDateId } from '../utils/recap';

type StatusFilter = 'aktif' | 'nonaktif' | 'semua';

/**
 * Daftar klien. Paket, tagihan, dan pembayaran per paket (PHASE3_SPEC R3, R9)
 * ditambahkan setelah tipe dan layanan paket dari fase3/backend tersedia.
 */
export function ClientsPackagesPage({ canEdit = false }: { canEdit?: boolean }) {
  const { data, feedback } = useResource(
    useCallback(() => Promise.all([dataService.listClients(), dataService.listProfiles(), dataService.listAssignments()]), []),
  );
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('aktif');

  const rows = useMemo(() => {
    if (!data) return [];
    const [clients, profiles, assignments] = data;
    const needle = search.trim().toLowerCase();
    return clients
      .filter((c) => (status === 'semua' ? true : status === 'aktif' ? c.is_active : !c.is_active))
      .filter((c) => !needle || c.name.toLowerCase().includes(needle))
      .map((c) => ({
        client: c,
        therapists: assignments
          .filter((a) => a.client_id === c.id)
          .map((a) => profiles.find((p) => p.id === a.therapist_id)?.display_name)
          .filter(Boolean) as string[],
      }));
  }, [data, search, status]);

  if (!data) return feedback;

  return (
    <section className="space-y-4">
      <Intro title="Klien & Paket">
        <p className="mt-1 text-sm">
          {canEdit ? 'Daftar klien.' : 'Daftar klien (hanya baca).'} Paket, tagihan, dan pembayaran per paket menyusul.
        </p>
      </Intro>
      <div className="clinic-filters">
        <label>
          Cari klien
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nama klien..." />
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
            <option value="semua">Semua</option>
          </select>
        </label>
      </div>
      {rows.length === 0 ? (
        <NoRows />
      ) : (
        <ul className="space-y-2">
          {rows.map(({ client, therapists }) => (
            <li key={client.id} className="clinic-item">
              <strong>{client.name}</strong>
              {!client.is_active && <span className="ml-2 text-xs text-slate-500">Nonaktif</span>}
              <p className="text-sm text-slate-600">
                Terdaftar {formatDateId(client.created_at.slice(0, 10))} ·{' '}
                {therapists.length ? therapists.join(', ') : 'Belum ada terapis ditugaskan'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
