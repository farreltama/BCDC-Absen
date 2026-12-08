import { uiError } from '../utils/ui';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, PlusCircle, Send } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { SessionStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Client, ServiceType, SessionRecord, TherapistClient } from '../types/domain';
import { formatDateId, formatMinutes, getTodayIsoDate } from '../utils/recap';

function generateSubmissionUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const QUICK_DURATIONS = [30, 45, 60, 90];

export function TherapistInputPage({ onGoToMySessions }: { onGoToMySessions: () => void }) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [assignedClients, setAssignedClients] = useState<Client[]>([]);
  const [activeServices, setActiveServices] = useState<ServiceType[]>([]);

  // Form state + idempotency UUID
  const [submissionId, setSubmissionId] = useState<string>(() => generateSubmissionUuid());
  const [clientId, setClientId] = useState('');
  const [serviceTypeId, setServiceTypeId] = useState('');
  const [attendanceCode,setAttendanceCode] = useState<'hadir' | 'ganti'>('hadir');
  const [serviceDate, setServiceDate] = useState(() => getTodayIsoDate());
  const [durationInput, setDurationInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    session: SessionRecord;
    clientName: string;
    serviceName: string;
    wasDuplicate: boolean;
  } | null>(null);

  const profileId = profile?.id;
  const loadMasterOptions = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [clients, services, assignments] = await Promise.all([
        dataService.listClients(),
        dataService.listServiceTypes(),
        dataService.listAssignments(),
      ]);

      const myAssignedIds = new Set(
        assignments
          .filter((a: TherapistClient) => a.therapist_id === profileId)
          .map((a: TherapistClient) => a.client_id),
      );

      const eligibleClients = clients.filter((c) => c.is_active && myAssignedIds.has(c.id));
      const eligibleServices = services.filter((s) => s.is_active);

      setAssignedClients(eligibleClients);
      setActiveServices(eligibleServices);

      setClientId((prev) =>
        eligibleClients.some((c) => c.id === prev) ? prev : '',
      );
      setServiceTypeId((prev) =>
        eligibleServices.some((s) => s.id === prev) ? prev : '',
      );
    } catch (err) {
      setLoadError(uiError(err, 'Gagal memuat daftar klien dan layanan.'));
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void loadMasterOptions();
  }, [loadMasterOptions]);

  function handleNewSession() {
    setSubmissionId(generateSubmissionUuid());
    setAttendanceCode('hadir');
    setClientId('');
    setServiceTypeId('');
    setDurationInput('');
    setSavedResult(null);
    setSubmitError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (!clientId) {
      setSubmitError('Pilih klien terlebih dahulu.');
      return;
    }
    if (!serviceTypeId) {
      setSubmitError('Pilih jenis layanan terlebih dahulu.');
      return;
    }
    if (!serviceDate) {
      setSubmitError('Tanggal layanan wajib diisi.');
      return;
    }
    const parsedMinutes = Number(durationInput);
    if (!Number.isInteger(parsedMinutes) || parsedMinutes <= 0) {
      setSubmitError('Durasi aktual harus berupa bilangan bulat positif (dalam menit).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await dataService.submitSession({
        attendance_code: attendanceCode,
        id: submissionId,
        client_id: clientId,
        service_type_id: serviceTypeId,
        service_date: serviceDate,
        duration_minutes: parsedMinutes,
      });

      const clientName = assignedClients.find((c) => c.id === result.session.client_id)?.name ?? 'Klien';
      const serviceName =
        activeServices.find((s) => s.id === result.session.service_type_id)?.name ?? 'Layanan';

      setSavedResult({
        session: result.session,
        clientName,
        serviceName,
        wasDuplicate: result.wasDuplicate,
      });
    } catch (err) {
      setSubmitError(uiError(err, 'Gagal menyimpan sesi.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingState message="Memuat daftar klien dan jenis layanan..." />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => void loadMasterOptions()} />;

  if (assignedClients.length === 0) {
    return (
      <EmptyState
        title="Belum ada klien aktif yang ditugaskan"
        description="Minta admin untuk menugaskan klien aktif kepada akun Anda di halaman Data Master sebelum menginput sesi."
      />
    );
  }

  if (activeServices.length === 0) {
    return (
      <EmptyState
        title="Belum ada jenis layanan aktif"
        description="Minta admin menambahkan jenis layanan aktif di halaman Data Master."
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="mb-5 border-b border-slate-100 pb-4">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Catat Sesi Layanan</h2>
          <p className="mt-1 text-sm text-slate-600">
            Satu baris mencatat satu sesi antara Anda dan satu klien. Sesi tersimpan dengan status{' '}
            <span className="font-medium text-amber-800">Menunggu verifikasi</span>.
          </p>
        </div>

        {savedResult ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-emerald-900">
                      {savedResult.wasDuplicate
                        ? 'Pengiriman ulang terdeteksi — data sesi yang sudah tersimpan ditampilkan tanpa duplikasi.'
                        : 'Sesi berhasil disimpan.'}
                    </p>
                    <SessionStatusBadge status={savedResult.session.status} />
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-emerald-900 sm:grid-cols-4">
                    <div>
                      <dt className="text-emerald-700">Klien</dt>
                      <dd className="font-medium">{savedResult.clientName}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Layanan</dt>
                      <dd className="font-medium">{savedResult.serviceName}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Tanggal</dt>
                      <dd className="font-medium">{formatDateId(savedResult.session.service_date)}</dd>
                    </div>
                    <div>
                      <dt className="text-emerald-700">Durasi</dt>
                      <dd className="font-medium">{formatMinutes(savedResult.session.duration_minutes)}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleNewSession}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
              >
                <PlusCircle className="h-4 w-4" />
                Input sesi baru
              </button>
              <button
                type="button"
                onClick={onGoToMySessions}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Lihat Sesi Saya
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="clinic-field">Kode kehadiran<select value={attendanceCode} onChange={e=>setAttendanceCode(e.target.value as 'hadir'|'ganti')}>
              <option value="hadir">Hadir</option><option value="ganti">Ganti</option></select></label>
            {submitError ? <ErrorState message={submitError} /> : null}

            <div>
              <label className="block text-sm font-medium text-slate-700">Terapis</label>
              <input
                type="text"
                readOnly
                value={profile?.display_name ?? ''}
                className="mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="client-select" className="block text-sm font-medium text-slate-700">
                  Klien
                </label>
                <select
                  id="client-select" required
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">Pilih klien</option>
                  {assignedClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="service-select" className="block text-sm font-medium text-slate-700">
                  Jenis Layanan
                </label>
                <select
                  id="service-select" required
                  value={serviceTypeId}
                  onChange={(e) => setServiceTypeId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">Pilih layanan</option>
                  {activeServices.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="service-date" className="block text-sm font-medium text-slate-700">
                  Tanggal Layanan
                </label>
                <input
                  id="service-date"
                  type="date"
                  value={serviceDate}
                  onChange={(e) => setServiceDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label htmlFor="duration-minutes" className="block text-sm font-medium text-slate-700">
                  Durasi Aktual (menit)
                </label>
                <input
                  id="duration-minutes"
                  type="number"
                  min={1}
                  step={1}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_DURATIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationInput(String(mins))}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        Number(durationInput) === mins
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {mins} mnt
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">Setelah disimpan, sesi menunggu pemeriksaan admin.</span>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Menyimpan...' : 'Simpan Sesi'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
