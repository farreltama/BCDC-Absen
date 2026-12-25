// Phase 3 data layer (packages, billing, payments, closing, reports).
// No money is ever computed here: stored amounts and reports come from SQL.
// Names below follow the phase 3 contract and are centralised so they can be reconciled with the
// final schema from fase3/database in one place.
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripMoney } from "../domain/privacy";
import { readAllRows } from "./pagination";
import type { Database } from "../types/database";
import type {
  Adjustment,
  AdminCorrectSessionV3Input,
  AdminRecordSessionV3Input,
  AdminSession,
  AttendanceSummary,
  AttendanceTrendPoint,
  BulkScheduleInput,
  Client,
  ClientInput,
  ClientLedger,
  ClientPackage,
  ClinicSettings,
  CreateAdjustmentInput,
  CreatePackageInput,
  DeleteKind,
  DeletePendingSessionInput,
  DeletePreview,
  EvaluationDue,
  LinkSessionToPackageInput,
  MonthClosing,
  MonthlyAttendanceV3,
  MonthlyFinanceReport,
  MoveScheduleInput,
  PackagePayment,
  PackageScheduleEntry,
  PackageScheduleInput,
  PackageStatus,
  RecordPackagePaymentInput,
  ServiceCatalogInput,
  ServiceCatalogItem,
  StopPackageInput,
  SubmitSessionV3Input,
  ServiceHoursRow,
  TherapistDiscrepancy,
  TherapistHoursRow,
  TherapistNotification,
  TherapistPackage,
  TherapistServiceInfo,
  TherapistSession,
  UpdatePendingSessionInput,
  VerifySessionV3Input,
} from "../types/domain";

type Schema = Database["public"];
export type DbRelation = keyof Schema["Tables"] | keyof Schema["Views"];
export type DbFunction = keyof Schema["Functions"];

export const DB = {
  // Names are checked against src/types/database.ts (npm run gen:types).
  tables: {
    serviceCatalog: "service_catalog",
    therapistServices: "therapist_service_types",
    clinicSettings: "clinic_settings",
    clients: "clients",
    packages: "client_packages",
    therapistPackages: "therapist_packages",
    schedules: "package_schedules",
    sessions: "admin_sessions",
    therapistSessions: "therapist_sessions",
    payments: "package_payments",
    closings: "month_closings",
    adjustments: "adjustments",
    notifications: "notifications",
  },
  rpc: {
    submitSession: "submit_session",
    updatePendingSession: "update_pending_session",
    deletePendingSession: "delete_pending_session",
    recordSession: "admin_record_session",
    correctSession: "admin_correct_session",
    verifySession: "admin_verify_session",
    linkSession: "admin_link_session_to_package",
    assertActiveAccount: "assert_active_account",
    saveService: "admin_save_service_type",
    createPackage: "admin_create_package",
    stopPackage: "admin_stop_package",
    bulkSchedule: "admin_bulk_schedule",
    moveSchedule: "admin_move_schedule",
    recordPayment: "record_package_payment",
    voidPayment: "void_payment",
    closeMonth: "admin_close_month",
    createAdjustment: "admin_create_adjustment",
    financeReport: "report_finance_month",
    clientLedger: "report_client_ledger",
    attendanceSummary: "report_attendance_summary",
    therapistHours: "report_therapist_hours",
    therapistDiscrepancy: "report_therapist_discrepancy",
    serviceHours: "report_service_hours",
    attendanceTrend: "report_attendance_trend",
    evaluationDue: "report_evaluation_due",
    markNotificationsRead: "mark_notifications_read",
    deleteClient: "admin_delete_client",
    deleteService: "admin_delete_service_type",
    deleteAccount: "admin_delete_account",
    deletePreview: "admin_delete_preview",
    deleteWithHistory: "admin_delete_with_history",
  },
} as const satisfies {
  tables: Record<string, DbRelation>;
  rpc: Record<string, DbFunction>;
};

// Explicit column lists: therapists never select with "*" so a future money column cannot leak.
export const THERAPIST_SESSION_COLUMNS = [
  "id",
  "therapist_id",
  "client_id",
  "package_id",
  "service_type_id",
  "service_date",
  "attendance_code",
  "duration_minutes",
  "scheduled_duration_minutes",
  "overtime_minutes",
  "replaces_session_id",
  "admin_note",
  "status",
  "deleted_at",
  "reported_attendance_code",
  "reported_duration_minutes",
  "submitted_by",
  "created_at",
  "updated_at",
  "updated_by",
  "verified_by",
  "verified_at",
] as const satisfies readonly (keyof TherapistSession)[];

export const THERAPIST_PACKAGE_COLUMNS = [
  "id",
  "client_id",
  "service_type_id",
  "quota",
  "remaining_quota",
  "duration_minutes",
  "start_month",
  "status",
  "stopped_on",
  "created_at",
  "updated_at",
] as const satisfies readonly (keyof TherapistPackage)[];

export const THERAPIST_SERVICE_COLUMNS = [
  "id",
  "code",
  "name",
  "category",
  "billing_unit",
  "standard_duration_minutes",
  "consumes_quota",
  "is_active",
] as const satisfies readonly (keyof TherapistServiceInfo)[];

export const THERAPIST_NOTIFICATION_COLUMNS = [
  "id",
  "recipient_id",
  "session_id",
  "kind",
  "payload",
  "created_at",
  "read_at",
] as const satisfies readonly (keyof TherapistNotification)[];

const sessionCols = THERAPIST_SESSION_COLUMNS.join(",");

function pick<T extends object>(row: T, columns: readonly string[]): T {
  return Object.fromEntries(
    Object.entries(row).filter(([key]) => columns.includes(key)),
  ) as T;
}

export interface SessionResult<T> {
  session: T;
  wasDuplicate: boolean;
}

export interface MonthParams {
  year: number;
  month: number;
}

export interface BillingService {
  // Services and clinic settings
  listServiceCatalog(): Promise<ServiceCatalogItem[]>;
  listTherapistServices(): Promise<TherapistServiceInfo[]>;
  createServiceCatalogItem(
    input: ServiceCatalogInput,
  ): Promise<ServiceCatalogItem>;
  updateServiceCatalogItem(
    id: string,
    patch: Partial<ServiceCatalogInput> & { is_active?: boolean },
  ): Promise<ServiceCatalogItem>;
  getClinicSettings(): Promise<ClinicSettings>;
  updateClinicSettings(patch: Partial<ClinicSettings>): Promise<ClinicSettings>;

  // Clients
  createClientRecord(input: ClientInput): Promise<Client>;
  updateClientRecord(
    id: string,
    patch: Partial<ClientInput> & { is_active?: boolean },
  ): Promise<Client>;

  // Permanent delete (0014): only for data without history, otherwise HAS_HISTORY.
  deleteClientRecord(id: string): Promise<void>;
  deleteServiceCatalogItem(id: string): Promise<void>;
  /** Removes the profile and its login. */
  deleteAccount(id: string): Promise<void>;
  /** What deleteWithHistory would remove (0015). */
  getDeletePreview(kind: DeleteKind, id: string): Promise<DeletePreview>;
  /** Removes the data and its whole history. Only after a second confirmation. */
  deleteWithHistory(kind: DeleteKind, id: string): Promise<void>;

  // Packages and initial schedule
  listPackages(filter?: {
    clientId?: string;
    status?: PackageStatus;
  }): Promise<ClientPackage[]>;
  listTherapistPackages(): Promise<TherapistPackage[]>;
  createPackage(input: CreatePackageInput): Promise<ClientPackage>;
  stopPackage(input: StopPackageInput): Promise<ClientPackage>;
  listPackageSchedules(filter?: {
    packageId?: string;
    year?: number;
    month?: number;
  }): Promise<PackageScheduleEntry[]>;
  createPackageSchedule(
    input: PackageScheduleInput,
  ): Promise<PackageScheduleEntry>;
  bulkCreatePackageSchedules(
    input: BulkScheduleInput,
  ): Promise<PackageScheduleEntry[]>;
  movePackageSchedule(input: MoveScheduleInput): Promise<PackageScheduleEntry>;
  removePackageSchedule(id: string): Promise<void>;

  // Sessions
  listTherapistSessions(filter?: {
    year?: number;
    month?: number;
    packageId?: string;
  }): Promise<TherapistSession[]>;
  listAdminSessions(filter?: {
    year?: number;
    month?: number;
    packageId?: string;
  }): Promise<AdminSession[]>;
  submitSessionV3(
    input: SubmitSessionV3Input,
  ): Promise<SessionResult<TherapistSession>>;
  updatePendingSession(
    input: UpdatePendingSessionInput,
  ): Promise<TherapistSession>;
  deletePendingSession(input: DeletePendingSessionInput): Promise<void>;
  recordSessionV3(
    input: AdminRecordSessionV3Input,
  ): Promise<SessionResult<AdminSession>>;
  correctSessionV3(input: AdminCorrectSessionV3Input): Promise<AdminSession>;
  verifySessionV3(input: VerifySessionV3Input): Promise<AdminSession>;
  linkSessionToPackage(input: LinkSessionToPackageInput): Promise<AdminSession>;

  // Payments
  listPackagePayments(filter?: {
    clientId?: string;
    year?: number;
    month?: number;
  }): Promise<PackagePayment[]>;
  recordPackagePayment(
    input: RecordPackagePaymentInput,
  ): Promise<PackagePayment>;
  voidPackagePayment(id: string, reason: string): Promise<PackagePayment>;

  // Closing and adjustment
  listMonthClosings(): Promise<MonthClosing[]>;
  closeMonth(year: number, month: number, note?: string): Promise<MonthClosing>;
  listAdjustments(filter?: {
    year?: number;
    month?: number;
  }): Promise<Adjustment[]>;
  createAdjustment(input: CreateAdjustmentInput): Promise<Adjustment>;

  // Reports (admin and finance, except attendance which has no money)
  getMonthlyAttendanceV3(
    year: number,
    month: number,
  ): Promise<MonthlyAttendanceV3>;
  getAttendanceSummary(year: number, month: number): Promise<AttendanceSummary>;
  getFinanceReport(year: number, month: number): Promise<MonthlyFinanceReport>;
  /** Working minutes per therapist, Monday-Friday vs Saturday (no money). */
  getMonthlyTherapistHours(year: number, month: number): Promise<TherapistHoursRow[]>;
  /** Working minutes per service (donut). No money. */
  getMonthlyServiceHours(year: number, month: number): Promise<ServiceHoursRow[]>;
  /** Verified session counts per code for the `months` months ending at year/month, oldest first. */
  getAttendanceTrend(year: number, month: number, months?: number): Promise<AttendanceTrendPoint[]>;
  /** Clients that should get an Evaluasi now (R14, Q2 assumptions). No money. */
  getEvaluationDue(): Promise<EvaluationDue[]>;
  /** Therapist report vs admin record per therapist, traceable to sessions (no money). */
  getMonthlyTherapistDiscrepancy(year: number, month: number): Promise<TherapistDiscrepancy[]>;
  /** Without year/month: whole history. */
  getClientLedger(clientId: string, year?: number, month?: number): Promise<ClientLedger>;

  // Therapist notifications (money-free)
  listTherapistNotifications(): Promise<TherapistNotification[]>;
  /** Admin only (0011): read-only portal simulation of one therapist's notifications. */
  listNotificationsOfTherapist(therapistId: string): Promise<TherapistNotification[]>;
}

export const BILLING_METHOD_NAMES = [
  "listServiceCatalog",
  "listTherapistServices",
  "createServiceCatalogItem",
  "updateServiceCatalogItem",
  "getClinicSettings",
  "updateClinicSettings",
  "createClientRecord",
  "updateClientRecord",
  "deleteClientRecord",
  "deleteServiceCatalogItem",
  "deleteAccount",
  "getDeletePreview",
  "deleteWithHistory",
  "listPackages",
  "listTherapistPackages",
  "createPackage",
  "stopPackage",
  "listPackageSchedules",
  "createPackageSchedule",
  "bulkCreatePackageSchedules",
  "movePackageSchedule",
  "removePackageSchedule",
  "listTherapistSessions",
  "listAdminSessions",
  "submitSessionV3",
  "updatePendingSession",
  "deletePendingSession",
  "recordSessionV3",
  "correctSessionV3",
  "verifySessionV3",
  "linkSessionToPackage",
  "listPackagePayments",
  "recordPackagePayment",
  "voidPackagePayment",
  "listMonthClosings",
  "closeMonth",
  "listAdjustments",
  "createAdjustment",
  "getMonthlyAttendanceV3",
  "getAttendanceSummary",
  "getFinanceReport",
  "getMonthlyTherapistHours",
  "getMonthlyTherapistDiscrepancy",
  "getMonthlyServiceHours",
  "getAttendanceTrend",
  "getEvaluationDue",
  "getClientLedger",
  "listTherapistNotifications",
  "listNotificationsOfTherapist",
] as const satisfies readonly (keyof BillingService)[];

/** Demo mode is frozen for phase 3 (A1): every phase 3 method fails with a clear message. */
export function createUnsupportedBillingService(): BillingService {
  return Object.fromEntries(
    BILLING_METHOD_NAMES.map((name) => [
      name,
      async () => {
        throw new Error(
          "DEMO_UNSUPPORTED: Fitur ini tidak tersedia di mode demo.",
        );
      },
    ]),
  ) as unknown as BillingService;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** [start, nextStart) as YYYY-MM-DD, without timezone math. */
export function monthBounds(year: number, month: number): [string, string] {
  const next = month === 12 ? [year + 1, 1] : [year, month + 1];
  return [`${year}-${pad(month)}-01`, `${next[0]}-${pad(next[1])}-01`];
}

export function monthStart(year: number, month: number): string {
  return `${year}-${pad(month)}-01`;
}

export async function saveService(
  client: SupabaseClient,
  id: string,
  input: ServiceCatalogInput & { is_active?: boolean },
): Promise<ServiceCatalogItem> {
  const { data, error } = await client.rpc(DB.rpc.saveService, {
    p_id: id,
    p_code: input.code.trim(),
    p_name: input.name.trim(),
    p_category: input.category,
    p_billing_unit: input.billing_unit,
    p_rate: input.rate,
    p_overtime_rate_per_minute: input.overtime_rate_per_minute ?? null,
    p_tolerance_minutes: input.tolerance_minutes ?? 0,
    p_standard_duration_minutes: input.standard_duration_minutes ?? null,
    p_consumes_quota: input.consumes_quota ?? true,
    p_billable: input.billable ?? true,
    p_is_active: input.is_active ?? true,
  });
  if (error) throw error;
  return data as ServiceCatalogItem;
}

export function createSupabaseBillingService(
  client: SupabaseClient,
): BillingService {
  const t = DB.tables;
  const rpcName = DB.rpc;

  async function rpc<T>(name: string, args: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw error;
    return data as T;
  }

  async function single<T>(
    query: PromiseLike<{ data: unknown; error: unknown }>,
  ): Promise<T> {
    const { data, error } = await query;
    if (error) throw error;
    return data as T;
  }

  // Retry safety: a client-generated UUID is read back before and after the RPC, never overwritten.
  async function idempotentRpc<T>(
    readFrom: string,
    columns: string,
    id: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ row: T; wasDuplicate: boolean }> {
    const { data: saved, error: readError } = await client
      .from(readFrom)
      .select(columns)
      .eq("id", id)
      .maybeSingle();
    if (readError) throw readError;
    if (saved) return { row: saved as T, wasDuplicate: true };
    const { data, error } = await client.rpc(name, args);
    if (!error) return { row: data as T, wasDuplicate: false };
    if (error.code === "23505") {
      const { data: existing, error: retryError } = await client
        .from(readFrom)
        .select(columns)
        .eq("id", id)
        .single();
      if (!retryError && existing)
        return { row: existing as T, wasDuplicate: true };
    }
    throw error;
  }

  const monthFilter = <Q extends { gte: unknown; lt: unknown }>(
    query: Q,
    column: string,
    year?: number,
    month?: number,
  ): Q => {
    if (!year || !month) return query;
    const [start, next] = monthBounds(year, month);
    const q = query as unknown as {
      gte: (c: string, v: string) => { lt: (c: string, v: string) => Q };
    };
    return q.gte(column, start).lt(column, next);
  };

  const paymentSelect =
    "*, allocations:package_payment_allocations(package_id, amount)";

  const service: BillingService = {
    async listServiceCatalog() {
      return readAllRows<ServiceCatalogItem>((from, to) =>
        client.from(t.serviceCatalog).select("*").order("code").range(from, to),
      );
    },
    async listTherapistServices() {
      const rows = await readAllRows<TherapistServiceInfo>((from, to) =>
        client
          .from(t.therapistServices)
          .select(THERAPIST_SERVICE_COLUMNS.join(","))
          .order("code")
          .range(from, to),
      );
      return rows.map((row) => pick(row, THERAPIST_SERVICE_COLUMNS));
    },
    async createServiceCatalogItem(input) {
      return saveService(client, crypto.randomUUID(), {
        ...input,
        is_active: true,
      });
    },
    async updateServiceCatalogItem(id, patch) {
      // The RPC replaces the whole row, so unchanged values are read first.
      const current = await single<ServiceCatalogItem>(
        client.from(t.serviceCatalog).select("*").eq("id", id).single(),
      );
      return saveService(client, id, { ...current, ...patch });
    },
    async getClinicSettings() {
      return single(client.from(t.clinicSettings).select("*").single());
    },
    async updateClinicSettings(patch) {
      return single(
        client
          .from(t.clinicSettings)
          .update(patch)
          .eq("id", true)
          .select("*")
          .single(),
      );
    },

    async createClientRecord(input) {
      return single(client.from(t.clients).insert(input).select("*").single());
    },
    async updateClientRecord(id, patch) {
      return single(
        client.from(t.clients).update(patch).eq("id", id).select("*").single(),
      );
    },

    async deleteClientRecord(id) {
      await rpc(rpcName.deleteClient, { p_client_id: id });
    },
    async deleteServiceCatalogItem(id) {
      await rpc(rpcName.deleteService, { p_service_type_id: id });
    },
    async deleteAccount(id) {
      await rpc(rpcName.deleteAccount, { p_user_id: id });
    },
    async getDeletePreview(kind, id) {
      return rpc(rpcName.deletePreview, { p_kind: kind, p_id: id });
    },
    async deleteWithHistory(kind, id) {
      await rpc(rpcName.deleteWithHistory, { p_kind: kind, p_id: id });
    },

    async listPackages(filter) {
      return readAllRows<ClientPackage>((from, to) => {
        let query = client
          .from(t.packages)
          .select("*")
          .order("start_month", { ascending: false })
          .order("id");
        if (filter?.clientId) query = query.eq("client_id", filter.clientId);
        if (filter?.status) query = query.eq("status", filter.status);
        return query.range(from, to);
      });
    },
    async listTherapistPackages() {
      const rows = await readAllRows<TherapistPackage>((from, to) =>
        client
          .from(t.therapistPackages)
          .select(THERAPIST_PACKAGE_COLUMNS.join(","))
          .order("start_month", { ascending: false })
          .order("id")
          .range(from, to),
      );
      return rows.map((row) => pick(row, THERAPIST_PACKAGE_COLUMNS));
    },
    async createPackage(input) {
      const { row } = await idempotentRpc<ClientPackage>(
        t.packages,
        "*",
        input.id,
        rpcName.createPackage,
        {
          p_package_id: input.id,
          p_client_id: input.client_id,
          p_service_type_id: input.service_type_id,
          p_quota: input.quota,
          p_duration_minutes: input.duration_minutes ?? null,
          p_start_month: input.start_month,
        },
      );
      return row;
    },
    async stopPackage(input) {
      return rpc(rpcName.stopPackage, {
        p_package_id: input.package_id,
        p_stopped_on: input.stopped_on,
        p_expected_updated_at: input.expected_updated_at,
      });
    },

    async listPackageSchedules(filter) {
      return readAllRows<PackageScheduleEntry>((from, to) => {
        let query = client
          .from(t.schedules)
          .select("*")
          .order("scheduled_date")
          .order("id");
        if (filter?.packageId) query = query.eq("package_id", filter.packageId);
        query = monthFilter(
          query,
          "scheduled_date",
          filter?.year,
          filter?.month,
        );
        return query.range(from, to);
      });
    },
    async createPackageSchedule(input) {
      const { data: saved, error: readError } = await client
        .from(t.schedules)
        .select("*")
        .eq("id", input.id)
        .maybeSingle();
      if (readError) throw readError;
      if (saved) return saved as PackageScheduleEntry;
      return single(
        client.from(t.schedules).insert(input).select("*").single(),
      );
    },
    async bulkCreatePackageSchedules(input) {
      return rpc(rpcName.bulkSchedule, {
        p_package_id: input.package_id,
        p_therapist_id: input.therapist_id,
        p_duration_minutes: input.duration_minutes,
        p_dates: input.dates,
      });
    },
    async movePackageSchedule(input) {
      return rpc(rpcName.moveSchedule, {
        p_schedule_id: input.schedule_id,
        p_new_date: input.new_date,
        p_expected_updated_at: input.expected_updated_at,
      });
    },
    async removePackageSchedule(id) {
      const { error } = await client.from(t.schedules).delete().eq("id", id);
      if (error) throw error;
    },

    async listTherapistSessions(filter) {
      const rows = await readAllRows<TherapistSession>((from, to) => {
        let query = client
          .from(t.therapistSessions)
          .select(sessionCols)
          .is("deleted_at", null)
          .order("service_date", { ascending: false })
          .order("id");
        if (filter?.packageId) query = query.eq("package_id", filter.packageId);
        query = monthFilter(query, "service_date", filter?.year, filter?.month);
        return query.range(from, to);
      });
      return rows.map((row) => pick(row, THERAPIST_SESSION_COLUMNS));
    },
    async listAdminSessions(filter) {
      return readAllRows<AdminSession>((from, to) => {
        let query = client
          .from(t.sessions)
          .select("*")
          .is("deleted_at", null)
          .order("service_date", { ascending: false })
          .order("id");
        if (filter?.packageId) query = query.eq("package_id", filter.packageId);
        query = monthFilter(query, "service_date", filter?.year, filter?.month);
        return query.range(from, to);
      });
    },
    async submitSessionV3(input) {
      const { row, wasDuplicate } = await idempotentRpc<TherapistSession>(
        t.therapistSessions,
        sessionCols,
        input.id,
        rpcName.submitSession,
        {
          p_session_id: input.id,
          p_package_id: input.package_id,
          p_client_id: input.client_id,
          p_service_type_id: input.service_type_id,
          p_service_date: input.service_date,
          p_duration_minutes: input.duration_minutes,
          p_attendance_code: input.attendance_code ?? "hadir",
          p_overtime_minutes: input.overtime_minutes ?? null,
          p_replaces_session_id: input.replaces_session_id ?? null,
        },
      );
      return { session: pick(row, THERAPIST_SESSION_COLUMNS), wasDuplicate };
    },
    async updatePendingSession(input) {
      const row = await rpc<TherapistSession>(rpcName.updatePendingSession, {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
        p_service_date: input.service_date,
        p_duration_minutes: input.duration_minutes,
        p_attendance_code: input.attendance_code ?? null,
        p_overtime_minutes: input.overtime_minutes ?? null,
        p_replaces_session_id: input.replaces_session_id ?? null,
      });
      return pick(row, THERAPIST_SESSION_COLUMNS);
    },
    async deletePendingSession(input) {
      await rpc(rpcName.deletePendingSession, {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
      });
    },
    async recordSessionV3(input) {
      const { row, wasDuplicate } = await idempotentRpc<AdminSession>(
        t.sessions,
        "*",
        input.id,
        rpcName.recordSession,
        {
          p_session_id: input.id,
          p_package_id: input.package_id,
          p_therapist_id: input.therapist_id,
          p_client_id: input.client_id,
          p_service_type_id: input.service_type_id,
          p_service_date: input.service_date,
          p_duration_minutes: input.duration_minutes,
          p_attendance_code: input.attendance_code,
          p_overtime_minutes: input.overtime_minutes ?? null,
          p_overtime_billed: input.overtime_billed ?? false,
          p_replaces_session_id: input.replaces_session_id ?? null,
          p_admin_note: input.admin_note ?? null,
        },
      );
      return { session: row, wasDuplicate };
    },
    async correctSessionV3(input) {
      return rpc(rpcName.correctSession, {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
        p_therapist_id: input.therapist_id,
        p_package_id: input.package_id,
        p_service_type_id: input.service_type_id,
        p_service_date: input.service_date,
        p_duration_minutes: input.duration_minutes,
        p_attendance_code: input.attendance_code ?? null,
        p_overtime_minutes: input.overtime_minutes ?? null,
        p_overtime_billed: input.overtime_billed ?? null,
        p_replaces_session_id: input.replaces_session_id ?? null,
        p_admin_note: input.admin_note ?? null,
      });
    },
    async verifySessionV3(input) {
      return rpc(rpcName.verifySession, {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
        p_overtime_billed: input.overtime_billed ?? null,
      });
    },
    async linkSessionToPackage(input) {
      return rpc(rpcName.linkSession, {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
        p_package_id: input.package_id,
      });
    },

    async listPackagePayments(filter) {
      return readAllRows<PackagePayment>((from, to) => {
        let query = client
          .from(t.payments)
          .select(paymentSelect)
          .order("received_on", { ascending: false })
          .order("id");
        if (filter?.clientId) query = query.eq("client_id", filter.clientId);
        query = monthFilter(query, "received_on", filter?.year, filter?.month);
        return query.range(from, to);
      });
    },
    async recordPackagePayment(input) {
      const { row } = await idempotentRpc<PackagePayment>(
        t.payments,
        paymentSelect,
        input.id,
        rpcName.recordPayment,
        {
          p_payment_id: input.id,
          p_client_id: input.client_id,
          p_received_on: input.received_on,
          p_amount: input.amount,
          p_method: input.method,
          p_note: input.note ?? null,
          p_allocations: input.allocations,
        },
      );
      return row;
    },
    async voidPackagePayment(id, reason) {
      return rpc(rpcName.voidPayment, { p_payment_id: id, p_reason: reason });
    },

    async listMonthClosings() {
      return readAllRows<MonthClosing>((from, to) =>
        client
          .from(t.closings)
          .select("*")
          .order("month", { ascending: false })
          .range(from, to),
      );
    },
    async closeMonth(year, month, note) {
      return rpc(rpcName.closeMonth, {
        p_month: monthStart(year, month),
        p_note: note ?? null,
      });
    },
    async listAdjustments(filter) {
      return readAllRows<Adjustment>((from, to) => {
        let query = client
          .from(t.adjustments)
          .select("*")
          .order("created_at", { ascending: false })
          .order("id");
        query = monthFilter(
          query,
          "effective_month",
          filter?.year,
          filter?.month,
        );
        return query.range(from, to);
      });
    },
    async createAdjustment(input) {
      const { row } = await idempotentRpc<Adjustment>(
        t.adjustments,
        "*",
        input.id,
        rpcName.createAdjustment,
        {
          p_adjustment_id: input.id,
          p_referenced_month: input.referenced_month,
          p_target_type: input.target_type,
          p_target_id: input.target_id,
          p_amount_delta: input.amount_delta,
          p_reason: input.reason,
          p_effective_month: input.effective_month ?? null,
        },
      );
      return row;
    },

    async getMonthlyAttendanceV3(year, month) {
      const [packages, schedules, sessions, summary] = await Promise.all([
        service.listTherapistPackages(),
        service.listPackageSchedules({ year, month }),
        service.listTherapistSessions({ year, month }),
        service.getAttendanceSummary(year, month),
      ]);
      return {
        month: monthStart(year, month),
        packages,
        schedules,
        sessions,
        pending_verification: sessions.filter((s) => s.status === "pending"),
        unlinked_sessions: sessions.filter((s) => s.package_id === null),
        summary,
      };
    },
    async getAttendanceSummary(year, month) {
      return rpc(rpcName.attendanceSummary, {
        p_month: monthStart(year, month),
      });
    },
    async getFinanceReport(year, month) {
      return rpc(rpcName.financeReport, { p_month: monthStart(year, month) });
    },
    async getMonthlyTherapistHours(year, month) {
      return rpc(rpcName.therapistHours, { p_month: monthStart(year, month) });
    },
    async getMonthlyTherapistDiscrepancy(year, month) {
      return rpc(rpcName.therapistDiscrepancy, {
        p_month: monthStart(year, month),
      });
    },
    async getMonthlyServiceHours(year, month) {
      return rpc(rpcName.serviceHours, { p_month: monthStart(year, month) });
    },
    async getAttendanceTrend(year, month, months = 6) {
      return rpc(rpcName.attendanceTrend, {
        p_month: monthStart(year, month),
        p_months: months,
      });
    },
    async getEvaluationDue() {
      return rpc(rpcName.evaluationDue, {});
    },
    async getClientLedger(clientId, year, month) {
      return rpc(rpcName.clientLedger, {
        p_client_id: clientId,
        p_month: year && month ? monthStart(year, month) : null,
      });
    },

    async listNotificationsOfTherapist(therapistId) {
      const rows = await readAllRows<TherapistNotification>((from, to) =>
        client
          .from(t.notifications)
          .select(THERAPIST_NOTIFICATION_COLUMNS.join(","))
          .eq("recipient_id", therapistId)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      );
      return rows.map(
        (row) =>
          stripMoney(
            pick(row, THERAPIST_NOTIFICATION_COLUMNS),
          ) as unknown as TherapistNotification,
      );
    },

    async listTherapistNotifications() {
      const rows = await readAllRows<TherapistNotification>((from, to) =>
        client
          .from(t.notifications)
          .select(THERAPIST_NOTIFICATION_COLUMNS.join(","))
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      );
      return rows.map(
        (row) =>
          stripMoney(
            pick(row, THERAPIST_NOTIFICATION_COLUMNS),
          ) as unknown as TherapistNotification,
      );
    },
  };
  return service;
}
