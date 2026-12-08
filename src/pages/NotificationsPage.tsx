import { useCallback } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { dataService } from '../services/dataService';
import { phase2Service } from '../utils/phase2Bridge';
import { codeLabels } from '../utils/monthly';
import { formatDateId, formatMinutes } from '../utils/recap';
import { Intro, NoRows, useAction, useResource } from '../components/Clinic';
import type { AppNotification, Client, ServiceType, SessionRecord } from '../types/domain';

function formatChanges(
  before: SessionRecord | null | undefined,
  after: SessionRecord | undefined,
  clients: Client[],
  services: ServiceType[],
): string[] {
  if (!before || !after) return [];
  const changes: string[] = [];
  if (before.service_date !== after.service_date) {
    changes.push(`Tanggal: ${formatDateId(before.service_date)} → ${formatDateId(after.service_date)}`);
  }
  if (before.client_id !== after.client_id) {
    const prev = clients.find((c) => c.id === before.client_id)?.name ?? before.client_id;
    const next = clients.find((c) => c.id === after.client_id)?.name ?? after.client_id;
    changes.push(`Klien: ${prev} → ${next}`);
  }
  if (before.service_type_id !== after.service_type_id) {
    const prev = services.find((s) => s.id === before.service_type_id)?.name ?? before.service_type_id;
    const next = services.find((s) => s.id === after.service_type_id)?.name ?? after.service_type_id;
    changes.push(`Layanan: ${prev} → ${next}`);
  }
  if (before.duration_minutes !== after.duration_minutes) {
    changes.push(`Durasi: ${formatMinutes(before.duration_minutes)} → ${formatMinutes(after.duration_minutes)}`);
  }
  if ((before.attendance_code ?? 'hadir') !== (after.attendance_code ?? 'hadir')) {
    const prev = codeLabels[before.attendance_code ?? 'hadir'];
    const next = codeLabels[after.attendance_code ?? 'hadir'];
    changes.push(`Kode: ${prev} → ${next}`);
  }
  if (after.admin_note && before.admin_note !== after.admin_note) {
    changes.push(`Catatan admin: ${after.admin_note}`);
  }
  return changes;
}

export function NotificationsPage({ onReadChange }: { onReadChange?: () => void }) {
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          phase2Service.listNotifications(),
          dataService.listClients(),
          dataService.listServiceTypes(),
        ]),
      [],
    ),
  );
  const { run, busy, message } = useAction();

  const [notifications, clients, services] = data ?? [[], [], []];
  const unreadIds = notifications.filter((n) => !n.read_at).map((n) => n.id);

  function markRead(ids: string[]) {
    if (ids.length === 0) return;
    void run(async () => {
      await phase2Service.markNotificationsRead(ids);
      reload();
      onReadChange?.();
    });
  }

  return (
    <section className="clinic-page">
      <Intro title="Notifikasi">
        <p>Pemberitahuan saat sesi Anda dikoreksi atau diverifikasi admin.</p>
      </Intro>

      {feedback}
      {message && <p role="alert">{message}</p>}

      {data && (
        <section className="clinic-panel">
          <header>
            <h2 className="inline-flex items-center gap-2">
              <Bell className="h-4 w-4 text-teal-700" />
              Daftar Notifikasi ({unreadIds.length} belum dibaca)
            </h2>
            {unreadIds.length > 0 && (
              <button
                type="button"
                className="primary inline-flex items-center gap-1.5"
                disabled={busy}
                onClick={() => markRead(unreadIds)}
              >
                <CheckCheck className="h-4 w-4" />
                Tandai semua dibaca
              </button>
            )}
          </header>

          {notifications.length === 0 ? (
            <NoRows />
          ) : (
            <div className="space-y-3">
              {notifications.map((n: AppNotification) => {
                const after = n.payload?.after;
                const clientName = after ? clients.find((c) => c.id === after.client_id)?.name : undefined;
                const changes =
                  n.kind === 'session_corrected'
                    ? formatChanges(n.payload?.before, n.payload?.after, clients, services)
                    : [];
                return (
                  <article
                    key={n.id}
                    className={`clinic-item ${!n.read_at ? 'border-teal-300 bg-teal-50/40' : ''}`}
                  >
                    <header>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>
                          {n.kind === 'session_corrected' ? 'Sesi dikoreksi admin' : 'Sesi diverifikasi admin'}
                        </strong>
                        {!n.read_at && (
                          <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                            Baru
                          </span>
                        )}
                      </div>
                      {!n.read_at && (
                        <button
                          type="button"
                          className="text-action"
                          disabled={busy}
                          onClick={() => markRead([n.id])}
                        >
                          Tandai dibaca
                        </button>
                      )}
                    </header>
                    <p className="mt-1 text-sm text-slate-700">
                      {clientName ? `${clientName} · ` : ''}
                      {after?.service_date ? formatDateId(after.service_date) : ''}
                    </p>
                    {changes.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-700">
                        {changes.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    )}
                    <small className="mt-2 block text-xs text-slate-500">
                      {new Date(n.created_at).toLocaleString('id-ID')}
                    </small>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </section>
  );
}
