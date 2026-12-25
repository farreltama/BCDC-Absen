import type { DataService } from "./dataService";
import { isBillableCode, isDeliveredCode } from "../types/domain";
import type {
  MonthlyRevenue,
  Payment,
  RevenueRow,
  SessionWithDetails,
} from "../types/domain";
import { knownErrorCode, toFriendlyError } from "./errors";
import {
  createUnsupportedBillingService,
  type BillingService,
} from "./billingService";

type BaseService = Omit<
  DataService,
  | "listClientSchedule"
  | "getMonthlyAttendance"
  | "getMonthlyRevenue"
  | "getMonthlyPaymentSummary"
  | keyof BillingService
> &
  Partial<BillingService>;

export function monthRange(year: number, month: number) {
  if (!Number.isInteger(year) || year < 2026 || year > 9998)
    throw new Error("Tahun harus antara 2026 dan 9998.");
  if (!Number.isInteger(month) || month < 1 || month > 12)
    throw new Error("Bulan tidak valid.");
  const key = `${year}-${String(month).padStart(2, "0")}`;
  return {
    key,
    startDate: `${key}-01`,
    nextMonthStartDate:
      month === 12
        ? `${year + 1}-01-01`
        : `${year}-${String(month + 1).padStart(2, "0")}-01`,
  };
}

export function billingMonthDate(value: string): string {
  const match = /^(\d{4})-(\d{2})(?:-01)?$/.exec(value);
  if (!match) throw new Error("Bulan tagihan harus berformat YYYY-MM.");
  return monthRange(Number(match[1]), Number(match[2])).startDate;
}

export function computeRevenue(
  month: string,
  rows: SessionWithDetails[],
): MonthlyRevenue {
  const sessions = rows.filter(
    (row) =>
      row.status === "verified" && row.service_date.startsWith(`${month}-`),
  );
  function group(
    idKey: "service_type_id" | "client_id" | "therapist_id",
    nameKey: "service_type_name" | "client_name" | "therapist_name",
  ): RevenueRow[] {
    const groups = new Map<string, RevenueRow>();
    for (const session of sessions) {
      const id = session[idKey];
      const row = groups.get(id) ?? {
        id,
        name: session[nameKey],
        service_value: 0,
        delivered_count: 0,
        billable_count: 0,
        sessions: [],
      };
      const code = session.attendance_code ?? "hadir";
      row.delivered_count += Number(isDeliveredCode(code));
      row.billable_count += Number(isBillableCode(code));
      row.service_value += isBillableCode(code) ? (session.unit_price ?? 0) : 0;
      row.sessions.push(session);
      groups.set(id, row);
    }
    return [...groups.values()].sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
  }
  const by_service = group("service_type_id", "service_type_name");
  return {
    month,
    service_value: by_service.reduce((sum, row) => sum + row.service_value, 0),
    by_service,
    by_client: group("client_id", "client_name"),
    by_therapist: group("therapist_id", "therapist_name"),
    sessions,
  };
}

export function withMonthlyReports(base: BaseService): DataService {
  const service: DataService = {
    // Phase 3 methods fail clearly unless the base service (Supabase) provides them.
    ...createUnsupportedBillingService(),
    ...base,
    async listClientSchedule(clientId) {
      return base.listClientSchedules(clientId);
    },
    async getMonthlyAttendance(year, month) {
      const range = monthRange(year, month);
      const [clients, schedules, sessions] = await Promise.all([
        base.listClients(),
        base.listClientSchedules(),
        base.listSessions(range),
      ]);
      return {
        month: range.key,
        clients,
        sessions,
        schedules: schedules.filter(
          (schedule) =>
            schedule.valid_from < range.nextMonthStartDate &&
            (!schedule.valid_to || schedule.valid_to >= range.startDate),
        ),
      };
    },
    async getMonthlyRevenue(year, month) {
      const range = monthRange(year, month);
      return computeRevenue(
        range.key,
        await base.listSessions({ ...range, status: "verified" }),
      );
    },
    async getMonthlyPaymentSummary(year, month) {
      const range = monthRange(year, month);
      const [revenue, payments, clients] = await Promise.all([
        service.getMonthlyRevenue(year, month),
        base.listPayments(range.key),
        base.listClients(),
      ]);
      const byClient = new Map(revenue.by_client.map((row) => [row.id, row]));
      const paymentGroups = new Map<string, Payment[]>();
      for (const payment of payments) {
        const group = paymentGroups.get(payment.client_id) ?? [];
        group.push(payment);
        paymentGroups.set(payment.client_id, group);
      }
      const names = new Map(clients.map((client) => [client.id, client.name]));
      for (const row of revenue.by_client) names.set(row.id, row.name);
      for (const payment of payments)
        if (!names.has(payment.client_id))
          names.set(payment.client_id, "Klien");
      const rows = [...names].map(([client_id, client_name]) => {
        const value = byClient.get(client_id);
        const clientPayments = paymentGroups.get(client_id) ?? [];
        const service_value = value?.service_value ?? 0;
        const money_received = clientPayments
          .filter((payment) => !payment.voided_at)
          .reduce((sum, payment) => sum + payment.amount, 0);
        return {
          client_id,
          client_name,
          service_value,
          money_received,
          difference: service_value - money_received,
          sessions: value?.sessions ?? [],
          payments: clientPayments,
        };
      });
      const money_received = rows.reduce(
        (sum, row) => sum + row.money_received,
        0,
      );
      return {
        month: range.key,
        service_value: revenue.service_value,
        money_received,
        difference: revenue.service_value - money_received,
        clients: rows,
      };
    },
  };
  // Phase 3 never computes money in the client: these phase 2 reports remain for demo only.
  if (base.mode === "supabase") {
    const legacy = async (): Promise<never> => {
      throw new Error("LEGACY_REPLACED: gunakan getFinanceReport.");
    };
    service.getMonthlyRevenue = legacy;
    service.getMonthlyPaymentSummary = legacy;
  }
  // Normalize every service failure, including pagination and network rejections.
  return new Proxy(service, {
    get(target, key) {
      const member = target[key as keyof DataService];
      if (typeof member !== "function" || key === "resetDemoData")
        return member;
      return async (...args: unknown[]) => {
        try {
          return await (member as (...values: unknown[]) => unknown).apply(
            target,
            args,
          );
        } catch (error) {
          // Keep the business code: the UI still branches on it (HAS_HISTORY opens the second delete step).
          const code = knownErrorCode(error);
          throw Object.assign(
            new Error(toFriendlyError(error)),
            code ? { code } : {},
          );
        }
      };
    },
  });
}
