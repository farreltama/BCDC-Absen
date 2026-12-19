import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import { Intro, NoRows, usePeriod, useResource } from '../components/Clinic';
import { FormModal, value } from '../components/Form';
import type { TherapistSession } from '../types/domain';
import { codeLabels } from '../utils/calendar';
import { formatDateId, getJakartaTodayIsoDate } from '../utils/recap';
import { Badge, ServiceTag } from '../components/Ui';
import { Pencil, Trash2 } from 'lucide-react';

export function TherapistSessionsPage() {
  const { profile } = useAuth();
  const { year, month, picker } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.listTherapistSessions({ year, month }),
          dataService.listClients(),
          dataService.listTherapistServices(),
          dataService.listPackageSchedules({ year, month }),
          dataService.listTherapistPackages(),
        ]),
      [year, month],
    ),
  );
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'delete'; session: TherapistSession } | null>(null);
  const done = () => {
    setDialog(null);
    reload();
  };
  const [sessions, clients, services, schedules, packages] = data ?? [[], [], [], [], []];
  const clientName = (id?: string) => clients.find((c) => c.id === id)?.name ?? 'Klien';
  const myPlans = schedules.filter((s) => s.therapist_id === profile?.id);
  const editing = dialog?.session;
  const counselling = services.find((s) => s.id === editing?.service_type_id)?.category === 'konseling';

  return (
    <section className="clinic-page">
      <Intro title="Sesi saya" subtitle={data ? `${sessions.length} sesi` : undefined} />
      {picker}
      {feedback}
      {myPlans.length > 0 && (
        <details className="clinic-item">
          <summary>
            <strong>Jadwal awal saya</strong> <span className="muted">{myPlans.length} jadwal</span>
          </summary>
          {myPlans.map((s) => (
            <p key={s.id} className="card-foot">
              <span>
                {formatDateId(s.scheduled_date)}, {clientName(packages.find((p) => p.id === s.package_id)?.client_id)}
              </span>
              <span>{s.duration_minutes} mnt</span>
            </p>
          ))}
        </details>
      )}
      {data && sessions.length === 0 && <NoRows />}
      {sessions.map((s) => (
        <article key={s.id} className="clinic-item">
          <div className="card-foot">
            <span className="faint">{formatDateId(s.service_date)}</span>
            <span className="flex flex-wrap gap-1">
              {s.updated_by !== s.therapist_id && s.updated_by !== s.verified_by ? <Badge tone="info">Dikoreksi admin</Badge> : null}
              {s.status === 'verified' ? <Badge tone="success">Terverifikasi</Badge> : <Badge tone="warning">Menunggu</Badge>}
            </span>
          </div>
          <div className="card-head">
            <div>
              <p className="card-title">{clientName(s.client_id)}</p>
              <p className="card-meta flex flex-wrap items-center gap-1.5">
                <ServiceTag code={services.find((x) => x.id === s.service_type_id)?.code} /> {codeLabels[s.attendance_code]}
                {s.overtime_minutes ? `, kelebihan ${s.overtime_minutes} menit` : ''}
              </p>
            </div>
            <div className="card-side">
              <span>{s.duration_minutes} mnt</span>
            </div>
          </div>
          {s.status === 'pending' && (
            <div className="actions">
              <button type="button" onClick={() => setDialog({ kind: 'edit', session: s })}>
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Ubah
              </button>
              <button type="button" onClick={() => setDialog({ kind: 'delete', session: s })}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Hapus
              </button>
            </div>
          )}
        </article>
      ))}
      {dialog?.kind === 'edit' && editing && (
        <FormModal
          title="Ubah sesi"
          onClose={() => setDialog(null)}
          done={done}
          save={(f) =>
            dataService.updatePendingSession({
              session_id: editing.id,
              expected_updated_at: editing.updated_at,
              service_date: value(f, 'date'),
              duration_minutes: Number(value(f, 'duration')),
              attendance_code: value(f, 'code') as 'hadir' | 'ganti',
              overtime_minutes: counselling ? Number(value(f, 'overtime')) || null : null,
              replaces_session_id: editing.replaces_session_id,
            })
          }
        >
          <label>
            Tanggal
            <input type="date" name="date" required defaultValue={editing.service_date} max={getJakartaTodayIsoDate()} />
          </label>
          <label>
            Kode
            <select name="code" defaultValue={editing.attendance_code}>
              <option value="hadir">Hadir</option>
              <option value="ganti">Ganti</option>
            </select>
          </label>
          <label>
            Durasi aktual (menit)
            <input type="number" name="duration" min={1} required defaultValue={editing.duration_minutes} />
          </label>
          {counselling && (
            <label>
              Kelebihan (menit)
              <input type="number" name="overtime" min={0} defaultValue={editing.overtime_minutes ?? 0} />
            </label>
          )}
        </FormModal>
      )}
      {dialog?.kind === 'delete' && editing && (
        <FormModal
          title="Hapus sesi"
          onClose={() => setDialog(null)}
          done={done}
          label="Ya, hapus"
          save={() => dataService.deletePendingSession({ session_id: editing.id, expected_updated_at: editing.updated_at })}
        >
          <p>
            Hapus sesi {clientName(editing.client_id)} tanggal {formatDateId(editing.service_date)}?
          </p>
        </FormModal>
      )}
    </section>
  );
}
