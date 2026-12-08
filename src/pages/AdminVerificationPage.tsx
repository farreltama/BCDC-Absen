import { SessionActions } from '../components/SessionActions';
import { uiError, years } from '../utils/ui';
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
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

  const [search, setSearch] = useState('');
  const [therapist, setTherapist] = useState('');
  const visible = sessions.filter(s => (!therapist || therapist === s.therapist_id)
    && s.client_name.toLocaleLowerCase('id-ID').includes(search.trim().toLocaleLowerCase('id-ID')));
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
      setError(uiError(err, 'Gagal memuat antrean verifikasi.'));
    } finally {
      setLoading(false);
    }
  }, [filterByMonth, year, month, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const yearOptions = years();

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

      <section className="clinic-filters">
        <label>Cari klien<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label>Terapis<select value={therapist} onChange={e => setTherapist(e.target.value)}>
          <option value="">Semua terapis</option>{therapists.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}
        </select></label>
      </section>
      {actionError ? <ErrorState message={actionError} onRetry={() => void loadData()} /> : null}

      {loading ? (
        <LoadingState message="Memuat antrean verifikasi..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : visible.length === 0 ? (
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
            <table className="verification-table min-w-full divide-y divide-slate-200 text-left text-sm">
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
                {visible.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td data-label="Tanggal" className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {formatDateId(s.service_date)}
                    </td>
                    <td data-label="Terapis" className="px-4 py-3 text-slate-800">{s.therapist_name}</td>
                    <td data-label="Klien" className="px-4 py-3 text-slate-800">{s.client_name}</td>
                    <td data-label="Layanan" className="px-4 py-3 text-slate-700">{s.service_type_name}</td>
                    <td data-label="Durasi" className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {formatMinutes(s.duration_minutes)}
                    </td>
                    <td data-label="Status" className="whitespace-nowrap px-4 py-3">
                      <SessionStatusBadge status={s.status} />
                    </td>
                    <td data-label="Tindakan" className="whitespace-nowrap px-4 py-3 text-right">
                      {s.status === 'pending' ? (
                        <SessionActions session={s} therapists={therapists} clients={clients} serviceTypes={serviceTypes} onChanged={loadData} onMessage={setActionError} />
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

    </div>
  );
}
