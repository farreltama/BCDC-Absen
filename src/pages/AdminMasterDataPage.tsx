import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, UserPlus } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { ActiveBadge } from '../components/StatusBadge';
import { dataService } from '../services/dataService';
import type { Client, Profile, ServiceType, TherapistClient } from '../types/domain';

type MasterTab = 'clients' | 'therapists' | 'services' | 'assignments';

export function AdminMasterDataPage() {
  const [tab, setTab] = useState<MasterTab>('clients');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [assignments, setAssignments] = useState<TherapistClient[]>([]);

  const [newClientName, setNewClientName] = useState('');
  const [newServiceName, setNewServiceName] = useState('');
  const [selectedTherapistId, setSelectedTherapistId] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<{
    kind: 'client' | 'therapist' | 'service'; id: string; value: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const [c, p, s, a] = await Promise.all([
        dataService.listClients(),
        dataService.listProfiles(),
        dataService.listServiceTypes(),
        dataService.listAssignments(),
      ]);
      setClients(c);
      setProfiles(p);
      setServiceTypes(s);
      setAssignments(a);

      const therapists = p.filter((item) => item.role === 'terapis');
      setSelectedTherapistId((prev) =>
        therapists.some((t) => t.id === prev) ? prev : (therapists[0]?.id ?? ''),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data master.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleAddClient(e: FormEvent) {
    e.preventDefault();
    if (!newClientName.trim()) return;
    setActionError(null);
    setBusyKey('add-client');
    try {
      await dataService.createClient(newClientName.trim());
      setNewClientName('');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menambah klien.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleClient(c: Client) {
    setActionError(null);
    setBusyKey(c.id);
    try {
      await dataService.updateClient(c.id, { is_active: !c.is_active });
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengubah status klien.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddService(e: FormEvent) {
    e.preventDefault();
    if (!newServiceName.trim()) return;
    setActionError(null);
    setBusyKey('add-service');
    try {
      await dataService.createServiceType(newServiceName.trim());
      setNewServiceName('');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menambah jenis layanan.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleService(st: ServiceType) {
    setActionError(null);
    setBusyKey(st.id);
    try {
      await dataService.updateServiceType(st.id, { is_active: !st.is_active });
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengubah status layanan.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleTherapist(p: Profile) {
    setActionError(null);
    setBusyKey(p.id);
    try {
      await dataService.updateProfile(p.id, { is_active: !p.is_active });
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengubah status terapis.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleAssignment(therapistId: string, clientId: string, isAssigned: boolean) {
    setActionError(null);
    const key = `${therapistId}:${clientId}`;
    setBusyKey(key);
    try {
      if (isAssigned) {
        await dataService.unassignClient(therapistId, clientId);
      } else {
        await dataService.assignClient(therapistId, clientId);
      }
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui penugasan.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveName(e: FormEvent) {
    e.preventDefault();
    if (!editingName?.value.trim()) {
      setActionError('Nama wajib diisi.');
      return;
    }
    setActionError(null);
    setBusyKey(editingName.id);
    try {
      if (editingName.kind === 'client') {
        await dataService.updateClient(editingName.id, { name: editingName.value.trim() });
      } else if (editingName.kind === 'therapist') {
        await dataService.updateProfile(editingName.id, { display_name: editingName.value.trim() });
      } else {
        await dataService.updateServiceType(editingName.id, { name: editingName.value.trim() });
      }
      setEditingName(null);
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan nama.');
    } finally {
      setBusyKey(null);
    }
  }

  function nameEditor(kind: 'client' | 'therapist' | 'service', id: string, name: string) {
    if (editingName?.kind === kind && editingName.id === id) {
      return (
        <form onSubmit={handleSaveName} className="flex min-w-[210px] flex-wrap gap-2">
          <input
            autoFocus
            aria-label={`Ubah nama ${kind === 'client' ? 'klien' : kind === 'therapist' ? 'terapis' : 'layanan'}`}
            value={editingName.value}
            onChange={(e) => setEditingName({ ...editingName, value: e.target.value })}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm"
          />
          <button type="submit" disabled={busyKey === id} className="rounded-lg bg-teal-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50">Simpan</button>
          <button type="button" onClick={() => setEditingName(null)} className="rounded-lg border border-slate-300 px-2 py-1 text-xs">Batal</button>
        </form>
      );
    }
    return <span className="font-medium text-slate-900">{name}</span>;
  }

  const therapists = profiles.filter((p) => p.role === 'terapis');
  const assignedClientIdsForSelected = new Set(
    assignments.filter((a) => a.therapist_id === selectedTherapistId).map((a) => a.client_id),
  );

  return (
    <div className="space-y-4">
      <div className="page-intro flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 sm:p-7">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Data Master</h2>
          <p className="mt-1 text-sm">
            Kelola klien, terapis, jenis layanan, dan penugasan. Data nonaktif tetap tersimpan di riwayat.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'clients', label: `Klien (${clients.length})` },
            { id: 'therapists', label: `Terapis (${therapists.length})` },
            { id: 'services', label: `Jenis Layanan (${serviceTypes.length})` },
            { id: 'assignments', label: 'Penugasan Klien–Terapis' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === item.id
                ? 'bg-teal-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {actionError ? <ErrorState message={actionError} /> : null}

      {loading ? (
        <LoadingState message="Memuat data master..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : tab === 'clients' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleAddClient}
            className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <input
              aria-label="Nama klien baru"
              type="text"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              placeholder="Nama klien baru..."
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busyKey === 'add-client' || !newClientName.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Tambah Klien
            </button>
          </form>

          {clients.length === 0 ? (
            <EmptyState title="Belum ada data klien" />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Nama Klien</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clients.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3">{nameEditor('client', c.id, c.name)}</td>
                      <td className="px-4 py-3">
                        <ActiveBadge active={c.is_active} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busyKey === c.id}
                          onClick={() => setEditingName({ kind: 'client', id: c.id, value: c.name })}
                          className="mr-2 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ubah nama
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === c.id}
                          onClick={() => void handleToggleClient(c)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {c.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'therapists' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Akun login staf dibuat melalui Supabase Authentication oleh pengelola, lalu profilnya
            ditautkan di tabel <code className="rounded bg-slate-200 px-1">profiles</code>. Admin
            dapat mengaktifkan atau menonaktifkan akses terapis di sini.
          </div>

          {therapists.length === 0 ? (
            <EmptyState title="Belum ada terapis terdaftar" />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Nama Terapis</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {therapists.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3">{nameEditor('therapist', t.id, t.display_name)}</td>
                      <td className="px-4 py-3">
                        <ActiveBadge active={t.is_active} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busyKey === t.id}
                          onClick={() => setEditingName({ kind: 'therapist', id: t.id, value: t.display_name })}
                          className="mr-2 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ubah nama
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === t.id}
                          onClick={() => void handleToggleTherapist(t)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {t.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'services' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleAddService}
            className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <input
              aria-label="Nama jenis layanan baru"
              type="text"
              value={newServiceName}
              onChange={(e) => setNewServiceName(e.target.value)}
              placeholder="Nama jenis layanan baru..."
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busyKey === 'add-service' || !newServiceName.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Tambah Layanan
            </button>
          </form>

          {serviceTypes.length === 0 ? (
            <EmptyState title="Belum ada jenis layanan" />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Jenis Layanan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {serviceTypes.map((st) => (
                    <tr key={st.id}>
                      <td className="px-4 py-3">{nameEditor('service', st.id, st.name)}</td>
                      <td className="px-4 py-3">
                        <ActiveBadge active={st.is_active} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busyKey === st.id}
                          onClick={() => setEditingName({ kind: 'service', id: st.id, value: st.name })}
                          className="mr-2 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ubah nama
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === st.id}
                          onClick={() => void handleToggleService(st)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {st.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {therapists.length === 0 ? (
            <EmptyState title="Belum ada terapis untuk ditugaskan" />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <UserPlus className="h-5 w-5 text-teal-600" />
                <label htmlFor="assign-therapist" className="text-sm font-medium text-slate-700">
                  Pilih Terapis:
                </label>
                <select
                  id="assign-therapist"
                  value={selectedTherapistId}
                  onChange={(e) => setSelectedTherapistId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  {therapists.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.display_name} {!t.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {clients.length === 0 ? (
                <EmptyState title="Belum ada klien" />
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {clients.map((c) => {
                    const isAssigned = assignedClientIdsForSelected.has(c.id);
                    const key = `${selectedTherapistId}:${c.id}`;
                    return (
                      <label
                        key={c.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                          isAssigned
                            ? 'border-teal-300 bg-teal-50/60 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isAssigned}
                            disabled={busyKey === key}
                            onChange={() =>
                              void handleToggleAssignment(selectedTherapistId, c.id, isAssigned)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                          />
                          <span className="font-medium">{c.name}</span>
                        </div>
                        {!c.is_active ? <ActiveBadge active={false} /> : null}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
