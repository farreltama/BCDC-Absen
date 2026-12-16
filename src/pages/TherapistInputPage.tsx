import { useCallback, useState, type FormEvent } from 'react';
import { dataService } from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import { Intro, useAction, useResource } from '../components/Clinic';
import { packagesForSession } from '../utils/calendar';
import { formatDateId, getTodayIsoDate } from '../utils/recap';

const units = { per_sesi: 'per sesi', per_jam: 'per jam', per_menit: 'per menit' };

/** Portal terapis: hanya data tanpa nominal (R12). */
export function TherapistInputPage({ onGoToMySessions }: { onGoToMySessions: () => void }) {
  const { profile } = useAuth();
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.listClients(),
          dataService.listAssignments(),
          dataService.listTherapistPackages(),
          dataService.listTherapistServices(),
        ]),
      [],
    ),
  );
  const [id, setId] = useState(() => crypto.randomUUID());
  const [clientId, setClientId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [date, setDate] = useState(getTodayIsoDate);
  const [code, setCode] = useState<'hadir' | 'ganti'>('hadir');
  const [duration, setDuration] = useState('');
  const [overtime, setOvertime] = useState('');
  const [saved, setSaved] = useState('');
  const { run, busy, message } = useAction();
  if (!data) return feedback;

  const [clients, assignments, packages, services] = data;
  const mine = new Set(assignments.filter((a) => a.therapist_id === profile?.id).map((a) => a.client_id));
  const eligible = clients.filter((c) => c.is_active && mine.has(c.id));
  const options = packagesForSession(packages, clientId);
  const pkg = options.find((p) => p.id === packageId);
  const service = services.find((s) => s.id === pkg?.service_type_id);
  const counselling = service?.category === 'konseling';

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!pkg) return;
    void run(async () => {
      await dataService.submitSessionV3({
        id,
        package_id: pkg.id,
        client_id: clientId,
        service_type_id: pkg.service_type_id,
        service_date: date,
        duration_minutes: Number(duration),
        attendance_code: code,
        overtime_minutes: counselling ? Number(overtime) || null : null,
      });
      setSaved(`Sesi ${formatDateId(date)} terkirim dan menunggu verifikasi.`);
      setId(crypto.randomUUID());
      setClientId('');
      setPackageId('');
      setCode('hadir');
      setDuration('');
      setOvertime('');
      reload();
    });
  }

  return (
    <section className="clinic-page">
      <Intro title="Input Sesi" />
      {saved && (
        <div role="status" className="clinic-item">
          <p>{saved}</p>
          <div className="actions">
            <button type="button" onClick={onGoToMySessions}>
              Lihat Sesi Saya
            </button>
          </div>
        </div>
      )}
      <form className="clinic-form" onSubmit={submit}>
        <label>
          Klien
          <select
            required
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              setPackageId('');
              setSaved('');
            }}
          >
            <option value="">Pilih klien</option>
            {eligible.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.parent_phone ?? '-'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Paket
          <select
            required
            value={packageId}
            onChange={(e) => {
              setPackageId(e.target.value);
              const next = options.find((p) => p.id === e.target.value);
              const standard = next?.duration_minutes ?? services.find((s) => s.id === next?.service_type_id)?.standard_duration_minutes;
              setDuration(standard ? String(standard) : '');
            }}
          >
            <option value="">Pilih paket</option>
            {options.map((p) => {
              const s = services.find((x) => x.id === p.service_type_id);
              return (
                <option key={p.id} value={p.id}>
                  {s?.code} {s?.name} · Sisa {p.remaining_quota}/{p.quota} · {s ? units[s.billing_unit] : ''}
                </option>
              );
            })}
          </select>
        </label>
        {clientId && options.length === 0 && <p role="alert">Klien ini belum punya paket aktif dengan sisa kuota. Hubungi admin.</p>}
        {pkg && (
          <p>
            {service?.name} · standar {pkg.duration_minutes ?? service?.standard_duration_minutes ?? '-'} menit
          </p>
        )}
        <label>
          Tanggal
          <input type="date" required value={date} max={getTodayIsoDate()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Kode
          <select value={code} onChange={(e) => setCode(e.target.value as 'hadir' | 'ganti')}>
            <option value="hadir">Hadir</option>
            <option value="ganti">Ganti</option>
          </select>
        </label>
        <label>
          Durasi aktual (menit)
          <input type="number" required min={1} step={1} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        {counselling && (
          <label>
            Kelebihan (menit, bila ada)
            <input type="number" min={0} step={1} value={overtime} onChange={(e) => setOvertime(e.target.value)} />
          </label>
        )}
        {message && <p role="alert">{message}</p>}
        <button type="submit" className="primary" disabled={busy || !pkg}>
          {busy ? 'Mengirim…' : 'Kirim'}
        </button>
      </form>
    </section>
  );
}
