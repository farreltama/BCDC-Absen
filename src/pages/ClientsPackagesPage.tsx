import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, useAction, useResource } from '../components/Clinic';
import { DeleteDialog } from '../components/DeleteDialog';
import { ActionForm, FormModal, rupiah, useSubmissionId, value } from '../components/Form';
import { Modal } from '../components/Modal';
import { ScheduleEditor } from '../components/ScheduleEditor';
import { Badge, QuotaBeads, ServiceTag } from '../components/Ui';
import { Plus } from 'lucide-react';
import { packageTotals, registrationFeeFor, validatePaymentSplit } from '../domain';
import type { Client, ClientPackage, PaymentMethod, Profile, ServiceCatalogItem, TherapistClient } from '../types/domain';
import { matchesPackageFilter, monthKey, type PackageFilter } from '../utils/calendar';
import { formatDateId, getTodayIsoDate } from '../utils/recap';

const paymentLabels = { belum_bayar: 'Belum Bayar', cicilan: 'Cicilan', lunas: 'Lunas' };
const packageLabels = { aktif: 'Aktif', selesai: 'Selesai', dihentikan: 'Dihentikan' };
const paymentTones = { belum_bayar: 'danger', cicilan: 'warning', lunas: 'success' } as const;

type Dialog =
  | { kind: 'package'; client?: Client }
  | { kind: 'pay' | 'history'; client: Client }
  | { kind: 'client' | 'delete'; client: Client }
  | { kind: 'stop' | 'schedule'; client: Client; pkg: ClientPackage };

export function ClientsPackagesPage({ canEdit = false }: { canEdit?: boolean }) {
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.listClients(),
          dataService.listPackages(),
          dataService.listServiceCatalog(),
          dataService.listProfiles(),
          dataService.listAssignments(),
          canEdit ? dataService.getClinicSettings() : Promise.resolve(null),
        ]),
      [canEdit],
    ),
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PackageFilter>('aktif');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  if (!data) return feedback;

  const [clients, packages, services, profiles, assignments, settings] = data;
  const therapists = profiles.filter((p) => p.role === 'terapis');
  const serviceName = (id: string) => services.find((s) => s.id === id)?.code ?? 'Layanan';
  const needle = search.trim().toLowerCase();
  const rows = clients
    .filter((c) => !needle || `${c.name} ${c.parent_phone ?? ''}`.toLowerCase().includes(needle))
    .map((client) => ({ client, list: packages.filter((p) => p.client_id === client.id && matchesPackageFilter(p, filter)) }))
    .filter((r) => filter === 'semua' || (r.list.length > 0 && (filter !== 'aktif' || r.client.is_active)));
  const close = () => setDialog(null);
  const done = () => {
    close();
    reload();
  };

  return (
    <section className="clinic-page">
      <Intro title="Klien & Paket" subtitle="Paket, kuota, tagihan, dan pembayaran per klien.">
        {canEdit && (
          <button type="button" className="primary" onClick={() => setDialog({ kind: 'package' })}>
            <Plus className="h-4 w-4" aria-hidden /> Tambah Paket
          </button>
        )}
      </Intro>
      <div className="clinic-filters">
        <label>
          Cari klien
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nama atau telepon" />
        </label>
        <label>
          Status
          <select value={filter} onChange={(e) => setFilter(e.target.value as PackageFilter)}>
            <option value="aktif">Aktif</option>
            <option value="belum_lunas">Belum lunas</option>
            <option value="selesai">Selesai</option>
            <option value="semua">Semua</option>
          </select>
        </label>
      </div>
      {feedback}
      {rows.length === 0 && <NoRows />}
      {rows.map(({ client, list }) => (
        <article key={client.id} className="clinic-item">
          <div className="card-head">
            <div>
              <p className="card-title">{client.name}</p>
              <p className="card-meta">
                {client.parent_phone || 'Telepon belum diisi'}, daftar {formatDateId((client.registered_on ?? client.created_at).slice(0, 10))}
              </p>
            </div>
            {!client.is_active && <Badge>Nonaktif</Badge>}
          </div>
          <div className="actions">
            {canEdit && (
              <>
                <button type="button" onClick={() => setDialog({ kind: 'package', client })}>
                  Tambah paket
                </button>
                <button type="button" onClick={() => setDialog({ kind: 'client', client })}>
                  Data & terapis
                </button>
              </>
            )}
            <button type="button" onClick={() => setDialog({ kind: 'pay', client })}>
              Catat pembayaran
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'history', client })}>
              Riwayat bayar
            </button>
            {canEdit && (
              <button type="button" className="danger" onClick={() => setDialog({ kind: 'delete', client })}>
                Hapus
              </button>
            )}
          </div>
          {list.map((p) => (
            <div key={p.id} className="pkg-row">
              <div className="card-head">
                <div>
                  <p className="card-title">
                    <ServiceTag code={serviceName(p.service_type_id)} /> {services.find((x) => x.id === p.service_type_id)?.name ?? ''}, {p.quota} sesi
                  </p>
                  <p className="card-meta">Mulai {p.start_month.slice(0, 7)}</p>
                </div>
                <div className="card-side">
                  <Badge tone={paymentTones[p.payment_status]}>{paymentLabels[p.payment_status]}</Badge>
                  <Badge tone={p.status === 'aktif' ? 'brand' : 'neutral'}>Paket {packageLabels[p.status].toLowerCase()}</Badge>
                </div>
              </div>
              <span className="quota">
                <QuotaBeads quota={p.quota} remaining={p.remaining_quota} /> Sisa {p.remaining_quota}/{p.quota}
              </span>
              <div className="money-grid">
                <div>
                  <span>Tagihan</span>
                  <strong>{rupiah(p.effective_total)}</strong>
                </div>
                <div>
                  <span>Terbayar</span>
                  <strong>{rupiah(p.paid_total)}</strong>
                </div>
                <div>
                  <span>Sisa tagihan</span>
                  <strong>{rupiah(p.remaining_billing)}</strong>
                </div>
              </div>
              {canEdit && (
                <div className="actions">
                  <button type="button" onClick={() => setDialog({ kind: 'schedule', client, pkg: p })}>
                    Jadwal awal
                  </button>
                  {p.status === 'aktif' && (
                    <button type="button" onClick={() => setDialog({ kind: 'stop', client, pkg: p })}>
                      Hentikan
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </article>
      ))}

      {dialog?.kind === 'package' && settings && (
        <Modal title="Tambah Paket" onClose={close}>
          <PackageForm
            initial={dialog.client}
            clients={clients}
            packages={packages}
            services={services.filter((s) => s.is_active && (s.consumes_quota || (s.category === 'evaluasi' && s.billable && s.billing_unit === 'per_sesi')))}
            registrationFee={settings.registration_fee}
            done={done}
          />
        </Modal>
      )}
      {dialog?.kind === 'pay' && (
        <Modal title={`Catat pembayaran · ${dialog.client.name}`} onClose={close}>
          <PaymentForm
            client={dialog.client}
            packages={packages.filter((p) => p.client_id === dialog.client.id)}
            serviceName={serviceName}
            done={done}
          />
        </Modal>
      )}
      {dialog?.kind === 'history' && <History client={dialog.client} onClose={close} onChanged={reload} />}
      {dialog?.kind === 'client' && (
        <Modal title={dialog.client.name} onClose={close}>
          <ClientForm client={dialog.client} therapists={therapists} assignments={assignments} done={done} />
        </Modal>
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          what="Klien"
          kind="client"
          id={dialog.client.id}
          name={dialog.client.name}
          effect="Data klien hilang beserta daftar terapis yang diizinkan."
          remove={() => dataService.deleteClientRecord(dialog.client.id)}
          deactivate={
            dialog.client.is_active ? () => dataService.updateClientRecord(dialog.client.id, { is_active: false }) : undefined
          }
          onClose={close}
          done={done}
        />
      )}
      {dialog?.kind === 'stop' && (
        <FormModal
          title={`Hentikan paket · ${dialog.client.name}`}
          onClose={close}
          label="Hentikan paket"
          done={done}
          save={(f) =>
            dataService.stopPackage({
              package_id: dialog.pkg.id,
              stopped_on: value(f, 'date'),
              expected_updated_at: dialog.pkg.updated_at,
            })
          }
        >
          <p>Sisa {dialog.pkg.remaining_quota} sesi akan menjadi Hangus. Tidak ada pengembalian uang atau pemindahan layanan.</p>
          <label>
            Tanggal berhenti
            <input type="date" name="date" required defaultValue={getTodayIsoDate()} />
          </label>
        </FormModal>
      )}
      {dialog?.kind === 'schedule' && (
        <ScheduleEditor
          pkg={dialog.pkg}
          title={`${dialog.client.name} · ${serviceName(dialog.pkg.service_type_id)}`}
          therapists={therapists}
          onClose={close}
          onChanged={reload}
        />
      )}
    </section>
  );
}

function PackageForm({
  initial,
  clients,
  packages,
  services,
  registrationFee,
  done,
}: {
  initial?: Client;
  clients: Client[];
  packages: ClientPackage[];
  services: ServiceCatalogItem[];
  registrationFee: number;
  done: () => void;
}) {
  const id = useSubmissionId();
  const [clientId, setClientId] = useState(initial?.id ?? '');
  const [created, setCreated] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [quota, setQuota] = useState(8);
  const [duration, setDuration] = useState(60);
  const service = services.find((s) => s.id === serviceId);
  const needsDuration = !!service && service.billing_unit !== 'per_sesi';
  const isNew = clientId === 'new';
  const fee = registrationFeeFor(isNew ? 0 : packages.filter((p) => p.client_id === clientId).length, registrationFee);
  const preview =
    service && clientId && Number.isInteger(quota) && quota > 0 && Number.isInteger(duration) && duration >= 0
      ? packageTotals({
          service: {
            billingUnit: service.billing_unit,
            rate: service.rate,
            overtimeRatePerMinute: service.overtime_rate_per_minute,
            toleranceMinutes: service.tolerance_minutes,
          },
          quota,
          durationPerSession: duration,
          registrationFee: fee,
        })
      : null;

  return (
    <ActionForm
      done={done}
      save={async (f) => {
        let target = created ?? clientId;
        if (target === 'new') {
          const client = await dataService.createClientRecord({ name: value(f, 'name'), parent_phone: value(f, 'phone') });
          setCreated(client.id);
          target = client.id;
        }
        await dataService.createPackage({
          id,
          client_id: target,
          service_type_id: serviceId,
          quota,
          duration_minutes: needsDuration ? duration : (service?.standard_duration_minutes ?? null),
          start_month: `${value(f, 'month')}-01`,
        });
      }}
    >
      <label>
        Klien
        <select required value={clientId} onChange={(e) => setClientId(e.target.value)} disabled={!!created}>
          <option value="">Pilih klien</option>
          <option value="new">+ Klien baru</option>
          {clients
            .filter((c) => c.is_active)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.parent_phone ?? '-'} · {(c.registered_on ?? c.created_at).slice(0, 10)}
              </option>
            ))}
        </select>
      </label>
      {isNew && (
        <>
          <label>
            Nama klien
            <input name="name" required />
          </label>
          <label>
            Telepon orang tua
            <input name="phone" type="tel" required />
          </label>
        </>
      )}
      <label>
        Layanan
        <select
          required
          value={serviceId}
          onChange={(e) => {
            setServiceId(e.target.value);
            setDuration(services.find((s) => s.id === e.target.value)?.standard_duration_minutes ?? 60);
          }}
        >
          <option value="">Pilih layanan</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} · {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Jumlah sesi
        <input type="number" min={1} step={1} required value={quota} onChange={(e) => setQuota(Number(e.target.value))} />
      </label>
      {needsDuration && (
        <label>
          Durasi per sesi (menit)
          <input type="number" min={1} step={1} required value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
        </label>
      )}
      <label>
        Bulan mulai
        <input type="month" name="month" required defaultValue={monthKey(new Date().getFullYear(), new Date().getMonth() + 1)} />
      </label>
      {preview && (
        <p aria-live="polite">
          Tagihan {rupiah(preview.base)} + registrasi {rupiah(preview.registration)} = <strong>{rupiah(preview.effective)}</strong>
        </p>
      )}
    </ActionForm>
  );
}

function PaymentForm({
  client,
  packages,
  serviceName,
  done,
}: {
  client: Client;
  packages: ClientPackage[];
  serviceName: (id: string) => string;
  done: () => void;
}) {
  const id = useSubmissionId();
  const [amount, setAmount] = useState('');
  const [split, setSplit] = useState<Record<string, string>>({});
  const allocations = packages
    .map((p) => ({ package_id: p.id, amount: Number(split[p.id] || 0) }))
    .filter((a) => a.amount !== 0);
  const left = Number(amount || 0) - allocations.reduce((sum, a) => sum + a.amount, 0);
  const valid = validatePaymentSplit(Number(amount), allocations.map((a) => a.amount)).ok;

  return (
    <ActionForm
      done={done}
      label="Simpan pembayaran"
      save={async (f) => {
        if (!valid) throw new Error('ALLOCATION_MISMATCH');
        await dataService.recordPackagePayment({
          id,
          client_id: client.id,
          received_on: value(f, 'date'),
          amount: Number(amount),
          method: value(f, 'method') as PaymentMethod,
          note: value(f, 'note') || null,
          allocations,
        });
      }}
    >
      <label>
        Tanggal bayar
        <input type="date" name="date" required defaultValue={getTodayIsoDate()} />
      </label>
      <label>
        Nominal transfer (Rp)
        <input type="number" min={1} step={1} required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label>
        Metode
        <select name="method" defaultValue="transfer">
          <option value="transfer">Transfer</option>
          <option value="tunai">Tunai</option>
          <option value="lainnya">Lainnya</option>
        </select>
      </label>
      <label>
        Catatan
        <input name="note" />
      </label>
      {packages.length === 0 && <p>Klien belum punya paket.</p>}
      {packages.map((p) => (
        <label key={p.id}>
          {serviceName(p.service_type_id)} · {p.start_month.slice(0, 7)} (sisa tagihan {rupiah(p.remaining_billing)})
          <input
            type="number"
            min={0}
            step={1}
            value={split[p.id] ?? ''}
            onChange={(e) => setSplit({ ...split, [p.id]: e.target.value })}
          />
        </label>
      ))}
      <p aria-live="polite">
        Sisa untuk dibagi: <strong>{rupiah(left)}</strong>
        {!valid && ' · jumlah pembagian harus sama dengan nominal'}
      </p>
    </ActionForm>
  );
}

function History({ client, onClose, onChanged }: { client: Client; onClose: () => void; onChanged: () => void }) {
  const { data, feedback, reload } = useResource(
    useCallback(() => dataService.listPackagePayments({ clientId: client.id }), [client.id]),
  );
  const [voiding, setVoiding] = useState<string | null>(null);
  const { message } = useAction();
  return (
    <Modal title={`Riwayat bayar · ${client.name}`} onClose={onClose}>
      {feedback}
      {data?.length === 0 && <NoRows />}
      {data?.map((p) => (
        <article key={p.id} className="clinic-item">
          <strong>
            {formatDateId(p.received_on)} · {rupiah(p.amount)}
          </strong>
          <p>
            {p.method}
            {p.note ? ` · ${p.note}` : ''}
            {p.voided_at ? ` · Dibatalkan: ${p.void_reason}` : ''}
          </p>
          {!p.voided_at &&
            (voiding === p.id ? (
              <ActionForm
                label="Batalkan pembayaran"
                save={(f) => dataService.voidPackagePayment(p.id, value(f, 'reason'))}
                done={() => {
                  setVoiding(null);
                  reload();
                  onChanged();
                }}
              >
                <label>
                  Alasan pembatalan
                  <input name="reason" required />
                </label>
              </ActionForm>
            ) : (
              <div className="actions">
                <button type="button" onClick={() => setVoiding(p.id)}>
                  Void
                </button>
              </div>
            ))}
        </article>
      ))}
      {message && <p role="alert">{message}</p>}
    </Modal>
  );
}

function ClientForm({
  client,
  therapists,
  assignments,
  done,
}: {
  client: Client;
  therapists: Profile[];
  assignments: TherapistClient[];
  done: () => void;
}) {
  const [active, setActive] = useState(client.is_active);
  const current = assignments.filter((a) => a.client_id === client.id).map((a) => a.therapist_id);
  return (
    <ActionForm
      done={done}
      save={async (f) => {
        await dataService.updateClientRecord(client.id, {
          name: value(f, 'name'),
          parent_phone: value(f, 'phone'),
          is_active: active,
        });
        const next = f.getAll('therapist').map(String);
        for (const t of next) if (!current.includes(t)) await dataService.assignClient(t, client.id);
        for (const t of current) if (!next.includes(t)) await dataService.unassignClient(t, client.id);
      }}
    >
      <label>
        Nama
        <input name="name" required defaultValue={client.name} />
      </label>
      <label>
        Telepon orang tua
        <input name="phone" type="tel" required defaultValue={client.parent_phone ?? ''} />
      </label>
      <label>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Klien aktif
      </label>
      {client.is_active && !active && (
        <p className="form-note">
          Klien nonaktif tidak bisa ditambah paket atau dicatat sesi baru. Riwayatnya tetap tersimpan. Klien ini tampil di Status “Semua”.
        </p>
      )}
      <fieldset>
        <legend>Terapis yang diizinkan</legend>
        {therapists.map((t) => (
          <label key={t.id} className="flex items-center gap-2 py-1">
            <input type="checkbox" name="therapist" value={t.id} defaultChecked={current.includes(t.id)} />
            {t.display_name}
          </label>
        ))}
      </fieldset>
    </ActionForm>
  );
}
