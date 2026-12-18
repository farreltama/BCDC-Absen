// Simulasi Portal Terapis (A12): a read-only view of what one therapist would see. It is built
// from admin-readable data, so every row is cut down to the therapist-safe columns and passed
// through stripMoney. No therapist token is used and nothing is stored.
import { stripMoney } from "../domain/privacy";
import {
  THERAPIST_NOTIFICATION_COLUMNS,
  THERAPIST_PACKAGE_COLUMNS,
  THERAPIST_SERVICE_COLUMNS,
  THERAPIST_SESSION_COLUMNS,
} from "../services/billingService";
import type {
  Client,
  TherapistClient,
  TherapistNotification,
  TherapistPackage,
  TherapistServiceInfo,
  TherapistSession,
} from "../types/domain";
import { packagesForSession } from "./calendar";

export interface PortalSimulationInput {
  therapistId: string;
  assignments: Pick<TherapistClient, "therapist_id" | "client_id">[];
  clients: Client[];
  packages: TherapistPackage[];
  services: TherapistServiceInfo[];
  sessions: TherapistSession[];
  notifications: TherapistNotification[];
}

export interface PortalSimulationClient {
  id: string;
  name: string;
  parent_phone: string | null;
  /** Active packages with remaining quota: what the Input Sesi form would offer. */
  packages: TherapistPackage[];
}

export interface PortalSimulation {
  clients: PortalSimulationClient[];
  services: TherapistServiceInfo[];
  /** Own sessions only, newest first. */
  sessions: TherapistSession[];
  notifications: TherapistNotification[];
}

function only<T extends object>(row: T, columns: readonly string[]): T {
  return Object.fromEntries(Object.entries(row).filter(([key]) => columns.includes(key))) as T;
}

export function buildPortalSimulation(input: PortalSimulationInput): PortalSimulation {
  const assigned = new Set(
    input.assignments.filter((a) => a.therapist_id === input.therapistId).map((a) => a.client_id),
  );
  const services = input.services.map((s) => only(s, THERAPIST_SERVICE_COLUMNS));
  const packages = input.packages
    .filter((p) => assigned.has(p.client_id))
    .map((p) => only(p, THERAPIST_PACKAGE_COLUMNS));
  const clients = input.clients
    .filter((c) => assigned.has(c.id) && c.is_active)
    .map((c) => ({
      id: c.id,
      name: c.name,
      parent_phone: c.parent_phone ?? null,
      packages: packagesForSession(packages, c.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const sessions = input.sessions
    .filter((s) => s.therapist_id === input.therapistId && !s.deleted_at)
    .map((s) => only(s, THERAPIST_SESSION_COLUMNS))
    .sort((a, b) => b.service_date.localeCompare(a.service_date) || a.id.localeCompare(b.id));
  const notifications = input.notifications
    .filter((n) => n.recipient_id === input.therapistId)
    .map((n) => only(n, THERAPIST_NOTIFICATION_COLUMNS));
  // Belt and braces: even if a column list ever grows, no money field name can pass.
  return stripMoney({ clients, services, sessions, notifications });
}
