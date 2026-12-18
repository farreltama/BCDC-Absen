import { useCallback, useState, type FormEvent } from 'react';
import { dataService } from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import { Intro, useAction, useResource } from '../components/Clinic';
import { packagesForSession } from '../utils/calendar';
import { formatDateId, getTodayIsoDate } from '../utils/recap';
import { Badge, QuotaBeads, ServiceTag, Stepper } from '../components/Ui';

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
      <Intro title="Catat sesi" subtitle={formatDateId(getTodayIsoDate())} />
      {saved && (
        <div role="status" className="clinic-item">
          <p className="card-title">
            <Badge tone="success">Terkirim</Badge> {saved}
          </p>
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
          <div className="pkg-card" aria-live="polite">
            <p className="card-title">
              <ServiceTag code={service?.code} /> {service?.name}
            </p>
            <span className="quota">
              <QuotaBeads quota={pkg.quota} remaining={pkg.remaining_quota} /> Sisa {pkg.remaining_quota}/{pkg.quota}
            </span>
            <p className="card-meta">
              Durasi standar {pkg.duration_minutes ?? service?.standard_duration_minutes ?? '-'} menit, {service ? units[service.billing_unit] : ''}
            </p>
          </div>
        )}
        <label>
          Tanggal
          <input type="date" required value={date} max={getTodayIsoDate()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ padding: 0, marginBottom: '.3rem' }}>Jenis sesi</legend>
          <div className="segmented">
            {(['hadir', 'ganti'] as const).map((c) => (
              <label key={c}>
                <input type="radio" name="code" value={c} checked={code === c} onChange={() => setCode(c)} />
                <span>{c === 'hadir' ? 'Hadir' : 'Ganti'}</span>
              </label>
            ))}
          </div>
          <span className="faint">Pilih Ganti jika sesi ini pengganti Izin atau Hutang. Admin yang menautkannya.</span>
        </fieldset>
        <div className="field">
          <label htmlFor="session-duration">Durasi aktual (menit)</label>
          <Stepper value={duration} onChange={setDuration} min={1} step={5} label="durasi">
            <input id="session-duration" type="number" required min={1} step={1} value={duration} onChange={(e) => setDuration(e.target.value)} inputMode="numeric" />
          </Stepper>
        </div>
        {counselling && (
          <div className="field">
            <label htmlFor="session-overtime">Kelebihan (menit, bila ada)</label>
            <Stepper value={overtime} onChange={setOvertime} min={0} step={5} label="menit kelebihan">
              <input id="session-overtime" type="number" min={0} step={1} value={overtime} onChange={(e) => setOvertime(e.target.value)} inputMode="numeric" />
            </Stepper>
            <span className="faint">Isi hanya jika sesi melewati durasi paket. Admin akan mengonfirmasi.</span>
          </div>
        )}
        {message && <p role="alert">{message}</p>}
        <button type="submit" className="primary sticky-submit" disabled={busy || !pkg}>
          {busy ? 'Mengirim…' : 'Kirim untuk verifikasi'}
        </button>
      </form>
    </section>
  );
}
