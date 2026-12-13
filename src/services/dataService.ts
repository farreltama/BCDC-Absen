import { isDemoEnabled, isSupabaseConfigured, supabase } from "../lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllRows } from "./pagination";
import type {
  Client,
  CorrectSessionInput,
  Profile,
  ServiceType,
  SessionRecord,
  SessionStatus,
  SessionWithDetails,
  SubmitSessionInput,
  TherapistClient,
} from "../types/domain";
import { usernameToEmail } from "../../supabase/functions/admin-users/validation";
export { toFriendlyError } from "./errors";
import { billingMonthDate, withMonthlyReports } from "./reports";
import {
  createSupabaseBillingService,
  type BillingService,
} from "./billingService";
export * from "./billingService";
import type {
  CreateAccountInput,
  ServiceTypeInput,
  ClientSchedule,
  ClientScheduleInput,
  RecordSessionInput,
  AppNotification,
  Payment,
  RecordPaymentInput,
  SessionRevision,
  MonthlyAttendance,
  MonthlyRevenue,
  MonthlyPaymentSummary,
} from "../types/domain";

export interface SessionQueryFilter {
  startDate?: string;
  nextMonthStartDate?: string;
  status?: SessionStatus;
  therapistId?: string;
}

export interface SubmitSessionResult {
  session: SessionRecord;
  wasDuplicate: boolean;
}

export interface DataService extends BillingService {
  readonly mode: "supabase" | "demo";
  signIn(username: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;
  getCurrentProfile(): Promise<Profile | null>;

  createAccount(input: CreateAccountInput): Promise<Profile>;
  resetPassword(userId: string, password: string): Promise<void>;
  setActive(userId: string, isActive: boolean): Promise<Profile>;
  listClientSchedule(clientId?: string): Promise<ClientSchedule[]>;
  listClientSchedules(clientId?: string): Promise<ClientSchedule[]>;
  createClientSchedule(input: ClientScheduleInput): Promise<ClientSchedule>;
  updateClientSchedule(
    id: string,
    patch: Partial<ClientScheduleInput>,
  ): Promise<ClientSchedule>;
  endClientSchedule(id: string, validTo: string): Promise<ClientSchedule>;
  recordSession(input: RecordSessionInput): Promise<SessionRecord>;
  listSessionRevisions(sessionId: string): Promise<SessionRevision[]>;
  listNotifications(): Promise<AppNotification[]>;
  countUnreadNotifications(): Promise<number>;
  markNotificationsRead(ids: string[]): Promise<void>;
  listPayments(billingMonth?: string): Promise<Payment[]>;
  recordPayment(input: RecordPaymentInput): Promise<Payment>;
  voidPayment(id: string, reason: string): Promise<Payment>;
  getMonthlyAttendance(year: number, month: number): Promise<MonthlyAttendance>;
  getMonthlyRevenue(year: number, month: number): Promise<MonthlyRevenue>;
  getMonthlyPaymentSummary(
    year: number,
    month: number,
  ): Promise<MonthlyPaymentSummary>;

  // Master data
  listProfiles(): Promise<Profile[]>;
  updateProfile(
    id: string,
    patch: {
      display_name?: string;
      is_active?: boolean;
      job_title?: string | null;
      discipline?: string | null;
    },
  ): Promise<Profile>;

  listClients(): Promise<Client[]>;
  createClient(name: string): Promise<Client>;
  updateClient(
    id: string,
    patch: { name?: string; is_active?: boolean },
  ): Promise<Client>;

  listServiceTypes(): Promise<ServiceType[]>;
  createServiceType(input: ServiceTypeInput | string): Promise<ServiceType>;
  updateServiceType(
    id: string,
    patch: Partial<ServiceTypeInput> & { is_active?: boolean },
  ): Promise<ServiceType>;

  listAssignments(): Promise<TherapistClient[]>;
  assignClient(therapistId: string, clientId: string): Promise<void>;
  unassignClient(therapistId: string, clientId: string): Promise<void>;

  // Sessions
  listSessions(filter?: SessionQueryFilter): Promise<SessionWithDetails[]>;
  submitSession(input: SubmitSessionInput): Promise<SubmitSessionResult>;
  correctSession(input: CorrectSessionInput): Promise<SessionRecord>;
  verifySession(
    sessionId: string,
    expectedUpdatedAt: string,
  ): Promise<SessionRecord>;

  // Demo helper
  resetDemoData?(): void;
}

interface SupabaseSessionRow extends SessionRecord {
  therapist?: { display_name: string } | null;
  client?: { name: string } | null;
  service_type?: { name: string } | null;
  submitter?: { display_name: string } | null;
  verifier?: { display_name: string } | null;
}

export function createSupabaseDataService(
  client: SupabaseClient = supabase!,
): DataService {
  async function invokeAdmin(body: Record<string, unknown>): Promise<Profile> {
    const { data, error } = await client.functions.invoke("admin-users", {
      body,
    });
    if (error) {
      if (error.context instanceof Response) {
        const payload = await error.context.json().catch(() => null);
        if (payload?.error) throw new Error(payload.error);
      }
      throw error;
    }
    if (data?.error) throw new Error(data.error);
    return data?.profile as Profile;
  }

  async function idempotentRpc<T>(
    table: "sessions" | "payments",
    id: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<T> {
    const { data: saved, error: readError } = await client
      .from(table)
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (readError) throw readError;
    if (saved) return saved as T;
    const { data, error } = await client.rpc(name, args);
    if (!error) return data as T;
    if (error.code === "23505") {
      const { data: existing, error: retryError } = await client
        .from(table)
        .select("*")
        .eq("id", id)
        .single();
      if (!retryError && existing) return existing as T;
    }
    throw error;
  }

  return withMonthlyReports({
    ...createSupabaseBillingService(client),
    mode: "supabase",
    async createAccount(input) {
      return invokeAdmin({ action: "create_account", ...input });
    },
    async resetPassword(userId, password) {
      await invokeAdmin({
        action: "reset_password",
        user_id: userId,
        password,
      });
    },
    async setActive(userId, isActive) {
      return invokeAdmin({
        action: "set_active",
        user_id: userId,
        is_active: isActive,
      });
    },
    async listClientSchedules(clientId) {
      let query = client
        .from("client_schedules")
        .select("*")
        .order("valid_from")
        .order("id");
      if (clientId) query = query.eq("client_id", clientId);
      return readAllRows<ClientSchedule>((from, to) => query.range(from, to));
    },
    async createClientSchedule(input) {
      const { data, error } = await client
        .from("client_schedules")
        .insert(input)
        .select("*")
        .single();
      if (error) throw error;
      return data as ClientSchedule;
    },
    async updateClientSchedule(id, patch) {
      const { data, error } = await client
        .from("client_schedules")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as ClientSchedule;
    },
    async endClientSchedule(id, validTo) {
      const { data, error } = await client
        .from("client_schedules")
        .update({ valid_to: validTo })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as ClientSchedule;
    },
    async recordSession(input) {
      return idempotentRpc<SessionRecord>(
        "sessions",
        input.id,
        "admin_record_session",
        {
          p_session_id: input.id,
          p_therapist_id: input.therapist_id,
          p_client_id: input.client_id,
          p_service_type_id: input.service_type_id,
          p_service_date: input.service_date,
          p_duration_minutes: input.duration_minutes,
          p_attendance_code: input.attendance_code,
          p_admin_note: input.admin_note ?? null,
        },
      );
    },
    async listSessionRevisions(sessionId) {
      const query = client
        .from("session_revisions")
        .select("*")
        .eq("session_id", sessionId)
        .order("changed_at")
        .order("id");
      return readAllRows<SessionRevision>((from, to) => query.range(from, to));
    },
    async listNotifications() {
      const query = client
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id");
      return readAllRows<AppNotification>((from, to) => query.range(from, to));
    },
    async countUnreadNotifications() {
      const { count, error } = await client
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
    async markNotificationsRead(ids) {
      if (!ids.length) return;
      const { error } = await client.rpc("mark_notifications_read", { ids });
      if (error) throw error;
    },
    async listPayments(billingMonth) {
      let query = client
        .from("payments")
        .select("*")
        .order("received_on", { ascending: false })
        .order("id");
      if (billingMonth)
        query = query.eq("billing_month", billingMonthDate(billingMonth));
      return readAllRows<Payment>((from, to) => query.range(from, to));
    },
    async recordPayment(input) {
      return idempotentRpc<Payment>("payments", input.id, "record_payment", {
        p_payment_id: input.id,
        p_client_id: input.client_id,
        p_billing_month: billingMonthDate(input.billing_month),
        p_received_on: input.received_on,
        p_amount: input.amount,
        p_method: input.method,
        p_note: input.note ?? null,
      });
    },
    async voidPayment(id, reason) {
      const { data, error } = await client.rpc("void_payment", {
        p_payment_id: id,
        p_reason: reason,
      });
      if (error) throw error;
      return data as Payment;
    },

    async signIn(username, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: usernameToEmail(username),
        password,
      });
      if (error || !data.user) {
        throw error ?? new Error("Sesi login berakhir.");
      }

      const { data: profile, error: profileErr } = await client
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (profileErr || !profile) {
        await client.auth.signOut();
        throw new Error("Profil akun belum aktif. Hubungi admin.");
      }

      return profile as Profile;
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    },

    async getCurrentProfile() {
      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();
      if (authError && authError.name !== "AuthSessionMissingError")
        throw authError;
      if (!user) return null;

      const { data: profile, error } = await client
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (error) throw error;
      return (profile as Profile | null) ?? null;
    },

    async listProfiles() {
      const query = client
        .from("profiles")
        .select("*")
        .order("display_name", { ascending: true })
        .order("id");
      return readAllRows<Profile>((from, to) => query.range(from, to));
    },

    async updateProfile(id, patch) {
      const { is_active, ...fields } = patch;
      if (is_active !== undefined)
        await invokeAdmin({ action: "set_active", user_id: id, is_active });
      if (!Object.keys(fields).length) {
        const { data, error } = await client
          .from("profiles")
          .select("*")
          .eq("id", id)
          .single();
        if (error) throw error;
        return data as Profile;
      }
      const { data, error } = await client
        .from("profiles")
        .update(fields)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as Profile;
    },

    async listClients() {
      const query = client
        .from("clients")
        .select("*")
        .order("name", { ascending: true })
        .order("id");
      return readAllRows<Client>((from, to) => query.range(from, to));
    },

    async createClient(name) {
      const { data, error } = await client
        .from("clients")
        .insert({ name: name.trim(), is_active: true })
        .select("*")
        .single();
      if (error) throw error;
      return data as Client;
    },

    async updateClient(id, patch) {
      const { data, error } = await client
        .from("clients")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as Client;
    },

    async listServiceTypes() {
      const query = client
        .from("service_types")
        .select("*")
        .order("name", { ascending: true })
        .order("id");
      return readAllRows<ServiceType>((from, to) => query.range(from, to));
    },

    async createServiceType(input) {
      const values =
        typeof input === "string"
          ? { name: input, code: input.trim(), price_per_session: 0 }
          : input;
      const { data, error } = await client
        .from("service_types")
        .insert({
          ...values,
          name: values.name.trim(),
          code: values.code.trim(),
          is_active: true,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as ServiceType;
    },

    async updateServiceType(id, patch) {
      const { data, error } = await client
        .from("service_types")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as ServiceType;
    },

    async listAssignments() {
      const query = client
        .from("therapist_clients")
        .select("*")
        .order("therapist_id")
        .order("client_id");
      return readAllRows<TherapistClient>((from, to) => query.range(from, to));
    },

    async assignClient(therapistId, clientId) {
      const { error } = await client
        .from("therapist_clients")
        .insert({ therapist_id: therapistId, client_id: clientId });
      if (error && error.code !== "23505") throw error;
    },

    async unassignClient(therapistId, clientId) {
      const { error } = await client
        .from("therapist_clients")
        .delete()
        .eq("therapist_id", therapistId)
        .eq("client_id", clientId);
      if (error) throw error;
    },

    async listSessions(filter) {
      let query = client
        .from("sessions")
        .select(
          `
          *,
          therapist:profiles!sessions_therapist_id_fkey(display_name),
          client:clients(name),
          service_type:service_types(name),
          submitter:profiles!sessions_submitted_by_fkey(display_name),
          verifier:profiles!sessions_verified_by_fkey(display_name)
        `,
        )
        .order("service_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: true });

      if (filter?.startDate) {
        query = query.gte("service_date", filter.startDate);
      }
      if (filter?.nextMonthStartDate) {
        query = query.lt("service_date", filter.nextMonthStartDate);
      }
      if (filter?.status) {
        query = query.eq("status", filter.status);
      }
      if (filter?.therapistId) {
        query = query.eq("therapist_id", filter.therapistId);
      }

      const data = await readAllRows<SupabaseSessionRow>((from, to) =>
        query.range(from, to),
      );

      return ((data ?? []) as SupabaseSessionRow[]).map((row) => ({
        id: row.id,
        therapist_id: row.therapist_id,
        client_id: row.client_id,
        service_type_id: row.service_type_id,
        service_date: row.service_date,
        duration_minutes: row.duration_minutes,
        attendance_code: row.attendance_code ?? "hadir",
        unit_price: row.unit_price ?? 0,
        admin_note: row.admin_note ?? null,
        status: row.status,
        submitted_by: row.submitted_by,
        created_at: row.created_at,
        updated_at: row.updated_at,
        updated_by: row.updated_by,
        verified_by: row.verified_by,
        verified_at: row.verified_at,
        therapist_name: row.therapist?.display_name ?? "Terapis",
        client_name: row.client?.name ?? "Klien",
        service_type_name: row.service_type?.name ?? "Layanan",
        submitted_by_name: row.submitter?.display_name ?? "Pengirim",
        verified_by_name: row.verifier?.display_name ?? null,
      }));
    },

    async submitSession(input) {
      const {
        data: { user },
      } = await client.auth.getUser();
      if (!user) throw new Error("Anda belum masuk.");

      // Retry can occur after an admin correction or master deactivation.
      // Read under caller RLS before revalidating the original insert payload.
      const { data: saved, error: savedError } = await client
        .from("sessions")
        .select("*")
        .eq("id", input.id)
        .maybeSingle();
      if (savedError) throw savedError;
      if (saved) return { session: saved as SessionRecord, wasDuplicate: true };

      const { data, error } = await client
        .from("sessions")
        .insert({
          id: input.id,
          therapist_id: user.id,
          client_id: input.client_id,
          service_type_id: input.service_type_id,
          service_date: input.service_date,
          duration_minutes: input.duration_minutes,
          attendance_code: input.attendance_code ?? "hadir",
        })
        .select("*")
        .single();

      if (!error && data) {
        return { session: data as SessionRecord, wasDuplicate: false };
      }

      // Idempotent retry: primary key conflict (23505) -> read back existing row
      if (error && error.code === "23505") {
        const { data: existing, error: readErr } = await client
          .from("sessions")
          .select("*")
          .eq("id", input.id)
          .single();
        if (readErr || !existing) {
          throw new Error(
            "Permintaan ganda terdeteksi, namun data sesi gagal dibaca kembali.",
          );
        }
        return { session: existing as SessionRecord, wasDuplicate: true };
      }

      throw error ?? new Error("Gagal menyimpan sesi.");
    },

    async correctSession(input) {
      const { data, error } = await client.rpc("admin_correct_session", {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
        p_therapist_id: input.therapist_id,
        p_client_id: input.client_id,
        p_service_type_id: input.service_type_id,
        p_service_date: input.service_date,
        p_duration_minutes: input.duration_minutes,
        p_attendance_code: input.attendance_code ?? null,
        p_admin_note: input.admin_note ?? null,
      });

      if (error) throw error;
      return data as SessionRecord;
    },

    async verifySession(sessionId, expectedUpdatedAt) {
      const { data, error } = await client.rpc("admin_verify_session", {
        p_session_id: sessionId,
        p_expected_updated_at: expectedUpdatedAt,
      });

      if (error) throw error;
      return data as SessionRecord;
    },
  });
}

// Vite eliminates this import from production builds.
function createLazyDemoService(): DataService {
  let loaded: Promise<DataService> | undefined;
  return new Proxy({ mode: "demo" } as DataService, {
    get(target, key) {
      if (key === "mode") return target.mode;
      return async (...args: unknown[]) => {
        loaded ??= import("./demoService").then((module) =>
          module.createDemoDataService(),
        );
        const service = await loaded;
        const method = service[key as keyof DataService] as (
          ...values: unknown[]
        ) => unknown;
        return method.apply(service, args);
      };
    },
  });
}

export const dataService: DataService =
  import.meta.env.DEV && isDemoEnabled && !isSupabaseConfigured
    ? createLazyDemoService()
    : createSupabaseDataService();
