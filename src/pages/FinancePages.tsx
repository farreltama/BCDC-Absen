import { useCallback, useState } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, usePeriod, useResource } from '../components/Clinic';
import { FormModal, rupiah, useSubmissionId, value } from '../components/Form';
import { Modal } from '../components/Modal';
import type { AccrualSummary, MonthClosing, PackageLedgerRow } from '../types/domain';
import { monthKey } from '../utils/calendar';
import { MONTH_NAMES_ID, formatDateId } from '../utils/recap';

const kpis = [
  { key: 'cash_in', label: 'Kas Masuk' },
  { key: 'recognized', label: 'Pendapatan Diakui' },
  { key: 'receivable', label: 'Piutang' },
  { key: 'deferred', label: 'Diterima di Muka' },
] as const satisfies readonly { key: keyof AccrualSummary; label: string }[];

/** Empat KPI, buku besar per klien, closing, dan adjustment. Semua angka dari laporan server. */
export function FinanceReportPage({ title = 'Keuangan', canClose = false }: { title?: string; canClose?: boolean }) {
  const { year, month, picker } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(
      () => Promise.all([dataService.getFinanceReport(year, month), dataService.listMonthClosings()]),
      [year, month],
    ),
  );
  const [kpi, setKpi] = useState<(typeof kpis)[number] | null>(null);
  const [ledger, setLedger] = useState<{ id: string; name: string } | null>(null);
  const [dialog, setDialog] = useState<'close' | 'adjust' | null>(null);
  const report = data?.[0];
  const closing = data?.[1].find((c) => c.month.startsWith(monthKey(year, month)));
  const clientIds = [...new Set(report?.packages.map((p) => p.client_id))];
  const period = `${MONTH_NAMES_ID[month - 1]} ${year}`;
  const done = () => {
    setDialog(null);
    reload();
  };

  return (
    <section className="clinic-page">
      <Intro title={title}>
        {closing && <p role="status">Ditutup {formatDateId(closing.closed_at.slice(0, 10))}</p>}
      </Intro>
      {picker}
      {feedback}
      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map((k) => (
              <button key={k.key} type="button" className="clinic-item text-left" onClick={() => setKpi(k)}>
                <span>{k.label}</span>
                <strong className="text-lg">{rupiah(report.summary[k.key])}</strong>
              </button>
            ))}
          </div>
          {canClose && (
            <div className="flex flex-wrap gap-2">
              {!closing && (
                <button type="button" className="primary" onClick={() => setDialog('close')}>
                  Closing {period}
                </button>
              )}
              {data[1].length > 0 && (
                <button type="button" className="primary" onClick={() => setDialog('adjust')}>
                  Tambah adjustment
                </button>
              )}
            </div>
          )}
          <h2 className="font-semibold">Buku besar per klien</h2>
          {clientIds.length === 0 && <NoRows />}
          {clientIds.map((id) => {
            const rows = report.packages.filter((p) => p.client_id === id);
            return (
              <details key={id} className="clinic-item">
                <summary>
                  <strong>{rows[0].client_name}</strong> · {rows.length} paket
                </summary>
                {rows.map((p, i) => (
                  <p key={p.package_id}>
                    Paket {i + 1}: {kpis.map((k) => `${k.label} ${rupiah(p[k.key])}`).join(' · ')} · Sisa tagihan{' '}
                    {rupiah(p.remaining_billing)} · Sisa kuota {p.remaining_quota}
                  </p>
                ))}
                <div className="actions">
                  <button type="button" onClick={() => setLedger({ id, name: rows[0].client_name })}>
                    Rincian kumulatif
                  </button>
                </div>
              </details>
            );
          })}
        </>
      )}
      {kpi && report && (
        <Modal title={`${kpi.label} · ${period}`} onClose={() => setKpi(null)}>
          {report.packages
            .filter((p) => p[kpi.key] !== 0)
            .map((p) => (
              <article key={p.package_id} className="clinic-item">
                <strong>{p.client_name}</strong>
                <p>{rupiah(p[kpi.key])}</p>
                <div className="actions">
                  <button
                    type="button"
                    onClick={() => {
                      setKpi(null);
                      setLedger({ id: p.client_id, name: p.client_name });
                    }}
                  >
                    Lihat transaksi
                  </button>
                </div>
              </article>
            ))}
        </Modal>
      )}
      {ledger && <Ledger client={ledger} onClose={() => setLedger(null)} />}
      {dialog === 'close' && (
        <FormModal
          title={`Closing ${period}`}
          onClose={() => setDialog(null)}
          label="Tutup bulan"
          done={done}
          save={(f) => dataService.closeMonth(year, month, value(f, 'note') || undefined)}
        >
          <p>Setelah ditutup, sesi, pembayaran, dan jadwal bulan ini terkunci. Perubahan hanya lewat adjustment.</p>
          <label>
            Catatan
            <input name="note" />
          </label>
        </FormModal>
      )}
      {dialog === 'adjust' && data && report && <AdjustmentForm closings={data[1]} packages={report.packages} onClose={() => setDialog(null)} done={done} />}
    </section>
  );
}

function AdjustmentForm({ closings, packages, onClose, done }: { closings: MonthClosing[]; packages: PackageLedgerRow[]; onClose: () => void; done: () => void }) {
  const id = useSubmissionId();
  return (
    <FormModal
      title="Adjustment"
      onClose={onClose}
      done={done}
      save={(f) => {
        const packageId = value(f, 'package') || null;
        return dataService.createAdjustment({
          id,
          referenced_month: value(f, 'month'),
          target_type: packageId ? 'package' : 'other',
          target_id: packageId,
          amount_delta: Number(value(f, 'amount')),
          reason: value(f, 'reason'),
        });
      }}
    >
      <label>
        Bulan rujukan (sudah ditutup)
        <select name="month" required>
          {closings.map((c) => (
            <option key={c.month} value={c.month}>
              {c.month.slice(0, 7)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Paket yang dikoreksi
        <select name="package">
          <option value="">Tanpa paket (lainnya)</option>
          {packages.map((p, i) => (
            <option key={p.package_id} value={p.package_id}>
              {p.client_name} · paket {packages.slice(0, i + 1).filter((x) => x.client_id === p.client_id).length}
            </option>
          ))}
        </select>
      </label>
      <label>
        Selisih nominal (Rp, boleh negatif)
        <input type="number" name="amount" step={1} required />
      </label>
      <label>
        Alasan
        <textarea name="reason" required />
      </label>
    </FormModal>
  );
}

function Ledger({ client, onClose }: { client: { id: string; name: string }; onClose: () => void }) {
  const { data, feedback } = useResource(useCallback(() => dataService.getClientLedger(client.id), [client.id]));
  return (
    <Modal title={`Buku besar · ${client.name}`} onClose={onClose}>
      {feedback}
      {data?.length === 0 && <NoRows />}
      {data?.map((e) => (
        <article key={`${e.kind}-${e.ref_id}`} className="clinic-item">
          <strong>
            {formatDateId(e.date)} · {e.description}
          </strong>
          <p>
            Debit {rupiah(e.debit)} · Kredit {rupiah(e.credit)} · Saldo {rupiah(e.balance)}
          </p>
        </article>
      ))}
    </Modal>
  );
}

export function PaymentsPage() {
  const { year, month, picker } = usePeriod();
  const { data, feedback } = useResource(
    useCallback(
      () => Promise.all([dataService.listPackagePayments({ year, month }), dataService.listClients()]),
      [year, month],
    ),
  );
  return (
    <section className="clinic-page">
      <Intro title="Pembayaran">
        <p>Catat dan batalkan pembayaran dari Klien & Paket.</p>
      </Intro>
      {picker}
      {feedback}
      {data?.[0].length === 0 && <NoRows />}
      {data?.[0].map((p) => (
        <article key={p.id} className="clinic-item">
          <strong>
            {data[1].find((c) => c.id === p.client_id)?.name ?? 'Klien'} · {rupiah(p.amount)}
          </strong>
          <p>
            {formatDateId(p.received_on)} · {p.method} · dibagi ke {p.allocations.length} paket
            {p.voided_at ? ` · Dibatalkan: ${p.void_reason}` : ''}
          </p>
        </article>
      ))}
    </section>
  );
}
