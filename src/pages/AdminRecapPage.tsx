import { uiError, years } from '../utils/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, Clock, FileCheck2, Hourglass, RefreshCw, Users, X } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { SessionStatusBadge } from '../components/StatusBadge';
import { dataService } from '../services/dataService';
import type { Profile, RecapDetailFilter, SessionWithDetails } from '../types/domain';
import {
  computeMonthlyRecap,
  formatDateId,
  formatHoursMinutesShort,
  formatMinutes,
  formatMonthYear,
  getMonthDateRange,
  MONTH_NAMES_ID,
} from '../utils/recap';

export function AdminRecapPage({
  onOpenVerificationQueue,
}: {
  onOpenVerificationQueue?: (year: number, month: number) => void;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [sessions, setSessions] = useState<SessionWithDetails[]>([]);
  const [therapists, setTherapists] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailFilter, setDetailFilter] = useState<RecapDetailFilter | null>(null);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDetailFilter(null);
    try {
      const { startDate, nextMonthStartDate } = getMonthDateRange(year, month);
      const [sessionRows, profileRows] = await Promise.all([
        dataService.listSessions({ startDate, nextMonthStartDate }),
        onOpenVerificationQueue ? dataService.listProfiles() : Promise.resolve([]),
      ]);
      setSessions(sessionRows);
      setTherapists(profileRows.filter((p) => p.role === 'terapis'));
    } catch (err) {
      setError(uiError(err, 'Gagal memuat rekap bulanan.'));
    } finally {
      setLoading(false);
    }
  }, [year, month, onOpenVerificationQueue]);

  useEffect(() => {
    void loadRecap();
  }, [loadRecap]);

  const recap = useMemo(
    () => computeMonthlyRecap(sessions, year, month, therapists),
    [sessions, year, month, therapists],
  );

  const detailSessions = useMemo(() => {
    if (!detailFilter) return [];
    return sessions.filter((s) => {
      if (s.status !== detailFilter.status) return false;
      if (detailFilter.therapist_id && s.therapist_id !== detailFilter.therapist_id) return false;
      if (detailFilter.client_id && s.client_id !== detailFilter.client_id) return false;
      return true;
    });
  }, [detailFilter, sessions]);

  const groupedByClient = useMemo(() => {
    if (!detailFilter?.group_by_client) return [];
    const map = new Map<
      string,
      { client_id: string; client_name: string; session_count: number; total_minutes: number }
    >();
    for (const s of detailSessions) {
      const existing = map.get(s.client_id);
      if (existing) {
        existing.session_count += 1;
        existing.total_minutes += s.duration_minutes;
      } else {
        map.set(s.client_id, {
          client_id: s.client_id,
          client_name: s.client_name,
          session_count: 1,
          total_minutes: s.duration_minutes,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.client_name.localeCompare(b.client_name, 'id'));
  }, [detailFilter, detailSessions]);

  const yearOptions = years();

  return (
    <div className="space-y-6">
      {/* Header & Month Filter */}
      <div className="page-intro flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
              Rekap Bulanan — {formatMonthYear(year, month)}
            </h2>
            <p className="mt-1 text-sm">
              Angka utama dihitung dari sesi berstatus Terverifikasi pada tanggal layanan bulan terpilih.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Bulan"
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
            aria-label="Pilih Tahun"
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

          <button
            type="button"
            onClick={() => void loadRecap()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Menghitung rekap bulanan..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadRecap()} />
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                setDetailFilter({
                  year,
                  month,
                  status: 'verified',
                  title: `Detail Sesi Terverifikasi — ${formatMonthYear(year, month)}`,
                })
              }
              className="metric-card group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-teal-300 hover:shadow"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Total Sesi Terverifikasi</span>
                <FileCheck2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">{recap.verified_session_count}</p>
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:underline">
                Buka detail sesi <ArrowRight className="h-3 w-3" />
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailFilter({
                  year,
                  month,
                  status: 'verified',
                  title: `Detail Durasi Terverifikasi — ${formatMonthYear(year, month)}`,
                })
              }
              className="metric-card group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-teal-300 hover:shadow"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Total Durasi Terverifikasi</span>
                <Clock className="h-4 w-4 text-teal-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {recap.verified_total_minutes} <span className="text-base font-medium text-slate-500">menit</span>
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {formatHoursMinutesShort(recap.verified_total_minutes)} · klik untuk rincian
              </p>
            </button>

            {onOpenVerificationQueue && <button
              type="button"
              onClick={() => onOpenVerificationQueue(year, month)}
              className="metric-card pending group rounded-2xl border border-amber-200 bg-amber-50/70 p-5 text-left shadow-sm transition hover:border-amber-300 hover:bg-amber-50"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-amber-800">
                <span>Menunggu Verifikasi</span>
                <Hourglass className="h-4 w-4 text-amber-700" />
              </div>
              <p className="mt-2 text-3xl font-bold text-amber-950">{recap.pending_session_count}</p>
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-amber-900 group-hover:underline">
                Buka antrean verifikasi bulan ini <ArrowRight className="h-3 w-3" />
              </p>
            </button>}
          </div>

          {/* Per-Therapist Recap Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="text-base font-semibold text-slate-900">Rekap Per Terapis (Terverifikasi)</h3>
              <span className="text-xs text-slate-500">Klik angka untuk membuka sesi penyusunnya</span>
            </div>

            {recap.therapist_rows.length === 0 ? (
              <EmptyState
                title={`Belum ada sesi terverifikasi pada ${formatMonthYear(year, month)}`}
                description="Semua angka terverifikasi bernilai nol. Periksa antrean Menunggu verifikasi jika ada sesi yang belum diperiksa."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Terapis</th>
                        <th className="px-4 py-3">Jumlah Sesi</th>
                        <th className="px-4 py-3">Total Durasi</th>
                        <th className="px-4 py-3">Klien Unik</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recap.therapist_rows.map((row) => (
                        <tr key={row.therapist_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">{row.therapist_name}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailFilter({
                                  year,
                                  month,
                                  status: 'verified',
                                  therapist_id: row.therapist_id,
                                  title: `Sesi Terverifikasi — ${row.therapist_name} (${formatMonthYear(year, month)})`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                            >
                              {row.session_count} sesi
                            </button>
                          </td>
                          <td className="px-4 py-3 text-slate-800">
                            <button
                              type="button"
                              onClick={() => setDetailFilter({
                                year, month, status: 'verified', therapist_id: row.therapist_id,
                                title: `Durasi Terverifikasi — ${row.therapist_name} (${formatMonthYear(year, month)})`,
                              })}
                              className="font-medium text-teal-800 underline decoration-teal-300 underline-offset-2 hover:text-teal-950"
                            >
                              {formatMinutes(row.total_minutes)}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailFilter({
                                  year,
                                  month,
                                  status: 'verified',
                                  therapist_id: row.therapist_id,
                                  group_by_client: true,
                                  title: `Rincian Klien Unik — ${row.therapist_name} (${formatMonthYear(year, month)})`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                            >
                              <Users className="h-3.5 w-3.5" />
                              {row.unique_client_count} klien unik
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Detail Panel */}
          {detailFilter ? (
            <div className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-base font-semibold text-slate-900">{detailFilter.title}</h4>
                  <p className="text-xs text-slate-500">
                    Menampilkan {detailSessions.length} sesi penyusun · Status:{' '}
                    {detailFilter.status === 'verified' ? 'Terverifikasi' : 'Menunggu verifikasi'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailFilter(null)}
                  aria-label="Tutup rincian"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {detailFilter.group_by_client && groupedByClient.length > 0 ? (
                <div className="mb-5">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pengelompokan per Klien Unik ({groupedByClient.length})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {groupedByClient.map((g) => (
                      <div
                        key={g.client_id}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm"
                      >
                        <p className="font-semibold text-slate-900">{g.client_name}</p>
                        <p className="text-xs text-slate-600">
                          {g.session_count} sesi · {formatMinutes(g.total_minutes)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {detailSessions.length === 0 ? (
                <EmptyState title="Tidak ada sesi penyusun untuk filter ini" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Tanggal</th>
                        <th className="px-3 py-2.5">Terapis</th>
                        <th className="px-3 py-2.5">Klien</th>
                        <th className="px-3 py-2.5">Layanan</th>
                        <th className="px-3 py-2.5">Durasi</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailSessions.map((s) => (
                        <tr key={s.id}>
                          <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                            {formatDateId(s.service_date)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-800">{s.therapist_name}</td>
                          <td className="px-3 py-2.5 text-slate-800">{s.client_name}</td>
                          <td className="px-3 py-2.5 text-slate-700">{s.service_type_name}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-800">
                            {formatMinutes(s.duration_minutes)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <SessionStatusBadge status={s.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
