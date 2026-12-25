import { useCallback, useState, type ReactNode } from 'react';
import { dataService } from '../services/dataService';
import { Intro, NoRows, usePeriod, useResource } from '../components/Clinic';
import { FormModal, rupiah, useSubmissionId, value } from '../components/Form';
import { Modal } from '../components/Modal';
import { Badge } from '../components/Ui';
import { ExportExcelButton } from '../components/ExportExcel';
import { Lock } from 'lucide-react';
import type { AccrualSummary, ClientLedgerEntry, FinanceReconciliation, MonthClosing, PackageLedgerRow } from '../types/domain';
import { monthKey } from '../utils/calendar';
import { MONTH_NAMES_ID, formatDateId } from '../utils/recap';

/** Mutasi = gerakan bulan terpilih. Saldo = posisi per akhir bulan terpilih. */
const kpis = [
  { key: 'cash_in', label: 'Kas Masuk', kind: 'mutasi' },
  { key: 'recognized', label: 'Pendapatan Diakui', kind: 'mutasi' },
  { key: 'receivable', label: 'Piutang', kind: 'saldo', open: 'receivable_open' },
  { key: 'deferred', label: 'Diterima di Muka', kind: 'saldo', open: 'deferred_open' },
  { key: 'remaining_billing', label: 'Sisa Tagihan Paket', kind: 'saldo', note: 'Info penagihan, bukan piutang akuntansi' },
] as const satisfies readonly {
  key: keyof AccrualSummary;
  label: string;
  kind: 'mutasi' | 'saldo';
  open?: keyof AccrualSummary;
  note?: string;
}[];

/** Kolom tabel per paket: saldo awal, mutasi, saldo akhir. */
const packageColumns = [
  { key: 'receivable_open', label: 'Piutang awal' },
  { key: 'deferred_open', label: 'DdM awal' },
  { key: 'cash_in', label: 'Kas Masuk' },
  { key: 'recognized', label: 'Pendapatan Diakui' },
  { key: 'receivable', label: 'Piutang akhir' },
  { key: 'deferred', label: 'DdM akhir' },
  { key: 'remaining_billing', label: 'Sisa tagihan' },
] as const satisfies readonly { key: keyof AccrualSummary; label: string }[];

function Reconciliation({ r, openLabel, closeLabel }: { r: FinanceReconciliation; openLabel: string; closeLabel: string }) {
  const unlinked = r.unlinked_recognized !== 0 || r.unlinked_cash_in !== 0;
  return (
    <div className="recon" aria-label="Rekonsiliasi saldo">
      <p className="recon-title">Rekonsiliasi</p>
      <p className="recon-formula num">
        <span>
          Piutang − DdM {openLabel} <strong>{rupiah(r.opening_net)}</strong>
        </span>
        <span>+ Diakui <strong>{rupiah(r.recognized)}</strong></span>
        <span>− Kas <strong>{rupiah(r.cash_in)}</strong></span>
        <span>
          = Piutang − DdM {closeLabel} <strong>{rupiah(r.closing_net)}</strong>
        </span>
      </p>
      {r.difference !== 0 && (
        <p role="alert" className="recon-warn">
          Tidak seimbang: selisih {rupiah(r.difference)}. Laporkan ke admin sebelum closing.
        </p>
      )}
      {unlinked && (
        <p className="recon-note">
          Adjustment tanpa paket (Diakui {rupiah(r.unlinked_recognized)}, Kas {rupiah(r.unlinked_cash_in)}) ikut di kartu Mutasi,
          tetapi tidak masuk saldo paket, jadi tidak dihitung di rekonsiliasi.
        </p>
      )}
    </div>
  );
}

/** Empat KPI, buku besar per klien, closing, dan adjustment. Semua angka dari laporan server. */
export function FinanceReportPage({
  title = 'Keuangan',
  canClose = false,
  canExport = false,
  showReconciliation = true,
  renderExtra,
}: {
  title?: string;
  canClose?: boolean;
  canExport?: boolean;
  /** Dashboard menyembunyikan keterangan metode dan kotak Rekonsiliasi; keduanya tetap ada di Keuangan. */
  showReconciliation?: boolean;
  /** Extra sections for the Dashboard, shown above the ledger. */
  renderExtra?: (period: { year: number; month: number }) => ReactNode;
}) {
  const { year, month, picker } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.getFinanceReport(year, month),
          dataService.listMonthClosings(),
          // Perbandingan bulan lalu hanya tampilan: bila gagal, kartu tetap tampil tanpa baris itu.
          dataService.getFinanceReport(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1).catch(() => null),
        ]),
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
  const monthEnd = formatDateId(`${monthKey(year, month)}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`);
  const prev = new Date(year, month - 1, 0);
  const prevEnd = formatDateId(
    `${monthKey(prev.getFullYear(), prev.getMonth() + 1)}-${String(prev.getDate()).padStart(2, '0')}`,
  );
  const done = () => {
    setDialog(null);
    reload();
  };

  return (
    <section className="clinic-page">
      <Intro title={title} subtitle={showReconciliation && `${period}. Angka keuangan memakai metode akrual, dihitung per paket.`}>
        {closing ? (
          <p role="status">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Ditutup {formatDateId(closing.closed_at.slice(0, 10))}
          </p>
        ) : null}
      </Intro>
      {picker}
      {feedback}
      {report && (
        <>
          <div className="kpi-strip kpi-strip-5">
            {kpis.map((k) => (
              <button key={k.key} type="button" className="kpi" onClick={() => setKpi(k)}>
                <span className="kpi-label">{k.label}</span>
                <span className="kpi-sub">{k.kind === 'mutasi' ? `Mutasi ${period}` : `Saldo per ${monthEnd}`}</span>
                <strong className="kpi-value">{rupiah(report.summary[k.key])}</strong>
                {'open' in k && (
                  <span className="kpi-sub num">
                    Saldo awal {rupiah(report.summary[k.open])}
                  </span>
                )}
                {k.kind === 'mutasi' && data[2] && (
                  <span className="kpi-sub num">Bulan lalu {rupiah(data[2].summary[k.key])}</span>
                )}
                {'note' in k && <span className="kpi-sub">{k.note}</span>}
                <span className="kpi-link">Rincian</span>
              </button>
            ))}
          </div>
          {report.pending_sessions > 0 && (
            <p role="status" className="pending-note">
              <strong>{report.pending_sessions} sesi {period} belum diverifikasi.</strong> Angka bisa berubah sampai sesi
              diverifikasi atau bulan ditutup.
            </p>
          )}
          {showReconciliation && report.reconciliation && <Reconciliation r={report.reconciliation} openLabel={`per ${prevEnd}`} closeLabel={`per ${monthEnd}`} />}
          {canClose && (
            <div className="flex flex-wrap gap-2">
              {!closing && (
                <button type="button" className="primary" onClick={() => setDialog('close')}>
                  <Lock className="h-4 w-4" aria-hidden /> Closing {period}
                </button>
              )}
              {data[1].length > 0 && (
                <button type="button" className="primary" onClick={() => setDialog('adjust')}>
                  Tambah adjustment
                </button>
              )}
            </div>
          )}
          {renderExtra?.({ year, month })}
          {canExport && <ExportExcelButton year={year} month={month} closedOn={closing ? closing.closed_at.slice(0, 10) : null} />}
          <h2 className="section-title">Buku besar per klien</h2>
          {clientIds.length === 0 && <NoRows />}
          {clientIds.map((id) => {
            const rows = report.packages.filter((p) => p.client_id === id);
            return (
              <details key={id} className="clinic-item">
                <summary>
                  <strong>{rows[0].client_name}</strong>
                  <span className="muted">{rows.length} paket</span>
                </summary>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Paket</th>
                        {packageColumns.map((k) => (
                          <th key={k.key} className="num">
                            {k.label}
                          </th>
                        ))}
                        <th className="num">Sisa kuota</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((p, i) => (
                        <tr key={p.package_id}>
                          <td className="strong">Paket {i + 1}</td>
                          {packageColumns.map((k) => (
                            <td key={k.key} className="num">
                              {rupiah(p[k.key])}
                            </td>
                          ))}
                          <td className="num">{p.remaining_quota}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
        <Modal
          title={`${kpi.label} · ${kpi.kind === 'mutasi' ? `Mutasi ${period}` : `Saldo per ${monthEnd}`}`}
          onClose={() => setKpi(null)}
        >
          {report.packages
            .filter((p) => p[kpi.key] !== 0)
            .map((p) => (
              <article key={p.package_id} className="clinic-item">
                <div className="card-head">
                  <p className="card-title">{p.client_name}</p>
                  <strong className="num">{rupiah(p[kpi.key])}</strong>
                </div>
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
      {ledger && (
        <Ledger
          client={ledger}
          year={year}
          month={month}
          labels={{ period, openLabel: `per ${prevEnd}`, closeLabel: `per ${monthEnd}` }}
          onClose={() => setLedger(null)}
        />
      )}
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
        const packageId = value(f, 'package');
        return dataService.createAdjustment({
          id,
          referenced_month: value(f, 'month'),
          target_type: 'package',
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
        <select name="package" required>
          <option value="">Pilih paket</option>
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

const ledgerLabels: Record<string, string> = {
  registrasi: 'Registrasi',
  hangus_berhenti: 'Sisa kuota hangus (paket dihentikan)',
};

/** Label buku besar yang mudah dibaca dari label event server. */
function describeEntry(e: ClientLedgerEntry): string {
  const [head, ...rest] = e.description.split(':');
  if (head === 'sesi') return `Sesi ${rest[0]} · ${rest[1]}`;
  if (head === 'pembayaran') return `Pembayaran (${rest.join(':')})`;
  if (head === 'adjustment') return `Adjustment: ${rest.join(':')}`;
  return ledgerLabels[head] ?? e.description;
}

function balanceText(balance: number): string {
  if (balance > 0) return `Piutang ${rupiah(balance)}`;
  if (balance < 0) return `DdM ${rupiah(-balance)}`;
  return rupiah(0);
}

function LedgerRows({ entries }: { entries: ClientLedgerEntry[] }) {
  return (
    <>
      {entries.map((e) => (
        <tr key={`${e.kind}-${e.ref_id}`}>
          <td>{formatDateId(e.date)}</td>
          <td>{describeEntry(e)}</td>
          <td className="num">{e.debit ? rupiah(e.debit) : ''}</td>
          <td className="num">{e.credit ? rupiah(e.credit) : ''}</td>
          <td className="num">{balanceText(e.balance)}</td>
        </tr>
      ))}
    </>
  );
}

/** Rincian kumulatif per paket: saldo awal, mutasi bulan (Debit = diakui, Kredit = kas), saldo akhir. */
function Ledger({
  client,
  year,
  month,
  labels,
  onClose,
}: {
  client: { id: string; name: string };
  year: number;
  month: number;
  labels: { period: string; openLabel: string; closeLabel: string };
  onClose: () => void;
}) {
  const { data, feedback } = useResource(
    useCallback(() => dataService.getClientLedger(client.id, year, month), [client.id, year, month]),
  );
  return (
    <Modal title={`Buku besar · ${client.name} · ${labels.period}`} onClose={onClose}>
      {feedback}
      {data?.packages.length === 0 && <NoRows />}
      {data?.packages.map((p) => {
        const before = p.entries.filter((e) => !e.in_month);
        const inMonth = p.entries.filter((e) => e.in_month);
        return (
          <section key={p.package_id} className="clinic-item ledger-package">
            <p className="card-title">
              {p.service_name} · mulai {MONTH_NAMES_ID[Number(p.start_month.slice(5, 7)) - 1]} {p.start_month.slice(0, 4)} · kuota{' '}
              {p.quota}
            </p>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Keterangan</th>
                    <th className="num">Debit (diakui)</th>
                    <th className="num">Kredit (kas)</th>
                    <th className="num">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="ledger-total">
                    <td colSpan={4}>Saldo awal {labels.openLabel}</td>
                    <td className="num">{balanceText(p.opening_balance)}</td>
                  </tr>
                  <LedgerRows entries={inMonth} />
                  {inMonth.length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        Tidak ada mutasi {labels.period}.
                      </td>
                    </tr>
                  )}
                  <tr className="ledger-total">
                    <td colSpan={2}>Saldo akhir {labels.closeLabel}</td>
                    <td className="num">{rupiah(p.debit)}</td>
                    <td className="num">{rupiah(p.credit)}</td>
                    <td className="num">{balanceText(p.closing_balance)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {before.length > 0 && (
              <details>
                <summary>Riwayat sebelum {labels.period} ({before.length} transaksi)</summary>
                <div className="table-scroll">
                  <table className="data-table">
                    <tbody>
                      <LedgerRows entries={before} />
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </section>
        );
      })}
      {data && data.packages.length > 0 && (
        <p className="ledger-subtotal num">
          Subtotal klien: saldo awal {balanceText(data.totals.opening_balance)}, Debit {rupiah(data.totals.debit)}, Kredit{' '}
          {rupiah(data.totals.credit)}. Saldo akhir: Piutang {rupiah(data.totals.receivable)}, DdM {rupiah(data.totals.deferred)}.
        </p>
      )}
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
      <Intro title="Pembayaran" subtitle="Catat dan batalkan pembayaran dari Klien & Paket." />
      {picker}
      {feedback}
      {data?.[0].length === 0 && <NoRows />}
      {data?.[0].map((p) => (
        <article key={p.id} className={`clinic-item${p.voided_at ? ' read' : ''}`}>
          <div className="card-head">
            <div>
              <p className="card-title">{data[1].find((c) => c.id === p.client_id)?.name ?? 'Klien'}</p>
              <p className="card-meta">
                {formatDateId(p.received_on)}, {p.method}, dibagi ke {p.allocations.length} paket
              </p>
            </div>
            <div className="card-side">
              <span className="num">{rupiah(p.amount)}</span>
              {p.voided_at ? <Badge tone="danger">Dibatalkan</Badge> : null}
            </div>
          </div>
          {p.voided_at ? <p>Alasan batal: {p.void_reason}</p> : null}
        </article>
      ))}
    </section>
  );
}
