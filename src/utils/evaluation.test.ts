import { describe, expect, it } from "vitest";
import type { EvaluationDue } from "../types/domain";
import { evaluationNextStep, evaluationReason } from "./evaluation";

const base: EvaluationDue = {
  client_id: "c", client_name: "Budi", reason: "akhir_paket", package_id: "p", service_code: "TW", service_name: "Terapi Wicara",
  sessions_since_evaluation: null, interval_sessions: null, last_session_date: "2026-12-04", last_evaluation_date: null,
  evaluation_units_left: 0,
};

describe("Evaluasi reminder wording", () => {
  it("explains an end-of-package reminder", () => {
    expect(evaluationReason(base)).toBe("Paket TW sudah habis (sesi terakhir 4 Desember 2026). Belum ada Evaluasi sesudahnya.");
  });

  it("explains a periodic reminder with and without a previous Evaluasi", () => {
    const periodic = { ...base, reason: "berkala" as const, package_id: null, service_code: null, sessions_since_evaluation: 12, interval_sessions: 12, last_session_date: null };
    expect(evaluationReason(periodic)).toBe("12 sesi dan belum pernah dievaluasi. Aturan klinik: setiap 12 sesi.");
    expect(evaluationReason({ ...periodic, last_evaluation_date: "2026-09-01" })).toBe("12 sesi sejak Evaluasi 1 September 2026. Aturan klinik: setiap 12 sesi.");
  });

  it("tells admin whether an Evaluasi package must be created first (D1)", () => {
    expect(evaluationNextStep(base)).toContain("Buat paket Evaluasi");
    expect(evaluationNextStep({ ...base, evaluation_units_left: 2 })).toBe("Ada 2 sisa paket Evaluasi. Jadwalkan dan catat Evaluasi.");
  });
});
