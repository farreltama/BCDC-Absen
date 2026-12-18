// Wording for the Evaluasi reminder (R14). Dates arrive as YYYY-MM-DD from report_evaluation_due.
import type { EvaluationDue } from "../types/domain";
import { formatDateId } from "./recap";

export function evaluationReason(row: EvaluationDue): string {
  if (row.reason === "akhir_paket") {
    const what = row.service_code ? `Paket ${row.service_code}` : "Paket";
    const last = row.last_session_date ? ` (sesi terakhir ${formatDateId(row.last_session_date)})` : "";
    return `${what} sudah habis${last}. Belum ada Evaluasi sesudahnya.`;
  }
  const since = row.last_evaluation_date
    ? `sejak Evaluasi ${formatDateId(row.last_evaluation_date)}`
    : "dan belum pernah dievaluasi";
  return `${row.sessions_since_evaluation ?? 0} sesi ${since}. Aturan klinik: setiap ${row.interval_sessions ?? "?"} sesi.`;
}

/** What admin should do next, using the D1 rule that Evaluasi has its own package. */
export function evaluationNextStep(row: EvaluationDue): string {
  return row.evaluation_units_left > 0
    ? `Ada ${row.evaluation_units_left} sisa paket Evaluasi. Jadwalkan dan catat Evaluasi.`
    : "Belum ada sisa paket Evaluasi. Buat paket Evaluasi di Klien & Paket.";
}
