// Pure Phase 3 billing rules, used for admin-form previews and for validating inputs early.
// The source of truth for stored amounts is SQL; both read tests/fixtures/billing-golden.json.
import type { AttendanceCode } from "../types/domain";
import type { BillingUnit, PackagePaymentStatus } from "../types/phase3";

export interface ServiceRate {
  billingUnit: BillingUnit;
  /** per_sesi: price per session. per_jam: price per hour. per_menit: price per minute. */
  rate: number;
  /** per_jam only: extra price for each minute beyond a full hour. */
  overtimeRatePerMinute?: number | null;
  toleranceMinutes?: number;
}

function assertMinutes(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0)
    throw new RangeError(`${name} must be a non-negative integer`);
}

/** Hourly cost: full hours plus per-minute extra, the extra capped at one full hour. */
export function biayaPerJam(
  durationMinutes: number,
  tarifPerJam: number,
  tarifPerMenit: number,
  toleransiMenit = 0,
): number {
  assertMinutes(durationMinutes, "durationMinutes");
  const fullHours = Math.floor(durationMinutes / 60);
  const remainder = durationMinutes % 60;
  const billedMinutes = Math.max(0, remainder - toleransiMenit);
  let extra = billedMinutes * tarifPerMenit;
  if (remainder > 0 && extra > tarifPerJam) extra = tarifPerJam;
  return fullHours * tarifPerJam + extra;
}

export function biayaPerMenit(
  durationMinutes: number,
  tarifPerMenit: number,
): number {
  assertMinutes(durationMinutes, "durationMinutes");
  return durationMinutes * tarifPerMenit;
}

/** Charge for one session of the given billed duration. */
export function sessionCharge(
  service: ServiceRate,
  durationMinutes: number,
): number {
  switch (service.billingUnit) {
    case "per_sesi":
      return service.rate;
    case "per_jam":
      return biayaPerJam(
        durationMinutes,
        service.rate,
        service.overtimeRatePerMinute ?? 0,
        service.toleranceMinutes ?? 0,
      );
    case "per_menit":
      return biayaPerMenit(durationMinutes, service.rate);
  }
}

export interface PackageTotalsInput {
  service: ServiceRate;
  quota: number;
  durationPerSession: number;
  registrationFee: number;
  confirmedOvertime?: number;
}

export interface PackageTotals {
  base: number;
  registration: number;
  overtime: number;
  effective: number;
}

export function packageTotals(input: PackageTotalsInput): PackageTotals {
  if (!Number.isInteger(input.quota) || input.quota < 1)
    throw new RangeError("quota must be a positive integer");
  const base =
    input.quota * sessionCharge(input.service, input.durationPerSession);
  const overtime = input.confirmedOvertime ?? 0;
  return {
    base,
    registration: input.registrationFee,
    overtime,
    effective: base + input.registrationFee + overtime,
  };
}

/** Registration fee is charged once per client lifetime, on their first package. */
export function registrationFeeFor(
  priorPackageCount: number,
  fee: number,
): number {
  return priorPackageCount === 0 ? fee : 0;
}

export function billedDuration(
  actualMinutes: number,
  packageMinutes: number,
  overtimeBilled: boolean,
): number {
  return overtimeBilled
    ? Math.max(actualMinutes, packageMinutes)
    : packageMinutes;
}

/** Extra charge (above the package price) when counselling overtime is confirmed. */
export function overtimeExtra(
  service: ServiceRate,
  packageMinutes: number,
  actualMinutes: number,
  overtimeBilled: boolean,
): number {
  if (!overtimeBilled) return 0;
  const billed = billedDuration(actualMinutes, packageMinutes, true);
  return (
    sessionCharge(service, billed) - sessionCharge(service, packageMinutes)
  );
}

export function paymentStatusFor(
  paid: number,
  effectiveTotal: number,
): PackagePaymentStatus {
  if (paid <= 0) return "belum_bayar";
  return paid < effectiveTotal ? "cicilan" : "lunas";
}

// ------------------------------------------------------------ session codes

export function usesQuota(code: AttendanceCode): boolean {
  return code === "hadir" || code === "ganti" || code === "hangus";
}

export function recognizesRevenue(code: AttendanceCode): boolean {
  return usesQuota(code);
}

/** Therapists may only submit Hadir or Ganti. */
export function therapistMaySubmit(code: AttendanceCode): boolean {
  return code === "hadir" || code === "ganti";
}

export function workMinutes(
  code: AttendanceCode,
  scheduledMinutes: number | null,
  actualMinutes: number | null,
): number {
  if (code === "hadir" || code === "ganti") return actualMinutes ?? 0;
  if (code === "hangus") return scheduledMinutes ?? 0;
  return 0;
}

export function summarizeSessions(
  codes: AttendanceCode[],
  unitValue: number,
  consumesQuota = true, // Evaluasi is billed per session but uses no package quota.
): { quotaUsed: number; recognized: number } {
  const quotaUsed = consumesQuota ? codes.filter(usesQuota).length : 0;
  return {
    quotaUsed,
    recognized: codes.filter(recognizesRevenue).length * unitValue,
  };
}

export function remainingQuota(quota: number, codes: AttendanceCode[]): number {
  return Math.max(0, quota - codes.filter(usesQuota).length);
}

// ------------------------------------------------------------- input checks

export const MAX_DAILY_MINUTES = 120;

export interface DailySession {
  service: string;
  minutes: number;
}

export type DailyLimitResult =
  { ok: true } | { ok: false; reason: "MIXED_SERVICE" | "DAILY_LIMIT" };

/** One client, one date: one service type and at most 120 minutes in total. */
export function validateDailyLimit(
  existing: DailySession[],
  incoming: DailySession,
  maxMinutes = MAX_DAILY_MINUTES,
): DailyLimitResult {
  if (existing.some((session) => session.service !== incoming.service))
    return { ok: false, reason: "MIXED_SERVICE" };
  const total =
    existing.reduce((sum, session) => sum + session.minutes, 0) +
    incoming.minutes;
  return total > maxMinutes
    ? { ok: false, reason: "DAILY_LIMIT" }
    : { ok: true };
}

export type PaymentSplitResult =
  | { ok: true }
  | {
      ok: false;
      reason: "INVALID_AMOUNT" | "INVALID_ALLOCATION" | "ALLOCATION_MISMATCH";
    };

const isPositiveRupiah = (value: number) =>
  Number.isInteger(value) && value > 0;

export function validatePaymentSplit(
  amount: number,
  allocations: number[],
): PaymentSplitResult {
  if (!isPositiveRupiah(amount)) return { ok: false, reason: "INVALID_AMOUNT" };
  if (!allocations.every(isPositiveRupiah))
    return { ok: false, reason: "INVALID_ALLOCATION" };
  const total = allocations.reduce((sum, value) => sum + value, 0);
  return total === amount
    ? { ok: true }
    : { ok: false, reason: "ALLOCATION_MISMATCH" };
}
