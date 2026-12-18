// Pure helpers for the therapist hour reports (R11, A11). Minutes only: no money.
import type { DiscrepancyLabel, TherapistHoursRow } from "../types/domain";

export interface HoursTotals {
  weekday_minutes: number;
  saturday_minutes: number;
  sunday_minutes: number;
  total_minutes: number;
}

export function sumHours(rows: TherapistHoursRow[]): HoursTotals {
  return rows.reduce<HoursTotals>(
    (t, r) => ({
      weekday_minutes: t.weekday_minutes + r.weekday_minutes,
      saturday_minutes: t.saturday_minutes + r.saturday_minutes,
      sunday_minutes: t.sunday_minutes + r.sunday_minutes,
      total_minutes: t.total_minutes + r.total_minutes,
    }),
    { weekday_minutes: 0, saturday_minutes: 0, sunday_minutes: 0, total_minutes: 0 },
  );
}

/** A11: difference = admin minutes - reported minutes. 30 -> "+30 mnt", -15 -> "−15 mnt", 0 -> "0 mnt". */
export function signedMinutes(value: number): string {
  if (value === 0) return "0 mnt";
  return `${value > 0 ? "+" : "−"}${Math.abs(value)} mnt`;
}

export type DiscrepancyTone = "success" | "warning" | "info" | "neutral";

export function discrepancyTone(label: DiscrepancyLabel): DiscrepancyTone {
  switch (label) {
    case "sesuai":
      return "success";
    case "dikoreksi":
      return "warning";
    case "menunggu verifikasi":
      return "info";
    default:
      return "neutral";
  }
}

const LABEL_TEXT: Record<DiscrepancyLabel, string> = {
  sesuai: "Sesuai",
  dikoreksi: "Dikoreksi admin",
  "menunggu verifikasi": "Menunggu verifikasi",
  "tanpa laporan terapis": "Tanpa laporan terapis",
};
export const discrepancyText = (label: DiscrepancyLabel) => LABEL_TEXT[label] ?? label;
