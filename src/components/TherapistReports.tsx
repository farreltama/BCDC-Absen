import { useCallback } from 'react';
import { dataService } from '../services/dataService';
import { useResource } from './Clinic';
import { Badge } from './Ui';
import { formatMinutes } from '../utils/charts';
import { discrepancyText, discrepancyTone, signedMinutes, sumHours } from '../utils/hours';
import { formatDateId, MONTH_NAMES_ID } from '../utils/recap';

/** R11: working hours (Monday-Friday vs Saturday) and Selisih Terapis. Admin and finance, minutes only. */
export function TherapistReports({ year, month }: { year: number; month: number }) {
  const { data, feedback } = useResource(
    useCallback(
      () =>
        Promise.all([
          dataService.getMonthlyTherapistHours(year, month),
          dataService.getMonthlyTherapistDiscrepancy(year, month),
          dataService.listClients(),
        ]),
      [year, month],
    ),
  );
  const period = `${MONTH_NAMES_ID[month - 1]} ${year}`;
  const clientName = new Map(data?.[2].map((c) => [c.id, c.name]));
  const hours = data?.[0] ?? [];
  const totals = sumHours(hours);
  return (
    <section aria-label="Laporan terapis" className="therapist-reports">
      {feedback}
      {data && (
        <>
          <article className="chart-card">
            <h2 className="section-title">Jam kerja terapis</h2>
            <p className="muted">
              {period}, sesi terverifikasi. Hadir, Ganti, dan Hangus dihitung. Izin dan Hutang tidak. Senin–Jumat dipisah dari Sabtu.
            </p>
            {hours.length === 0 ? (
              <p className="muted">Belum ada jam kerja terverifikasi bulan ini.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Terapis</th>
                      <th className="num">Senin–Jumat</th>
                      <th className="num">Sabtu</th>
                      {totals.sunday_minutes > 0 && <th className="num">Minggu</th>}
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hours.map((r) => (
                      <tr key={r.therapist_id}>
                        <td>{r.therapist_name}</td>
                        <td className="num">{formatMinutes(r.weekday_minutes)}</td>
                        <td className="num">{formatMinutes(r.saturday_minutes)}</td>
                        {totals.sunday_minutes > 0 && <td className="num">{formatMinutes(r.sunday_minutes)}</td>}
                        <td className="num"><strong>{formatMinutes(r.total_minutes)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="total-row">
                      <th>Total</th>
                      <td className="num">{formatMinutes(totals.weekday_minutes)}</td>
                      <td className="num">{formatMinutes(totals.saturday_minutes)}</td>
                      {totals.sunday_minutes > 0 && <td className="num">{formatMinutes(totals.sunday_minutes)}</td>}
                      <td className="num"><strong>{formatMinutes(totals.total_minutes)}</strong></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </article>

          <article className="chart-card">
            <h2 className="section-title">Selisih Terapis</h2>
            <p className="muted">
              Selisih = catatan admin − laporan terapis, dalam menit. Buka nama terapis untuk melihat sesi penyusunnya.
            </p>
            {data[1].length === 0 && <p className="muted">Belum ada sesi untuk dibandingkan bulan ini.</p>}
            {data[1].map((t) => (
              <details key={t.therapist_id} className="clinic-item">
                <summary>
                  <strong>{t.therapist_name}</strong>
                  <span className="muted num">
                    Laporan {t.reported_minutes} mnt · Catatan admin {t.admin_minutes} mnt
                  </span>
                  <Badge tone={t.difference_minutes === 0 ? 'success' : 'warning'}>
                    Selisih {signedMinutes(t.difference_minutes)}
                  </Badge>
                </summary>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tanggal</th>
                        <th>Klien</th>
                        <th className="num">Laporan</th>
                        <th className="num">Catatan admin</th>
                        <th className="num">Selisih</th>
                        <th>Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {t.sessions.map((s) => (
                        <tr key={s.session_id}>
                          <td>{formatDateId(s.service_date)}</td>
                          <td>{clientName.get(s.client_id) ?? 'Klien'}</td>
                          <td className="num">{s.reported_minutes}</td>
                          <td className="num">{s.admin_minutes}</td>
                          <td className="num">{signedMinutes(s.admin_minutes - s.reported_minutes)}</td>
                          <td><Badge tone={discrepancyTone(s.label)}>{discrepancyText(s.label)}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </article>
        </>
      )}
    </section>
  );
}
