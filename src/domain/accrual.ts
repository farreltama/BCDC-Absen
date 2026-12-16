// Accrual ledger (R10), computed per package and then summed.
// Overpaying package B never covers a receivable of package A.

export interface LedgerMonthInput {
  month: string; // YYYY-MM
  sessions: number; // quota-consuming sessions recognised this month
  cash: number;
  /** Optional override for non-flat session value (per jam / per menit). */
  sessionValue?: number;
  overtime?: number;
  forfeited?: number; // value of remaining sessions forfeited when the package stops
}

export interface LedgerPackageInput {
  id: string;
  rate: number;
  quota: number;
  registrationFee: number;
  startMonth: string;
  months: LedgerMonthInput[];
}

export interface LedgerTotals {
  cashIn: number;
  recognized: number;
  receivable: number;
  deferred: number;
  remainingQuota: number;
  remainingBilling: number;
}

export function accrueMonths(
  packages: LedgerPackageInput[],
): Record<string, LedgerTotals> {
  const months = [
    ...new Set(packages.flatMap((pkg) => pkg.months.map((m) => m.month))),
  ].sort();
  const result: Record<string, LedgerTotals> = {};
  for (const month of months)
    result[month] = {
      cashIn: 0,
      recognized: 0,
      receivable: 0,
      deferred: 0,
      remainingQuota: 0,
      remainingBilling: 0,
    };

  for (const pkg of packages) {
    let cumRecognized = 0;
    let cumCash = 0;
    let cumSessions = 0;
    let cumExtra = 0;
    for (const month of months) {
      if (month < pkg.startMonth) continue;
      const entry = pkg.months.find((m) => m.month === month);
      const sessions = entry?.sessions ?? 0;
      const cash = entry?.cash ?? 0;
      const overtime = entry?.overtime ?? 0;
      const recognized =
        (entry?.sessionValue ?? sessions * pkg.rate) +
        (month === pkg.startMonth ? pkg.registrationFee : 0) +
        overtime +
        (entry?.forfeited ?? 0);
      cumRecognized += recognized;
      cumCash += cash;
      cumSessions += sessions;
      cumExtra += overtime;
      const effective = pkg.quota * pkg.rate + pkg.registrationFee + cumExtra;
      const totals = result[month];
      totals.cashIn += cash;
      totals.recognized += recognized;
      totals.receivable += Math.max(0, cumRecognized - cumCash);
      totals.deferred += Math.max(0, cumCash - cumRecognized);
      totals.remainingQuota += Math.max(0, pkg.quota - cumSessions);
      totals.remainingBilling += Math.max(0, effective - cumCash);
    }
  }
  return result;
}
