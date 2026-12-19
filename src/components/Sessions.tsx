import { useState } from 'react';
import { dataService } from '../services/dataService';
import type {
  AttendanceCode,
  Client,
  Profile,
  ServiceCatalogItem,
  TherapistPackage,
  TherapistSession,
} from '../types/domain';
import { codeLabels, codes, replaceable } from '../utils/calendar';
import { formatDateId, getJakartaTodayIsoDate } from '../utils/recap';
import { useAction } from './Clinic';
import { ActionForm, useSubmissionId, value } from './Form';
import { Badge, CodeChip, ServiceTag } from './Ui';

/** Kode yang hanya boleh bertanggal hari ini atau sebelumnya (FUTURE_SERVICE_DATE di database). */
const pastOnlyCodes: AttendanceCode[] = ['hadir', 'ganti', 'hangus'];
const isFutureFor = (code: AttendanceCode, date: string) => pastOnlyCodes.includes(code) && !!date && date > getJakartaTodayIsoDate();

function FutureDateNote({ date, form }: { date: string; form?: boolean }) {
  return (
    <p className="form-note" role="note">
      Tanggal {formatDateId(date)} belum terjadi.{' '}
      {form
        ? 'Yang bisa dicatat sekarang hanya Izin atau Hutang.'
        : 'Hadir, Ganti, dan Hangus baru bisa diverifikasi mulai tanggal itu. Koreksi tanggalnya bila sesi sudah diberikan lebih awal.'}{' '}
      Untuk merencanakan sesi, gunakan Jadwal.
    </p>
  );
}

export interface SessionContext {
  clients: Client[];
  therapists: Profile[];
  services: ServiceCatalogItem[];
  sessions: TherapistSession[];
  packages: TherapistPackage[];
  closedMonths: Set<string>;
  readOnly: boolean;
  changed: () => void;
}

const label = (s: TherapistSession) => `${formatDateId(s.service_date)} · ${codeLabels[s.attendance_code]}`;

/** Ringkasan satu sesi dengan aksi admin: verifikasi, koreksi, Izin/Hutang. */
export function SessionCard({ session: s, context, showClient }: { session: TherapistSession; context: SessionContext; showClient?: boolean }) {
  const [mode, setMode] = useState<'' | 'verify' | 'correct' | 'replace'>('');
  const { run, busy, message } = useAction();
  const service = context.services.find((x) => x.id === s.service_type_id);
  const pkg = context.packages.find((p) => p.id === s.package_id);
  const therapist = context.therapists.find((t) => t.id === s.therapist_id)?.display_name ?? 'Terapis';
  const locked = context.readOnly || context.closedMonths.has(s.service_date.slice(0, 7));
  const replaced = context.sessions.find((x) => x.id === s.replaces_session_id);
  const replacement = context.sessions.find((x) => x.replaces_session_id === s.id);
  const done = () => {
    setMode('');
    context.changed();
  };

  return (
    <article className={`clinic-item${s.overtime_minutes || (s.attendance_code === 'ganti' && !s.replaces_session_id) ? ' flagged' : ''}`}>
      <div className="card-head">
        <div>
          <p className="card-title">
            {showClient ? context.clients.find((c) => c.id === s.client_id)?.name ?? 'Klien' : codeLabels[s.attendance_code]}
            <ServiceTag code={service?.code} />
          </p>
          <p className="card-meta">
            {therapist}, {formatDateId(s.service_date)}
            {showClient ? `, ${codeLabels[s.attendance_code]}` : ''}
          </p>
        </div>
        <div className="card-side">
          <CodeChip code={s.attendance_code} pending={s.status === 'pending'} />
          <span>{s.duration_minutes} mnt</span>
        </div>
      </div>
      <p>
        {s.status === 'verified' ? <Badge tone="success">Terverifikasi</Badge> : <Badge tone="warning">Menunggu verifikasi</Badge>}
        {s.overtime_minutes ? <> Kelebihan {s.overtime_minutes} menit</> : null}
      </p>
      {s.reported_attendance_code && (
        <p>
          Laporan terapis: {codeLabels[s.reported_attendance_code]} · {s.reported_duration_minutes} menit
        </p>
      )}
      {replaced && <p>Pengganti untuk {label(replaced)}</p>}
      {replacement && <p>Diganti pada {label(replacement)}</p>}
      {s.admin_note && <p>Catatan: {s.admin_note}</p>}
      {!locked && (
        <div className="actions">
          {s.status === 'pending' && (
            <button type="button" onClick={() => setMode('verify')}>
              Verifikasi
            </button>
          )}
          <button type="button" onClick={() => setMode('correct')}>
            Koreksi
          </button>
          {(s.attendance_code === 'izin' || s.attendance_code === 'hutang') && !replacement && pkg && (
            <button type="button" onClick={() => setMode('replace')}>
              Catat pengganti
            </button>
          )}
          {s.attendance_code === 'hutang' && !replacement && !isFutureFor('hangus', s.service_date) && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await dataService.correctSessionV3({ ...correctionBase(s), attendance_code: 'hangus' });
                  done();
                })
              }
            >
              Ubah ke Hangus
            </button>
          )}
        </div>
      )}
      {message && <p role="alert">{message}</p>}
      {mode === 'verify' && <VerifyForm session={s} context={context} done={done} />}
      {mode === 'correct' && <SessionForm context={context} session={s} pkg={pkg} date={s.service_date} done={done} />}
      {mode === 'replace' && <SessionForm context={context} pkg={pkg} date="" replaces={s.id} done={done} />}
      {mode && (
        <div className="actions">
          <button type="button" onClick={() => setMode('')}>
            Batal
          </button>
        </div>
      )}
    </article>
  );
}

function correctionBase(s: TherapistSession) {
  return {
    session_id: s.id,
    expected_updated_at: s.updated_at,
    therapist_id: s.therapist_id,
    package_id: s.package_id,
    service_type_id: s.service_type_id,
    service_date: s.service_date,
    duration_minutes: s.duration_minutes,
    attendance_code: s.attendance_code,
    overtime_minutes: s.overtime_minutes,
    replaces_session_id: s.replaces_session_id,
    admin_note: s.admin_note,
  };
}

function ReplacesSelect({ options, defaultValue }: { options: TherapistSession[]; defaultValue?: string | null }) {
  return (
    <label>
      Sesi Izin/Hutang yang diganti
      <select name="replaces" required defaultValue={defaultValue ?? ''}>
        <option value="">Pilih sesi</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {label(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

function VerifyForm({ session: s, context, done }: { session: TherapistSession; context: SessionContext; done: () => void }) {
  const counselling = context.services.find((x) => x.id === s.service_type_id)?.category === 'konseling';
  const needsLink = s.attendance_code === 'ganti' && !s.replaces_session_id;
  return (
    <ActionForm
      label="Konfirmasi verifikasi"
      done={done}
      save={async (f) => {
        // D2: admin menautkan Ganti lebih dulu, lalu memverifikasi versi terbaru.
        const current = needsLink
          ? await dataService.correctSessionV3({ ...correctionBase(s), replaces_session_id: value(f, 'replaces') })
          : s;
        await dataService.verifySessionV3({
          session_id: s.id,
          expected_updated_at: current.updated_at,
          overtime_billed: f.has('overtime'),
        });
      }}
    >
      <p>
        {context.clients.find((c) => c.id === s.client_id)?.name} · {formatDateId(s.service_date)} · {codeLabels[s.attendance_code]} ·{' '}
        {s.duration_minutes} menit
      </p>
      {isFutureFor(s.attendance_code, s.service_date) && <FutureDateNote date={s.service_date} />}
      {needsLink && <ReplacesSelect options={replaceable(context.sessions, s.client_id, s.id)} />}
      {counselling && !!s.overtime_minutes && (
        <label>
          <input type="checkbox" name="overtime" defaultChecked /> Tagihkan tambahan {s.overtime_minutes} menit
        </label>
      )}
    </ActionForm>
  );
}

/** Catat hasil baru atau koreksi sesi oleh admin. */
export function SessionForm({
  context,
  session,
  pkg,
  date,
  duration,
  replaces,
  done,
}: {
  context: SessionContext;
  session?: TherapistSession;
  pkg?: TherapistPackage;
  date: string;
  duration?: number;
  replaces?: string;
  done: () => void;
}) {
  const id = useSubmissionId();
  const today = getJakartaTodayIsoDate();
  const [chosenDate, setChosenDate] = useState(date);
  const futureDate = !!chosenDate && chosenDate > today;
  // A date that has not happened yet only allows Izin/Hutang (FUTURE_SERVICE_DATE).
  const allowedCodes = futureDate ? codes.filter((c) => !pastOnlyCodes.includes(c)) : codes;
  const [code, setCode] = useState<AttendanceCode>(() => {
    const initial = session?.attendance_code ?? (replaces ? 'ganti' : 'hadir');
    return isFutureFor(initial, date) ? 'izin' : initial;
  });
  const pickDate = (next: string) => {
    setChosenDate(next);
    if (isFutureFor(code, next)) setCode('izin');
  };
  const clientId = session?.client_id ?? pkg?.client_id ?? '';
  const serviceId = session?.service_type_id ?? pkg?.service_type_id ?? '';
  const counselling = context.services.find((x) => x.id === serviceId)?.category === 'konseling';

  return (
    <ActionForm
      done={done}
      save={async (f) => {
        const fields = {
          therapist_id: value(f, 'therapist'),
          service_date: value(f, 'date'),
          duration_minutes: Number(value(f, 'duration')),
          attendance_code: code,
          overtime_minutes: counselling ? Number(value(f, 'overtime') || 0) || null : null,
          overtime_billed: counselling && f.has('billed'),
          replaces_session_id: code === 'ganti' ? value(f, 'replaces') : null,
          admin_note: value(f, 'note') || null,
        };
        if (session) await dataService.correctSessionV3({ ...correctionBase(session), ...fields });
        else
          await dataService.recordSessionV3({
            id,
            package_id: pkg!.id,
            client_id: clientId,
            service_type_id: serviceId,
            ...fields,
          });
      }}
    >
      <label>
        Tanggal
        <input
          type="date"
          name="date"
          required
          value={chosenDate}
          max={pastOnlyCodes.includes(code) ? today : undefined}
          onChange={(e) => pickDate(e.target.value)}
        />
      </label>
      {futureDate && <FutureDateNote date={chosenDate} form />}
      <label>
        Terapis
        <select name="therapist" required defaultValue={session?.therapist_id ?? ''}>
          <option value="">Pilih terapis</option>
          {context.therapists
            .filter((t) => t.is_active || t.id === session?.therapist_id)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.display_name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Kode
        <select value={code} onChange={(e) => setCode(e.target.value as AttendanceCode)}>
          {allowedCodes.map((c) => (
            <option key={c} value={c}>
              {codeLabels[c]}
            </option>
          ))}
        </select>
      </label>
      {code === 'ganti' && (
        <ReplacesSelect options={replaceable(context.sessions, clientId, session?.id)} defaultValue={session?.replaces_session_id ?? replaces} />
      )}
      <label>
        Durasi (menit)
        <input
          type="number"
          name="duration"
          required
          min={0}
          defaultValue={session?.duration_minutes ?? duration ?? pkg?.duration_minutes ?? 60}
        />
      </label>
      {counselling && (
        <>
          <label>
            Menit kelebihan
            <input type="number" name="overtime" min={0} defaultValue={session?.overtime_minutes ?? 0} />
          </label>
          <label>
            <input type="checkbox" name="billed" defaultChecked /> Tagihkan tambahan
          </label>
        </>
      )}
      <label>
        Catatan
        <textarea name="note" defaultValue={session?.admin_note ?? ''} />
      </label>
    </ActionForm>
  );
}

export function LinkPackageForm({ session: s, context }: { session: TherapistSession; context: SessionContext }) {
  const options = context.packages.filter((p) => p.client_id === s.client_id && p.service_type_id === s.service_type_id);
  if (options.length === 0) return <p>Belum ada paket yang cocok. Buat paket di Klien & Paket.</p>;
  return (
    <ActionForm
      label="Hubungkan"
      done={context.changed}
      save={(f) =>
        dataService.linkSessionToPackage({ session_id: s.id, expected_updated_at: s.updated_at, package_id: value(f, 'package') })
      }
    >
      <label>
        Paket
        <select name="package" required defaultValue="">
          <option value="">Pilih paket</option>
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.start_month.slice(0, 7)} · sisa {p.remaining_quota}/{p.quota}
            </option>
          ))}
        </select>
      </label>
    </ActionForm>
  );
}
