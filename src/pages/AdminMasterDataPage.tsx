import { useCallback, useState, type ReactNode } from 'react';
import { dataService } from '../services/dataService';
import { phase2Service } from '../utils/phase2Bridge';
import type { ClientSchedule, Client, Profile, ServiceType, UserRole } from '../types/domain';
import { Intro, NoRows, useResource, useAction } from '../components/Clinic';
import { Modal } from '../components/Modal';
import { rupiah } from '../utils/monthly';
import { getTodayIsoDate } from '../utils/recap';

const tabs = ['Klien', 'Terapis & Psikolog', 'Jenis Layanan', 'Penugasan', 'Akun Admin/Finance'] as const;
type Editor =
  | { kind: 'client'; row?: Client }
  | { kind: 'service'; row?: ServiceType }
  | { kind: 'profile'; row?: Profile }
  | { kind: 'password' | 'active'; row: Profile }
  | { kind: 'schedule'; client: Client; row?: ClientSchedule }
  | { kind: 'end'; row: ClientSchedule };

const weekdays = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const value = (f: FormData, key: string) => String(f.get(key) ?? '').trim();

function EditorForm({
  children,
  save,
  done,
  label = 'Simpan',
}: {
  children: ReactNode;
  save: (f: FormData) => Promise<unknown>;
  done: () => void;
  label?: string;
}) {
  const { run, busy, message } = useAction();
  return (
    <form
      className="clinic-form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void run(async () => {
          await save(f);
          done();
        });
      }}
    >
      {children}
      {message && <p role="alert">{message}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {label}
      </button>
    </form>
  );
}

export function AdminMasterDataPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Klien');
  const [editor, edit] = useState<Editor | null>(null);
  const [selected, setSelected] = useState('');
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.listClients(),
          dataService.listProfiles(),
          dataService.listServiceTypes(),
          dataService.listAssignments(),
          phase2Service.listClientSchedule().catch(() => [] as ClientSchedule[]),
        ]),
      [],
    ),
  );
  const { run, busy, message } = useAction();
  const done = () => {
    edit(null);
    reload();
  };

  const [clients, profiles, services, assignments, schedules] = data ?? [[], [], [], [], []];
  const therapists = profiles.filter((p) => p.role === 'terapis');
  const personnel = tab === tabs[1] ? therapists : profiles.filter((p) => p.role !== 'terapis');

  function status(active: boolean) {
    return active ? 'Aktif' : 'Nonaktif';
  }

  return (
    <section className="clinic-page">
      <Intro title="Database">
        <p>Pengaturan klinik: klien, jadwal awal, terapis &amp; psikolog, layanan, penugasan, dan akun.</p>
      </Intro>

      <nav aria-label="Pengaturan klinik" className="clinic-tabs">
        {tabs.map((t) => (
          <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>

      {feedback}
      {message && <p role="alert">{message}</p>}

      {data && (
        <section className="clinic-panel">
          <header>
            <h2>{tab}</h2>
            {tab !== tabs[3] && (
              <button
                type="button"
                className="primary"
                onClick={() => edit({ kind: tab === tabs[0] ? 'client' : tab === tabs[2] ? 'service' : 'profile' })}
              >
                Tambah {tab === tabs[0] ? 'klien' : tab === tabs[2] ? 'layanan' : 'akun'}
              </button>
            )}
          </header>

          {tab === tabs[0] &&
            clients.map((c) => (
              <article key={c.id} className="clinic-item">
                <header>
                  <strong>
                    {c.name} · {status(c.is_active)}
                  </strong>
                  <button type="button" onClick={() => edit({ kind: 'client', row: c })}>
                    Edit klien
                  </button>
                </header>
                <details>
                  <summary>Jadwal awal mingguan</summary>
                  {schedules
                    .filter((p) => p.client_id === c.id)
                    .map((p) => (
                      <div className="clinic-item" key={p.id}>
                        <p>
                          {weekdays[p.weekday]} {p.start_time?.slice(0, 5)} ·{' '}
                          {services.find((st) => st.id === p.service_type_id)?.name} ·{' '}
                          {profiles.find((t) => t.id === p.therapist_id)?.display_name ?? 'Tanpa terapis'}
                        </p>
                        <small>
                          {p.valid_from} — {p.valid_to ?? 'berlanjut'}
                        </small>
                        <div className="actions">
                          <button type="button" onClick={() => edit({ kind: 'schedule', client: c, row: p })}>
                            Edit jadwal
                          </button>
                          <button type="button" onClick={() => edit({ kind: 'end', row: p })}>
                            Akhiri jadwal
                          </button>
                        </div>
                      </div>
                    ))}
                  <button type="button" className="text-action" onClick={() => edit({ kind: 'schedule', client: c })}>
                    Tambah jadwal
                  </button>
                </details>
              </article>
            ))}

          {tab === tabs[2] &&
            services.map((st) => (
              <article key={st.id} className="clinic-item">
                <header>
                  <strong>
                    {st.code} · {st.name}
                  </strong>
                  <button type="button" onClick={() => edit({ kind: 'service', row: st })}>
                    Edit layanan
                  </button>
                </header>
                <p>
                  {rupiah(st.price_per_session ?? 0)} per sesi · {status(st.is_active)}
                </p>
              </article>
            ))}

          {(tab === tabs[1] || tab === tabs[4]) &&
            personnel.map((p) => (
              <article key={p.id} className="clinic-item">
                <strong>
                  {p.display_name} · {status(p.is_active)}
                </strong>
                <p>{[p.username, p.role, p.job_title, p.discipline].filter(Boolean).join(' · ')}</p>
                <div className="actions">
                  <button type="button" onClick={() => edit({ kind: 'profile', row: p })}>
                    Edit profil
                  </button>
                  <button type="button" onClick={() => edit({ kind: 'password', row: p })}>
                    Reset sandi
                  </button>
                  <button type="button" onClick={() => edit({ kind: 'active', row: p })}>
                    {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </div>
              </article>
            ))}

          {tab === tabs[3] && (
            <>
              <label className="clinic-field">
                Terapis
                <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                  <option value="">Pilih terapis</option>
                  {therapists.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name}
                    </option>
                  ))}
                </select>
              </label>
              {selected &&
                clients.map((c) => {
                  const assigned = assignments.some((a) => a.therapist_id === selected && a.client_id === c.id);
                  return (
                    <label key={c.id} className="report-line">
                      {c.name}
                      <input
                        type="checkbox"
                        checked={assigned}
                        disabled={
                          busy || (!assigned && (!c.is_active || !therapists.find((t) => t.id === selected)?.is_active))
                        }
                        onChange={() =>
                          void run(async () => {
                            if (assigned) await dataService.unassignClient(selected, c.id);
                            else await dataService.assignClient(selected, c.id);
                            reload();
                          })
                        }
                      />
                    </label>
                  );
                })}
            </>
          )}

          {tab === tabs[0] && !clients.length && <NoRows />}
        </section>
      )}

      {editor?.kind === 'client' && (
        <Modal title={editor.row ? 'Edit klien' : 'Tambah klien'} onClose={() => edit(null)}>
          <EditorForm
            done={done}
            save={(f) =>
              editor.row
                ? dataService.updateClient(editor.row.id, { name: value(f, 'name'), is_active: f.has('active') })
                : dataService.createClient(value(f, 'name'))
            }
          >
            <label>
              Nama klien
              <input required name="name" defaultValue={editor.row?.name} />
            </label>
            {editor.row && (
              <label>
                <input type="checkbox" name="active" defaultChecked={editor.row.is_active} /> Aktif
              </label>
            )}
          </EditorForm>
        </Modal>
      )}

      {editor?.kind === 'service' && (
        <Modal title="Jenis layanan" onClose={() => edit(null)}>
          <EditorForm
            done={done}
            save={(f) => {
              const input = {
                name: value(f, 'name'),
                code: value(f, 'code'),
                price_per_session: Number(f.get('price')),
              };
              return editor.row
                ? phase2Service.updateServiceType(editor.row.id, { ...input, is_active: f.has('active') })
                : phase2Service.createServiceType(input);
            }}
          >
            <label>
              Kode
              <input required name="code" defaultValue={editor.row?.code} />
            </label>
            <label>
              Nama layanan
              <input required name="name" defaultValue={editor.row?.name} />
            </label>
            <label>
              Harga per sesi (Rp)
              <input required name="price" type="number" min="0" step="1" defaultValue={editor.row?.price_per_session} />
            </label>
            {editor.row && (
              <label>
                <input type="checkbox" name="active" defaultChecked={editor.row.is_active} /> Aktif
              </label>
            )}
          </EditorForm>
        </Modal>
      )}

      {editor?.kind === 'profile' && (
        <Modal title={editor.row ? 'Edit profil' : 'Buat akun'} onClose={() => edit(null)}>
          <EditorForm
            done={done}
            save={(f) => {
              const fields = {
                display_name: value(f, 'name'),
                job_title: value(f, 'job') || null,
                discipline: value(f, 'discipline') || null,
              };
              return editor.row
                ? phase2Service.updateProfile(editor.row.id, fields)
                : phase2Service.createAccount({
                    ...fields,
                    role: tab === tabs[1] ? 'terapis' : (value(f, 'role') as UserRole),
                    username: value(f, 'username'),
                    password: String(f.get('password') ?? ''),
                  });
            }}
          >
            <label>
              Nama
              <input required name="name" defaultValue={editor.row?.display_name} />
            </label>
            {tab === tabs[1] && (
              <>
                <label>
                  Jabatan
                  <input name="job" defaultValue={editor.row?.job_title ?? ''} />
                </label>
                <label>
                  Bidang
                  <input name="discipline" defaultValue={editor.row?.discipline ?? ''} />
                </label>
              </>
            )}
            {!editor.row && (
              <>
                {tab === tabs[4] && (
                  <label>
                    Peran
                    <select name="role">
                      <option value="finance">Finance</option>
                      <option value="admin">Admin</option>
                    </select>
                  </label>
                )}
                <label>
                  Username
                  <input
                    required
                    name="username"
                    minLength={3}
                    maxLength={32}
                    pattern="[a-z0-9._\-]{3,32}"
                    autoCapitalize="none"
                    autoComplete="off"
                  />
                </label>
                <label>
                  Kata sandi awal
                  <input required type="password" name="password" autoComplete="new-password" />
                </label>
              </>
            )}
          </EditorForm>
        </Modal>
      )}

      {editor?.kind === 'password' && (
        <Modal title={'Reset sandi · ' + editor.row.display_name} onClose={() => edit(null)}>
          <EditorForm done={done} save={(f) => phase2Service.resetPassword(editor.row.id, String(f.get('password')))}>
            <label>
              Kata sandi baru
              <input required name="password" type="password" autoComplete="new-password" />
            </label>
          </EditorForm>
        </Modal>
      )}

      {editor?.kind === 'active' && (
        <Modal title={(editor.row.is_active ? 'Nonaktifkan' : 'Aktifkan') + ' akun?'} onClose={() => edit(null)}>
          <EditorForm done={done} save={() => phase2Service.setActive(editor.row.id, !editor.row.is_active)}>
            <p>
              {editor.row.display_name} · {editor.row.username}
            </p>
          </EditorForm>
        </Modal>
      )}

      {editor?.kind === 'schedule' && (
        <Modal title={'Jadwal awal · ' + editor.client.name} onClose={() => edit(null)}>
          <EditorForm
            done={done}
            save={(f) => {
              const input = {
                client_id: editor.client.id,
                weekday: Number(f.get('day')),
                service_type_id: value(f, 'service'),
                therapist_id: value(f, 'therapist') || null,
                start_time: value(f, 'time') || null,
                valid_from: value(f, 'from'),
                valid_to: value(f, 'to') || null,
              };
              return editor.row
                ? phase2Service.updateClientSchedule(editor.row.id, input)
                : phase2Service.createClientSchedule(input);
            }}
          >
            <label>
              Hari
              <select name="day" defaultValue={editor.row?.weekday}>
                {weekdays.slice(1).map((d, i) => (
                  <option key={d} value={i + 1}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Layanan
              <select required name="service" defaultValue={editor.row?.service_type_id ?? ''}>
                <option value="">Pilih layanan</option>
                {services
                  .filter((st) => st.is_active || st.id === editor.row?.service_type_id)
                  .map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Terapis
              <select name="therapist" defaultValue={editor.row?.therapist_id ?? ''}>
                <option value="">Belum ditentukan</option>
                {therapists.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Jam mulai
              <input type="time" name="time" defaultValue={editor.row?.start_time?.slice(0, 5)} />
            </label>
            <label>
              Berlaku sejak
              <input type="date" required name="from" defaultValue={editor.row?.valid_from ?? getTodayIsoDate()} />
            </label>
            <label>
              Berlaku sampai
              <input type="date" name="to" defaultValue={editor.row?.valid_to ?? ''} />
            </label>
          </EditorForm>
        </Modal>
      )}

      {editor?.kind === 'end' && (
        <Modal title="Akhiri jadwal" onClose={() => edit(null)}>
          <EditorForm done={done} save={(f) => phase2Service.endClientSchedule(editor.row.id, value(f, 'to'))}>
            <label>
              Hari terakhir berlaku
              <input
                required
                name="to"
                type="date"
                min={editor.row.valid_from}
                defaultValue={editor.row.valid_to ?? getTodayIsoDate()}
              />
            </label>
          </EditorForm>
        </Modal>
      )}
    </section>
  );
}
