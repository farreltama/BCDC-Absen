import { useCallback } from 'react';
import { dataService } from '../services/dataService';
import { useResource } from './Clinic';
import { ServiceDonut, TrendChart } from './Charts';
import { trendSeries } from '../utils/charts';
import { MONTH_NAMES_ID } from '../utils/recap';

/** Dashboard charts for admin and finance. Counts and minutes only, never money. */
export function DashboardCharts({ year, month }: { year: number; month: number }) {
  const { data, feedback } = useResource(
    useCallback(
      () => Promise.all([dataService.getAttendanceTrend(year, month, 6), dataService.getMonthlyServiceHours(year, month)]),
      [year, month],
    ),
  );
  return (
    <section aria-label="Grafik" className="dash-grid">
      {feedback}
      {data && (
        <>
          <article className="chart-card">
            <h2 className="section-title">Tren kehadiran</h2>
            <p className="muted">6 bulan sampai {MONTH_NAMES_ID[month - 1]} {year}. Hadir + Ganti dibagi semua hasil sesi terverifikasi.</p>
            <TrendChart series={trendSeries(data[0])} />
          </article>
          <article className="chart-card">
            <h2 className="section-title">Jam kerja per layanan</h2>
            <p className="muted">{MONTH_NAMES_ID[month - 1]} {year}, sesi terverifikasi.</p>
            <ServiceDonut rows={data[1]} />
          </article>
        </>
      )}
    </section>
  );
}
