import { describe, expect, it } from "vitest";
import golden from "../../tests/fixtures/billing-golden.json";
import type { AttendanceCode } from "../types/domain";
import {
  accrueMonths,
  reconcile,
  billedDuration,
  biayaPerJam,
  containsMoney,
  overtimeExtra,
  packageTotals,
  paymentStatusFor,
  recognizesRevenue,
  registrationFeeFor,
  remainingQuota,
  stripMoney,
  summarizeSessions,
  therapistMaySubmit,
  usesQuota,
  validateDailyLimit,
  validatePaymentSplit,
  workMinutes,
  type ServiceRate,
} from "./index";

const codes = Object.keys(golden.session_codes.uses_quota) as AttendanceCode[];

describe("per jam", () => {
  it.each(golden.per_jam.cases)("durasi $durasi menit = $total", (c) => {
    const p = golden.per_jam;
    expect(
      biayaPerJam(
        c.durasi,
        p.tarif_per_jam,
        p.tarif_per_menit,
        p.toleransi_menit,
      ),
    ).toBe(c.total);
  });
  for (const variant of golden.per_jam_variants)
    it.each(variant.cases)(`${variant.name}: $durasi menit = $total`, (c) => {
      expect(
        biayaPerJam(
          c.durasi,
          variant.tarif_per_jam,
          variant.tarif_per_menit,
          variant.toleransi_menit,
        ),
      ).toBe(c.total);
    });
  it("rejects invalid durations", () => {
    expect(() => biayaPerJam(-1, 300000, 5000)).toThrow(RangeError);
    expect(() => biayaPerJam(1.5, 300000, 5000)).toThrow(RangeError);
  });
});

function serviceOf(item: {
  billing_unit: string;
  rate: number;
  tarif_per_menit?: number;
  toleransi_menit?: number;
}): ServiceRate {
  return {
    billingUnit: item.billing_unit as ServiceRate["billingUnit"],
    rate: item.rate,
    overtimeRatePerMinute: item.tarif_per_menit ?? null,
    toleranceMinutes: item.toleransi_menit ?? 0,
  };
}

describe("package totals", () => {
  it.each(golden.package_totals)("$name", (c) => {
    const result = packageTotals({
      service: serviceOf(c),
      quota: c.quota,
      durationPerSession: c.duration_per_session,
      registrationFee: c.registration_fee,
      confirmedOvertime: c.overtime_total,
    });
    expect(result).toEqual(c.expected);
  });
});

describe("durations and overtime", () => {
  it.each(golden.billed_duration)("$name", (c) => {
    expect(billedDuration(c.actual, c.package, c.overtime_billed)).toBe(
      c.expected_billed,
    );
    expect(workMinutes("hadir", c.package, c.actual)).toBe(c.expected_work);
  });
  it.each(golden.counseling_overtime)("$name", (c) => {
    const service: ServiceRate = {
      billingUnit: "per_jam",
      rate: c.tarif_per_jam,
      overtimeRatePerMinute: c.tarif_per_menit,
      toleranceMinutes: c.toleransi_menit,
    };
    const billed = billedDuration(
      c.actual,
      c.package_duration,
      c.overtime_billed,
    );
    expect(biayaPerJam(billed, c.tarif_per_jam, c.tarif_per_menit)).toBe(
      c.expected_session_charge,
    );
    expect(
      overtimeExtra(service, c.package_duration, c.actual, c.overtime_billed),
    ).toBe(c.expected_overtime_extra);
  });
});

describe("registration, codes, quota", () => {
  it.each(golden.registration)("$name", (c) => {
    expect(registrationFeeFor(c.prior_packages, c.fee)).toBe(c.expected);
  });
  it("matches the code table", () => {
    for (const code of codes) {
      expect(usesQuota(code)).toBe(golden.session_codes.uses_quota[code]);
      expect(recognizesRevenue(code)).toBe(
        golden.session_codes.recognizes_revenue[code],
      );
      expect(therapistMaySubmit(code)).toBe(
        golden.session_codes.who_may_submit_as_therapist[code],
      );
    }
  });
  it.each(golden.session_summaries)("$name", (c) => {
    const codesList = c.codes as AttendanceCode[];
    expect(summarizeSessions(codesList, c.rate)).toEqual({
      quotaUsed: c.expected.quota_used,
      recognized: c.expected.recognized,
    });
    expect(remainingQuota(8, codesList)).toBe(8 - c.expected.quota_used);
  });
  it("bills Evaluasi without consuming quota", () => {
    const e = golden.evaluation;
    expect(
      summarizeSessions(e.codes as AttendanceCode[], e.rate, e.consumes_quota),
    ).toEqual({
      quotaUsed: e.expected.quota_used,
      recognized: e.expected.recognized,
    });
  });
  it.each(golden.work_hours)("$name", (c) => {
    expect(workMinutes(c.code as AttendanceCode, c.scheduled, c.actual)).toBe(
      c.expected,
    );
  });
  it.each(golden.payment_status)(
    "paid $paid of $effective is $expected",
    (c) => {
      expect(paymentStatusFor(c.paid, c.effective)).toBe(c.expected);
    },
  );
});

describe("input validation", () => {
  it.each(golden.daily_limit.cases)("$name", (c) => {
    expect(
      validateDailyLimit(
        c.existing,
        c.incoming,
        golden.daily_limit.max_minutes,
      ),
    ).toEqual(c.expected);
  });
  it.each(golden.payment_split)("$name", (c) => {
    expect(validatePaymentSplit(c.amount, c.allocations)).toEqual(c.expected);
  });
});

describe("accrual", () => {
  it.each(golden.accrual)("$name", (c) => {
    const result = accrueMonths(
      c.packages.map((p) => ({
        id: p.id,
        rate: p.rate,
        quota: p.quota,
        registrationFee: p.registration_fee,
        startMonth: p.start_month,
        months: p.months,
      })),
    );
    for (const [month, expected] of Object.entries(c.expected)) {
      const row = result[month];
      expect(row.cashIn).toBe(expected.cash_in);
      expect(row.recognized).toBe(expected.recognized);
      expect(row.receivable).toBe(expected.receivable);
      expect(row.deferred).toBe(expected.deferred);
      expect(row.remainingQuota).toBe(expected.remaining_quota);
      if ("remaining_billing" in expected)
        expect(row.remainingBilling).toBe(expected.remaining_billing);
      expect(reconcile(row).difference).toBe(0);
    }
    const months = Object.keys(result).sort();
    for (let i = 1; i < months.length; i++) {
      const [prev, cur] = [result[months[i - 1]], result[months[i]]];
      expect([cur.receivableOpen, cur.deferredOpen]).toEqual([prev.receivable, prev.deferred]);
    }
  });
});

describe("money guard", () => {
  it("detects and strips money keys recursively", () => {
    const payload = {
      id: "s1",
      after: {
        duration_minutes: 60,
        unit_price: 225000,
        nested: [{ amount: 1 }],
      },
    };
    expect(containsMoney(payload)).toBe(true);
    const clean = stripMoney(payload);
    expect(containsMoney(clean)).toBe(false);
    expect(clean).toEqual({
      id: "s1",
      after: { duration_minutes: 60, nested: [{}] },
    });
  });
});

describe("rekonsiliasi: paket 8 x 150.000 tanpa registrasi, 5 hadir + 1 hangus", () => {
  const run = (cash: number) =>
    accrueMonths([
      { id: "p", rate: 150000, quota: 8, registrationFee: 0, startMonth: "2026-12",
        months: [{ month: "2026-12", sessions: 6, cash }] },
    ])["2026-12"];
  it("bayar 300.000", () => {
    const r = run(300000);
    expect([r.recognized, r.receivable, r.deferred, r.remainingBilling]).toEqual([900000, 600000, 0, 900000]);
    expect(reconcile(r).difference).toBe(0);
  });
  it("bayar 1.000.000", () => {
    const r = run(1000000);
    expect([r.receivable, r.deferred, r.remainingBilling]).toEqual([0, 100000, 200000]);
    expect(reconcile(r).difference).toBe(0);
  });
});
