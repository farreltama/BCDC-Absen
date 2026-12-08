import { useCallback, useState, type FormEvent } from 'react';
import { dataService } from '../services/dataService';
import { phase2Service } from '../utils/phase2Bridge';
import type { Client, Payment, PaymentMethod, SessionWithDetails } from '../types/domain';
import { balance, codeLabels, rupiah, sessionValue } from '../utils/monthly';
import { formatDateId, getTodayIsoDate } from '../utils/recap';
import { Intro, NoRows, useAction, usePeriod, useResource } from '../components/Clinic';
import { Modal } from '../components/Modal';

function SessionList({ rows }: { rows: SessionWithDetails[] }) {
  return rows.length ? (
    <ul>
      {rows.map((s) => (
        <li key={s.id} className="clinic-item">
          <strong>
            {s.client_name} · {rupiah(sessionValue(s))}
          </strong>
          <p>
            {formatDateId(s.service_date)} · {s.service_type_name} · {s.therapist_name} ·{' '}
            {codeLabels[s.attendance_code ?? 'hadir']}
          </p>
        </li>
      ))}
    </ul>
  ) : (
    <NoRows />
  );
}

export function RevenuePage() {
  const { year, month, picker } = usePeriod();
  const { data, feedback } = useResource(
    useCallback(() => phase2Service.getMonthlyRevenue(year, month), [year, month]),
  );
  const [detail, setDetail] = useState<{ name: string; rows: SessionWithDetails[] } | null>(null);

  return (
    <section className="clinic-page">
      <Intro title="Pendapatan Jasa">
        <p>Nilai jasa dari sesi terverifikasi (Izin bernilai Rp 0).</p>
      </Intro>
      {picker}
      {feedback}
      {data && (
        <>
          <button
            type="button"
            className="value-card"
            onClick={() => setDetail({ name: 'Total nilai jasa', rows: data.sessions })}
          >
            Total nilai jasa<strong>{rupiah(data.service_value)}</strong>
          </button>
          <div className="report-columns">
            {(
              [
                ['Jenis layanan', data.by_service],
                ['Klien', data.by_client],
                ['Terapis', data.by_therapist],
              ] as const
            ).map(([group, rows]) => (
              <section className="clinic-panel" key={group}>
                <h2>{group}</h2>
                {rows.length ? (
                  rows.map((r) => (
                    <button
                      type="button"
                      key={r.id}
                      className="report-line"
                      onClick={() => setDetail({ name: r.name, rows: r.sessions })}
                    >
                      <span>{r.name}</span>
                      <strong>{rupiah(r.service_value)}</strong>
                    </button>
                  ))
                ) : (
                  <NoRows />
                )}
              </section>
            ))}
          </div>
        </>
      )}
      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <SessionList rows={detail.rows} />
        </Modal>
      )}
    </section>
  );
}

export function PaymentsPage() {
  const { year, month, picker, billingMonth } = usePeriod();
  const { data, feedback, reload } = useResource(
    useCallback(
      () =>
        Promise.all([
          phase2Service.getMonthlyPaymentSummary(year, month),
          phase2Service.listPayments(billingMonth),
          dataService.listClients(),
        ]),
      [year, month, billingMonth],
    ),
  );
  const [adding, setAdding] = useState(false);
  const [voiding, setVoiding] = useState<Payment | null>(null);

  return (
    <section className="clinic-page">
      <Intro title="SPP / Uang Masuk">
        <p>Ringkasan nilai jasa vs uang masuk per klien per bulan dan catatan pembayaran.</p>
      </Intro>
      {picker}
      {feedback}
      {data && (
        <>
          <div className="clinic-panel">
            <header>
              <h2>Ringkasan per klien</h2>
              <button type="button" className="primary" onClick={() => setAdding(true)}>
                Catat pembayaran
              </button>
            </header>
            <div className="sheet-scroll">
              <table className="report-table">
                <thead>
                  <tr>
                    {['Klien', 'Nilai jasa', 'Uang masuk', 'Selisih'].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data[0].clients.map((c) => (
                    <tr key={c.client_id}>
                      <th>{c.client_name}</th>
                      <td>{rupiah(c.service_value)}</td>
                      <td>{rupiah(c.money_received)}</td>
                      <td>{rupiah(balance(c.service_value, c.money_received))}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th>Total</th>
                    <td>{rupiah(data[0].service_value)}</td>
                    <td>{rupiah(data[0].money_received)}</td>
                    <td>{rupiah(data[0].difference)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <section className="clinic-panel">
            <h2>Pembayaran bulan tagihan ini</h2>
            {data[1].length ? (
              data[1].map((p) => (
                <article key={p.id} className="clinic-item">
                  <strong>
                    {data[2].find((c) => c.id === p.client_id)?.name} · {rupiah(p.amount)}
                  </strong>
                  <p>
                    {formatDateId(p.received_on)} · {p.method}
                    {p.note && ' · ' + p.note}
                  </p>
                  {p.voided_at ? (
                    <p>Dibatalkan · {p.void_reason}</p>
                  ) : (
                    <button type="button" className="text-action" onClick={() => setVoiding(p)}>
                      Batalkan pembayaran
                    </button>
                  )}
                </article>
              ))
            ) : (
              <NoRows />
            )}
          </section>

          {adding && (
            <Modal title="Catat pembayaran" onClose={() => setAdding(false)}>
              <PaymentForm
                clients={data[2]}
                month={billingMonth}
                done={() => {
                  setAdding(false);
                  reload();
                }}
              />
            </Modal>
          )}
          {voiding && (
            <Modal title="Batalkan pembayaran" onClose={() => setVoiding(null)}>
              <p>
                {data[2].find((c) => c.id === voiding.client_id)?.name} · {rupiah(voiding.amount)}
              </p>
              <VoidForm
                payment={voiding}
                done={() => {
                  setVoiding(null);
                  reload();
                }}
              />
            </Modal>
          )}
        </>
      )}
    </section>
  );
}

function PaymentForm({ clients, month, done }: { clients: Client[]; month: string; done: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const { busy, message, run } = useAction();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      await phase2Service.recordPayment({
        id,
        client_id: String(f.get('client')),
        billing_month: String(f.get('month')),
        received_on: String(f.get('date')),
        amount: Number(f.get('amount')),
        method: f.get('method') as PaymentMethod,
        note: String(f.get('note')).trim() || null,
      });
      done();
    });
  }

  return (
    <form className="clinic-form" onSubmit={submit}>
      <label>
        Klien
        <select name="client" defaultValue="" required>
          <option value="">Pilih klien</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Bulan tagihan
        <input name="month" type="month" required defaultValue={month} />
      </label>
      <label>
        Tanggal diterima
        <input name="date" type="date" required defaultValue={getTodayIsoDate()} />
      </label>
      <label>
        Jumlah (Rp)
        <input name="amount" type="number" required step="1" min="1" />
      </label>
      <label>
        Metode
        <select name="method">
          {['tunai', 'transfer', 'lainnya'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        Catatan
        <textarea name="note" />
      </label>
      {message && <p role="alert">{message}</p>}
      <button type="submit" className="primary" disabled={busy}>
        Simpan pembayaran
      </button>
    </form>
  );
}

function VoidForm({ payment, done }: { payment: Payment; done: () => void }) {
  const { busy, message, run } = useAction();
  return (
    <form
      className="clinic-form"
      onSubmit={(e) => {
        e.preventDefault();
        const reason = String(new FormData(e.currentTarget).get('reason')).trim();
        if (reason)
          void run(async () => {
            await phase2Service.voidPayment(payment.id, reason);
            done();
          });
      }}
    >
      <label>
        Alasan pembatalan
        <input name="reason" required pattern=".*\S.*" />
      </label>
      {message && <p role="alert">{message}</p>}
      <button type="submit" className="primary" disabled={busy}>
        Konfirmasi pembatalan
      </button>
    </form>
  );
}
