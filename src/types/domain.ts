export type UserRole = "admin" | "terapis" | "finance";

export type SessionStatus = "pending" | "verified";

export type EmploymentStatus = "aktif" | "nonaktif" | "resign";

export interface Profile {
  id: string;
  username?: string; // Optional for pre-phase-2 profile fixtures. New accounts always have a username.
  job_title?: string | null;
  discipline?: string | null;
  employment_status?: EmploymentStatus; // Phase 3
  resigned_on?: string | null;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  name: string;
  parent_phone?: string | null; // Phase 3: distinguishes clients with the same name.
  registered_on?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceType {
  code?: string;
  price_per_session?: number;
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TherapistClient {
  therapist_id: string;
  client_id: string;
  created_at: string;
}

export interface SessionRecord {
  // Legacy records default to hadir; absent historical prices contribute zero.
  attendance_code?: AttendanceCode;
  unit_price?: number;
  admin_note?: string | null;
  id: string;
  therapist_id: string;
  client_id: string;
  service_type_id: string;
  service_date: string; // YYYY-MM-DD
  duration_minutes: number;
  status: SessionStatus;
  submitted_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
  verified_by: string | null;
  verified_at: string | null;
}

export interface SessionWithDetails extends SessionRecord {
  therapist_name: string;
  client_name: string;
  service_type_name: string;
  submitted_by_name: string;
  verified_by_name: string | null;
}

export interface SubmitSessionInput {
  attendance_code?: "hadir" | "ganti";
  id: string; // Client-generated UUID for idempotency
  client_id: string;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
}

export interface CorrectSessionInput {
  attendance_code?: AttendanceCode;
  admin_note?: string | null;
  session_id: string;
  expected_updated_at: string;
  therapist_id: string;
  client_id: string;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
}

export interface TherapistRecapRow {
  therapist_id: string;
  therapist_name: string;
  session_count: number;
  total_minutes: number;
  unique_client_count: number;
}

export interface MonthlyRecapSummary {
  year: number;
  month: number; // 1-12
  verified_session_count: number;
  verified_total_minutes: number;
  pending_session_count: number;
  therapist_rows: TherapistRecapRow[];
}

export interface RecapDetailFilter {
  year: number;
  month: number;
  status: SessionStatus;
  therapist_id?: string;
  client_id?: string;
  group_by_client?: boolean;
  title: string;
}

export type AttendanceCode = "hadir" | "ganti" | "hutang" | "izin" | "hangus";

export function isDeliveredCode(code: AttendanceCode): boolean {
  return code === "hadir" || code === "ganti" || code === "hutang";
}

export function isBillableCode(code: AttendanceCode): boolean {
  return isDeliveredCode(code) || code === "hangus";
}

export interface CreateAccountInput {
  username: string;
  password: string;
  display_name: string;
  role: UserRole;
  job_title?: string | null;
  discipline?: string | null;
}

export interface ServiceTypeInput {
  name: string;
  code: string;
  price_per_session: number;
}

export interface ClientScheduleInput {
  client_id: string;
  weekday: number;
  service_type_id: string;
  therapist_id: string | null;
  start_time: string | null;
  valid_from: string;
  valid_to: string | null;
}

export interface ClientSchedule extends ClientScheduleInput {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
}

export interface RecordSessionInput extends Omit<
  SubmitSessionInput,
  "attendance_code"
> {
  therapist_id: string;
  attendance_code: AttendanceCode;
  admin_note?: string | null;
}

export interface VerifySessionInput {
  attendance_code?: AttendanceCode;
  admin_note?: string | null;
}

export interface SessionRevision {
  id: string;
  session_id: string;
  kind:
    | "correct"
    | "verify"
    | "record"
    | "therapist_edit"
    | "therapist_delete"
    | "link";
  changed_by: string;
  changed_at: string;
  before: SessionRecord | null;
  after: SessionRecord;
}

export interface AppNotification {
  id: string;
  recipient_id: string;
  session_id: string;
  kind: "session_corrected" | "session_verified";
  payload: {
    before?: SessionRecord | null;
    after?: SessionRecord;
    [key: string]: unknown;
  };
  created_at: string;
  read_at: string | null;
}

export type PaymentMethod = "tunai" | "transfer" | "lainnya";

export interface RecordPaymentInput {
  id: string;
  client_id: string;
  billing_month: string; // YYYY-MM or YYYY-MM-01
  received_on: string;
  amount: number;
  method: PaymentMethod;
  note?: string | null;
}

export interface Payment extends RecordPaymentInput {
  recorded_by: string;
  created_at: string;
  updated_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
}

export interface RevenueRow {
  id: string;
  name: string;
  service_value: number;
  delivered_count: number;
  billable_count: number;
  sessions: SessionWithDetails[];
}

export interface MonthlyRevenue {
  month: string;
  service_value: number;
  by_service: RevenueRow[];
  by_client: RevenueRow[];
  by_therapist: RevenueRow[];
  sessions: SessionWithDetails[];
}

export interface PaymentSummaryRow {
  client_id: string;
  client_name: string;
  service_value: number;
  money_received: number;
  difference: number; // service_value - money_received
  sessions: SessionWithDetails[];
  payments: Payment[];
}

export interface MonthlyPaymentSummary {
  month: string;
  service_value: number;
  money_received: number;
  difference: number;
  clients: PaymentSummaryRow[];
}

export interface MonthlyAttendance {
  month: string;
  clients: Client[];
  schedules: ClientSchedule[];
  sessions: SessionWithDetails[]; // All sessions, including more than two per day.
}

export * from "./phase3";
