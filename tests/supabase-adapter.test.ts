import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseDataService } from "../src/services/dataService";

function setup(responses: unknown[]) {
  const requests: { url: string; body: unknown; method: string }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      url: String(input),
      body: init?.body ? JSON.parse(String(init.body)) : null,
      method: init?.method ?? "GET",
    });
    const response = responses.shift();
    if (response instanceof Response) return response;
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  const client = createClient("https://test.supabase.co", "public-test-key", {
    global: { fetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  vi.spyOn(client.auth, "getUser").mockResolvedValue({
    data: { user: { id: "therapist-a" } },
    error: null,
  } as never);
  return { service: createSupabaseDataService(client), requests, client };
}
const input = {
  id: "session-1",
  client_id: "client-1",
  service_type_id: "service-1",
  service_date: "2026-11-20",
  duration_minutes: 30,
};

it("uses Auth login then loads the active profile", async () => {
  const profile = { id: "therapist-a", role: "terapis", is_active: true };
  const { service, client, requests } = setup([profile]);
  const login = vi.spyOn(client.auth, "signInWithPassword").mockResolvedValue({
    data: { user: { id: profile.id } },
    error: null,
  } as never);
  expect(await service.signIn(" Demo.Terapis ", "test-only")).toEqual(profile);
  expect(login).toHaveBeenCalledWith({
    email: usernameToEmail("demo.terapis"),
    password: "test-only",
  });
  expect(requests[0].url).toContain("is_active=eq.true");
});

it("inserts authenticated therapist and business columns only, leaving audit to DB", async () => {
  const { service, requests } = setup([null, { ...input, status: "pending" }]);
  expect((await service.submitSession(input)).wasDuplicate).toBe(false);
  expect(requests[1].body).toEqual({
    ...input,
    therapist_id: "therapist-a",
    attendance_code: "hadir",
  });
  expect(requests[1].method).toBe("POST");
});

it("retry reads corrected server result without overwriting or reinserting it", async () => {
  const saved = { ...input, duration_minutes: 25, status: "verified" };
  const { service, requests } = setup([saved]);
  expect(await service.submitSession(input)).toEqual({
    session: saved,
    wasDuplicate: true,
  });
  expect(requests).toHaveLength(1);
  expect(requests[0].method).toBe("GET");
});

it("passes the exact server version to correction and verification RPCs", async () => {
  const { service, requests } = setup([{}, {}]);
  const version = "2026-12-02T01:00:00.123456+00:00";
  await service.correctSession({
    session_id: input.id,
    expected_updated_at: version,
    therapist_id: "therapist-a",
    client_id: input.client_id,
    service_type_id: input.service_type_id,
    service_date: input.service_date,
    duration_minutes: 25,
  });
  await service.verifySession(input.id, version);
  expect(requests[0].url).toContain("/rpc/admin_correct_session");
  expect(requests[0].body).toMatchObject({
    p_expected_updated_at: version,
    p_duration_minutes: 25,
  });
  expect(requests[1].url).toContain("/rpc/admin_verify_session");
  expect(requests[1].body).toEqual({
    p_session_id: input.id,
    p_expected_updated_at: version,
  });
});

import {
  usernameToEmail,
  validateAdminUserAction,
} from "../supabase/functions/admin-users/validation";
import { createAdminUsersHandler } from "../supabase/functions/admin-users/handler";
import {
  isBillableCode,
  isDeliveredCode,
  type AttendanceCode,
} from "../src/types/domain";
import {
  isKnownError,
  knownErrorCode,
  toFriendlyError,
} from "../src/services/errors";
import { validateSupabaseConfiguration } from "../src/lib/supabaseConfig";
import { createDemoDataService } from "../src/services/demoService";

it.each([
  ["hadir", true, true],
  ["ganti", true, true],
  ["hutang", true, true],
  ["izin", false, false],
  ["hangus", false, true],
])(
  "classifies %s for delivery and billing independently",
  (code, delivered, billable) => {
    expect(isDeliveredCode(code as AttendanceCode)).toBe(delivered);
    expect(isBillableCode(code as AttendanceCode)).toBe(billable);
  },
);

it("encodes all allowed usernames into unique email-safe local parts", () => {
  expect(usernameToEmail(" A.._-- ")).toBe(
    "612e2e5f2d2d@accounts.bcdc.invalid",
  );
  expect(usernameToEmail("a".repeat(32)).split("@")[0]).toHaveLength(64);
  expect(usernameToEmail("abc")).not.toBe(usernameToEmail("a.b"));
  expect(() => usernameToEmail("user@example.com")).toThrow();
  expect(() => usernameToEmail("ab")).toThrow();
});

it("validates account actions without carrying untrusted fields", () => {
  const value = validateAdminUserAction({
    action: "create_account",
    username: " TEST.USER ",
    password: "12345678",
    display_name: " Test ",
    role: "finance",
    service_role: "untrusted",
  });
  expect(value).toEqual({
    action: "create_account",
    username: "test.user",
    password: "12345678",
    display_name: "Test",
    role: "finance",
    job_title: null,
    discipline: null,
  });
  expect(() =>
    validateAdminUserAction({ ...value, password: "short" }),
  ).toThrow();
  expect(() => validateAdminUserAction({ ...value, role: "owner" })).toThrow();
  expect(() =>
    validateAdminUserAction({
      action: "set_active",
      user_id: "bad",
      is_active: false,
    }),
  ).toThrow();
});

it("passes attendance and notes without accepting a caller price snapshot", async () => {
  const { service, requests } = setup([{}]);
  await service.correctSession({
    session_id: "s1",
    expected_updated_at: "version",
    therapist_id: "t1",
    ...input,
    attendance_code: "hangus",
    admin_note: "",
    duration_minutes: 0,
  });
  expect(requests[0].body).toMatchObject({
    p_attendance_code: "hangus",
    p_admin_note: "",
    p_duration_minutes: 0,
  });
  expect(requests[0].body).not.toHaveProperty("p_unit_price");
});

it("paginates notifications even when server pages are shorter than requested", async () => {
  const { service, requests } = setup([[{ id: "n1" }], [{ id: "n2" }], []]);
  expect(await service.listNotifications()).toEqual([
    { id: "n1" },
    { id: "n2" },
  ]);
  expect(requests).toHaveLength(3);
  expect(requests[1].url).toContain("offset=1");
});

it("marks notifications with the final database parameter name", async () => {
  const { service, requests } = setup([2]);
  await service.markNotificationsRead(["n1", "n2"]);
  expect(requests[0].body).toEqual({ ids: ["n1", "n2"] });
});

it("uses the Edge Function for account administration", async () => {
  const { service, client } = setup([]);
  const functionClient = client.functions;
  vi.spyOn(client, "functions", "get").mockReturnValue(functionClient);
  const invoke = vi
    .spyOn(functionClient, "invoke")
    .mockResolvedValue({ data: { profile: { id: "u1" } }, error: null });
  await service.createAccount({
    username: "finance",
    password: "password123",
    display_name: "Finance",
    role: "finance",
  });
  await service.resetPassword("u1", "new-password");
  await service.setActive("u1", false);
  expect(invoke.mock.calls.map((call) => call[1]?.body)).toEqual([
    {
      action: "create_account",
      username: "finance",
      password: "password123",
      display_name: "Finance",
      role: "finance",
    },
    { action: "reset_password", user_id: "u1", password: "new-password" },
    { action: "set_active", user_id: "u1", is_active: false },
  ]);
});

it("records an admin session with UUID and returns saved retry state", async () => {
  const saved = {
    ...input,
    status: "verified",
    attendance_code: "hangus",
    unit_price: 125000,
  };
  const { service, requests } = setup([null, saved, saved]);
  expect(
    await service.recordSession({
      ...input,
      therapist_id: "t1",
      attendance_code: "hangus",
      duration_minutes: 0,
    }),
  ).toEqual(saved);
  expect(requests[1].body).toMatchObject({
    p_session_id: input.id,
    p_attendance_code: "hangus",
    p_duration_minutes: 0,
  });
  expect(
    await service.recordSession({
      ...input,
      therapist_id: "t1",
      attendance_code: "hadir",
    }),
  ).toEqual(saved);
  expect(requests).toHaveLength(3);
});

it("records payments by billing month and preserves a voided payment on retry", async () => {
  const payment = {
    id: "payment-1",
    client_id: "c1",
    billing_month: "2026-12",
    received_on: "2027-01-03",
    amount: 100000,
    method: "transfer" as const,
  };
  const saved = { ...payment, billing_month: "2026-12-01" };
  const voided = { ...saved, voided_at: "2027-01-04", void_reason: "Duplikat" };
  const { service, requests } = setup([null, saved, voided, voided]);
  await service.recordPayment(payment);
  expect(requests[1].body).toMatchObject({
    p_payment_id: payment.id,
    p_billing_month: "2026-12-01",
    p_received_on: "2027-01-03",
  });
  await service.voidPayment(payment.id, "Duplikat");
  expect(requests[2].body).toEqual({
    p_payment_id: payment.id,
    p_reason: "Duplikat",
  });
  expect(await service.recordPayment(payment)).toEqual(voided);
  expect(requests).toHaveLength(4);
});

it("ends a schedule by setting valid_to and exposes the frontend alias", async () => {
  const { service, requests } = setup([{ id: "j1" }, []]);
  await service.endClientSchedule("j1", "2026-12-31");
  await service.listClientSchedule("c1");
  expect(requests[0]).toMatchObject({
    method: "PATCH",
    body: { valid_to: "2026-12-31" },
  });
  expect(requests[1].url).toContain("client_id=eq.c1");
});

it.each([
  [{ code: "23505", message: "profiles_username_key" }, "Username sudah"],
  [{ code: "23505", message: "clients_normalized_name_key" }, "Nama klien"],
  [
    { code: "23505", message: "service_types_normalized_name_key" },
    "Nama layanan",
  ],
  [{ code: "23505", message: "service_types_code_key" }, "Kode layanan"],
  [{ code: "42501", message: "raw rls" }, "Anda tidak"],
  [new Error("SESSION_CONFLICT: private detail"), "Sesi telah"],
  [new Error("SESSION_ALREADY_VERIFIED"), "Sesi sudah"],
  [new Error("Failed to fetch"), "Koneksi bermasalah"],
  [new Error("JWT expired"), "Sesi login"],
  [new Error("LAST_ADMIN"), "Minimal satu"],
  [new Error("PRIVATE_UNKNOWN_INTERNAL"), "Proses gagal"],
])("maps errors without leaking technical details", (error, text) => {
  expect(toFriendlyError(error)).toContain(text);
  expect(toFriendlyError(new Error(toFriendlyError(error)))).toBe(
    toFriendlyError(error),
  );
});

it("validates frontend configuration and rejects privileged keys", () => {
  const url = { VITE_SUPABASE_URL: "https://example.supabase.co" };
  const b64url = (value: string) =>
    btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const jwt = (role: string, alg = "HS256", signature = "a".repeat(43)) =>
    `${b64url(JSON.stringify({ alg, typ: "JWT" }))}.${b64url(JSON.stringify({ role }))}.${signature}`;
  const accepts = (env: Record<string, string>) =>
    expect(validateSupabaseConfiguration({ ...url, ...env })).toEqual([]);
  const rejects = (env: Record<string, string>) =>
    expect(validateSupabaseConfiguration({ ...url, ...env })).not.toEqual([]);

  accepts({
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abcdefghijklmnopqrstu",
  });
  accepts({ VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon") });
  rejects({ VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abcdefghijklmnopqrstu" });
  rejects({ VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_short" });
  rejects({ VITE_SUPABASE_PUBLISHABLE_KEY: jwt("service_role") });
  rejects({ VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon", "none") });
  rejects({
    VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon", "HS256", "a".repeat(42)),
  });
  rejects({ VITE_SUPABASE_PUBLISHABLE_KEY: "header.payload.signature" });
  rejects({
    VITE_SUPABASE_URL: "http://remote.example.com",
    VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
  });
  rejects({
    VITE_SUPABASE_URL: "https://example.supabase.co/rest/v1",
    VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
  });
  rejects({
    VITE_SUPABASE_URL: "https://localhost",
    VITE_SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
  });
});

it("accepts local HTTP only when the caller opts in for development", () => {
  const env = {
    VITE_SUPABASE_URL: "http://127.0.0.1:54321",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abcdefghijklmnopqrstu",
  };
  expect(validateSupabaseConfiguration(env)).not.toEqual([]);
  expect(validateSupabaseConfiguration(env, { allowLocalHttp: true })).toEqual(
    [],
  );
});

it("maps controlled business errors to stable codes for the UI", () => {
  expect(knownErrorCode(new Error("SESSION_CONFLICT: stale"))).toBe(
    "SESSION_CONFLICT",
  );
  expect(
    isKnownError(new Error("SESSION_CONFLICT: stale"), "SESSION_CONFLICT"),
  ).toBe(true);
  expect(isKnownError(new Error("FORBIDDEN"), "SESSION_CONFLICT")).toBe(false);
  expect(isKnownError(new Error("socket hang up"))).toBe(false);
  expect(knownErrorCode({ message: "relation does not exist" })).toBeNull();
});

describe("demo phase 2 flows", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("corrects, snapshots prices, notifies both therapists, verifies and rejects stale updates", async () => {
    const service = createDemoDataService();
    await service.signIn("demo.wicara", "demo12345");
    const submitted = await service.submitSession({
      ...input,
      id: "flow1",
      client_id: "client-1",
      service_type_id: "srv-1",
      service_date: "2026-12-01",
    });
    await service.signIn("demo.admin", "demo12345");
    await service.updateServiceType("srv-1", { price_per_session: 999000 });
    const corrected = await service.correctSession({
      session_id: "flow1",
      expected_updated_at: submitted.session.updated_at,
      therapist_id: "demo-terapis-b",
      client_id: "client-1",
      service_type_id: "srv-1",
      service_date: "2026-12-01",
      duration_minutes: 0,
      attendance_code: "hangus",
      admin_note: "Koreksi uji",
    });
    expect(corrected.unit_price).toBe(120000);
    await expect(
      service.verifySession("flow1", submitted.session.updated_at),
    ).rejects.toThrow("Sesi telah");
    const verified = await service.verifySession("flow1", corrected.updated_at);
    expect(verified.unit_price).toBe(120000);
    expect(
      (await service.listSessionRevisions("flow1")).map((r) => r.kind),
    ).toEqual(["correct", "verify"]);
    await service.signIn("demo.wicara", "demo12345");
    expect(await service.countUnreadNotifications()).toBe(1);
    await service.signIn("demo.okupasi", "demo12345");
    const notifications = await service.listNotifications();
    expect(notifications).toHaveLength(2);
    expect(
      notifications.find((n) => n.kind === "session_corrected")?.payload.before
        ?.duration_minutes,
    ).toBe(30);
    await service.markNotificationsRead(notifications.map((n) => n.id));
    expect(await service.countUnreadNotifications()).toBe(0);
  });

  it("keeps all daily sessions, bills hangus, excludes izin and voided money, and supports years", async () => {
    const service = createDemoDataService();
    await service.signIn("demo.admin", "demo12345");
    for (const [index, code] of [
      "hadir",
      "ganti",
      "hutang",
      "hangus",
      "izin",
    ].entries()) {
      await service.recordSession({
        id: `extra-${index}`,
        therapist_id: "demo-terapis-a",
        client_id: "client-1",
        service_type_id: "srv-1",
        service_date: "2027-01-01",
        attendance_code: code as AttendanceCode,
        duration_minutes: ["hangus", "izin"].includes(code) ? 0 : 30,
      });
    }
    expect((await service.getMonthlyAttendance(2027, 1)).sessions).toHaveLength(
      5,
    );
    const revenue = await service.getMonthlyRevenue(2027, 1);
    expect(revenue.service_value).toBe(480000);
    expect(revenue.by_client[0]).toMatchObject({
      delivered_count: 3,
      billable_count: 4,
    });
    await service.signIn("demo.finance", "demo12345");
    await expect(service.createClient("Forbidden")).rejects.toThrow(
      "Anda tidak",
    );
    const payment = {
      id: "pay-1",
      client_id: "client-1",
      billing_month: "2027-01",
      received_on: "2027-02-01",
      amount: 200000,
      method: "tunai" as const,
    };
    await service.recordPayment(payment);
    await service.recordPayment(payment);
    expect((await service.getMonthlyPaymentSummary(2027, 1)).difference).toBe(
      280000,
    );
    await service.voidPayment("pay-1", "Uji pembatalan");
    expect((await service.getMonthlyPaymentSummary(2027, 1)).difference).toBe(
      480000,
    );
    expect(
      (await service.getMonthlyPaymentSummary(2028, 1)).service_value,
    ).toBe(0);
  });

  it("creates, resets and deactivates demo accounts through the same service interface", async () => {
    const service = createDemoDataService();
    await service.signIn("demo.admin", "demo12345");
    const profile = await service.createAccount({
      username: "new.finance",
      password: "password1",
      display_name: "New Finance",
      role: "finance",
    });
    await service.resetPassword(profile.id, "password2");
    await service.signIn("new.finance", "password2");
    await service.signIn("demo.admin", "demo12345");
    await service.setActive(profile.id, false);
    await expect(service.signIn("new.finance", "password2")).rejects.toThrow(
      "Profil akun nonaktif",
    );
    await expect(service.setActive("demo-admin-1", false)).rejects.toThrow(
      "akun sendiri",
    );
  });
});

function edgeSetup(
  options: {
    role?: string;
    active?: boolean;
    insertFailure?: boolean;
    rollbackFailure?: boolean;
    invalidToken?: boolean;
  } = {},
) {
  const profile = {
    id: "admin-id",
    role: options.role ?? "admin",
    is_active: options.active ?? true,
  };
  const callerQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: profile, error: null }),
  };
  const caller = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: options.invalidToken ? null : { id: profile.id } },
        error: null,
      }),
    },
    from: vi.fn(() => callerQuery),
  };
  const adminQuery = {
    insert: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({
      data: options.insertFailure
        ? null
        : { id: "new-id", username: "new.user" },
      error: options.insertFailure ? { code: "23505" } : null,
    }),
  };
  const admin = {
    auth: {
      admin: {
        createUser: vi
          .fn()
          .mockResolvedValue({ data: { user: { id: "new-id" } }, error: null }),
        deleteUser: vi.fn().mockResolvedValue({
          error: options.rollbackFailure ? new Error("private") : null,
        }),
        updateUserById: vi.fn().mockResolvedValue({ error: null }),
      },
    },
    from: vi.fn(() => adminQuery),
  };
  const factory = vi
    .fn()
    .mockReturnValueOnce(caller)
    .mockReturnValueOnce(admin);
  const handler = createAdminUsersHandler({
    url: "https://test.supabase.co",
    anonKey: "anon",
    serviceRoleKey: "secret-runtime",
    allowedOrigins: ["https://app.example.com"],
    createClient: factory as never,
  });
  const request = (body: unknown, origin = "https://app.example.com") =>
    new Request("https://functions.example.com/admin-users", {
      method: "POST",
      headers: {
        origin,
        authorization: "Bearer test-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  return { handler, request, admin, caller, callerQuery, factory };
}
const accountAction = {
  action: "create_account",
  username: "new.user",
  password: "password123",
  display_name: "New User",
  role: "terapis",
};

it.each([
  { role: "finance" },
  { role: "terapis" },
  { active: false },
  { invalidToken: true },
])(
  "rejects unauthorized Edge callers before privileged operations",
  async (options) => {
    const { handler, request, admin } = edgeSetup(options);
    expect((await handler(request(accountAction))).status).toBe(
      options.invalidToken ? 401 : 403,
    );
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  },
);

it("confirms synthetic Auth emails and returns only the profile", async () => {
  const { handler, request, admin } = edgeSetup();
  const response = await handler(request(accountAction));
  expect(response.status).toBe(200);
  expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
    email: usernameToEmail("new.user"),
    password: "password123",
    email_confirm: true,
  });
  expect(await response.json()).toEqual({
    profile: { id: "new-id", username: "new.user" },
  });
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
    "https://app.example.com",
  );
});

it("rolls back Auth creation when profile insert fails", async () => {
  const { handler, request, admin } = edgeSetup({ insertFailure: true });
  const response = await handler(request(accountAction));
  expect(response.status).toBe(400);
  expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith("new-id");
  expect(await response.text()).not.toMatch(/23505|secret-runtime/);
});

it("reports failed compensation instead of claiming account creation succeeded", async () => {
  const { handler, request } = edgeSetup({
    insertFailure: true,
    rollbackFailure: true,
  });
  const response = await handler(request(accountAction));
  expect(response.status).toBe(500);
  expect(await response.text()).toContain("pemulihan akun belum selesai");
});

it("rejects foreign CORS origins before creating clients", async () => {
  const { handler, request, factory } = edgeSetup();
  expect(
    (await handler(request(accountAction, "https://evil.example.com"))).status,
  ).toBe(403);
  expect(factory).not.toHaveBeenCalled();
});

it("updates active status with caller identity so database admin protections apply", async () => {
  const { handler, request, callerQuery } = edgeSetup();
  const response = await handler(
    request({
      action: "set_active",
      user_id: "00000000-0000-4000-8000-000000000001",
      is_active: false,
    }),
  );
  expect(response.status).toBe(200);
  expect(callerQuery.update).toHaveBeenCalledWith({ is_active: false });
});

it("recovers a concurrent UUID payment insert without overwriting the winning row", async () => {
  const saved = { id: "p1", amount: 100, voided_at: "2026-12-01" };
  const { service, requests } = setup([
    null,
    new Response(JSON.stringify({ code: "23505", message: "duplicate key" }), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    }),
    saved,
  ]);
  expect(
    await service.recordPayment({
      id: "p1",
      client_id: "c1",
      billing_month: "2026-12",
      received_on: "2026-12-01",
      amount: 200,
      method: "tunai",
    }),
  ).toEqual(saved);
  expect(requests.map((r) => r.method)).toEqual(["GET", "POST", "GET"]);
});

it("uses the exact unread count without downloading capped notification pages", async () => {
  const { service, requests } = setup([
    new Response(null, {
      status: 200,
      headers: { "Content-Range": "0-0/1234" },
    }),
  ]);
  expect(await service.countUnreadNotifications()).toBe(1234);
  expect(requests[0].method).toBe("HEAD");
  expect(requests[0].url).toContain("read_at=is.null");
});

it("hydrates new session fields while retaining legacy defaults", async () => {
  const { service } = setup([
    [
      {
        id: "s1",
        attendance_code: "hutang",
        unit_price: 150000,
        admin_note: "Uji",
      },
      { id: "s2" },
    ],
    [],
  ]);
  const rows = await service.listSessions();
  expect(rows[0]).toMatchObject({
    attendance_code: "hutang",
    unit_price: 150000,
    admin_note: "Uji",
  });
  expect(rows[1]).toMatchObject({
    attendance_code: "hadir",
    unit_price: 0,
    admin_note: null,
  });
});

it("normalizes errors raised by paginated database reads", async () => {
  const { service } = setup([
    new Response(
      JSON.stringify({ code: "42501", message: "private database details" }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    ),
  ]);
  await expect(service.listPayments()).rejects.toThrow(
    "Anda tidak memiliki izin",
  );
});
