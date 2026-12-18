import { useCallback } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, useAction, useResource } from '../components/Clinic';
import type { TherapistNotification } from '../types/domain';
import { sessionChanges } from '../utils/calendar';
import { formatDateId } from '../utils/recap';

const titles: Record<TherapistNotification['kind'], string> = {
  session_corrected: 'Sesi dikoreksi admin',
  session_verified: 'Sesi diverifikasi',
  session_deleted: 'Sesi dihapus',
};

export function NotificationsPage({ onReadChange }: { onReadChange?: () => void }) {
  const { data: loaded, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([dataService.listTherapistNotifications(), dataService.listClients(), dataService.listTherapistServices()]),
      [],
    ),
  );
  const [data, clients, services] = loaded ?? [undefined, [], []];
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? services.find((s) => s.id === id)?.name ?? '-';
  const { run, busy, message } = useAction();
  const unread = data?.filter((n) => !n.read_at).map((n) => n.id) ?? [];
  const mark = (ids: string[]) =>
    void run(async () => {
      await dataService.markNotificationsRead(ids);
      reload();
      onReadChange?.();
    });

  return (
    <section className="clinic-page">
      <Intro title="Notifikasi" subtitle={unread.length ? `${unread.length} belum dibaca` : undefined}>
        {unread.length > 0 && (
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => mark(unread)}>
            Tandai semua dibaca
          </button>
        )}
      </Intro>
      {feedback}
      {message && <p role="alert">{message}</p>}
      {data?.length === 0 && <NoRows />}
      {data?.map((n) => (
        <article key={n.id} className={`clinic-item${n.read_at ? ' read' : ''}`}>
          <div className="card-head">
            <p className="card-title">
              {!n.read_at && <span className="unread-dot" aria-label="Belum dibaca" role="img" />}
              {titles[n.kind]}
            </p>
            <span className="faint">{formatDateId(n.created_at.slice(0, 10))}</span>
          </div>
          {sessionChanges(n.payload, name).length > 0 && (
            <div className="diff">
              {sessionChanges(n.payload, name).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          {!n.read_at && (
            <div className="actions">
              <button type="button" disabled={busy} onClick={() => mark([n.id])}>
                Tandai dibaca
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
