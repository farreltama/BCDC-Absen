// Phase 3 domain types (docs/PHASE3_SPEC.md). Re-exported from ./domain.
// Types prefixed "Therapist" are what the therapist role may receive: they must never carry money.
import type { AttendanceCode, PaymentMethod, SessionStatus } from "./domain";

// ---------------------------------------------------------------- money guard

/** Every field name that carries a Rupiah amount. Therapist-facing payloads must contain none of them. */
export const MONEY_FIELD_NAMES = [
  "unit_price",
  "price_per_session",
  "rate",
  "overtime_rate_per_minute",
  "registration_fee",
  "base_total",
  "overtime_total",
  "evaluation_total",
  "overtime_charge",
  "effective_total",
  "paid_total",
  "remaining_billing",
  "session_value",
  "billed_duration_minutes",
  "overtime_billed",
  "amount",
  "amount_delta",
  "cash_in",
  "recognized",
  "receivable",
  "deferred",
  "receivable_open",
  "deferred_open",
  "opening_net",
  "closing_net",
  "unlinked_recognized",
  "unlinked_cash_in",
  "debit",
  "credit",
  "balance",
  "opening_balance",
  "closing_balance",
  "payment_status",
] as const;

export type MoneyFieldName = (typeof MONEY_FIELD_NAMES)[number];

/** Compile-time guard: fails the build if T has any money field. */
export type NoMoney<T> =
  Extract<keyof T, MoneyFieldName> extends never ? T : never;

// ------------------------------------------------------------------- services

export type ServiceCategory = "terapi" | "konseling" | "evaluasi";
export type BillingUnit = "per_sesi" | "per_jam" | "per_menit";

/** Money-free service data. Safe for therapists. */
export interface TherapistServiceInfo {
  id: string;
  code: string;
  name: string;
  category: ServiceCategory;
  billing_unit: BillingUnit;
  standard_duration_minutes: number | null;
  /** A7: Evaluasi does not consume package quota by default. */
  consumes_quota: boolean;
  is_active: boolean;
}

/** Admin and finance only. */
export interface ServiceCatalogItem extends TherapistServiceInfo {
  rate: number;
  overtime_rate_per_minute: number | null;
  tolerance_minutes: number;
  /** A7: whether the service is billed separately. */
  billable: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceCatalogInput {
  code: string;
  name: string;
  category: ServiceCategory;
  billing_unit: BillingUnit;
  rate: number;
  overtime_rate_per_minute?: number | null;
  tolerance_minutes?: number;
  standard_duration_minutes?: number | null;
  consumes_quota?: boolean;
  billable?: boolean;
}

/** Clinic settings (admin, finance). Values are editable, never hard-coded. */
export type DeleteKind = 'client' | 'service' | 'account';

/** What a delete with history would remove (admin_delete_preview). Counts only. */
export interface DeletePreview {
  packages: number;
  sessions: number;
  schedules: number;
  payments: number;
  /** YYYY-MM-01 of closed months whose reports would change. */
  closed_months: string[];
}

export interface ClinicSettings {
  registration_fee: number;
  /** Evaluation every N sessions; null disables the reminder. */
  evaluation_interval_sessions: number | null;
}

// -------------------------------------------------------------------- clients

export interface ClientInput {
  name: string;
  parent_phone: string;
  registered_on?: string;
}

// ------------------------------------------------------------------- packages

export type PackageStatus = "aktif" | "selesai" | "dihentikan";
export type PackagePaymentStatus = "belum_bayar" | "cicilan" | "lunas";

/** Money-free package data. Safe for therapists (quota and remaining are allowed). */
export interface TherapistPackage {
  id: string;
  client_id: string;
  service_type_id: string;
  quota: number;
  remaining_quota: number;
  duration_minutes: number | null;
  start_month: string; // YYYY-MM-01
  status: PackageStatus;
  stopped_on: string | null;
  created_at: string;
  updated_at: string;
}

export interface PackageBilling {
  unit_rate: number;
  overtime_rate_per_minute: number | null;
  tolerance_minutes: number;
  registration_fee: number;
  base_total: number;
  overtime_total: number;
  /** Only non-zero for data recorded before Evaluasi required its own package. */
  evaluation_total: number;
  effective_total: number;
  paid_total: number;
  remaining_billing: number;
  payment_status: PackagePaymentStatus;
}

/** Admin and finance. */
export interface ClientPackage extends TherapistPackage, PackageBilling {}

export interface CreatePackageInput {
  id: string; // client-generated UUID
  client_id: string;
  service_type_id: string;
  quota: number;
  duration_minutes?: number | null;
  start_month: string;
}

export interface StopPackageInput {
  package_id: string;
  stopped_on: string;
  expected_updated_at: string;
}

// ------------------------------------------------------------------ schedules

export interface PackageScheduleEntry {
  id: string;
  package_id: string;
  scheduled_date: string;
  therapist_id: string;
  duration_minutes: number;
  moved_from_date: string | null;
  moved_by: string | null;
  moved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PackageScheduleInput {
  id: string;
  package_id: string;
  scheduled_date: string;
  therapist_id: string;
  duration_minutes: number;
}

export interface BulkScheduleInput {
  package_id: string;
  therapist_id: string;
  duration_minutes: number;
  dates: string[];
}

export interface MoveScheduleInput {
  schedule_id: string;
  new_date: string;
  expected_updated_at: string;
}

// ------------------------------------------------------------------- sessions

/** Therapist-safe session. */
export interface TherapistSession {
  id: string;
  therapist_id: string;
  client_id: string;
  package_id: string | null;
  service_type_id: string;
  service_date: string;
  attendance_code: AttendanceCode;
  /** Actual duration, basis of therapist working hours. */
  duration_minutes: number;
  scheduled_duration_minutes: number | null;
  overtime_minutes: number | null;
  replaces_session_id: string | null;
  admin_note: string | null;
  status: SessionStatus;
  deleted_at: string | null;
  /** The therapist's first report is kept forever (used by the Selisih Terapis report). */
  reported_attendance_code: AttendanceCode | null;
  reported_duration_minutes: number | null;
  submitted_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
  verified_by: string | null;
  verified_at: string | null;
}

/** Admin and finance session, with money. */
export interface AdminSession extends TherapistSession {
  unit_price: number;
  billed_duration_minutes: number;
  overtime_billed: boolean;
  session_value: number;
}

/** Evaluasi sessions must use the client's own Evaluasi package as package_id. */
export interface SubmitSessionV3Input {
  id: string; // client-generated UUID for idempotency
  package_id: string;
  client_id: string;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
  attendance_code?: "hadir" | "ganti";
  /** Counselling only: extra minutes, without any amount. */
  overtime_minutes?: number | null;
  /** Required for Ganti. */
  replaces_session_id?: string | null;
}

export interface UpdatePendingSessionInput {
  session_id: string;
  expected_updated_at: string;
  service_date: string;
  duration_minutes: number;
  attendance_code?: "hadir" | "ganti";
  overtime_minutes?: number | null;
  replaces_session_id?: string | null;
}

export interface DeletePendingSessionInput {
  session_id: string;
  expected_updated_at: string;
}

export interface AdminRecordSessionV3Input {
  id: string;
  package_id: string;
  therapist_id: string;
  client_id: string;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
  attendance_code: AttendanceCode;
  overtime_minutes?: number | null;
  overtime_billed?: boolean;
  replaces_session_id?: string | null;
  admin_note?: string | null;
}

export interface AdminCorrectSessionV3Input {
  session_id: string;
  expected_updated_at: string;
  therapist_id: string;
  package_id: string | null;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
  attendance_code?: AttendanceCode;
  overtime_minutes?: number | null;
  overtime_billed?: boolean;
  replaces_session_id?: string | null;
  admin_note?: string | null;
}

export interface VerifySessionV3Input {
  session_id: string;
  expected_updated_at: string;
  overtime_billed?: boolean;
}

export interface LinkSessionToPackageInput {
  session_id: string;
  expected_updated_at: string;
  package_id: string;
}

// ------------------------------------------------------------------- payments

export interface PaymentAllocation {
  package_id: string;
  amount: number;
}

export interface RecordPackagePaymentInput {
  id: string; // client-generated UUID for idempotency
  client_id: string;
  received_on: string;
  amount: number;
  method: PaymentMethod;
  note?: string | null;
  allocations: PaymentAllocation[];
}

export interface PackagePayment extends RecordPackagePaymentInput {
  recorded_by: string;
  created_at: string;
  updated_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
}

// ----------------------------------------------------- closing and adjustment

export interface MonthClosing {
  month: string; // YYYY-MM-01
  closed_at: string;
  closed_by: string;
  note: string | null;
}

export type AdjustmentTarget = "session" | "payment" | "package" | "other";

export interface CreateAdjustmentInput {
  id: string;
  referenced_month: string; // closed month
  target_type: AdjustmentTarget;
  target_id: string | null;
  amount_delta: number;
  reason: string;
  /** Open month that receives the correction; omitted = current month (Asia/Jakarta). */
  effective_month?: string | null;
}

export interface Adjustment extends CreateAdjustmentInput {
  effective_month: string; // current open month (A8)
  package_id: string | null;
  created_by: string;
  created_at: string;
}

// -------------------------------------------------------------------- reports

/** Four finance KPIs of R10, summed per package. */
export interface AccrualSummary {
  month: string;
  /** Mutations of the month (summary includes adjustments without a package). */
  cash_in: number;
  recognized: number;
  /** Balances at the end of the previous month (0007). */
  receivable_open: number;
  deferred_open: number;
  /** Balances at the end of the month. */
  receivable: number;
  deferred: number;
  /** Billing info (contract - cash), not an accounting receivable. */
  remaining_billing: number;
  remaining_quota: number;
}

/** opening_net + recognized - cash_in = closing_net (package mutations only, 0007). */
export interface FinanceReconciliation {
  opening_net: number;
  recognized: number;
  cash_in: number;
  closing_net: number;
  /** Adjustments without a package: in the summary KPIs, never in a package balance. */
  unlinked_recognized: number;
  unlinked_cash_in: number;
  difference: number;
}

export interface PackageLedgerRow extends AccrualSummary {
  package_id: string;
  client_id: string;
  client_name: string;
  service_type_id: string;
}

export interface MonthlyFinanceReport {
  month: string;
  closed: boolean;
  summary: AccrualSummary;
  reconciliation: FinanceReconciliation;
  /** Sessions awaiting verification with service_date in the month (0007). */
  pending_sessions: number;
  packages: PackageLedgerRow[];
}

export type LedgerEntryKind =
  "sesi" | "registrasi" | "hangus_berhenti" | "adjustment" | "pembayaran";

export interface ClientLedgerEntry {
  date: string;
  kind: LedgerEntryKind;
  package_id: string | null;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  ref_id: string;
  /** True for events inside the selected month; earlier events build the opening balance. */
  in_month: boolean;
}

/** Ledger totals: balance = recognized - cash, positive = receivable, negative = deferred. */
export interface ClientLedgerTotals {
  opening_balance: number;
  debit: number;
  credit: number;
  closing_balance: number;
  receivable: number;
  deferred: number;
}

export interface ClientLedgerPackage extends ClientLedgerTotals {
  package_id: string;
  service_name: string;
  start_month: string;
  quota: number;
  status: string;
  entries: ClientLedgerEntry[];
}

/** report_client_ledger(p_client_id, p_month) (0009): events dated before the end of the month. */
export interface ClientLedger {
  client_id: string;
  month: string | null;
  packages: ClientLedgerPackage[];
  totals: ClientLedgerTotals;
}

export interface AttendanceSummaryRow {
  therapist_id: string;
  therapist_name: string;
  client_id: string;
  client_name: string;
  /** Null for legacy sessions that are not linked to a package yet. */
  package_id: string | null;
  hadir: number;
  izin: number;
  ganti: number;
  hutang: number;
  hangus: number;
  /** 0 for standalone Evaluasi purchases; null without a package. */
  quota: number | null;
  /** Cumulative: quota minus quota-consuming sessions up to the end of the month. */
  remaining: number | null;
}

export interface AttendanceSummary {
  month: string;
  rows: AttendanceSummaryRow[];
  totals: Pick<
    AttendanceSummaryRow,
    "hadir" | "izin" | "ganti" | "hutang" | "hangus"
  > & {
    /** Therapy quota, counted once per package. */
    quota: number;
    remaining: number;
    /** Units forfeited by packages stopped in this month. */
    forfeited: number;
  };
}

/** Admin and finance attendance month (the summary report rejects therapists). No money. */
export interface MonthlyAttendanceV3 {
  month: string;
  packages: TherapistPackage[];
  schedules: PackageScheduleEntry[];
  sessions: TherapistSession[];
  pending_verification: TherapistSession[];
  unlinked_sessions: TherapistSession[];
  summary: AttendanceSummary;
}

// ------------------------------------------------- Gelombang 2 reports (no money)

/** report_therapist_hours: working minutes of verified sessions, Monday-Friday vs Saturday (R11). */
export interface TherapistHoursRow {
  therapist_id: string;
  therapist_name: string;
  weekday_minutes: number;
  saturday_minutes: number;
  /** Sessions on Sunday are kept visible instead of being dropped. */
  sunday_minutes: number;
  total_minutes: number;
}

export type DiscrepancyLabel =
  | "sesuai"
  | "dikoreksi"
  | "menunggu verifikasi"
  | "tanpa laporan terapis";

export interface DiscrepancySession {
  session_id: string;
  service_date: string;
  client_id: string;
  reported_minutes: number;
  admin_minutes: number;
  label: DiscrepancyLabel;
}

/** A11: difference = admin minutes - reported minutes. */
export interface TherapistDiscrepancy {
  therapist_id: string;
  therapist_name: string;
  reported_minutes: number;
  admin_minutes: number;
  difference_minutes: number;
  sessions: DiscrepancySession[];
}

/** report_service_hours (0010): working minutes per service for the donut chart. */
export interface ServiceHoursRow {
  service_type_id: string;
  code: string;
  name: string;
  minutes: number;
  sessions: number;
}

/** report_attendance_trend (0010): verified session counts per month, oldest first. */
export interface AttendanceTrendPoint {
  month: string; // YYYY-MM-01
  hadir: number;
  ganti: number;
  izin: number;
  hutang: number;
  hangus: number;
}

/** report_evaluation_due (0012): clients that should get an Evaluasi now. No money. */
export interface EvaluationDue {
  client_id: string;
  client_name: string;
  /** akhir_paket: quota used up without a later Evaluasi. berkala: the clinic interval was reached. */
  reason: "akhir_paket" | "berkala";
  package_id: string | null;
  service_code: string | null;
  service_name: string | null;
  sessions_since_evaluation: number | null;
  interval_sessions: number | null;
  last_session_date: string | null;
  last_evaluation_date: string | null;
  /** Unused units in the client's active Evaluasi packages (D1). 0 means a package must be created first. */
  evaluation_units_left: number;
}

// -------------------------------------------------------------- notifications

export interface TherapistNotification {
  id: string;
  recipient_id: string;
  session_id: string | null;
  kind: "session_corrected" | "session_verified" | "session_deleted";
  /** Never contains money. */
  payload: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
}

// ---------------------------------------------------- compile-time money guard

type AssertNoMoney<T extends never> = T;
export type _TherapistServiceHasNoMoney = AssertNoMoney<
  Extract<keyof TherapistServiceInfo, MoneyFieldName>
>;
export type _TherapistPackageHasNoMoney = AssertNoMoney<
  Extract<keyof TherapistPackage, MoneyFieldName>
>;
export type _TherapistSessionHasNoMoney = AssertNoMoney<
  Extract<keyof TherapistSession, MoneyFieldName>
>;
export type _TherapistNotificationHasNoMoney = AssertNoMoney<
  Extract<keyof TherapistNotification, MoneyFieldName>
>;
export type _MonthlyAttendanceHasNoMoney = AssertNoMoney<
  Extract<keyof MonthlyAttendanceV3, MoneyFieldName>
>;
