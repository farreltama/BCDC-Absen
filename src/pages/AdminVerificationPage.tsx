import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Pencil, RefreshCw, X } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { SessionStatusBadge } from '../components/StatusBadge';
import { dataService } from '../services/dataService';
import type { Client, Profile, ServiceType, SessionStatus, SessionWithDetails } from '../types/domain';
import { formatDateId, formatMinutes, getMonthDateRange, MONTH_NAMES_ID } from '../utils/recap';

export function AdminVerificationPage({
  initialYear,
  initialMonth,
}: {
  initialYear?: number;
  initialMonth?: number;
}) {
  const now = new Date();
  const [year, setYear] = useState<number>(initialYear ?? now.getFullYear());
  const [month, setMonth] = useState<number>(initialMonth ?? now.getMonth() + 1);
  const [filterByMonth, setFilterByMonth] = useState<boolean>(
    initialYear !== undefined && initialMonth !== undefined,
  );
  const [statusFilter, setStatusFilter] = useState<SessionStatus | 'all'>('pending');

  const [sessions, setSessions] = useState<SessionWithDetails[]>([]);
  const [therapists, setTherapists] = useState<Profile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Edit modal state
  const [editing, setEditing] = useState<SessionWithDetails | null>(null);
  const [editTherapistId, setEditTherapistId] = useState('');
  const [editClientId, setEditClientId] = useState('');
  const [editServiceTypeId, setEditServiceTypeId] = useState('');
  const [editServiceDate, setEditServiceDate] = useState('');
  const [editDuration, setEditDuration] = useState('');

  useEffect(() => {
    if (initialYear !== undefined && initialMonth !== undefined) {
      setYear(initialYear);
      setMonth(initialMonth);
      setFilterByMonth(true);
      setStatusFilter('pending');
    }
  }, [initialYear, initialMonth]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const range = filterByMonth ? getMonthDateRange(year, month) : undefined;
      const [sessionRows, profileRows, clientRows, serviceRows] = await Promise.all([
        dataService.listSessions({
          startDate: range?.startDate,
          nextMonthStartDate: range?.nextMonthStartDate,
          status: statusFilter === 'all' ? undefined : statusFilter,
        }),
        dataService.listProfiles(),
        dataService.listClients(),
        dataService.listServiceTypes(),
      ]);
      setSessions(sessionRows);
      setTherapists(profileRows.filter((p) => p.role === 'terapis'));
      setClients(clientRows);
      setServiceTypes(serviceRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat antrean verifikasi.');
    } finally {
      setLoading(false);
    }
  }, [filterByMonth, year, month, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openEdit(session: SessionWithDetails) {
    setActionError(null);
    setEditing(session);
    setEditTherapistId(session.therapist_id);
    setEditClientId(session.client_id);
    setEditServiceTypeId(session.service_type_id);
    setEditServiceDate(session.service_date);
    setEditDuration(String(session.duration_minutes));
  }

  async function handleSaveCorrection(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setActionError(null);

    const parsedDuration = Number(editDuration);
    if (!Number.isInteger(parsedDuration) || parsedDuration <= 0) {
      setActionError('Durasi harus bilangan bulat positif (menit).');
      return;
    }

    setBusyId(editing.id);
    try {
      await dataService.correctSession({
        session_id: editing.id,
        expected_updated_at: editing.updated_at,
        therapist_id: editTherapistId,
        client_id: editClientId,
        service_type_id: editServiceTypeId,
        service_date: editServiceDate,
        duration_minutes: parsedDuration,
      });
      setEditing(null);
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan koreksi.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerify(session: SessionWithDetails) {
    setActionError(null);
    setBusyId(session.id);
    try {
      await dataService.verifySession(session.id, session.updated_at);
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memverifikasi sesi.');
    } finally {
      setBusyId(null);
    }
  }

  const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-4">
      <div className="page-intro flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 sm:p-7">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Verifikasi & Koreksi Sesi</h2>
          <p className="mt-1 text-sm">
            Periksa dan koreksi sesi berstatus Menunggu verifikasi sebelum memverifikasi ke rekap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={filterByMonth}
              onChange={(e) => setFilterByMonth(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Filter bulan
          </label>

          {filterByMonth ? (
            <>
              <select
                aria-label="Bulan"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {MONTH_NAMES_ID.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Tahun"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </>
          ) : null}

          <select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SessionStatus | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="pending">Menunggu verifikasi</option>
            <option value="verified">Terverifikasi (hanya-baca)</option>
            <option value="all">Semua status</option>
          </select>

          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
        </div>
      </div>

      {actionError && !editing ? <ErrorState message={actionError} onRetry={() => void loadData()} /> : null}

      {loading ? (
        <LoadingState message="Memuat antrean verifikasi..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="Tidak ada sesi pada antrean ini"
          description={
            statusFilter === 'pending'
              ? 'Semua sesi pada filter yang dipilih sudah diverifikasi atau belum ada input baru.'
              : 'Coba ubah filter bulan atau status.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Terapis</th>
                  <th className="px-4 py-3">Klien</th>
                  <th className="px-4 py-3">Layanan</th>
                  <th className="px-4 py-3">Durasi</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {formatDateId(s.service_date)}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{s.therapist_name}</td>
                    <td className="px-4 py-3 text-slate-800">{s.client_name}</td>
                    <td className="px-4 py-3 text-slate-700">{s.service_type_name}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {formatMinutes(s.duration_minutes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <SessionStatusBadge status={s.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {s.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => openEdit(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Koreksi
                          </button>
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => void handleVerify(s)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {busyId === s.id ? 'Memproses...' : 'Verifikasi'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {s.verified_by_name ? `Oleh ${s.verified_by_name}` : 'Hanya-baca'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="correction-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 id="correction-title" className="text-base font-semibold text-slate-900">Koreksi Sesi</h3>
                <p className="text-xs text-slate-500">
                  Menyimpan koreksi tetap mempertahankan status Menunggu verifikasi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Tutup pemeriksaan sesi"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCorrection} className="space-y-4">
              {actionError ? <ErrorState message={actionError} /> : null}
              <div>
                <label className="block text-xs font-medium text-slate-700">Terapis</label>
                <select
                  value={editTherapistId}
                  onChange={(e) => setEditTherapistId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {therapists.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.display_name} {!t.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Klien</label>
                <select
                  value={editClientId}
                  onChange={(e) => setEditClientId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {!c.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Jenis Layanan</label>
                <select
                  value={editServiceTypeId}
                  onChange={(e) => setEditServiceTypeId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {serviceTypes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} {!st.is_active ? '(Nonaktif)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal Layanan</label>
                  <input
                    type="date"
                    value={editServiceDate}
                    onChange={(e) => setEditServiceDate(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Durasi (menit)</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={editDuration}
                    onChange={(e) => setEditDuration(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyId === editing.id}
                  className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {busyId === editing.id ? 'Menyimpan...' : 'Simpan Koreksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
