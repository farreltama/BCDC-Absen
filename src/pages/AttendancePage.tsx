import { Fragment, useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, usePeriod, useResource } from '../components/Clinic';
import { Modal } from '../components/Modal';
import { BulkVerify } from '../components/BulkVerify';
import { ScheduleEditor } from '../components/ScheduleEditor';
import { LinkPackageForm, SessionCard, SessionForm, type SessionContext } from '../components/Sessions';
import type { TherapistPackage, TherapistSession } from '../types/domain';
import {
  cellsByPackage,
  codeLabels,
  codes,
  monthColumns,
  monthKey,
  packageCounts,
  plainPendingSessions,
  summaryTotals,
  visiblePackages,
  weekdayOf,
} from '../utils/calendar';
import { formatDateId, getJakartaTodayIsoDate, getTodayIsoDate } from '../utils/recap';
import { CodeChip, QuotaBeads, ServiceTag } from '../components/Ui';

const DAY_SHORT = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'];

export type AttendanceView = 'kalender' | 'verifikasi' | 'hubungkan';

type Detail =
  | { kind: 'cell'; pkg: TherapistPackage; date: string }
  | { kind: 'list'; title: string; ids: string[] }
  | { kind: 'schedule'; pkg: TherapistPackage };

/** Kalender per paket (R15). readOnly: finance, tanpa panel verifikasi dan tanpa tombol aksi. */
export function AttendancePage({ readOnly = false, view = 'kalender' }: { readOnly?: boolean; view?: AttendanceView }) {
  const { year, month, picker } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.getMonthlyAttendanceV3(year, month),
          dataService.listTherapistSessions(),
          dataService.listClients(),
          dataService.listProfiles(),
          dataService.listServiceCatalog(),
          dataService.listMonthClosings(),
        ]),
      [year, month],
    ),
  );
  const [search, setSearch] = useState('');
  const [therapist, setTherapist] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  if (!data) return feedback;

  const [attendance, allSessions, clients, profiles, services, closings] = data;
  const therapists = profiles.filter((p) => p.role === 'terapis');
  const closedMonths = new Set(closings.map((c) => c.month.slice(0, 7)));
  const closed = closedMonths.has(monthKey(year, month));
  const context: SessionContext = {
    clients,
    therapists,
    services,
    sessions: allSessions,
    packages: attendance.packages,
    closedMonths,
    readOnly,
    changed: reload,
  };
  const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? 'Klien';
  const serviceCode = (id: string) => services.find((s) => s.id === id)?.code ?? '';
  const pending = allSessions.filter((s) => s.status === 'pending' && (!therapist || s.therapist_id === therapist));
  const unlinked = allSessions.filter((s) => !s.package_id);

  const columns = monthColumns(year, month);
  const weekdayCount = columns.filter((c) => c.weekday !== 6).length;
  const cell = cellsByPackage(attendance.schedules, attendance.sessions);
  const needle = search.trim().toLowerCase();
  const packages = visiblePackages(attendance.packages, year, month, attendance.schedules, attendance.sessions)
    .filter((p) => !needle || `${clientName(p.client_id)} ${serviceCode(p.service_type_id)}`.toLowerCase().includes(needle))
    .filter(
      (p) =>
        !therapist ||
        [...attendance.sessions, ...attendance.schedules].some((x) => x.package_id === p.id && x.therapist_id === therapist),
    )
    .sort((a, b) => clientName(a.client_id).localeCompare(clientName(b.client_id), 'id'));
  const shownIds = new Set(packages.map((p) => p.id));
  const rows = attendance.summary.rows.filter((r) => (r.package_id ? shownIds.has(r.package_id) : !needle || r.client_name.toLowerCase().includes(needle)) && (!therapist || r.therapist_id === therapist));
  const totals = summaryTotals(rows);
  const outside = [
    ...attendance.sessions.filter((s) => weekdayOf(s.service_date) === 0).map((s) => `${clientName(s.client_id)} · ${formatDateId(s.service_date)} (sesi)`),
    ...attendance.schedules
      .filter((s) => weekdayOf(s.scheduled_date) === 0)
      .map((s) => `${clientName(attendance.packages.find((p) => p.id === s.package_id)?.client_id ?? '')} · ${formatDateId(s.scheduled_date)} (jadwal)`),
  ];
  const verifiedIds = (match: (s: TherapistSession) => boolean) =>
    attendance.sessions.filter((s) => s.status === 'verified' && match(s)).map((s) => s.id);

  const today = getTodayIsoDate();
  const dayClass = (date: string, weekday: number, extra = '') =>
    [extra, weekday === 6 ? 'sat' : '', date === today ? 'today' : ''].filter(Boolean).join(' ') || undefined;

  function count(n: number, title: string, ids: string[]) {
    return (
      <button type="button" className="link-number" onClick={() => setDetail({ kind: 'list', title, ids })}>
        {n}
      </button>
    );
  }

  return (
    <section className="clinic-page">
      <Intro
        title={view === 'verifikasi' ? `Perlu verifikasi (${pending.length})` : view === 'hubungkan' ? `Perlu dihubungkan ke paket (${unlinked.length})` : 'Absensi'}
        subtitle={
          view === 'verifikasi' && !readOnly
            ? 'Sesi dari portal terapis yang menunggu dicek admin.'
            : view === 'hubungkan' && !readOnly
              ? 'Sesi lama yang belum terhubung ke paket. Hubungkan agar kuota benar.'
              : readOnly
                ? 'Kalender per paket. Pilih sel untuk melihat sesi.'
                : 'Kalender per paket. Pilih sel untuk melihat, mencatat, atau mengoreksi sesi.'
        }
      >
        {closed && <p role="status">Bulan ini sudah ditutup. Catatan terkunci.</p>}
      </Intro>
      {feedback}

      {view !== 'kalender' && !readOnly && (
        <>
          {view === 'verifikasi' && (
            <BulkVerify
              sessions={plainPendingSessions(pending, closedMonths)}
              flagged={pending.length - plainPendingSessions(pending, closedMonths).length}
              done={reload}
            />
          )}
          {(view === 'verifikasi' ? pending : unlinked).length === 0 && <NoRows />}
          {(view === 'verifikasi' ? pending : unlinked).map((s) =>
            view === 'verifikasi' ? (
              <SessionCard key={s.id} session={s} context={context} showClient />
            ) : (
              <article key={s.id} className="clinic-item">
                <div className="card-head">
                  <div>
                    <p className="card-title">
                      {clientName(s.client_id)} <ServiceTag code={serviceCode(s.service_type_id)} />
                    </p>
                    <p className="card-meta">{formatDateId(s.service_date)}</p>
                  </div>
                  <div className="card-side">
                    <CodeChip code={s.attendance_code} pending={s.status === 'pending'} />
                    <span>{s.duration_minutes} mnt</span>
                  </div>
                </div>
                <LinkPackageForm session={s} context={context} />
              </article>
            ),
          )}
        </>
      )}

      {(view === 'kalender' || readOnly) && (
        <>
          <div className="clinic-filters">
            {picker}
            <label>
              Cari klien atau paket
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <label>
              Terapis
              <select value={therapist} onChange={(e) => setTherapist(e.target.value)}>
                <option value="">Semua terapis</option>
                {therapists.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.display_name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="legend">
            {codes.map((c) => (
              <span key={c}>
                <CodeChip code={c} /> {codeLabels[c]}
              </span>
            ))}
            <span>
              <CodeChip code="hadir" pending /> Menunggu verifikasi
            </span>
            <span>
              <span className="sched-dot" aria-hidden /> Jadwal awal
            </span>
            <span>
              <QuotaBeads quota={3} remaining={1} label="" /> Manik kuota: terisi = terpakai, kosong = sisa
            </span>
          </p>
          {packages.length === 0 ? (
            <NoRows />
          ) : (
            <div className="sheet-scroll">
              <table className="sheet">
                <thead>
                  <tr>
                    <th rowSpan={2} className="sheet-name">Klien & paket</th>
                    <th rowSpan={2}>Baris</th>
                    <th colSpan={weekdayCount}>Senin–Jumat</th>
                    <th colSpan={columns.length - weekdayCount} className="sat group-sat">
                      Sabtu
                    </th>
                    {codes.map((c) => (
                      <th key={c} rowSpan={2}>{codeLabels[c]}</th>
                    ))}
                    <th rowSpan={2}>Sisa</th>
                  </tr>
                  <tr>
                    {columns.map((c) => (
                      <th key={c.date} className={dayClass(c.date, c.weekday, 'day')} aria-label={formatDateId(c.date)}>
                        <small>{DAY_SHORT[c.weekday]}</small>
                        <b>{c.day}</b>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {packages.map((p) => {
                    const counts = packageCounts(rows, p.id);
                    const label = `${clientName(p.client_id)} ${serviceCode(p.service_type_id)}`;
                    const remaining = rows.find((r) => r.package_id === p.id)?.remaining ?? p.remaining_quota;
                    return (
                      <Fragment key={p.id}>
                        <tr className="plan-row">
                          <th rowSpan={2} className="sheet-name">
                            <span className="client">{clientName(p.client_id)}</span>
                            <span className="pkg">
                              <ServiceTag code={serviceCode(p.service_type_id)} /> {p.quota} sesi, mulai {p.start_month.slice(0, 7)}
                            </span>
                            {services.find((x) => x.id === p.service_type_id)?.consumes_quota !== false && (
                              <QuotaBeads quota={p.quota} remaining={remaining} />
                            )}
                            {!readOnly && (
                              <button type="button" className="link-number" onClick={() => setDetail({ kind: 'schedule', pkg: p })}>
                                Jadwal
                              </button>
                            )}
                          </th>
                          <td className="row-label">Jadwal awal</td>
                          {columns.map((c) => (
                            <td key={c.date} className={dayClass(c.date, c.weekday)}>
                              {cell(p.id, c.date).schedules.length ? <span className="sched-dot" role="img" aria-label="Terjadwal" /> : ''}
                            </td>
                          ))}
                          {codes.map((code) => (
                            <td key={code} rowSpan={2} className="sum">
                              {count(counts[code], `${label} · ${codeLabels[code]}`, verifiedIds((s) => s.package_id === p.id && s.attendance_code === code && (!therapist || s.therapist_id === therapist)))}
                            </td>
                          ))}
                          <td rowSpan={2} className="sum">
                            <button
                              type="button"
                              className="link-number"
                              onClick={() =>
                                setDetail({
                                  kind: 'list',
                                  title: `${label} · sesi pemakai kuota`,
                                  ids: allSessions
                                    .filter((s) => s.package_id === p.id && s.status === 'verified' && services.find((x) => x.id === s.service_type_id)?.consumes_quota !== false && ['hadir', 'ganti', 'hangus'].includes(s.attendance_code) && s.service_date.slice(0, 7) <= monthKey(year, month))
                                    .map((s) => s.id),
                                })
                              }
                            >
                              {services.find((x) => x.id === p.service_type_id)?.consumes_quota === false ? '–' : `${remaining}/${p.quota}`}
                            </button>
                          </td>
                        </tr>
                        <tr className="real-row">
                          <td className="row-label">Realisasi</td>
                          {columns.map((c) => {
                            const value = cell(p.id, c.date);
                            return (
                              <td key={c.date} className={dayClass(c.date, c.weekday)}>
                                <button
                                  type="button"
                                  className="sheet-cell"
                                  aria-label={`${label}, ${formatDateId(c.date)}, ${value.sessions.map((s) => codeLabels[s.attendance_code]).join(', ') || 'kosong'}`}
                                  onClick={() => setDetail({ kind: 'cell', pkg: p, date: c.date })}
                                >
                                  {value.sessions.slice(0, 2).map((s) => (
                                    <CodeChip key={s.id} code={s.attendance_code} pending={s.status === 'pending'} />
                                  ))}
                                  {value.sessions.length > 2 ? <span>+{value.sessions.length - 2}</span> : null}
                                  {value.sessions.length === 0 ? '·' : null}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {outside.length > 0 && (
            <section className="clinic-panel">
              <header>
                <h2>Di luar kalender: {outside.length} catatan di hari Minggu</h2>
                <p className="panel-note">Kalender hanya Senin sampai Sabtu. Catatan ini tetap dihitung.</p>
              </header>
              {outside.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </section>
          )}
          <p role="status" className="status-strip">
            <strong>Seluruh klinik bulan ini</strong>
            <span>Kuota {attendance.summary.totals.quota}</span>
            <span>Sisa {attendance.summary.totals.remaining}</span>
            <span>Hangus karena berhenti {attendance.summary.totals.forfeited}</span>
          </p>
          {rows.length > 0 && (
            <section className="clinic-panel">
              <header>
                <h2>Ringkasan per terapis</h2>
              </header>
              <div className="sheet-scroll">
                <table className="sheet">
                  <thead>
                    <tr>
                      <th>Terapis</th>
                      <th>Klien</th>
                      {codes.map((c) => (
                        <th key={c}>{codeLabels[c]}</th>
                      ))}
                      <th>Sisa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.therapists.map((group) => (
                      <Fragment key={group.id}>
                        {group.rows.map((r) => (
                          <tr key={`${r.package_id}/${r.client_id}`}>
                            <td>{r.therapist_name}</td>
                            <td>{r.client_name}</td>
                            {codes.map((c) => (
                              <td key={c}>
                                {count(r[c], `${r.therapist_name} · ${r.client_name} · ${codeLabels[c]}`, verifiedIds((s) => s.package_id === r.package_id && s.therapist_id === r.therapist_id && s.attendance_code === c))}
                              </td>
                            ))}
                            <td>{r.quota ? `${r.remaining}/${r.quota}` : '–'}</td>
                          </tr>
                        ))}
                        <tr className="subtotal-row">
                          <td colSpan={2}>Total {group.name}</td>
                          {codes.map((c) => (
                            <td key={c}>{group.total[c]}</td>
                          ))}
                          <td />
                        </tr>
                      </Fragment>
                    ))}
                    <tr className="total-row">
                      <td colSpan={2}>Total</td>
                      {codes.map((c) => (
                        <td key={c}>{totals.total[c]}</td>
                      ))}
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {detail?.kind === 'cell' && (
        <Modal title={`${clientName(detail.pkg.client_id)} · ${formatDateId(detail.date)}`} onClose={() => setDetail(null)}>
          {cell(detail.pkg.id, detail.date).schedules.map((s) => (
            <p key={s.id}>
              Jadwal awal: {therapists.find((t) => t.id === s.therapist_id)?.display_name} · {s.duration_minutes} menit
            </p>
          ))}
          {cell(detail.pkg.id, detail.date).sessions.map((s) => (
            <SessionCard key={s.id} session={s} context={context} />
          ))}
          {cell(detail.pkg.id, detail.date).sessions.length === 0 && <p>Belum ada sesi.</p>}
          {!readOnly && detail.date > getJakartaTodayIsoDate() && (
            <p className="muted">
              Tanggal ini belum terjadi. Untuk merencanakan sesi, atur di{' '}
              <button type="button" className="link-number" onClick={() => setDetail({ kind: 'schedule', pkg: detail.pkg })}>
                Jadwal paket
              </button>
              .
            </p>
          )}
          {!readOnly && !closedMonths.has(detail.date.slice(0, 7)) && (
            <details>
              <summary>{detail.date > getJakartaTodayIsoDate() ? 'Catat Izin/Hutang' : 'Catat hasil'}</summary>
              <SessionForm
                context={context}
                pkg={detail.pkg}
                date={detail.date}
                duration={cell(detail.pkg.id, detail.date).schedules[0]?.duration_minutes}
                done={reload}
              />
            </details>
          )}
        </Modal>
      )}
      {detail?.kind === 'list' && (
        <Modal title={detail.title} onClose={() => setDetail(null)}>
          {detail.ids.length === 0 && <p>Tidak ada sesi.</p>}
          {allSessions
            .filter((s) => detail.ids.includes(s.id))
            .map((s) => (
              <SessionCard key={s.id} session={s} context={{ ...context, readOnly: true }} showClient />
            ))}
        </Modal>
      )}
      {detail?.kind === 'schedule' && (
        <ScheduleEditor
          pkg={detail.pkg}
          title={clientName(detail.pkg.client_id)}
          therapists={therapists}
          onClose={() => setDetail(null)}
          onChanged={reload}
        />
      )}
    </section>
  );
}
