import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import { Intro, NoRows, usePeriod, useResource } from '../components/Clinic';
import { FormModal, value } from '../components/Form';
import type { TherapistSession } from '../types/domain';
import { codeLabels } from '../utils/calendar';
import { formatDateId } from '../utils/recap';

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
      <Intro title="Sesi Saya" />
      {picker}
      {feedback}
      {myPlans.length > 0 && (
        <details className="clinic-item">
          <summary>Jadwal awal saya ({myPlans.length})</summary>
          {myPlans.map((s) => (
            <p key={s.id}>
              {formatDateId(s.scheduled_date)} · {clientName(packages.find((p) => p.id === s.package_id)?.client_id)} · {s.duration_minutes} menit
            </p>
          ))}
        </details>
      )}
      {data && sessions.length === 0 && <NoRows />}
      {sessions.map((s) => (
        <article key={s.id} className="clinic-item">
          <strong>
            {formatDateId(s.service_date)} · {clientName(s.client_id)}
          </strong>
          <p>
            {services.find((x) => x.id === s.service_type_id)?.code} · {codeLabels[s.attendance_code]} · {s.duration_minutes} menit
            {s.overtime_minutes ? ` · kelebihan ${s.overtime_minutes} menit` : ''} · {s.status === 'verified' ? 'Terverifikasi' : '⧗ Menunggu'}
            {s.updated_by !== s.therapist_id && s.updated_by !== s.verified_by ? ' · Dikoreksi admin' : ''}
          </p>
          {s.status === 'pending' && (
            <div className="actions">
              <button type="button" onClick={() => setDialog({ kind: 'edit', session: s })}>
                Edit
              </button>
              <button type="button" onClick={() => setDialog({ kind: 'delete', session: s })}>
                Hapus
              </button>
            </div>
          )}
        </article>
      ))}
      {dialog?.kind === 'edit' && editing && (
        <FormModal
          title="Edit sesi"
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
            <input type="date" name="date" required defaultValue={editing.service_date} />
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
