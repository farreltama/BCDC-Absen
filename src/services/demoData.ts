import type { Client, Profile, ServiceType, SessionRecord, TherapistClient } from '../types/domain';

export interface DemoStoreState {
  currentUserId: string | null;
  profiles: Profile[];
  clients: Client[];
  serviceTypes: ServiceType[];
  assignments: TherapistClient[];
  sessions: SessionRecord[];
}

export interface DemoAccountInfo {
  id: string;
  email: string;
  password: string;
  role: 'admin' | 'terapis';
  display_name: string;
}

export const DEMO_ACCOUNTS: DemoAccountInfo[] = [
  {
    id: 'demo-admin-1',
    email: 'admin@bcdc.local',
    password: 'demo',
    role: 'admin',
    display_name: 'Sari (Admin BCDC)',
  },
  {
    id: 'demo-terapis-a',
    email: 'terapis.a@bcdc.local',
    password: 'demo',
    role: 'terapis',
    display_name: 'Rina (Terapis A)',
  },
  {
    id: 'demo-terapis-b',
    email: 'terapis.b@bcdc.local',
    password: 'demo',
    role: 'terapis',
    display_name: 'Budi (Terapis B)',
  },
];

export function createInitialDemoState(): DemoStoreState {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d10 = `${y}-${m}-10`;
  const d12 = `${y}-${m}-12`;
  const ts = now.toISOString();

  return {
    currentUserId: null,
    profiles: [
      {
        id: 'demo-admin-1',
        display_name: 'Sari (Admin BCDC)',
        role: 'admin',
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 'demo-terapis-a',
        display_name: 'Rina (Terapis A)',
        role: 'terapis',
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 'demo-terapis-b',
        display_name: 'Budi (Terapis B)',
        role: 'terapis',
        is_active: true,
        created_at: ts,
        updated_at: ts,
      },
    ],
    clients: [
      { id: 'client-1', name: 'Ananda K.', is_active: true, created_at: ts, updated_at: ts },
      { id: 'client-2', name: 'Bagas P.', is_active: true, created_at: ts, updated_at: ts },
      { id: 'client-3', name: 'Citra M.', is_active: true, created_at: ts, updated_at: ts },
      { id: 'client-4', name: 'Dimas R. (Nonaktif)', is_active: false, created_at: ts, updated_at: ts },
    ],
    serviceTypes: [
      { id: 'srv-1', name: 'Terapi Wicara', is_active: true, created_at: ts, updated_at: ts },
      { id: 'srv-2', name: 'Okupasi Terapi', is_active: true, created_at: ts, updated_at: ts },
      { id: 'srv-3', name: 'Fisioterapi Anak', is_active: true, created_at: ts, updated_at: ts },
      { id: 'srv-4', name: 'Sensory Integration', is_active: true, created_at: ts, updated_at: ts },
    ],
    assignments: [
      { therapist_id: 'demo-terapis-a', client_id: 'client-1', created_at: ts },
      { therapist_id: 'demo-terapis-a', client_id: 'client-2', created_at: ts },
      { therapist_id: 'demo-terapis-b', client_id: 'client-1', created_at: ts },
      { therapist_id: 'demo-terapis-b', client_id: 'client-3', created_at: ts },
    ],
    sessions: [
      {
        id: '00000000-0000-4000-8000-000000000101',
        therapist_id: 'demo-terapis-a',
        client_id: 'client-1',
        service_type_id: 'srv-1',
        service_date: d10,
        duration_minutes: 45,
        status: 'verified',
        submitted_by: 'demo-terapis-a',
        created_at: ts,
        updated_at: ts,
        updated_by: 'demo-admin-1',
        verified_by: 'demo-admin-1',
        verified_at: ts,
      },
      {
        id: '00000000-0000-4000-8000-000000000102',
        therapist_id: 'demo-terapis-b',
        client_id: 'client-1',
        service_type_id: 'srv-2',
        service_date: d10,
        duration_minutes: 60,
        status: 'verified',
        submitted_by: 'demo-terapis-b',
        created_at: ts,
        updated_at: ts,
        updated_by: 'demo-admin-1',
        verified_by: 'demo-admin-1',
        verified_at: ts,
      },
      {
        id: '00000000-0000-4000-8000-000000000103',
        therapist_id: 'demo-terapis-a',
        client_id: 'client-2',
        service_type_id: 'srv-4',
        service_date: d12,
        duration_minutes: 30,
        status: 'pending',
        submitted_by: 'demo-terapis-a',
        created_at: ts,
        updated_at: ts,
        updated_by: 'demo-terapis-a',
        verified_by: null,
        verified_at: null,
      },
    ],
  };
}
