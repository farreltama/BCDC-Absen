import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { NoRows, useResource } from './Clinic';
import { Tabs } from './Tabs';
import { Badge, CodeChip, QuotaBeads, ServiceTag } from './Ui';
import { EyeOff } from 'lucide-react';
import { buildPortalSimulation } from '../utils/portalSimulation';
import { codeLabels, sessionChanges } from '../utils/calendar';
import { formatDateId } from '../utils/recap';

const views = [
  { id: 'input', label: 'Input Sesi' },
  { id: 'sesi', label: 'Sesi Saya' },
  { id: 'notifikasi', label: 'Notifikasi' },
] as const;
const titles = { session_corrected: 'Sesi dikoreksi admin', session_verified: 'Sesi diverifikasi', session_deleted: 'Sesi dihapus' } as const;
const units = { per_sesi: 'per sesi', per_jam: 'per jam', per_menit: 'per menit' } as const;

/** A12: read-only view of one therapist's portal. No therapist token, nothing is saved, no money. */
export function PortalSimulation() {
  const [therapistId, setTherapistId] = useState('');
  const [view, setView] = useState<string>('input');
  const { data, feedback } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.listProfiles(),
          dataService.listClients(),
          dataService.listAssignments(),
          dataService.listTherapistPackages(),
          dataService.listTherapistServices(),
          dataService.listTherapistSessions(),
        ]),
      [],
    ),
  );
  const notes = useResource(
    useCallback(
      () => (therapistId ? dataService.listNotificationsOfTherapist(therapistId) : Promise.resolve([])),
      [therapistId],
    ),
  );
  if (!data) return feedback;
  const [profiles, clients, assignments, packages, services, sessions] = data;
  const therapists = profiles.filter((p) => p.role === 'terapis');
  const chosen = therapists.find((t) => t.id === therapistId);
  const sim = therapistId
    ? buildPortalSimulation({
        therapistId,
        assignments,
        clients,
        packages,
        services,
        sessions,
        notifications: notes.data ?? [],
      })
    : null;
  const svc = (id: string) => sim?.services.find((s) => s.id === id);
  const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? '-';

  return (
    <section className="clinic-page" aria-label="Simulasi Portal Terapis">
      <h2 className="section-title">Simulasi Portal Terapis</h2>
      <p className="muted">Lihat portal seperti yang dilihat terapis. Hanya baca.</p>
      <p className="clinic-item sim-banner" role="note">
        <EyeOff className="h-4 w-4" aria-hidden /> Tampilan hanya-baca dari data terapis yang dipilih. Tidak memakai akun terapis dan
        tidak menyimpan apa pun. Nominal uang tidak pernah tampil di portal terapis.
      </p>
      <label className="field">
        Terapis
        <select value={therapistId} onChange={(e) => setTherapistId(e.target.value)}>
          <option value="">Pilih terapis</option>
          {therapists.map((t) => (
            <option key={t.id} value={t.id}>
              {t.display_name}
              {t.is_active && t.employment_status !== 'resign' ? '' : ' (nonaktif)'}
            </option>
          ))}
        </select>
      </label>
      {!sim && <p className="muted">Pilih terapis untuk melihat tampilannya.</p>}
      {sim && chosen && (
        <>
          <Tabs label="Bagian portal terapis" tabs={views} active={view} onChange={setView} />
          {view === 'input' && (
            <>
              <p className="muted">Klien dan paket yang bisa dipilih {chosen.display_name} saat mencatat sesi.</p>
              {sim.clients.length === 0 && <NoRows />}
              {sim.clients.map((c) => (
                <article key={c.id} className="clinic-item">
                  <p className="card-title">{c.name}</p>
                  <p className="card-meta">{c.parent_phone ?? '-'}</p>
                  {c.packages.length === 0 && <p className="muted">Belum ada paket aktif dengan sisa kuota.</p>}
                  {c.packages.map((p) => {
                    const s = svc(p.service_type_id);
                    return (
                      <div key={p.id} className="pkg-card">
                        <p className="card-title"><ServiceTag code={s?.code} /> {s?.name}</p>
                        <span className="quota"><QuotaBeads quota={p.quota} remaining={p.remaining_quota} /> Sisa {p.remaining_quota}/{p.quota}</span>
                        <p className="card-meta">
                          Durasi standar {p.duration_minutes ?? s?.standard_duration_minutes ?? '-'} menit, {s ? units[s.billing_unit] : ''}
                        </p>
                      </div>
                    );
                  })}
                </article>
              ))}
            </>
          )}
          {view === 'sesi' && (
            <>
              {sim.sessions.length === 0 && <NoRows />}
              {sim.sessions.map((s) => (
                <article key={s.id} className="clinic-item">
                  <div className="card-foot">
                    <span className="faint">{formatDateId(s.service_date)}</span>
                    {s.status === 'verified' ? <Badge tone="success">Terverifikasi</Badge> : <Badge tone="warning">Menunggu</Badge>}
                  </div>
                  <div className="card-head">
                    <div>
                      <p className="card-title">{clientName(s.client_id)}</p>
                      <p className="card-meta flex flex-wrap items-center gap-1.5">
                        <ServiceTag code={svc(s.service_type_id)?.code} /> {codeLabels[s.attendance_code]}
                        {s.overtime_minutes ? `, kelebihan ${s.overtime_minutes} menit` : ''}
                      </p>
                    </div>
                    <div className="card-side">
                      <CodeChip code={s.attendance_code} pending={s.status === 'pending'} />
                      <span>{s.duration_minutes} mnt</span>
                    </div>
                  </div>
                </article>
              ))}
            </>
          )}
          {view === 'notifikasi' && (
            <>
              {notes.feedback}
              {notes.data && sim.notifications.length === 0 && <NoRows />}
              {sim.notifications.map((n) => (
                <article key={n.id} className={`clinic-item${n.read_at ? ' read' : ''}`}>
                  <div className="card-head">
                    <p className="card-title">
                      {!n.read_at && <span className="unread-dot" aria-label="Belum dibaca" role="img" />}
                      {titles[n.kind]}
                    </p>
                    <span className="faint">{formatDateId(n.created_at.slice(0, 10))}</span>
                  </div>
                  {sessionChanges(n.payload, (id) => clientName(id) !== '-' ? clientName(id) : svc(id)?.name ?? '-').map((line) => (
                    <p key={line} className="diff">{line}</p>
                  ))}
                </article>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
