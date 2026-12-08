import type {
  Client,
  Profile,
  ServiceType,
  SessionRecord,
  TherapistClient,
  ClientSchedule,
  AppNotification,
  Payment,
  SessionRevision,
} from "../types/domain";

export interface DemoStoreState {
  currentUserId: string | null;
  profiles: Profile[];
  clients: Client[];
  serviceTypes: ServiceType[];
  assignments: TherapistClient[];
  sessions: SessionRecord[];
  schedules: ClientSchedule[];
  notifications: AppNotification[];
  payments: Payment[];
  revisions: SessionRevision[];
  accounts: DemoAccountInfo[];
}

export interface DemoAccountInfo {
  id: string;
  email: string;
  username: string;
  password: string;
  role: "admin" | "terapis" | "finance";
  display_name: string;
}

export const DEMO_ACCOUNTS: DemoAccountInfo[] = import.meta.env.VITE_ENABLE_DEMO === "true"
  ? [
      {
        id: "demo-finance",
        email: "finance@bcdc.local",
        username: "demo.finance",
        password: "demo12345",
        role: "finance",
        display_name: "Finance Fiktif",
      },
      {
        id: "demo-admin-1",
        email: "admin@bcdc.local",
        username: "demo.admin",
        password: "demo12345",
        role: "admin",
        display_name: "Sari (Admin BCDC)",
      },
      {
        id: "demo-terapis-a",
        email: "terapis.a@bcdc.local",
        username: "demo.wicara",
        password: "demo12345",
        role: "terapis",
        display_name: "Rina (Terapis A)",
      },
      {
        id: "demo-terapis-b",
        email: "terapis.b@bcdc.local",
        username: "demo.okupasi",
        password: "demo12345",
        role: "terapis",
        display_name: "Budi (Terapis B)",
      },
    ]
  : [];

export function createInitialDemoState(): DemoStoreState {
  const now = new Date();
  const y = 2026;
  const m = "12";
  const d10 = `${y}-${m}-10`;
  const d12 = `${y}-${m}-12`;
  const ts = now.toISOString();

  return {
    currentUserId: null,
    accounts: structuredClone(DEMO_ACCOUNTS),
    schedules: [
      {
        id: "schedule-1",
        client_id: "client-1",
        weekday: 2,
        service_type_id: "srv-1",
        therapist_id: "demo-terapis-a",
        start_time: "09:00:00",
        valid_from: "2026-12-01",
        valid_to: null,
        created_at: ts,
        updated_at: ts,
        created_by: "demo-admin-1",
        updated_by: "demo-admin-1",
      },
    ],
    notifications: [],
    payments: [],
    revisions: [],
    profiles: DEMO_ACCOUNTS.map((account) => ({
      id: account.id,
      username: account.username,
      display_name: account.display_name,
      role: account.role,
      job_title: null,
      discipline: null,
      is_active: true,
      created_at: ts,
      updated_at: ts,
    })),
    clients: [
      {
        id: "client-1",
        name: "Klien Fiktif A",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "client-2",
        name: "Klien Fiktif B",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "client-3",
        name: "Klien Fiktif C",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "client-4",
        name: "Klien Fiktif D (Nonaktif)",
        is_active: false,
        created_at: ts,
        updated_at: ts,
      },
    ],
    serviceTypes: [
      {
        id: "srv-1",
        code: "TW",
        price_per_session: 120000,
        name: "Terapi Wicara",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "srv-2",
        code: "OT",
        price_per_session: 120000,
        name: "Okupasi Terapi",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "srv-3",
        code: "FS",
        price_per_session: 120000,
        name: "Fisioterapi Anak",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "srv-4",
        code: "SI",
        price_per_session: 120000,
        name: "Sensory Integration",
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
    ],
    assignments: [
      { therapist_id: "demo-terapis-a", client_id: "client-1", created_at: ts },
      { therapist_id: "demo-terapis-a", client_id: "client-2", created_at: ts },
      { therapist_id: "demo-terapis-b", client_id: "client-1", created_at: ts },
      { therapist_id: "demo-terapis-b", client_id: "client-3", created_at: ts },
    ],
    sessions: [
      {
        id: "00000000-0000-4000-8000-000000000101",
        therapist_id: "demo-terapis-a",
        client_id: "client-1",
        service_type_id: "srv-1",
        service_date: d10,
        attendance_code: "hadir",
        unit_price: 120000,
        admin_note: null,
        duration_minutes: 45,
        status: "verified",
        submitted_by: "demo-terapis-a",
        created_at: ts,
        updated_at: ts,
        updated_by: "demo-admin-1",
        verified_by: "demo-admin-1",
        verified_at: ts,
      },
      {
        id: "00000000-0000-4000-8000-000000000102",
        therapist_id: "demo-terapis-b",
        client_id: "client-1",
        service_type_id: "srv-2",
        service_date: d10,
        attendance_code: "hadir",
        unit_price: 120000,
        admin_note: null,
        duration_minutes: 60,
        status: "verified",
        submitted_by: "demo-terapis-b",
        created_at: ts,
        updated_at: ts,
        updated_by: "demo-admin-1",
        verified_by: "demo-admin-1",
        verified_at: ts,
      },
      {
        id: "00000000-0000-4000-8000-000000000103",
        therapist_id: "demo-terapis-a",
        client_id: "client-2",
        service_type_id: "srv-4",
        service_date: d12,
        attendance_code: "hadir",
        unit_price: 120000,
        admin_note: null,
        duration_minutes: 30,
        status: "pending",
        submitted_by: "demo-terapis-a",
        created_at: ts,
        updated_at: ts,
        updated_by: "demo-terapis-a",
        verified_by: null,
        verified_at: null,
      },
    ],
  };
}
