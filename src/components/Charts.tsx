import { donutSlices, formatMinutes, type TrendPoint } from '../utils/charts';
import type { ServiceHoursRow } from '../types/domain';

const PALETTE = ['#22489a', '#29a9e1', '#4cb262', '#e8cb1e', '#cf2e8e', '#8a94a8'];

/** Attendance rate per month (A10). Hand-drawn SVG; the table below carries the same numbers. */
export function TrendChart({ series }: { series: TrendPoint[] }) {
  const W = 360;
  const H = 170;
  const left = 34;
  const top = 18;
  const bottom = 30;
  const plotH = H - top - bottom;
  const step = series.length > 1 ? (W - left - 16) / (series.length - 1) : 0;
  const x = (i: number) => left + i * step;
  const y = (rate: number) => top + plotH * (1 - rate / 100);
  const segments: string[] = [];
  let current: string[] = [];
  series.forEach((p, i) => {
    if (p.rate === null) {
      if (current.length) segments.push(current.join(' '));
      current = [];
    } else current.push(`${current.length ? 'L' : 'M'}${x(i)},${y(p.rate)}`);
  });
  if (current.length) segments.push(current.join(' '));
  const summary = series.map((p) => `${p.label} ${p.rate === null ? 'tidak ada sesi' : `${p.rate}%`}`).join(', ');
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Tingkat kehadiran per bulan: ${summary}`}>
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line x1={left} x2={W - 8} y1={y(g)} y2={y(g)} className="chart-grid" />
            <text x={left - 6} y={y(g) + 4} textAnchor="end" className="chart-axis">{g}%</text>
          </g>
        ))}
        {segments.map((d) => <path key={d} d={d} className="chart-line" fill="none" />)}
        {series.map((p, i) => (
          <g key={p.month}>
            {p.rate !== null && (
              <>
                <circle cx={x(i)} cy={y(p.rate)} r={4} className="chart-dot" />
                <text x={x(i)} y={y(p.rate) - 9} textAnchor="middle" className="chart-value">{p.rate}%</text>
              </>
            )}
            <text x={x(i)} y={H - 10} textAnchor="middle" className="chart-axis">{p.label}</text>
          </g>
        ))}
      </svg>
      <details className="chart-table">
        <summary>Lihat angka</summary>
        <table className="data-table">
          <thead>
            <tr><th>Bulan</th><th className="num">Hadir + Ganti</th><th className="num">Semua hasil</th><th className="num">Kehadiran</th></tr>
          </thead>
          <tbody>
            {series.map((p) => (
              <tr key={p.month}>
                <td>{p.label}</td>
                <td className="num">{p.delivered}</td>
                <td className="num">{p.total}</td>
                <td className="num">{p.rate === null ? '-' : `${p.rate}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Working hours per service. Colour is never the only cue: the legend lists code, hours and share. */
export function ServiceDonut({ rows }: { rows: ServiceHoursRow[] }) {
  const R = 52;
  const C = 2 * Math.PI * R;
  const slices = donutSlices(rows, C);
  const total = slices.reduce((n, s) => n + s.minutes, 0);
  if (slices.length === 0) return <p className="muted">Belum ada jam kerja terverifikasi bulan ini.</p>;
  return (
    <figure className="chart donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={`Jam kerja per layanan: ${slices.map((s) => `${s.code} ${formatMinutes(s.minutes)}`).join(', ')}`}>
        <g transform="rotate(-90 70 70)">
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--bcdc-line-soft)" strokeWidth="18" />
          {slices.map((s) => (
            <circle
              key={s.service_type_id}
              cx="70" cy="70" r={R} fill="none" strokeWidth="18"
              stroke={PALETTE[s.colorIndex % PALETTE.length]}
              strokeDasharray={`${s.dash} ${C - s.dash}`}
              strokeDashoffset={s.offset}
            />
          ))}
        </g>
        <text x="70" y="66" textAnchor="middle" className="donut-total">{formatMinutes(total)}</text>
        <text x="70" y="84" textAnchor="middle" className="chart-axis">total jam kerja</text>
      </svg>
      <ul className="legend-list">
        {slices.map((s) => (
          <li key={s.service_type_id}>
            <span className="swatch" style={{ background: PALETTE[s.colorIndex % PALETTE.length] }} aria-hidden />
            <strong>{s.code}</strong> <span className="muted">{s.name}</span>
            <span className="num legend-value">{formatMinutes(s.minutes)} · {s.percent}%</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
