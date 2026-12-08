import type { DataService } from "./dataService";
import type {
  Profile,
  SessionRecord,
  SessionRevision,
  ClientScheduleInput,
  RecordSessionInput,
  ServiceTypeInput,
} from "../types/domain";
import { isDeliveredCode } from "../types/domain";
import { createInitialDemoState, type DemoStoreState } from "./demoData";
import { billingMonthDate, withMonthlyReports } from "./reports";
import {
  normalizeUsername,
  validatePassword,
} from "../../supabase/functions/admin-users/validation";

const STORAGE_KEY = "bcdc_absensi_demo_v2";
function load(): DemoStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const state = JSON.parse(raw) as DemoStoreState;
      if (Array.isArray(state.accounts) && Array.isArray(state.sessions))
        return state;
    }
  } catch {
    /* Reset corrupt demo storage. */
  }
  const state = createInitialDemoState();
  save(state);
  return state;
}
function save(state: DemoStoreState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function timestamp(previous?: string) {
  return new Date(
    Math.max(Date.now(), Date.parse(previous ?? "") + 1 || 0),
  ).toISOString();
}
function active(state: DemoStoreState, roles?: Profile["role"][]): Profile {
  const me = state.profiles.find(
    (profile) => profile.id === state.currentUserId && profile.is_active,
  );
  if (!me) throw new Error("Sesi tidak aktif. Silakan masuk kembali.");
  if (roles && !roles.includes(me.role)) throw new Error("FORBIDDEN");
  return me;
}
function target<T extends { id: string }>(rows: T[], id: string): T {
  const row = rows.find((entry) => entry.id === id);
  if (!row) throw new Error("Data tidak ditemukan.");
  return row;
}
function validateService(
  state: DemoStoreState,
  input: ServiceTypeInput,
  id?: string,
) {
  if (!input.name.trim()) throw new Error("Nama layanan wajib diisi.");
  if (!input.code.trim() || input.code.trim().length > 40)
    throw new Error("INVALID_SERVICE_CODE");
  if (
    !Number.isInteger(input.price_per_session) ||
    input.price_per_session < 0 ||
    input.price_per_session > 2147483647
  )
    throw new Error("INVALID_PRICE");
  if (
    state.serviceTypes.some(
      (row) =>
        row.id !== id &&
        row.name.toLowerCase().trim() === input.name.toLowerCase().trim(),
    )
  )
    throw new Error("23505 service_types_normalized_name_key");
  if (
    state.serviceTypes.some(
      (row) =>
        row.id !== id &&
        row.code?.toLowerCase() === input.code.trim().toLowerCase(),
    )
  )
    throw new Error("23505 service_types_code_key");
}
function validateSession(state: DemoStoreState, input: RecordSessionInput) {
  if (
    !state.profiles.some(
      (p) => p.id === input.therapist_id && p.role === "terapis" && p.is_active,
    )
  )
    throw new Error("INVALID_THERAPIST");
  if (!state.clients.some((c) => c.id === input.client_id && c.is_active))
    throw new Error("INVALID_CLIENT");
  const service = state.serviceTypes.find(
    (s) => s.id === input.service_type_id && s.is_active,
  );
  if (!service) throw new Error("INVALID_SERVICE_TYPE");
  if (
    !state.assignments.some(
      (a) =>
        a.therapist_id === input.therapist_id &&
        a.client_id === input.client_id,
    )
  )
    throw new Error("INVALID_ASSIGNMENT");
  if (
    !["hadir", "ganti", "hutang", "izin", "hangus"].includes(
      input.attendance_code,
    )
  )
    throw new Error("INVALID_ATTENDANCE_CODE");
  if (
    !Number.isInteger(input.duration_minutes) ||
    input.duration_minutes < 0 ||
    (isDeliveredCode(input.attendance_code) && input.duration_minutes === 0)
  )
    throw new Error("INVALID_DURATION");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.service_date) ||
    !Number.isFinite(Date.parse(input.service_date))
  )
    throw new Error("INVALID_DATE");
  return service;
}
function validateSchedule(state: DemoStoreState, input: ClientScheduleInput) {
  target(state.clients, input.client_id);
  target(state.serviceTypes, input.service_type_id);
  if (
    input.therapist_id &&
    !state.profiles.some(
      (p) => p.id === input.therapist_id && p.role === "terapis" && p.is_active,
    )
  )
    throw new Error("INVALID_THERAPIST");
  if (
    !Number.isInteger(input.weekday) ||
    input.weekday < 1 ||
    input.weekday > 6 ||
    !input.valid_from ||
    (input.valid_to && input.valid_to < input.valid_from)
  )
    throw new Error("INVALID_SCHEDULE");
}
function audit(
  state: DemoStoreState,
  before: SessionRecord | null,
  after: SessionRecord,
  kind: SessionRevision["kind"],
) {
  state.revisions.push({
    id: crypto.randomUUID(),
    session_id: after.id,
    kind,
    changed_by: state.currentUserId!,
    changed_at: after.updated_at,
    before,
    after: { ...after },
  });
  const recipients = new Set([after.therapist_id]);
  if (kind === "correct" && before) recipients.add(before.therapist_id);
  for (const recipient_id of recipients)
    state.notifications.push({
      id: crypto.randomUUID(),
      recipient_id,
      session_id: after.id,
      kind: kind === "correct" ? "session_corrected" : "session_verified",
      payload: { before, after: { ...after } },
      created_at: after.updated_at,
      read_at: null,
    });
}
function pending(state: DemoStoreState, id: string, version: string) {
  active(state, ["admin"]);
  const row = target(state.sessions, id);
  if (row.status === "verified") throw new Error("SESSION_ALREADY_VERIFIED");
  if (row.updated_at !== version) throw new Error("SESSION_CONFLICT");
  return row;
}
function changeActive(state: DemoStoreState, id: string, isActive: boolean) {
  const me = active(state, ["admin"]);
  const profile = target(state.profiles, id);
  if (!isActive && me.id === id) throw new Error("ADMIN_SELF_PROTECTED");
  if (
    !isActive &&
    profile.role === "admin" &&
    !state.profiles.some(
      (p) => p.id !== id && p.role === "admin" && p.is_active,
    )
  )
    throw new Error("LAST_ADMIN");
  profile.is_active = isActive;
  profile.updated_at = timestamp(profile.updated_at);
  return profile;
}

export function createDemoDataService(): DataService {
  return withMonthlyReports({
    mode: "demo",
    async signIn(username, password) {
      const state = load();
      const account = state.accounts.find(
        (a) =>
          a.username === normalizeUsername(username) && a.password === password,
      );
      if (!account) throw new Error("invalid_credentials");
      const profile = target(state.profiles, account.id);
      if (!profile.is_active)
        throw new Error("Profil akun nonaktif. Hubungi admin.");
      state.currentUserId = profile.id;
      save(state);
      return profile;
    },
    async signOut() {
      const state = load();
      state.currentUserId = null;
      save(state);
    },
    async getCurrentProfile() {
      const state = load();
      return (
        state.profiles.find(
          (p) => p.id === state.currentUserId && p.is_active,
        ) ?? null
      );
    },
    async createAccount(input) {
      const state = load();
      active(state, ["admin"]);
      const username = normalizeUsername(input.username);
      const password = validatePassword(input.password);
      if (
        !["admin", "finance", "terapis"].includes(input.role) ||
        !input.display_name.trim()
      )
        throw new Error("INVALID_PROFILE");
      if (state.profiles.some((p) => p.username === username))
        throw new Error("23505 profiles_username_key");
      const ts = timestamp();
      const profile: Profile = {
        id: crypto.randomUUID(),
        username,
        display_name: input.display_name.trim(),
        role: input.role,
        job_title: input.job_title ?? null,
        discipline: input.discipline ?? null,
        is_active: true,
        created_at: ts,
        updated_at: ts,
      };
      state.profiles.push(profile);
      state.accounts.push({
        id: profile.id,
        username,
        email: "",
        password,
        role: input.role,
        display_name: profile.display_name,
      });
      save(state);
      return profile;
    },
    async resetPassword(id, password) {
      const state = load();
      active(state, ["admin"]);
      target(state.accounts, id).password = validatePassword(password);
      save(state);
    },
    async setActive(id, isActive) {
      const state = load();
      const profile = changeActive(state, id, isActive);
      save(state);
      return profile;
    },
    async listProfiles() {
      const state = load();
      const me = active(state);
      return me.role === "admin" ? state.profiles : [me];
    },
    async updateProfile(id, patch) {
      const state = load();
      active(state, ["admin"]);
      const profile = target(state.profiles, id);
      if (patch.is_active !== undefined)
        changeActive(state, id, patch.is_active);
      if (patch.display_name !== undefined && !patch.display_name.trim())
        throw new Error("Nama wajib diisi.");
      Object.assign(profile, patch, {
        updated_at: timestamp(profile.updated_at),
      });
      save(state);
      return profile;
    },
    async listClients() {
      const state = load();
      const me = active(state);
      if (me.role !== "terapis") return state.clients;
      const ids = new Set([
        ...state.assignments
          .filter((a) => a.therapist_id === me.id)
          .map((a) => a.client_id),
        ...state.sessions
          .filter((s) => s.therapist_id === me.id)
          .map((s) => s.client_id),
      ]);
      return state.clients.filter((c) => ids.has(c.id));
    },
    async createClient(name) {
      const state = load();
      active(state, ["admin"]);
      if (!name.trim()) throw new Error("Nama klien wajib diisi.");
      if (
        state.clients.some(
          (c) => c.name.toLowerCase() === name.trim().toLowerCase(),
        )
      )
        throw new Error("23505 clients_normalized_name_key");
      const ts = timestamp();
      const row = {
        id: crypto.randomUUID(),
        name: name.trim(),
        is_active: true,
        created_at: ts,
        updated_at: ts,
      };
      state.clients.push(row);
      save(state);
      return row;
    },
    async updateClient(id, patch) {
      const state = load();
      active(state, ["admin"]);
      const row = target(state.clients, id);
      if (patch.name !== undefined) {
        if (!patch.name.trim()) throw new Error("Nama klien wajib diisi.");
        if (
          state.clients.some(
            (c) =>
              c.id !== id &&
              c.name.toLowerCase() === patch.name!.trim().toLowerCase(),
          )
        )
          throw new Error("23505 clients_normalized_name_key");
      }
      Object.assign(row, patch, { updated_at: timestamp(row.updated_at) });
      save(state);
      return row;
    },
    async listServiceTypes() {
      const state = load();
      active(state);
      return state.serviceTypes;
    },
    async createServiceType(input) {
      const state = load();
      active(state, ["admin"]);
      const values =
        typeof input === "string"
          ? { name: input, code: input.trim(), price_per_session: 0 }
          : input;
      validateService(state, values);
      const ts = timestamp();
      const row = {
        ...values,
        name: values.name.trim(),
        code: values.code.trim(),
        id: crypto.randomUUID(),
        is_active: true,
        created_at: ts,
        updated_at: ts,
      };
      state.serviceTypes.push(row);
      save(state);
      return row;
    },
    async updateServiceType(id, patch) {
      const state = load();
      active(state, ["admin"]);
      const row = target(state.serviceTypes, id);
      const values = {
        name: row.name,
        code: row.code ?? "",
        price_per_session: row.price_per_session ?? 0,
        ...patch,
      };
      validateService(state, values, id);
      Object.assign(row, values, { updated_at: timestamp(row.updated_at) });
      save(state);
      return row;
    },
    async listAssignments() {
      const state = load();
      const me = active(state);
      return me.role === "admin"
        ? state.assignments
        : state.assignments.filter((a) => a.therapist_id === me.id);
    },
    async assignClient(therapistId, clientId) {
      const state = load();
      active(state, ["admin"]);
      target(state.clients, clientId);
      if (target(state.profiles, therapistId).role !== "terapis")
        throw new Error("INVALID_THERAPIST");
      if (
        !state.assignments.some(
          (a) => a.therapist_id === therapistId && a.client_id === clientId,
        )
      )
        state.assignments.push({
          therapist_id: therapistId,
          client_id: clientId,
          created_at: timestamp(),
        });
      save(state);
    },
    async unassignClient(therapistId, clientId) {
      const state = load();
      active(state, ["admin"]);
      state.assignments = state.assignments.filter(
        (a) => !(a.therapist_id === therapistId && a.client_id === clientId),
      );
      save(state);
    },
    async listClientSchedules(clientId) {
      const state = load();
      const me = active(state);
      return state.schedules.filter(
        (s) =>
          (!clientId || s.client_id === clientId) &&
          (me.role !== "terapis" ||
            state.assignments.some(
              (a) => a.client_id === s.client_id && a.therapist_id === me.id,
            )),
      );
    },
    async createClientSchedule(input) {
      const state = load();
      const me = active(state, ["admin"]);
      validateSchedule(state, input);
      const ts = timestamp();
      const row = {
        ...input,
        id: crypto.randomUUID(),
        created_by: me.id,
        updated_by: me.id,
        created_at: ts,
        updated_at: ts,
      };
      state.schedules.push(row);
      save(state);
      return row;
    },
    async updateClientSchedule(id, patch) {
      const state = load();
      const me = active(state, ["admin"]);
      const row = target(state.schedules, id);
      validateSchedule(state, { ...row, ...patch });
      Object.assign(row, patch, {
        updated_by: me.id,
        updated_at: timestamp(row.updated_at),
      });
      save(state);
      return row;
    },
    async endClientSchedule(id, validTo) {
      return this.updateClientSchedule(id, { valid_to: validTo });
    },
    async listSessions(filter) {
      const state = load();
      const me = active(state);
      return state.sessions
        .filter(
          (s) =>
            (me.role === "admin" ||
              (me.role === "finance"
                ? s.status === "verified"
                : s.therapist_id === me.id)) &&
            (!filter?.startDate || s.service_date >= filter.startDate) &&
            (!filter?.nextMonthStartDate ||
              s.service_date < filter.nextMonthStartDate) &&
            (!filter?.status || s.status === filter.status) &&
            (!filter?.therapistId || s.therapist_id === filter.therapistId),
        )
        .map((s) => ({
          ...s,
          therapist_name: target(state.profiles, s.therapist_id).display_name,
          client_name: target(state.clients, s.client_id).name,
          service_type_name: target(state.serviceTypes, s.service_type_id).name,
          submitted_by_name: target(state.profiles, s.submitted_by)
            .display_name,
          verified_by_name: s.verified_by
            ? target(state.profiles, s.verified_by).display_name
            : null,
        }))
        .sort(
          (a, b) =>
            b.service_date.localeCompare(a.service_date) ||
            b.created_at.localeCompare(a.created_at),
        );
    },
    async submitSession(input) {
      const state = load();
      const me = active(state, ["terapis"]);
      const existing = state.sessions.find((s) => s.id === input.id);
      if (existing) {
        if (existing.therapist_id !== me.id) throw new Error("FORBIDDEN");
        return { session: existing, wasDuplicate: true };
      }
      const code = input.attendance_code ?? "hadir";
      if (code !== "hadir" && code !== "ganti")
        throw new Error("INVALID_ATTENDANCE_CODE");
      const service = validateSession(state, {
        ...input,
        therapist_id: me.id,
        attendance_code: code,
      });
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
      }).format(new Date());
      if (input.service_date > today) throw new Error("FUTURE_SERVICE_DATE");
      const ts = timestamp();
      const row: SessionRecord = {
        ...input,
        therapist_id: me.id,
        attendance_code: code,
        unit_price: service.price_per_session ?? 0,
        admin_note: null,
        status: "pending",
        submitted_by: me.id,
        created_at: ts,
        updated_at: ts,
        updated_by: me.id,
        verified_at: null,
        verified_by: null,
      };
      state.sessions.push(row);
      save(state);
      return { session: row, wasDuplicate: false };
    },
    async recordSession(input) {
      const state = load();
      const me = active(state, ["admin"]);
      const existing = state.sessions.find((s) => s.id === input.id);
      if (existing) return existing;
      const service = validateSession(state, input);
      const ts = timestamp();
      const row: SessionRecord = {
        ...input,
        admin_note: input.admin_note ?? null,
        unit_price: service.price_per_session ?? 0,
        status: "verified",
        submitted_by: me.id,
        created_at: ts,
        updated_at: ts,
        updated_by: me.id,
        verified_at: ts,
        verified_by: me.id,
      };
      state.sessions.push(row);
      audit(state, null, row, "record");
      save(state);
      return row;
    },
    async correctSession(input) {
      const state = load();
      const row = pending(state, input.session_id, input.expected_updated_at);
      const before = { ...row };
      const code = input.attendance_code ?? row.attendance_code ?? "hadir";
      const service = validateSession(state, {
        ...input,
        id: row.id,
        attendance_code: code,
      });
      if (input.service_type_id !== row.service_type_id)
        row.unit_price = service.price_per_session ?? 0;
      Object.assign(row, {
        therapist_id: input.therapist_id,
        client_id: input.client_id,
        service_type_id: input.service_type_id,
        service_date: input.service_date,
        duration_minutes: input.duration_minutes,
        attendance_code: code,
        admin_note: input.admin_note ?? row.admin_note,
        updated_at: timestamp(row.updated_at),
        updated_by: state.currentUserId!,
      });
      audit(state, before, row, "correct");
      save(state);
      return row;
    },
    async verifySession(id, version) {
      const state = load();
      const row = pending(state, id, version);
      const before = { ...row };
      const ts = timestamp(row.updated_at);
      Object.assign(row, {
        status: "verified",
        verified_by: state.currentUserId!,
        verified_at: ts,
        updated_at: ts,
        updated_by: state.currentUserId!,
      });
      audit(state, before, row, "verify");
      save(state);
      return row;
    },
    async listSessionRevisions(id) {
      const state = load();
      active(state, ["admin"]);
      return state.revisions.filter((r) => r.session_id === id);
    },
    async listNotifications() {
      const state = load();
      const me = active(state);
      return state.notifications
        .filter((n) => n.recipient_id === me.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async countUnreadNotifications() {
      const rows = await this.listNotifications();
      return rows.filter((n) => !n.read_at).length;
    },
    async markNotificationsRead(ids) {
      const state = load();
      const me = active(state, ["terapis"]);
      for (const row of state.notifications)
        if (row.recipient_id === me.id && ids.includes(row.id) && !row.read_at)
          row.read_at = timestamp();
      save(state);
    },
    async listPayments(month) {
      const state = load();
      active(state, ["admin", "finance"]);
      return state.payments.filter(
        (p) => !month || p.billing_month === billingMonthDate(month),
      );
    },
    async recordPayment(input) {
      const state = load();
      const me = active(state, ["admin", "finance"]);
      const existing = state.payments.find((p) => p.id === input.id);
      if (existing) return existing;
      target(state.clients, input.client_id);
      if (
        !Number.isInteger(input.amount) ||
        input.amount <= 0 ||
        input.amount > 2147483647
      )
        throw new Error("INVALID_AMOUNT");
      if (!["tunai", "transfer", "lainnya"].includes(input.method))
        throw new Error("INVALID_PAYMENT_METHOD");
      const ts = timestamp();
      const row = {
        ...input,
        billing_month: billingMonthDate(input.billing_month),
        recorded_by: me.id,
        created_at: ts,
        updated_at: ts,
        voided_at: null,
        voided_by: null,
        void_reason: null,
      };
      state.payments.push(row);
      save(state);
      return row;
    },
    async voidPayment(id, reason) {
      const state = load();
      const me = active(state, ["admin", "finance"]);
      const row = target(state.payments, id);
      if (!reason.trim()) throw new Error("VOID_REASON_REQUIRED");
      if (row.voided_at) throw new Error("PAYMENT_ALREADY_VOIDED");
      Object.assign(row, {
        voided_at: timestamp(),
        voided_by: me.id,
        void_reason: reason.trim(),
        updated_at: timestamp(row.updated_at),
      });
      save(state);
      return row;
    },
    resetDemoData() {
      save(createInitialDemoState());
    },
  });
}
