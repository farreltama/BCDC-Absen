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
  expect(requests[0].url).toContain("rpc/assert_active_account");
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

it("refuses writes to the retired weekly schedule", async () => {
  const { service, requests } = setupRoutes({});
  await expect(service.endClientSchedule("s1", "2026-12-31")).rejects.toThrow(
    "Fitur versi lama sudah diganti",
  );
  expect(requests).toHaveLength(0);
});

it.each([
  [{ code: "23505", message: "profiles_username_key" }, "Username sudah"],
  [
    { code: "23505", message: "clients_name_phone_key" },
    "Klien dengan nama dan nomor telepon yang sama",
  ],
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

// ----------------------------------------------------------------- phase 3
import {
  BILLING_METHOD_NAMES,
  THERAPIST_NOTIFICATION_COLUMNS,
  THERAPIST_PACKAGE_COLUMNS,
  THERAPIST_SERVICE_COLUMNS,
  THERAPIST_SESSION_COLUMNS,
  monthBounds,
} from "../src/services/billingService";
import { MONEY_FIELD_NAMES } from "../src/types/domain";
import { containsMoney } from "../src/domain/privacy";

function setupRoutes(routes: Record<string, unknown[]>) {
  const requests: { url: string; body: unknown; method: string }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    requests.push({
      url,
      body: init?.body ? JSON.parse(String(init.body)) : null,
      method: init?.method ?? "GET",
    });
    const key = Object.keys(routes).find((route) => url.includes(route));
    const response = key ? routes[key].shift() : undefined;
    if (response instanceof Response) return response;
    return new Response(JSON.stringify(response ?? []), {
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
  return { service: createSupabaseDataService(client), requests };
}

const errorResponse = (code: string, message: string, status = 400) =>
  new Response(JSON.stringify({ code, message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("phase 3 error messages", () => {
  it.each([
    ["DAILY_LIMIT", "2 jam"],
    ["MIXED_SERVICE", "satu jenis layanan"],
    ["QUOTA_EXHAUSTED", "Kuota paket"],
    ["NO_ACTIVE_PACKAGE", "paket aktif"],
    ["PACKAGE_INACTIVE", "Paket"],
    ["ALLOCATION_MISMATCH", "pembagian"],
    ["MONTH_CLOSED", "ditutup"],
    ["REPLACES_REQUIRED", "Ganti"],
    ["SESSION_NOT_PENDING", "diverifikasi"],
    ["INVALID_OVERTIME", "konseling"],
    ["DEMO_UNSUPPORTED", "mode demo"],
  ])("maps %s without leaking the technical code", (code, fragment) => {
    const friendly = toFriendlyError(new Error(`${code}: internal detail`));
    expect(friendly).toContain(fragment);
    expect(friendly).not.toContain(code);
    expect(friendly).not.toContain("internal detail");
  });
  it("exposes stable codes for the UI", () => {
    expect(knownErrorCode(new Error("MONTH_CLOSED: x"))).toBe("MONTH_CLOSED");
  });
});

describe("phase 3 therapist privacy", () => {
  it("keeps every therapist column list free of money fields", () => {
    const columns = [
      ...THERAPIST_SESSION_COLUMNS,
      ...THERAPIST_PACKAGE_COLUMNS,
      ...THERAPIST_SERVICE_COLUMNS,
      ...THERAPIST_NOTIFICATION_COLUMNS,
    ] as string[];
    expect(
      columns.filter((c) =>
        (MONEY_FIELD_NAMES as readonly string[]).includes(c),
      ),
    ).toEqual([]);
  });

  it("selects explicit columns and drops money even if the server leaks it", async () => {
    const leaked = {
      id: "s1",
      package_id: "p1",
      duration_minutes: 60,
      unit_price: 225000,
      session_value: 225000,
    };
    const { service, requests } = setupRoutes({
      therapist_sessions: [[leaked]],
    });
    const sessions = await service.listTherapistSessions({
      year: 2027,
      month: 1,
    });
    expect(requests[0].url).not.toContain("unit_price");
    expect(requests[0].url).toContain("service_date=gte.2027-01-01");
    expect(requests[0].url).toContain("service_date=lt.2027-02-01");
    expect(sessions).toEqual([
      { id: "s1", package_id: "p1", duration_minutes: 60 },
    ]);
    expect(containsMoney(sessions)).toBe(false);
  });

  it("strips money from therapist notifications and packages", async () => {
    const { service } = setupRoutes({
      notifications: [
        [
          {
            id: "n1",
            recipient_id: "therapist-a",
            kind: "session_corrected",
            payload: {
              duration_minutes: 45,
              after: { unit_price: 1, duration_minutes: 45 },
            },
            read_at: null,
            created_at: "2027-01-01T00:00:00Z",
            amount: 5,
          },
        ],
      ],
      therapist_packages: [
        [{ id: "p1", quota: 8, remaining_quota: 5, effective_total: 2000000 }],
      ],
    });
    const [notification] = await service.listTherapistNotifications();
    expect(containsMoney(notification)).toBe(false);
    expect(notification.payload).toEqual({
      duration_minutes: 45,
      after: { duration_minutes: 45 },
    });
    const [pkg] = await service.listTherapistPackages();
    expect(containsMoney(pkg)).toBe(false);
    expect(pkg.remaining_quota).toBe(5);
  });
});

describe("phase 3 service calls", () => {
  const submit = {
    id: "11111111-1111-4111-8111-111111111111",
    package_id: "p1",
    client_id: "c1",
    service_type_id: "sv1",
    service_date: "2027-01-05",
    duration_minutes: 60,
  };

  it("submits through the RPC with the client UUID", async () => {
    const saved = {
      ...submit,
      status: "pending",
      attendance_code: "hadir",
      unit_price: 9,
    };
    const { service, requests } = setupRoutes({
      "rpc/submit_session": [saved],
    });
    const result = await service.submitSessionV3(submit);
    expect(result.wasDuplicate).toBe(false);
    expect(containsMoney(result.session)).toBe(false);
    const rpcCall = requests.find((r) => r.url.includes("rpc/submit_session"))!;
    expect(rpcCall.body).toMatchObject({
      p_session_id: submit.id,
      p_package_id: "p1",
      p_attendance_code: "hadir",
      p_overtime_minutes: null,
    });
  });

  it("retry reads the stored session without calling the RPC again", async () => {
    const { service, requests } = setupRoutes({
      therapist_sessions: [[{ ...submit, duration_minutes: 45 }]],
    });
    // maybeSingle expects one row object; PostgREST returns the object with the vnd header,
    // here an array of one is rejected, so supply the object form via a Response.
    const object = new Response(
      JSON.stringify({ ...submit, duration_minutes: 45 }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
    const routed = setupRoutes({ therapist_sessions: [object as never] });
    const result = await routed.service.submitSessionV3(submit);
    expect(result).toMatchObject({
      wasDuplicate: true,
      session: { duration_minutes: 45 },
    });
    expect(routed.requests.some((r) => r.url.includes("rpc/"))).toBe(false);
    void service;
    void requests;
  });

  it("falls back to the stored row after a unique violation race", async () => {
    const stored = new Response(
      JSON.stringify({ ...submit, duration_minutes: 30 }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
    const { service } = setupRoutes({
      therapist_sessions: [
        new Response("null", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }) as never,
        stored as never,
      ],
      "rpc/submit_session": [
        errorResponse("23505", "duplicate key value", 409) as never,
      ],
    });
    const result = await service.submitSessionV3(submit);
    expect(result.wasDuplicate).toBe(true);
    expect(result.session.duration_minutes).toBe(30);
  });

  it("sends the exact version for verification and maps the conflict", async () => {
    const version = "2027-01-06T01:00:00.123456+00:00";
    const { service, requests } = setupRoutes({
      "rpc/admin_verify_session": [
        errorResponse("P0001", "SESSION_CONFLICT: stale") as never,
      ],
    });
    const failure = await service
      .verifySessionV3({
        session_id: "s1",
        expected_updated_at: version,
        overtime_billed: true,
      })
      .catch((error) => error);
    expect(requests[0].body).toEqual({
      p_session_id: "s1",
      p_expected_updated_at: version,
      p_overtime_billed: true,
    });
    expect(toFriendlyError(failure)).toContain("Sesi telah diperbarui");
  });

  it("records a split payment with allocations and a stable UUID", async () => {
    const payment = new Response(
      JSON.stringify({ id: "pay-1", amount: 2000000, allocations: [] }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
    const { service, requests } = setupRoutes({
      package_payments: [
        new Response("null", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }) as never,
      ],
      "rpc/record_package_payment": [payment as never],
    });
    await service.recordPackagePayment({
      id: "pay-1",
      client_id: "c1",
      received_on: "2027-01-10",
      amount: 2000000,
      method: "transfer",
      allocations: [
        { package_id: "p1", amount: 1100000 },
        { package_id: "p2", amount: 900000 },
      ],
    });
    const call = requests.find((r) =>
      r.url.includes("rpc/record_package_payment"),
    )!;
    expect(call.body).toMatchObject({
      p_payment_id: "pay-1",
      p_amount: 2000000,
      p_allocations: [
        { package_id: "p1", amount: 1100000 },
        { package_id: "p2", amount: 900000 },
      ],
    });
  });

  it("assembles the attendance month without money and with the summary from SQL", async () => {
    const { service } = setupRoutes({
      therapist_packages: [[{ id: "p1", quota: 8, remaining_quota: 5 }]],
      package_schedules: [
        [{ id: "sc1", package_id: "p1", scheduled_date: "2027-01-05" }],
      ],
      therapist_sessions: [
        [
          { id: "s1", status: "pending", package_id: "p1" },
          { id: "s2", status: "verified", package_id: null },
        ],
      ],
      "rpc/report_attendance_summary": [
        { month: "2027-01-01", rows: [], totals: { hadir: 0 } },
      ],
    });
    const month = await service.getMonthlyAttendanceV3(2027, 1);
    expect(month.pending_verification.map((s) => s.id)).toEqual(["s1"]);
    expect(month.unlinked_sessions.map((s) => s.id)).toEqual(["s2"]);
    expect(month.month).toBe("2027-01-01");
    expect(containsMoney(month)).toBe(false);
  });

  it("computes month bounds across the year end", () => {
    expect(monthBounds(2026, 12)).toEqual(["2026-12-01", "2027-01-01"]);
    expect(monthBounds(2027, 2)).toEqual(["2027-02-01", "2027-03-01"]);
  });

  it("implements every declared phase 3 method", async () => {
    const { service } = setupRoutes({});
    for (const name of BILLING_METHOD_NAMES)
      expect(typeof service[name], name).toBe("function");
  });
});

describe("phase 3 demo mode is frozen", () => {
  it("rejects phase 3 methods with a clear Indonesian message", async () => {
    const demo = createDemoDataService();
    for (const name of BILLING_METHOD_NAMES) {
      const failure = await (demo[name] as () => Promise<unknown>)().catch(
        (e) => e,
      );
      expect(toFriendlyError(failure), name).toBe(
        "Fitur ini tidak tersedia di mode demo.",
      );
    }
  });
});

describe("admin-users function with phase 3 roles", () => {
  it("accepts a finance account and the combined therapist and psychologist title", () => {
    expect(
      validateAdminUserAction({
        action: "create_account",
        username: "kasir.satu",
        password: "password-ok-1",
        display_name: "Kasir Satu",
        role: "finance",
        job_title: "Finance",
      }),
    ).toMatchObject({
      role: "finance",
      job_title: "Finance",
      discipline: null,
    });
    expect(
      validateAdminUserAction({
        action: "create_account",
        username: "dina.psi",
        password: "password-ok-1",
        display_name: "Dina",
        role: "terapis",
        job_title: "Terapis & Psikolog",
        discipline: "Psikologi",
      }),
    ).toMatchObject({ role: "terapis", job_title: "Terapis & Psikolog" });
  });
});

describe("phase 3 database contract", () => {
  const ok = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  it.each([
    "submitSession",
    "correctSession",
    "recordSession",
    "recordPayment",
    "getMonthlyRevenue",
    "getMonthlyPaymentSummary",
  ] as const)(
    "refuses the retired %s path without any request",
    async (name) => {
      const { service, requests } = setupRoutes({});
      const call = service[name] as (...args: unknown[]) => Promise<unknown>;
      await expect(call({}, 1)).rejects.toThrow(
        "Fitur versi lama sudah diganti",
      );
      expect(requests).toHaveLength(0);
    },
  );

  it("still verifies through the RPC with the exact version", async () => {
    const { service, requests } = setupRoutes({});
    await service.verifySession("s1", "v1");
    expect(requests[0].url).toContain("rpc/admin_verify_session");
    expect(requests[0].body).toEqual({
      p_session_id: "s1",
      p_expected_updated_at: "v1",
    });
  });

  it("lists legacy sessions from the money-free view with names", async () => {
    const { service, requests } = setupRoutes({
      therapist_sessions: [
        [
          {
            id: "s1",
            client_id: "c1",
            therapist_id: "t1",
            submitted_by: "t1",
            service_type_id: "v1",
          },
        ],
      ],
      "profiles?": [[{ id: "t1", display_name: "Terapis Uji" }]],
      "clients?": [[{ id: "c1", name: "Klien Uji" }]],
      "therapist_service_types?": [[{ id: "v1", name: "Wicara" }]],
    });
    const [row] = await service.listSessions();
    expect(row).toMatchObject({
      therapist_name: "Terapis Uji",
      client_name: "Klien Uji",
      service_type_name: "Wicara",
    });
    expect(requests.some((r) => r.url.includes("unit_price"))).toBe(false);
    expect(requests.some((r) => r.url.includes("/sessions?"))).toBe(false);
  });

  it("reads admin sessions from admin_sessions", async () => {
    const { service, requests } = setupRoutes({});
    await service.listAdminSessions();
    expect(requests[0].url).toContain("/admin_sessions?");
  });

  it("reads services from service_catalog and writes only through the RPC", async () => {
    const current = {
      id: "v1",
      code: "E",
      name: "Evaluasi",
      category: "evaluasi",
      billing_unit: "per_sesi",
      rate: 275000,
      consumes_quota: false,
      billable: true,
      is_active: true,
    };
    const { service, requests } = setupRoutes({
      service_catalog: [ok(current) as never],
      "rpc/admin_save_service_type": [ok(current) as never],
    });
    await service.updateServiceCatalogItem("v1", { is_active: false });
    expect(requests[1].body).toMatchObject({
      p_id: "v1",
      p_rate: 275000,
      p_consumes_quota: false,
      p_billable: true,
      p_is_active: false,
    });
    expect(
      requests.filter((r) => r.method !== "GET").map((r) => r.url),
    ).toEqual([expect.stringContaining("rpc/admin_save_service_type")]);
  });

  it("uses clinic_settings.id and passes the optional effective month", async () => {
    const { service, requests } = setupRoutes({
      clinic_settings: [ok({ registration_fee: 1 }) as never],
      adjustments: [ok(null) as never],
    });
    await service.updateClinicSettings({ registration_fee: 1 });
    expect(requests[0].url).toContain("id=eq.true");
    await service.createAdjustment({
      id: "a1",
      referenced_month: "2027-01-01",
      target_type: "other",
      target_id: null,
      amount_delta: -1,
      reason: "Uji",
    });
    const call = requests.find((r) => r.url.includes("rpc/"))!;
    expect(call.body).toMatchObject({ p_effective_month: null });
  });

  it.each([
    "INVALID_QUOTA",
    "SCHEDULE_NOT_FOUND",
    "CROSS_MONTH_CORRECTION",
    "MONTH_NOT_ENDED",
    "MONTH_HAS_PENDING",
    "MONTH_NOT_CLOSED",
    "ADJUSTMENT_REASON_REQUIRED",
    "INVALID_ADJUSTMENT",
    "SCHEDULE_REQUIRED",
    "INVALID_SCHEDULE_DATE",
    "INVALID_STOP_DATE",
    "PACKAGE_HAS_PENDING",
    "EVALUATION_PACKAGE_REQUIRED",
    "GANTI_NOT_LINKED",
    "THERAPIST_RESIGNED",
  ])("maps %s to stable Indonesian text", (code) => {
    const friendly = toFriendlyError(new Error(`${code}: detail`));
    expect(friendly).not.toContain(code);
    expect(friendly).not.toContain("Proses gagal");
    expect(toFriendlyError(new Error(friendly))).toBe(friendly);
  });
});

it("signs out a resigned therapist and keeps the friendly reason", async () => {
  const { service, client } = setup([
    new Response(
      JSON.stringify({ code: "P0001", message: "THERAPIST_RESIGNED: x" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    ),
  ]);
  vi.spyOn(client.auth, "signInWithPassword").mockResolvedValue({
    data: { user: { id: "t" } },
    error: null,
  } as never);
  const signOut = vi
    .spyOn(client.auth, "signOut")
    .mockResolvedValue({ error: null });
  await expect(service.signIn("demo.terapis", "test-only")).rejects.toThrow(
    "resign",
  );
  expect(signOut).toHaveBeenCalled();
});

it("keeps HAS_HISTORY recognisable so the delete dialog can open its second step", async () => {
  const preview = {
    packages: 1,
    sessions: 1,
    schedules: 0,
    payments: 1,
    closed_months: [],
  };
  const { service, requests } = setup([
    new Response(
      JSON.stringify({
        code: "P0001",
        message: "HAS_HISTORY: Klien sudah punya riwayat.",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    ),
    preview,
    null,
  ]);
  const error = await service.deleteClientRecord("client-1").catch((e) => e);
  expect(isKnownError(error, "HAS_HISTORY")).toBe(true);
  expect(error.message).toBe(toFriendlyError("HAS_HISTORY"));
  expect(await service.getDeletePreview("client", "client-1")).toEqual(preview);
  await service.deleteWithHistory("client", "client-1");
  expect(requests.map((r) => r.url.split("/rpc/")[1])).toEqual([
    "admin_delete_client",
    "admin_delete_preview",
    "admin_delete_with_history",
  ]);
  expect(requests[2].body).toEqual({ p_kind: "client", p_id: "client-1" });
});
