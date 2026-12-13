import { Fragment, useCallback, useMemo, useState, type FormEvent } from 'react';
import { dataService } from '../services/dataService';
import { attendanceGrid, codeLabels, codes, shortCodes } from '../utils/monthly';
import { formatDateId } from '../utils/recap';
import { Intro, NoRows, useAction, usePeriod, useResource } from '../components/Clinic';
import { Modal } from '../components/Modal';
import { SessionActions } from '../components/SessionActions';
import type { AttendanceCode, Profile, ServiceType } from '../types/domain';

export function AttendancePage({ readOnly = false }: { readOnly?: boolean }) {
  const { year, month, picker } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.getMonthlyAttendance(year, month),
          dataService.listProfiles(),
          dataService.listServiceTypes(),
        ]),
      [year, month],
    ),
  );

  const [search, setSearch] = useState('');
  const [therapistFilter, setTherapistFilter] = useState('');
  const [codeFilter, setCodeFilter] = useState<'' | AttendanceCode>('');
  const [selected, select] = useState<{ client: string; date: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [record, setRecord] = useState(false);

  const filteredSessions = useMemo(() => {
    const all = data?.[0].sessions ?? [];
    return all.filter(
      (s) =>
        (!therapistFilter || s.therapist_id === therapistFilter) &&
        (!codeFilter || (s.attendance_code ?? 'hadir') === codeFilter),
    );
  }, [data, therapistFilter, codeFilter]);

  const grid = useMemo(
    () => attendanceGrid(year, month, data?.[0].schedules ?? [], filteredSessions),
    [year, month, data, filteredSessions],
  );

  const clients = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID');
    return (data?.[0].clients ?? []).filter((c) => !q || c.name.toLocaleLowerCase('id-ID').includes(q));
  }, [data, search]);

  const cell = selected && grid.cell(selected.client, selected.date);
  const therapists = data?.[1].filter((p) => p.role === 'terapis') ?? [];
  const services = data?.[2] ?? [];
  const weekdayCols = grid.columns.filter((c) => c.weekday !== 6);
  const saturdayCols = grid.columns.filter((c) => c.weekday === 6);

  return (
    <section className="clinic-page">
      <Intro title="Absensi Bulanan">
        <p>Jadwal awal dan hasil sesi per klien (Senin–Jumat dan blok Sabtu terpisah).</p>
      </Intro>

      <div className="clinic-filters">
        {picker}
        <label>
          Cari klien
          <input type="search" placeholder="Nama klien..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          Terapis
          <select value={therapistFilter} onChange={(e) => setTherapistFilter(e.target.value)}>
            <option value="">Semua terapis</option>
            {therapists.map((t) => (
              <option key={t.id} value={t.id}>
                {t.display_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Kode
          <select value={codeFilter} onChange={(e) => setCodeFilter(e.target.value as '' | AttendanceCode)}>
            <option value="">Semua kode</option>
            {codes.map((c) => (
              <option key={c} value={c}>
                {codeLabels[c]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="legend">
        {codes.map((c) => (
          <span key={c} className={'code ' + c}>
            {shortCodes[c]} · {codeLabels[c]}
          </span>
        ))}
        <small>● Menunggu verifikasi</small>
      </div>

      {message && <p role="status">{message}</p>}
      {feedback}

      {data &&
        (clients.length ? (
          <div className="sheet-scroll">
            <table className="sheet">
              <caption className="sr-only">Jadwal awal dan hasil sesi per klien</caption>
              <thead>
                <tr>
                  <th rowSpan={2} className="sticky-col">
                    Klien
                  </th>
                  <th rowSpan={2} className="sticky-subcol">
                    Baris
                  </th>
                  {weekdayCols.length > 0 && (
                    <th colSpan={weekdayCols.length} className="weekday-group">
                      Senin–Jumat
                    </th>
                  )}
                  {saturdayCols.length > 0 && (
                    <th colSpan={saturdayCols.length} className="saturday-group">
                      Sabtu
                    </th>
                  )}
                </tr>
                <tr>
                  {grid.columns.map((c) => (
                    <th key={c.date} className={c.weekday === 6 ? 'saturday-col' : 'weekday-col'}>
                      {c.day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <Fragment key={client.id}>
                    {['Jadwal Awal', 'Hasil 1', 'Hasil 2'].map((label, i) => (
                      <tr key={label} className={i === 0 ? 'schedule-row' : ''}>
                        {i === 0 && (
                          <th rowSpan={3} scope="rowgroup" className="sticky-col">
                            {client.name}
                          </th>
                        )}
                        <td className="sticky-subcol">{label}</td>
                        {grid.columns.map((c) => {
                          const day = grid.cell(client.id, c.date);
                          const session = day.sessions[i - 1];
                          const code = session?.attendance_code ?? 'hadir';
                          return (
                            <td key={c.date}>
                              <button
                                type="button"
                                aria-label={client.name + ', ' + formatDateId(c.date) + ', ' + label}
                                onClick={() => {
                                  select({ client: client.id, date: c.date });
                                  setRecord(false);
                                  setMessage(null);
                                }}
                              >
                                {i === 0 ? (
                                  day.schedules
                                    .map((p) => {
                                      const st = services.find((s) => s.id === p.service_type_id);
                                      return st?.code ?? st?.name ?? 'Jadwal';
                                    })
                                    .join(' / ') || '·'
                                ) : session ? (
                                  <span className={'code ' + code}>
                                    {shortCodes[code]}
                                    {session.status === 'pending' && ' ●'}
                                  </span>
                                ) : (
                                  '·'
                                )}
                                {i === 2 && day.sessions.length > 2 && <b> +{day.sessions.length - 2}</b>}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <NoRows />
        ))}

      {selected && cell && data && (
        <Modal
          title={(clients.find((c) => c.id === selected.client)?.name ?? 'Klien') + ' · ' + formatDateId(selected.date)}
          onClose={() => select(null)}
        >
          <h3 className="font-semibold text-slate-900">Jadwal awal</h3>
          {cell.schedules.length ? (
            cell.schedules.map((p) => (
              <p key={p.id}>
                {services.find((s) => s.id === p.service_type_id)?.name} ·{' '}
                {p.start_time?.slice(0, 5) || 'Jam belum diatur'}
              </p>
            ))
          ) : (
            <p className="text-sm text-slate-500">Belum ada jadwal.</p>
          )}
          <h3 className="mt-4 font-semibold text-slate-900">Hasil hari ini</h3>
          {!cell.sessions.length && <p className="text-sm text-slate-500">Belum ada sesi.</p>}
          {cell.sessions.map((s) => (
            <article key={s.id} className="clinic-item">
              <strong>
                {s.service_type_name} · {codeLabels[s.attendance_code ?? 'hadir']}
              </strong>
              <p>
                {s.therapist_name} · {s.duration_minutes} menit ·{' '}
                {s.status === 'verified' ? 'Terverifikasi' : 'Menunggu verifikasi'}
              </p>
              {!readOnly && s.status === 'pending' && (
                <SessionActions
                  session={s}
                  clients={data[0].clients}
                  therapists={therapists}
                  serviceTypes={services}
                  onChanged={reload}
                  onMessage={setMessage}
                />
              )}
            </article>
          ))}
          {message && <p role="alert">{message}</p>}
          {readOnly ? null : record ? (
            <RecordForm
              client={selected.client}
              date={selected.date}
              therapists={therapists}
              services={services}
              done={() => {
                setRecord(false);
                reload();
              }}
            />
          ) : (
            <button type="button" className="primary mt-3" onClick={() => setRecord(true)}>
              Catat kode
            </button>
          )}
        </Modal>
      )}
    </section>
  );
}

function RecordForm({
  client,
  date,
  therapists,
  services,
  done,
}: {
  client: string;
  date: string;
  therapists: Profile[];
  services: ServiceType[];
  done: () => void;
}) {
  const [code, setCode] = useState<AttendanceCode>('izin');
  const [id] = useState(() => crypto.randomUUID());
  const { run, busy, message } = useAction();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      await dataService.recordSession({
        id,
        client_id: client,
        service_date: date,
        service_type_id: String(f.get('service')),
        therapist_id: String(f.get('therapist')),
        duration_minutes: Number(f.get('minutes')),
        attendance_code: code,
        admin_note: String(f.get('note')).trim() || null,
      });
      done();
    });
  }

  return (
    <form className="clinic-form mt-4" onSubmit={submit}>
      <h3 className="font-semibold text-slate-900">Catat hasil terverifikasi</h3>
      <label>
        Terapis
        <select required name="therapist" defaultValue="">
          <option value="">Pilih terapis</option>
          {therapists
            .filter((p) => p.is_active)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Layanan
        <select required name="service" defaultValue="">
          <option value="">Pilih layanan</option>
          {services
            .filter((s) => s.is_active)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Kode
        <select value={code} onChange={(e) => setCode(e.target.value as AttendanceCode)}>
          {codes.map((c) => (
            <option key={c} value={c}>
              {codeLabels[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Durasi (menit)
        <input name="minutes" required type="number" step="1" min={['izin', 'hangus'].includes(code) ? 0 : 1} />
      </label>
      <label>
        Catatan
        <textarea name="note" />
      </label>
      {message && <p role="alert">{message}</p>}
      <button type="submit" className="primary" disabled={busy}>
        Simpan sebagai sesi terverifikasi
      </button>
    </form>
  );
}
