import { dataService, type DataService } from '../services/dataService';
import type {
  AppNotification,
  ClientSchedule,
  ClientScheduleInput,
  CreateAccountInput,
  MonthlyAttendance,
  MonthlyPaymentSummary,
  MonthlyRevenue,
  Payment,
  Profile,
  RecordPaymentInput,
  RecordSessionInput,
  ServiceType,
  ServiceTypeInput,
  SessionRecord,
  SessionRevision,
  VerifySessionInput,
} from '../types/domain';

// TODO(fase2): menunggu fase2/backend merge implementasi method Fase 2 ke src/services/dataService.ts.
export interface Phase2DataService extends Omit<DataService, 'createServiceType' | 'verifySession'> {
  createAccount(input: CreateAccountInput): Promise<Profile>;
  resetPassword(userId: string, password: string): Promise<void>;
  setActive(userId: string, isActive: boolean): Promise<Profile>;
  createServiceType(input: ServiceTypeInput | string): Promise<ServiceType>;
  updateProfile(
    id: string,
    patch: { display_name?: string; is_active?: boolean; job_title?: string | null; discipline?: string | null },
  ): Promise<Profile>;
  updateServiceType(
    id: string,
    patch: { name?: string; code?: string; price_per_session?: number; is_active?: boolean },
  ): Promise<ServiceType>;
  listClientSchedule(clientId?: string): Promise<ClientSchedule[]>;
  createClientSchedule(input: ClientScheduleInput): Promise<ClientSchedule>;
  updateClientSchedule(id: string, patch: Partial<ClientScheduleInput>): Promise<ClientSchedule>;
  endClientSchedule(id: string, validTo: string): Promise<ClientSchedule>;
  recordSession(input: RecordSessionInput): Promise<SessionRecord>;
  listSessionRevisions(sessionId: string): Promise<SessionRevision[]>;
  verifySession(sessionId: string, expectedUpdatedAt: string, patch?: VerifySessionInput): Promise<SessionRecord>;
  listNotifications(): Promise<AppNotification[]>;
  countUnreadNotifications(): Promise<number>;
  markNotificationsRead(ids: string[]): Promise<void>;
  listPayments(billingMonth?: string): Promise<Payment[]>;
  recordPayment(input: RecordPaymentInput): Promise<Payment>;
  voidPayment(id: string, reason: string): Promise<Payment>;
  getMonthlyAttendance(year: number, month: number): Promise<MonthlyAttendance>;
  getMonthlyRevenue(year: number, month: number): Promise<MonthlyRevenue>;
  getMonthlyPaymentSummary(year: number, month: number): Promise<MonthlyPaymentSummary>;
}

type AnyService = Record<string, ((...args: never[]) => Promise<unknown>) | undefined>;

function callBackend<T>(method: keyof Phase2DataService, ...args: unknown[]): Promise<T> {
  const fn = (dataService as unknown as AnyService)[method as string];
  if (typeof fn === 'function') {
    return fn.apply(dataService, args as never[]) as Promise<T>;
  }
  return Promise.reject(new Error(`Layanan ${String(method)} belum tersedia di adapter data.`));
}

export const phase2Service = {
  createAccount: (input: CreateAccountInput) => callBackend<Profile>('createAccount', input),
  resetPassword: (userId: string, password: string) => callBackend<void>('resetPassword', userId, password),
  setActive: (userId: string, isActive: boolean) => callBackend<Profile>('setActive', userId, isActive),
  createServiceType: (input: ServiceTypeInput) => {
    const fn = (dataService as unknown as AnyService).createServiceType;
    if (typeof fn === 'function') {
      // Compatibility if backend still has legacy createServiceType(name: string)
      return fn.length <= 1 && typeof input !== 'string'
        ? callBackend<ServiceType>('createServiceType', input)
        : callBackend<ServiceType>('createServiceType', input);
    }
    return Promise.reject(new Error('Layanan createServiceType belum tersedia.'));
  },
  updateProfile: (
    id: string,
    patch: { display_name?: string; is_active?: boolean; job_title?: string | null; discipline?: string | null },
  ) => dataService.updateProfile(id, patch),
  updateServiceType: (
    id: string,
    patch: { name?: string; code?: string; price_per_session?: number; is_active?: boolean },
  ) => dataService.updateServiceType(id, patch),
  listClientSchedule: (clientId?: string) => callBackend<ClientSchedule[]>('listClientSchedule', clientId),
  createClientSchedule: (input: ClientScheduleInput) => callBackend<ClientSchedule>('createClientSchedule', input),
  updateClientSchedule: (id: string, patch: Partial<ClientScheduleInput>) =>
    callBackend<ClientSchedule>('updateClientSchedule', id, patch),
  endClientSchedule: (id: string, validTo: string) => callBackend<ClientSchedule>('endClientSchedule', id, validTo),
  recordSession: (input: RecordSessionInput) => callBackend<SessionRecord>('recordSession', input),
  listSessionRevisions: (sessionId: string) => callBackend<SessionRevision[]>('listSessionRevisions', sessionId),
  verifySession: (sessionId: string, expectedUpdatedAt: string, patch?: VerifySessionInput) =>
    callBackend<SessionRecord>('verifySession', sessionId, expectedUpdatedAt, patch),
  listNotifications: async (): Promise<AppNotification[]> => {
    const fn = (dataService as unknown as AnyService).listNotifications;
    if (typeof fn !== 'function') return [];
    return fn.apply(dataService, []) as Promise<AppNotification[]>;
  },
  countUnreadNotifications: async (): Promise<number> => {
    const fn = (dataService as unknown as AnyService).countUnreadNotifications;
    if (typeof fn !== 'function') return 0;
    return fn.apply(dataService, []) as Promise<number>;
  },
  markNotificationsRead: (ids: string[]) => callBackend<void>('markNotificationsRead', ids),
  listPayments: (billingMonth?: string) => callBackend<Payment[]>('listPayments', billingMonth),
  recordPayment: (input: RecordPaymentInput) => callBackend<Payment>('recordPayment', input),
  voidPayment: (id: string, reason: string) => callBackend<Payment>('voidPayment', id, reason),
  getMonthlyAttendance: (year: number, month: number) =>
    callBackend<MonthlyAttendance>('getMonthlyAttendance', year, month),
  getMonthlyRevenue: (year: number, month: number) => callBackend<MonthlyRevenue>('getMonthlyRevenue', year, month),
  getMonthlyPaymentSummary: (year: number, month: number) =>
    callBackend<MonthlyPaymentSummary>('getMonthlyPaymentSummary', year, month),
};
