// Pure helpers for the Dashboard charts (Gelombang 2). Only counts and minutes: no money.
import type { AttendanceTrendPoint, ServiceHoursRow } from "../types/domain";
import { MONTH_NAMES_ID } from "./recap";

/** A10: (Hadir + Ganti) / (Hadir + Ganti + Izin + Hutang + Hangus). Null when nothing was recorded. */
export function attendanceRate(p: Pick<AttendanceTrendPoint, "hadir" | "ganti" | "izin" | "hutang" | "hangus">): number | null {
  const delivered = p.hadir + p.ganti;
  const total = delivered + p.izin + p.hutang + p.hangus;
  return total === 0 ? null : Math.round((delivered / total) * 1000) / 10;
}

export interface TrendPoint {
  month: string;
  label: string;
  rate: number | null;
  delivered: number;
  total: number;
}

export function trendSeries(points: AttendanceTrendPoint[]): TrendPoint[] {
  return points.map((p) => {
    const delivered = p.hadir + p.ganti;
    return {
      month: p.month,
      label: MONTH_NAMES_ID[Number(p.month.slice(5, 7)) - 1]?.slice(0, 3) ?? p.month.slice(5, 7),
      rate: attendanceRate(p),
      delivered,
      total: delivered + p.izin + p.hutang + p.hangus,
    };
  });
}

/** 90 minutes -> "1 j 30 m". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} m`;
  return m === 0 ? `${h} j` : `${h} j ${m} m`;
}

export interface DonutSlice {
  service_type_id: string;
  code: string;
  name: string;
  minutes: number;
  percent: number;
  /** Stroke dash for a circle with circumference `circumference`. */
  dash: number;
  offset: number;
  colorIndex: number;
}

/** Slices for services with working minutes, largest first; percentages sum to about 100. */
export function donutSlices(rows: ServiceHoursRow[], circumference: number): DonutSlice[] {
  const used = rows.filter((r) => r.minutes > 0).sort((a, b) => b.minutes - a.minutes || a.code.localeCompare(b.code));
  const total = used.reduce((sum, r) => sum + r.minutes, 0);
  let consumed = 0;
  return used.map((r, i) => {
    const share = r.minutes / total;
    const slice: DonutSlice = {
      service_type_id: r.service_type_id,
      code: r.code,
      name: r.name,
      minutes: r.minutes,
      percent: Math.round(share * 1000) / 10,
      dash: share * circumference,
      offset: -consumed * circumference,
      colorIndex: i,
    };
    consumed += share;
    return slice;
  });
}
