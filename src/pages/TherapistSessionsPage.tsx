import { uiError, years } from '../utils/ui';
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { SessionStatusBadge } from '../components/StatusBadge';
import { dataService } from '../services/dataService';
import type { SessionStatus, SessionWithDetails } from '../types/domain';
import { codeLabels } from '../utils/monthly';
import { formatDateId, formatMinutes, getMonthDateRange, MONTH_NAMES_ID } from '../utils/recap';

export function TherapistSessionsPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [statusFilter, setStatusFilter] = useState<'all' | SessionStatus>('all');

  const [sessions, setSessions] = useState<SessionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { startDate, nextMonthStartDate } = getMonthDateRange(year, month);
      const rows = await dataService.listSessions({
        startDate,
        nextMonthStartDate,
        status: statusFilter === 'all' ? undefined : statusFilter,
      });
      setSessions(rows);
    } catch (err) {
      setError(uiError(err, 'Gagal memuat riwayat sesi.'));
    } finally {
      setLoading(false);
    }
  }, [year, month, statusFilter]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const yearOptions = years();

  return (
    <div className="space-y-4">
      <div className="page-intro flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 sm:p-7">
        <div>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Sesi Saya</h2>
          <p className="mt-1 text-sm">
            Riwayat sesi Anda, termasuk koreksi admin dan status verifikasi terbaru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SessionStatus)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="all">Semua status</option>
            <option value="pending">Menunggu verifikasi</option>
            <option value="verified">Terverifikasi</option>
          </select>

          <button
            type="button"
            onClick={() => void loadSessions()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Memuat riwayat sesi..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadSessions()} />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="Belum ada sesi pada filter ini"
          description="Coba ubah pilihan bulan atau status, atau catat sesi baru melalui menu Input Sesi."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Klien</th>
                  <th className="px-4 py-3">Layanan</th>
                  <th className="px-4 py-3">Durasi</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pemeriksa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => {
                  const correctedByAdmin =
                    Boolean(s.admin_note) || (Boolean(s.updated_by) && s.updated_by !== s.therapist_id);
                  const code = s.attendance_code ?? 'hadir';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                        {formatDateId(s.service_date)}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{s.client_name}</td>
                      <td className="px-4 py-3 text-slate-700">
                        <span>{s.service_type_name}</span>
                        <span className={`code ${code} ml-2`}>{codeLabels[code]}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-800">
                        {formatMinutes(s.duration_minutes)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SessionStatusBadge status={s.status} />
                          {correctedByAdmin && (
                            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              Dikoreksi admin
                            </span>
                          )}
                        </div>
                        {s.admin_note && (
                          <p className="mt-1 text-xs text-slate-500">Catatan: {s.admin_note}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {s.status === 'verified' && s.verified_by_name
                          ? `Diverifikasi oleh ${s.verified_by_name}`
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
