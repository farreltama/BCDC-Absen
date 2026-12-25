import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, useAction, useResource } from '../components/Clinic';
import { DeleteDialog } from '../components/DeleteDialog';
import { FormModal, rupiah, value } from '../components/Form';
import { Tabs } from '../components/Tabs';
import { PortalSimulation } from '../components/PortalSimulation';
import { Badge, ServiceTag } from '../components/Ui';
import { Plus } from 'lucide-react';
import type { BillingUnit, Profile, ServiceCatalogItem, ServiceCategory, UserRole } from '../types/domain';

const tabs = [
  { id: 'layanan', label: 'Layanan & Tarif' },
  { id: 'terapis', label: 'Terapis & Akun' },
  { id: 'akun', label: 'Akun Admin/Finance' },
  { id: 'klinik', label: 'Pengaturan Klinik' },
  { id: 'simulasi', label: 'Simulasi Portal Terapis' },
] as const;
const units: Record<BillingUnit, string> = { per_sesi: 'per sesi', per_jam: 'per jam', per_menit: 'per menit' };
const categories: Record<ServiceCategory, string> = { terapi: 'Terapi', konseling: 'Konseling', evaluasi: 'Evaluasi' };

type Editor =
  | { kind: 'service'; row?: ServiceCatalogItem }
  | { kind: 'profile'; row?: Profile }
  | { kind: 'service-active' | 'service-delete'; row: ServiceCatalogItem }
  | { kind: 'password' | 'active' | 'resign' | 'account-delete'; row: Profile };

const working = (p: Profile) => p.is_active && p.employment_status !== 'resign';

export function SettingsPage() {
  const [tab, setTab] = useState<string>('layanan');
  const [editor, edit] = useState<Editor | null>(null);
  const [status, setStatus] = useState<'aktif' | 'nonaktif' | 'semua'>('aktif');
  const { data, feedback, reload } = useResource(
    useCallback(
      () => Promise.all([dataService.listServiceCatalog(), dataService.listProfiles(), dataService.getClinicSettings()]),
      [],
    ),
  );
  const { run, busy, message } = useAction();
  const done = () => {
    edit(null);
    reload();
  };
  if (!data) return feedback;
  const [catalog, profiles, settings] = data;
  const shown = (active: boolean) => status === 'semua' || active === (status === 'aktif');
  const services = catalog.filter((s) => shown(s.is_active));
  const people = profiles.filter((p) => (tab === 'terapis' ? p.role === 'terapis' : p.role !== 'terapis') && shown(working(p)));

  return (
    <section className="clinic-page">
      <Intro title="Pengaturan" subtitle="Layanan, akun, dan aturan klinik." />
      <Tabs label="Bagian Pengaturan" tabs={tabs} active={tab} onChange={setTab} />
      {feedback}
      {message && <p role="alert">{message}</p>}

      {tab === 'simulasi' && <PortalSimulation />}

      {tab !== 'klinik' && tab !== 'simulasi' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="muted text-sm">
            {tab === 'layanan'
              ? 'Tarif baru hanya berlaku untuk paket baru. Paket lama memakai tarif saat dibuat.'
              : tab === 'terapis'
                ? 'Akun terapis dibuat admin dengan username dan kata sandi.'
                : 'Akun admin dan finance.'}
          </p>
          <div className="clinic-filters">
            <label>
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
                <option value="semua">Semua</option>
              </select>
            </label>
            <button type="button" className="primary" onClick={() => edit({ kind: tab === 'layanan' ? 'service' : 'profile' })}>
              <Plus className="h-4 w-4" aria-hidden /> Tambah {tab === 'layanan' ? 'layanan' : 'akun'}
            </button>
          </div>
        </div>
      )}

      {tab === 'layanan' && services.length === 0 && <NoRows />}
      {tab === 'layanan' && services.length > 0 && (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Layanan</th>
                <th>Kategori</th>
                <th className="num">Tarif</th>
                <th className="num">Tambahan per menit</th>
                <th className="num">Durasi standar</th>
                <th>Kuota</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className={s.is_active ? undefined : 'inactive'}>
                  <td>
                    <ServiceTag code={s.code} />
                  </td>
                  <td className="strong">{s.name}</td>
                  <td>{categories[s.category]}</td>
                  <td className="num">
                    {rupiah(s.rate)} {units[s.billing_unit]}
                  </td>
                  <td className="num">
                    {s.overtime_rate_per_minute
                      ? `+${rupiah(s.overtime_rate_per_minute)}/menit, toleransi ${s.tolerance_minutes} menit`
                      : '–'}
                  </td>
                  <td className="num">{s.standard_duration_minutes ? `${s.standard_duration_minutes} menit` : '–'}</td>
                  <td>{s.consumes_quota ? 'Memakai kuota' : 'Tidak memakai kuota'}</td>
                  <td>{s.is_active ? <Badge tone="success">Aktif</Badge> : <Badge>Nonaktif</Badge>}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" onClick={() => edit({ kind: 'service', row: s })}>
                        Ubah
                      </button>
                      <button type="button" onClick={() => edit({ kind: 'service-active', row: s })}>
                        {s.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button type="button" className="danger" onClick={() => edit({ kind: 'service-delete', row: s })}>
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'terapis' || tab === 'akun') && (
        <>
          {people.length === 0 && <NoRows />}
          {people.length > 0 && (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Username</th>
                    <th>Peran</th>
                    <th>Jabatan</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.id} className={working(p) ? undefined : 'inactive'}>
                      <td className="strong">{p.display_name}</td>
                      <td>{p.username ?? '-'}</td>
                      <td className="capitalize">{p.role}</td>
                      <td>{[p.job_title, p.discipline].filter(Boolean).join(', ') || '–'}</td>
                      <td>
                        {p.employment_status === 'resign' ? (
                          <Badge tone="danger">Resign {p.resigned_on ?? ''}</Badge>
                        ) : working(p) ? (
                          <Badge tone="success">Aktif</Badge>
                        ) : (
                          <Badge>Nonaktif</Badge>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button type="button" onClick={() => edit({ kind: 'profile', row: p })}>
                            Ubah
                          </button>
                          <button type="button" onClick={() => edit({ kind: 'password', row: p })}>
                            Reset sandi
                          </button>
                          {p.role === 'terapis' && p.employment_status !== 'resign' && (
                            <button type="button" onClick={() => edit({ kind: 'resign', row: p })}>
                              Resign
                            </button>
                          )}
                          <button type="button" onClick={() => edit({ kind: 'active', row: p })}>
                            {working(p) ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button type="button" className="danger" onClick={() => edit({ kind: 'account-delete', row: p })}>
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'klinik' && (
        <form
          key={`${settings.registration_fee}-${settings.evaluation_interval_sessions}`}
          className="clinic-form clinic-panel max-w-xl"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => {
              await dataService.updateClinicSettings({
                registration_fee: Number(value(f, 'fee')),
                evaluation_interval_sessions: Number(value(f, 'interval')) || null,
              });
              reload();
            });
          }}
        >
          <label>
            Biaya registrasi (Rp)
            <input type="number" name="fee" min={0} step={1} required defaultValue={settings.registration_fee} />
          </label>
          <label>
            Evaluasi setiap berapa sesi (boleh kosong)
            <input type="number" name="interval" min={1} step={1} defaultValue={settings.evaluation_interval_sessions ?? ''} />
          </label>
          <button type="submit" className="primary" disabled={busy}>
            Simpan
          </button>
        </form>
      )}

      {editor?.kind === 'service' && <ServiceForm row={editor.row} onClose={() => edit(null)} done={done} />}
      {editor?.kind === 'service-active' && (
        <FormModal
          title={`${editor.row.is_active ? 'Nonaktifkan' : 'Aktifkan'} · ${editor.row.name}`}
          onClose={() => edit(null)}
          done={done}
          label="Ya, lanjutkan"
          save={() => dataService.updateServiceCatalogItem(editor.row.id, { is_active: !editor.row.is_active })}
        >
          <p>
            {editor.row.is_active
              ? 'Layanan ini tidak bisa dipakai untuk paket baru, dan sesi baru pada paket yang masih berjalan juga ditolak. Riwayatnya tetap tersimpan.'
              : 'Layanan ini bisa dipakai kembali untuk paket dan sesi baru.'}
          </p>
        </FormModal>
      )}
      {editor?.kind === 'service-delete' && (
        <DeleteDialog
          what="Layanan"
          kind="service"
          id={editor.row.id}
          name={editor.row.name}
          effect="Layanan ini hilang beserta tarifnya."
          historyNote="Pembayaran yang dibagi dengan paket layanan lain tidak dihapus, hanya dikurangi bagian layanan ini."
          remove={() => dataService.deleteServiceCatalogItem(editor.row.id)}
          deactivate={
            editor.row.is_active ? () => dataService.updateServiceCatalogItem(editor.row.id, { is_active: false }) : undefined
          }
          onClose={() => edit(null)}
          done={done}
        />
      )}
      {editor?.kind === 'account-delete' && (
        <DeleteDialog
          what="Akun"
          kind="account"
          id={editor.row.id}
          name={editor.row.display_name}
          effect="Akun dan login-nya hilang, sehingga orang ini tidak bisa masuk lagi."
          historyNote={
            editor.row.role === 'terapis'
              ? 'Kuota paket klien kembali bertambah dan pendapatan dari sesi itu berkurang. Data klien, paket, dan pembayarannya tetap ada.'
              : 'Paket, pembayaran, dan verifikasi yang pernah dicatat akun ini tetap ada karena milik klien. Pencatatnya diganti menjadi akun Anda.'
          }
          remove={() => dataService.deleteAccount(editor.row.id)}
          deactivate={working(editor.row) ? () => dataService.setActive(editor.row.id, false) : undefined}
          onClose={() => edit(null)}
          done={done}
        />
      )}
      {editor?.kind === 'profile' && (
        <FormModal
          title={editor.row ? 'Ubah akun' : 'Tambah akun'}
          onClose={() => edit(null)}
          done={done}
          save={(f) => {
            const fields = {
              display_name: value(f, 'name'),
              job_title: value(f, 'job') || null,
              discipline: value(f, 'discipline') || null,
            };
            return editor.row
              ? dataService.updateProfile(editor.row.id, fields)
              : dataService.createAccount({
                  ...fields,
                  username: value(f, 'username'),
                  password: String(f.get('password')),
                  role: (tab === 'terapis' ? 'terapis' : value(f, 'role')) as UserRole,
                });
          }}
        >
          <label>
            Nama
            <input name="name" required defaultValue={editor.row?.display_name} />
          </label>
          <label>
            Jabatan
            <input name="job" defaultValue={editor.row?.job_title ?? ''} />
          </label>
          <label>
            Bidang
            <input name="discipline" defaultValue={editor.row?.discipline ?? ''} />
          </label>
          {!editor.row && (
            <>
              <label>
                Username
                <input name="username" required autoComplete="off" />
              </label>
              <label>
                Kata sandi awal
                <input type="password" name="password" required minLength={8} autoComplete="new-password" />
              </label>
              {tab === 'akun' && (
                <label>
                  Peran
                  <select name="role">
                    <option value="admin">Admin</option>
                    <option value="finance">Finance</option>
                  </select>
                </label>
              )}
            </>
          )}
        </FormModal>
      )}
      {editor?.kind === 'password' && (
        <FormModal
          title={`Reset sandi · ${editor.row.display_name}`}
          onClose={() => edit(null)}
          done={done}
          save={(f) => dataService.resetPassword(editor.row.id, String(f.get('password')))}
        >
          <label>
            Kata sandi baru
            <input type="password" name="password" required minLength={8} autoComplete="new-password" />
          </label>
        </FormModal>
      )}
      {editor?.kind === 'resign' && (
        <FormModal
          title={`Resign · ${editor.row.display_name}`}
          onClose={() => edit(null)}
          done={done}
          label="Simpan resign"
          save={(f) =>
            dataService.updateProfile(editor.row.id, { employment_status: 'resign', resigned_on: value(f, 'date') })
          }
        >
          <p>Terapis tidak akan bisa masuk portal. Riwayat sesinya tetap tersimpan.</p>
          <label>
            Tanggal resign
            <input type="date" name="date" required />
          </label>
        </FormModal>
      )}
      {editor?.kind === 'active' && (
        <FormModal
          title={`${working(editor.row) ? 'Nonaktifkan' : 'Aktifkan'} · ${editor.row.display_name}`}
          onClose={() => edit(null)}
          done={done}
          label="Ya, lanjutkan"
          save={() =>
            // Mengaktifkan kembali terapis resign juga memulihkan status kepegawaiannya.
            editor.row.employment_status === 'resign'
              ? dataService.updateProfile(editor.row.id, { is_active: true, employment_status: 'aktif', resigned_on: null })
              : dataService.setActive(editor.row.id, !editor.row.is_active)
          }
        >
          <p>{working(editor.row) ? 'Akun ini tidak akan bisa masuk portal lagi.' : 'Akun ini bisa masuk portal kembali.'}</p>
        </FormModal>
      )}
    </section>
  );
}

function ServiceForm({ row, onClose, done }: { row?: ServiceCatalogItem; onClose: () => void; done: () => void }) {
  const [unit, setUnit] = useState<BillingUnit>(row?.billing_unit ?? 'per_sesi');
  const [category, setCategory] = useState<ServiceCategory>(row?.category ?? 'terapi');
  return (
    <FormModal
      title={row ? 'Ubah layanan' : 'Tambah layanan'}
      onClose={onClose}
      done={done}
      save={(f) => {
        const input = {
          code: value(f, 'code'),
          name: value(f, 'name'),
          category,
          billing_unit: unit,
          rate: Number(value(f, 'rate')),
          overtime_rate_per_minute: unit === 'per_jam' ? Number(value(f, 'extra') || 0) : null,
          tolerance_minutes: unit === 'per_jam' ? Number(value(f, 'tolerance') || 0) : 0,
          standard_duration_minutes: Number(value(f, 'standard')) || null,
          consumes_quota: f.has('quota'),
          billable: f.has('billable'),
        };
        return row ? dataService.updateServiceCatalogItem(row.id, input) : dataService.createServiceCatalogItem(input);
      }}
    >
      <label>
        Kode
        <input name="code" required defaultValue={row?.code} />
      </label>
      <label>
        Nama
        <input name="name" required defaultValue={row?.name} />
      </label>
      <label>
        Kategori
        <select value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)}>
          {Object.entries(categories).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Satuan tagih
        <select value={unit} onChange={(e) => setUnit(e.target.value as BillingUnit)}>
          {Object.entries(units).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tarif (Rp {units[unit]})
        <input type="number" name="rate" min={0} step={1} required defaultValue={row?.rate} />
      </label>
      {unit === 'per_jam' && (
        <>
          <label>
            Tarif tambahan per menit (Rp)
            <input type="number" name="extra" min={0} step={1} defaultValue={row?.overtime_rate_per_minute ?? 0} />
          </label>
          <label>
            Toleransi (menit)
            <input type="number" name="tolerance" min={0} step={1} defaultValue={row?.tolerance_minutes ?? 0} />
          </label>
        </>
      )}
      <label>
        Durasi standar (menit)
        <input type="number" name="standard" min={1} step={1} defaultValue={row?.standard_duration_minutes ?? 60} />
      </label>
      {/* D1: Evaluasi ditagih per sesi tanpa mengurangi kuota. */}
      <label>
        <input type="checkbox" name="quota" key={`q-${category}`} defaultChecked={row?.consumes_quota ?? category !== 'evaluasi'} /> Memakai kuota paket
      </label>
      <label>
        <input type="checkbox" name="billable" defaultChecked={row?.billable ?? true} /> Ditagih
      </label>
    </FormModal>
  );
}
