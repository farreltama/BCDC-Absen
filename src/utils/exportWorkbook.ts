// Export Excel (Gelombang 2, 5 lembar). Pure mapping from server reports to sheets: no money is
// computed here. Every amount comes from the report RPCs; the writer only lays them out.
import type {
  AdminSession,
  AttendanceSummary,
  MonthlyFinanceReport,
  TherapistDiscrepancy,
  TherapistHoursRow,
} from "../types/domain";
import { csvFileName, sheetToCsv } from "./csv";
import { buildXlsx, zipStore, type Cell, type SheetData } from "./xlsx";

export interface ExportLookups {
  clients: ReadonlyMap<string, string>;
  therapists: ReadonlyMap<string, string>;
  /** service_type_id -> code and name */
  services: ReadonlyMap<string, { code: string; name: string }>;
}

export interface WorkbookInput {
  year: number;
  month: number;
  finance: MonthlyFinanceReport;
  attendance: AttendanceSummary;
  sessions: AdminSession[];
  hours: TherapistHoursRow[];
  discrepancy: TherapistDiscrepancy[];
  lookups: ExportLookups;
  /** Closing date (YYYY-MM-DD) or null when the month is open. */
  closedOn: string | null;
}

export const EXPORT_SHEET_NAMES = [
  "Ringkasan",
  "Absensi",
  "Sesi",
  "Keuangan Paket",
  "Jam & Selisih Terapis",
] as const;

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const header = (labels: string[]): Cell[] => labels.map((v) => ({ v, s: "header" as const }));
const int = (v: number | null | undefined): Cell => ({ v: v ?? null, s: "int" });
const rupiah = (v: number | null | undefined): Cell => ({ v: v ?? null, s: "rupiah" });
const bold = (v: string): Cell => ({ v, s: "bold" });

const CODE_LABEL: Record<string, string> = {
  hadir: "Hadir",
  ganti: "Ganti",
  izin: "Izin",
  hutang: "Hutang",
  hangus: "Hangus",
};

export function periodLabel(year: number, month: number): string {
  return `${MONTHS[month - 1]} ${year}`;
}

export function workbookFileName(year: number, month: number): string {
  return `BCDC-laporan-${year}-${String(month).padStart(2, "0")}.xlsx`;
}

export function buildMonthlySheets(input: WorkbookInput): SheetData[] {
  const { finance, attendance, lookups } = input;
  const s = finance.summary;
  const r = finance.reconciliation;
  const clientName = (id: string) => lookups.clients.get(id) ?? "Klien";
  const therapistName = (id: string) => lookups.therapists.get(id) ?? "Terapis";
  const serviceLabel = (id: string) => {
    const svc = lookups.services.get(id);
    return svc ? `${svc.code} ${svc.name}` : "Layanan";
  };
  const packageService = new Map(finance.packages.map((p) => [p.package_id, serviceLabel(p.service_type_id)]));

  const summary: SheetData = {
    name: EXPORT_SHEET_NAMES[0],
    widths: [38, 22],
    rows: [
      [bold("Laporan bulanan BCDC")],
      ["Periode", periodLabel(input.year, input.month)],
      ["Status bulan", input.closedOn ? `Ditutup ${input.closedOn}` : "Belum ditutup"],
      ["Sesi menunggu verifikasi", int(finance.pending_sessions)],
      [],
      header(["Keuangan (akrual)", "Nilai"]),
      ["Kas Masuk", rupiah(s.cash_in)],
      ["Pendapatan Diakui", rupiah(s.recognized)],
      ["Piutang (akhir bulan)", rupiah(s.receivable)],
      ["Diterima di Muka (akhir bulan)", rupiah(s.deferred)],
      ["Sisa Tagihan Paket (info penagihan)", rupiah(s.remaining_billing)],
      ["Piutang awal bulan", rupiah(s.receivable_open)],
      ["Diterima di Muka awal bulan", rupiah(s.deferred_open)],
      [],
      header(["Rekonsiliasi", "Nilai"]),
      ["Piutang − DdM awal", rupiah(r.opening_net)],
      ["Ditambah: Pendapatan Diakui", rupiah(r.recognized)],
      ["Dikurangi: Kas Masuk", rupiah(r.cash_in)],
      ["Hasil: Piutang − DdM akhir", rupiah(r.closing_net)],
      ["Selisih (harus 0)", rupiah(r.difference)],
      ["Adjustment tanpa paket: Diakui", rupiah(r.unlinked_recognized)],
      ["Adjustment tanpa paket: Kas", rupiah(r.unlinked_cash_in)],
      [],
      header(["Absensi (sesi terverifikasi)", "Jumlah"]),
      ["Hadir", int(attendance.totals.hadir)],
      ["Ganti", int(attendance.totals.ganti)],
      ["Izin", int(attendance.totals.izin)],
      ["Hutang", int(attendance.totals.hutang)],
      ["Hangus", int(attendance.totals.hangus)],
      ["Kuota paket terapi", int(attendance.totals.quota)],
      ["Sisa kuota (kumulatif)", int(attendance.totals.remaining)],
      ["Hangus karena berhenti", int(attendance.totals.forfeited)],
    ],
  };

  const absensi: SheetData = {
    name: EXPORT_SHEET_NAMES[1],
    freezeHeader: true,
    widths: [24, 24, 28, 9, 9, 9, 9, 9, 9, 9],
    rows: [
      header(["Terapis", "Klien", "Paket", "Hadir", "Izin", "Ganti", "Hutang", "Hangus", "Kuota", "Sisa"]),
      ...attendance.rows.map((row): Cell[] => [
        row.therapist_name,
        row.client_name,
        row.package_id ? (packageService.get(row.package_id) ?? "Paket") : "Tanpa paket",
        int(row.hadir),
        int(row.izin),
        int(row.ganti),
        int(row.hutang),
        int(row.hangus),
        int(row.quota),
        int(row.remaining),
      ]),
      [
        bold("Total"),
        null,
        null,
        int(attendance.totals.hadir),
        int(attendance.totals.izin),
        int(attendance.totals.ganti),
        int(attendance.totals.hutang),
        int(attendance.totals.hangus),
        int(attendance.totals.quota),
        int(attendance.totals.remaining),
      ],
    ],
  };

  const sessions: SheetData = {
    name: EXPORT_SHEET_NAMES[2],
    freezeHeader: true,
    widths: [12, 24, 24, 28, 10, 12, 12, 12, 22, 16, 30],
    rows: [
      header([
        "Tanggal", "Klien", "Terapis", "Layanan", "Kode", "Durasi aktual (menit)",
        "Durasi jadwal (menit)", "Kelebihan (menit)", "Status", "Nilai sesi", "Catatan admin",
      ]),
      ...[...input.sessions]
        .sort((a, b) => a.service_date.localeCompare(b.service_date) || a.id.localeCompare(b.id))
        .map((row): Cell[] => [
          row.service_date,
          clientName(row.client_id),
          therapistName(row.therapist_id),
          serviceLabel(row.service_type_id),
          CODE_LABEL[row.attendance_code] ?? row.attendance_code,
          int(row.duration_minutes),
          int(row.scheduled_duration_minutes),
          int(row.overtime_minutes),
          row.status === "verified" ? "Terverifikasi" : "Menunggu verifikasi",
          rupiah(row.session_value),
          row.admin_note,
        ]),
    ],
  };

  const keuangan: SheetData = {
    name: EXPORT_SHEET_NAMES[3],
    freezeHeader: true,
    widths: [24, 28, 14, 14, 14, 16, 14, 14, 14, 11],
    rows: [
      header([
        "Klien", "Layanan", "Piutang awal", "DdM awal", "Kas Masuk", "Pendapatan Diakui",
        "Piutang akhir", "DdM akhir", "Sisa tagihan", "Sisa kuota",
      ]),
      ...finance.packages.map((p): Cell[] => [
        p.client_name,
        serviceLabel(p.service_type_id),
        rupiah(p.receivable_open),
        rupiah(p.deferred_open),
        rupiah(p.cash_in),
        rupiah(p.recognized),
        rupiah(p.receivable),
        rupiah(p.deferred),
        rupiah(p.remaining_billing),
        int(p.remaining_quota),
      ]),
      [
        bold("Total (laporan server)"),
        null,
        rupiah(s.receivable_open),
        rupiah(s.deferred_open),
        rupiah(s.cash_in),
        rupiah(s.recognized),
        rupiah(s.receivable),
        rupiah(s.deferred),
        rupiah(s.remaining_billing),
        int(s.remaining_quota),
      ],
    ],
  };

  const hoursRows = input.hours.map((row): Cell[] => [
    row.therapist_name,
    int(row.weekday_minutes),
    int(row.saturday_minutes),
    int(row.sunday_minutes),
    int(row.total_minutes),
    { v: Math.round((row.total_minutes / 60) * 100) / 100, s: undefined },
  ]);
  const selisih: SheetData = {
    name: EXPORT_SHEET_NAMES[4],
    widths: [26, 20, 20, 20, 16, 22],
    rows: [
      [bold("Jam kerja (menit), sesi terverifikasi")],
      header(["Terapis", "Senin–Jumat", "Sabtu", "Minggu", "Total (menit)", "Total (jam)"]),
      ...hoursRows,
      [],
      [bold("Selisih Terapis = catatan admin − laporan terapis (menit)")],
      header(["Terapis", "Laporan terapis", "Catatan admin", "Selisih", "Tanggal", "Klien", "Keterangan"]),
      ...input.discrepancy.flatMap((t): Cell[][] => [
        [bold(t.therapist_name), int(t.reported_minutes), int(t.admin_minutes), int(t.difference_minutes)],
        ...t.sessions.map((x): Cell[] => [
          null,
          int(x.reported_minutes),
          int(x.admin_minutes),
          int(x.admin_minutes - x.reported_minutes),
          x.service_date,
          clientName(x.client_id),
          x.label,
        ]),
      ]),
    ],
  };

  return [summary, absensi, sessions, keuangan, selisih];
}

export function buildMonthlyWorkbook(input: WorkbookInput): Uint8Array {
  return buildXlsx(buildMonthlySheets(input));
}

export function csvZipFileName(year: number, month: number): string {
  return `BCDC-laporan-${year}-${String(month).padStart(2, "0")}-csv.zip`;
}

/** The same five sheets as separate CSV files in one ZIP, ready for File > Import in Google Sheets. */
export function buildMonthlyCsvZip(input: WorkbookInput): Uint8Array {
  const encoder = new TextEncoder();
  return zipStore(
    buildMonthlySheets(input).map((sheet, i) => ({
      name: `${i + 1}-${csvFileName(sheet.name)}`,
      data: encoder.encode(sheetToCsv(sheet)),
    })),
  );
}
