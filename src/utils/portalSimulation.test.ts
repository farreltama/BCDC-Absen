import { describe, expect, it } from "vitest";
import { MONEY_FIELD_NAMES } from "../types/phase3";
import type { Client, TherapistNotification, TherapistPackage, TherapistServiceInfo, TherapistSession } from "../types/domain";
import { buildPortalSimulation } from "./portalSimulation";

const money = new Set<string>(MONEY_FIELD_NAMES);
/** Every key anywhere in the value, so a leaked amount cannot hide in a nested payload. */
function keys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keys(v, out));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keys(v, out);
    }
  return out;
}

const client = (id: string, name: string, active = true): Client => ({
  id, name, parent_phone: "0811", is_active: active, created_at: "", updated_at: "",
});
const pkg = (id: string, clientId: string, over: Partial<TherapistPackage> = {}) => ({
  id, client_id: clientId, service_type_id: "s1", quota: 8, remaining_quota: 5, duration_minutes: 60,
  start_month: "2026-12-01", status: "aktif", stopped_on: null, created_at: "", updated_at: "",
  // Admin-only fields that must never survive the simulation:
  unit_rate: 225000, base_total: 1800000, paid_total: 500000, remaining_billing: 1300000, payment_status: "cicilan",
  ...over,
}) as TherapistPackage;
const session = (id: string, therapist: string, date: string, over: Record<string, unknown> = {}) => ({
  id, therapist_id: therapist, client_id: "c1", package_id: "p1", service_type_id: "s1", service_date: date,
  attendance_code: "hadir", duration_minutes: 60, scheduled_duration_minutes: 60, overtime_minutes: null,
  replaces_session_id: null, admin_note: null, status: "verified", deleted_at: null,
  reported_attendance_code: "hadir", reported_duration_minutes: 60, submitted_by: therapist,
  created_at: "", updated_at: "", updated_by: therapist, verified_by: "a", verified_at: "",
  unit_price: 225000, session_value: 225000, billed_duration_minutes: 60, overtime_billed: false, overtime_charge: 0,
  ...over,
}) as unknown as TherapistSession;
const service = { id: "s1", code: "TW", name: "Terapi Wicara", category: "terapi", billing_unit: "per_sesi",
  standard_duration_minutes: 60, consumes_quota: true, is_active: true, rate: 225000, price_per_session: 225000 } as unknown as TherapistServiceInfo;
const note = (id: string, to: string) => ({ id, recipient_id: to, session_id: null, kind: "session_corrected",
  payload: { before: { duration_minutes: 60, unit_price: 225000 }, after: { duration_minutes: 90, amount: 50000 } },
  created_at: "2026-12-05T00:00:00Z", read_at: null }) as unknown as TherapistNotification;

const input = {
  therapistId: "tA",
  assignments: [
    { therapist_id: "tA", client_id: "c1" },
    { therapist_id: "tA", client_id: "c2" },
    { therapist_id: "tB", client_id: "c3" },
  ],
  clients: [client("c1", "Budi"), client("c2", "Adi", false), client("c3", "Citra")],
  packages: [
    pkg("p1", "c1"),
    pkg("p2", "c1", { remaining_quota: 0 }),
    pkg("p3", "c1", { status: "selesai" }),
    pkg("p4", "c2"),
    pkg("p5", "c3"),
  ],
  services: [service],
  sessions: [
    session("x1", "tA", "2026-12-01"),
    session("x2", "tA", "2026-12-09"),
    session("x3", "tB", "2026-12-05"),
    session("x4", "tA", "2026-12-03", { deleted_at: "2026-12-04T00:00:00Z" }),
  ],
  notifications: [note("n1", "tA"), note("n2", "tB")],
};

describe("portal simulation (A12)", () => {
  const sim = buildPortalSimulation(input);

  it("never carries a money field, even when the source rows do", () => {
    const found = [...keys(sim)].filter((k) => money.has(k));
    expect(found).toEqual([]);
    expect(JSON.stringify(sim)).not.toMatch(/225000|1800000|1300000|50000/);
    // Sanity: the input really did contain money, so the test proves the filter works.
    expect([...keys(input)].some((k) => money.has(k))).toBe(true);
  });

  it("shows only the therapist's own clients, packages, sessions and notifications", () => {
    expect(sim.clients.map((c) => c.name)).toEqual(["Budi"]); // Adi inactive, Citra belongs to tB
    expect(sim.sessions.map((s) => s.id)).toEqual(["x2", "x1"]); // newest first, tB and deleted rows excluded
    expect(sim.notifications.map((n) => n.id)).toEqual(["n1"]);
  });

  it("offers only active packages with remaining quota, as the input form does", () => {
    expect(sim.clients[0].packages.map((p) => p.id)).toEqual(["p1"]);
    expect(sim.clients[0].packages[0]).toMatchObject({ quota: 8, remaining_quota: 5 });
  });

  it("is empty for a therapist without assignments", () => {
    const empty = buildPortalSimulation({ ...input, therapistId: "nobody" });
    expect(empty).toMatchObject({ clients: [], sessions: [], notifications: [] });
  });
});
