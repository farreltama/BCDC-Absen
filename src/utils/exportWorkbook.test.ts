import { describe, expect, it } from "vitest";
import type { AdminSession, AttendanceSummary, MonthlyFinanceReport } from "../types/domain";
import {
  buildMonthlySheets,
  buildMonthlyCsvZip,
  buildMonthlyWorkbook,
  csvZipFileName,
  EXPORT_SHEET_NAMES,
  workbookFileName,
  type WorkbookInput,
} from "./exportWorkbook";
import { readStoredZip } from "./xlsxReader";

const summary = {
  month: "2026-12-01",
  cash_in: 1000000,
  recognized: 800000,
  receivable_open: 0,
  deferred_open: 100000,
  receivable: 0,
  deferred: 300000,
  remaining_billing: 500000,
  remaining_quota: 6,
};
const finance: MonthlyFinanceReport = {
  month: "2026-12-01",
  closed: false,
  summary,
  reconciliation: {
    opening_net: -100000, recognized: 800000, cash_in: 1000000, closing_net: -300000,
    unlinked_recognized: 0, unlinked_cash_in: 0, difference: 0,
  },
  pending_sessions: 2,
  packages: [{ ...summary, package_id: "p1", client_id: "c1", client_name: "Klien A", service_type_id: "s1" }],
};
const attendance: AttendanceSummary = {
  month: "2026-12-01",
  rows: [
    { therapist_id: "t1", therapist_name: "Rina", client_id: "c1", client_name: "Klien A", package_id: "p1",
      hadir: 3, izin: 1, ganti: 1, hutang: 0, hangus: 0, quota: 8, remaining: 4 },
    { therapist_id: "t1", therapist_name: "Rina", client_id: "c1", client_name: "Klien A", package_id: null,
      hadir: 1, izin: 0, ganti: 0, hutang: 0, hangus: 0, quota: null, remaining: null },
  ],
  totals: { hadir: 4, izin: 1, ganti: 1, hutang: 0, hangus: 0, quota: 8, remaining: 4, forfeited: 0 },
};
const session = (over: Partial<AdminSession>): AdminSession => ({
  id: "x1", therapist_id: "t1", client_id: "c1", package_id: "p1", service_type_id: "s1",
  service_date: "2026-12-02", attendance_code: "hadir", duration_minutes: 60, scheduled_duration_minutes: 60,
  overtime_minutes: null, replaces_session_id: null, admin_note: null, status: "verified", deleted_at: null,
  reported_attendance_code: "hadir", reported_duration_minutes: 60, submitted_by: "t1",
  created_at: "", updated_at: "", updated_by: "t1", verified_by: "a", verified_at: "",
  unit_price: 150000, billed_duration_minutes: 60, overtime_billed: false, session_value: 150000, ...over,
});
const input: WorkbookInput = {
  year: 2026, month: 12, finance, attendance, closedOn: null,
  sessions: [session({ id: "b", service_date: "2026-12-09" }), session({ id: "a", status: "pending", attendance_code: "izin", session_value: 0 })],
  hours: [{ therapist_id: "t1", therapist_name: "Rina", weekday_minutes: 240, saturday_minutes: 60, sunday_minutes: 0, total_minutes: 300 }],
  discrepancy: [{
    therapist_id: "t1", therapist_name: "Rina", reported_minutes: 300, admin_minutes: 330, difference_minutes: 30,
    sessions: [{ session_id: "x1", service_date: "2026-12-02", client_id: "c1", reported_minutes: 60, admin_minutes: 90, label: "dikoreksi" }],
  }],
  lookups: {
    clients: new Map([["c1", "Klien A"]]),
    therapists: new Map([["t1", "Rina"]]),
    services: new Map([["s1", { code: "TW", name: "Terapi Wicara" }]]),
  },
};

describe("monthly Excel export mapping", () => {
  const sheets = buildMonthlySheets(input);
  const flat = (name: string) => JSON.stringify(sheets.find((s) => s.name === name)?.rows);

  it("produces exactly the five agreed sheets in order", () => {
    expect(sheets.map((s) => s.name)).toEqual([...EXPORT_SHEET_NAMES]);
    expect(EXPORT_SHEET_NAMES).toHaveLength(5);
  });

  it("copies server amounts without recomputing them", () => {
    const keuangan = sheets[3].rows;
    expect(keuangan[0]).toHaveLength(10);
    expect(keuangan[1][4]).toEqual({ v: 1000000, s: "rupiah" });
    expect(keuangan[2][5]).toEqual({ v: 800000, s: "rupiah" }); // total row uses summary
    expect(flat("Ringkasan")).toContain('"Selisih (harus 0)",{"v":0,"s":"rupiah"}');
  });

  it("labels unlinked sessions and resolves names", () => {
    expect(flat("Absensi")).toContain("TW Terapi Wicara");
    expect(flat("Absensi")).toContain("Tanpa paket");
    expect(flat("Sesi")).toContain("Klien A");
    expect(flat("Sesi")).toContain("Rina");
  });

  it("sorts sessions by date and marks pending ones", () => {
    const rows = sheets[2].rows.slice(1);
    expect(rows.map((r) => (r[0] as string))).toEqual(["2026-12-02", "2026-12-09"]);
    expect(flat("Sesi")).toContain("Menunggu verifikasi");
    expect(flat("Sesi")).toContain("Terverifikasi");
  });

  it("separates weekday and Saturday minutes and shows the Selisih rule", () => {
    const text = flat("Jam & Selisih Terapis");
    expect(text).toContain("Senin–Jumat");
    expect(text).toContain('"v":240');
    expect(text).toContain("catatan admin − laporan terapis");
    expect(text).toContain("dikoreksi");
    expect(text).toContain('"v":5'); // 300 minutes = 5 hours
  });

  it("zips into a valid workbook and names the file by month", () => {
    const parts = readStoredZip(buildMonthlyWorkbook(input));
    for (let i = 1; i <= 5; i++) expect(parts.has(`xl/worksheets/sheet${i}.xml`)).toBe(true);
    expect(parts.get("xl/workbook.xml")).toContain("Jam &amp; Selisih Terapis");
    expect(workbookFileName(2026, 3)).toBe("BCDC-laporan-2026-03.xlsx");
  });

  it("also exports the five sheets as CSV files for Google Sheets", () => {
    const parts = readStoredZip(buildMonthlyCsvZip(input));
    expect([...parts.keys()]).toEqual([
      "1-ringkasan.csv", "2-absensi.csv", "3-sesi.csv", "4-keuangan-paket.csv", "5-jam-selisih-terapis.csv",
    ]);
    expect(parts.get("3-sesi.csv")).toContain("Klien A");
    expect(csvZipFileName(2026, 12)).toBe("BCDC-laporan-2026-12-csv.zip");
  });
});
