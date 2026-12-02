import { isDemoEnabled, isSupabaseConfigured, supabase } from '../lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAllRows } from './pagination';
import type {
  Client,
  CorrectSessionInput,
  Profile,
  ServiceType,
  SessionRecord,
  SessionStatus,
  SessionWithDetails,
  SubmitSessionInput,
  TherapistClient,
} from '../types/domain';
import { createInitialDemoState, DEMO_ACCOUNTS, type DemoStoreState } from './demoData';

export interface SessionQueryFilter {
  startDate?: string;
  nextMonthStartDate?: string;
  status?: SessionStatus;
  therapistId?: string;
}

export interface SubmitSessionResult {
  session: SessionRecord;
  wasDuplicate: boolean;
}

export interface DataService {
  readonly mode: 'supabase' | 'demo';
  signIn(email: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;
  getCurrentProfile(): Promise<Profile | null>;

  // Master data
  listProfiles(): Promise<Profile[]>;
  updateProfile(id: string, patch: { display_name?: string; is_active?: boolean }): Promise<Profile>;

  listClients(): Promise<Client[]>;
  createClient(name: string): Promise<Client>;
  updateClient(id: string, patch: { name?: string; is_active?: boolean }): Promise<Client>;

  listServiceTypes(): Promise<ServiceType[]>;
  createServiceType(name: string): Promise<ServiceType>;
  updateServiceType(id: string, patch: { name?: string; is_active?: boolean }): Promise<ServiceType>;

  listAssignments(): Promise<TherapistClient[]>;
  assignClient(therapistId: string, clientId: string): Promise<void>;
  unassignClient(therapistId: string, clientId: string): Promise<void>;

  // Sessions
  listSessions(filter?: SessionQueryFilter): Promise<SessionWithDetails[]>;
  submitSession(input: SubmitSessionInput): Promise<SubmitSessionResult>;
  correctSession(input: CorrectSessionInput): Promise<SessionRecord>;
  verifySession(sessionId: string, expectedUpdatedAt: string): Promise<SessionRecord>;

  // Demo helper
  resetDemoData?(): void;
}

const DEMO_STORAGE_KEY = 'bcdc_absensi_demo_v1';

function loadDemoStore(): DemoStoreState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoStoreState;
    }
  } catch {
    // ignore corrupted storage
  }
  const initial = createInitialDemoState();
  saveDemoStore(initial);
  return initial;
}

function saveDemoStore(state: DemoStoreState): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

function newDemoUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function createDemoDataService(): DataService {
  const requireActiveProfile = (store: DemoStoreState): Profile => {
    const profile = store.profiles.find((p) => p.id === store.currentUserId && p.is_active);
    if (!profile) {
      throw new Error('Sesi tidak aktif atau profil dinonaktifkan.');
    }
    return profile;
  };

  const hydrateSession = (s: SessionRecord, store: DemoStoreState): SessionWithDetails => {
    const therapist = store.profiles.find((p) => p.id === s.therapist_id);
    const client = store.clients.find((c) => c.id === s.client_id);
    const serviceType = store.serviceTypes.find((st) => st.id === s.service_type_id);
    const submitter = store.profiles.find((p) => p.id === s.submitted_by);
    const verifier = s.verified_by ? store.profiles.find((p) => p.id === s.verified_by) : null;

    return {
      ...s,
      therapist_name: therapist?.display_name ?? 'Terapis',
      client_name: client?.name ?? 'Klien',
      service_type_name: serviceType?.name ?? 'Layanan',
      submitted_by_name: submitter?.display_name ?? 'Pengirim',
      verified_by_name: verifier?.display_name ?? null,
    };
  };

  return {
    mode: 'demo',

    async signIn(email, password) {
      const store = loadDemoStore();
      const account = DEMO_ACCOUNTS.find(
        (acc) => acc.email.toLowerCase() === email.trim().toLowerCase() && acc.password === password,
      );
      if (!account) {
        throw new Error('Email atau kata sandi demo tidak cocok.');
      }
      const profile = store.profiles.find((p) => p.id === account.id);
      if (!profile || !profile.is_active) {
        throw new Error('Profil akun ini nonaktif. Hubungi admin.');
      }
      store.currentUserId = profile.id;
      saveDemoStore(store);
      return profile;
    },

    async signOut() {
      const store = loadDemoStore();
      store.currentUserId = null;
      saveDemoStore(store);
    },

    async getCurrentProfile() {
      const store = loadDemoStore();
      if (!store.currentUserId) return null;
      return store.profiles.find((p) => p.id === store.currentUserId && p.is_active) ?? null;
    },

    async listProfiles() {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role === 'admin') {
        return [...store.profiles];
      }
      return [me];
    },

    async updateProfile(id, patch) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat mengubah profil.');
      const target = store.profiles.find((p) => p.id === id);
      if (!target) throw new Error('Profil tidak ditemukan.');
      if (patch.display_name !== undefined) target.display_name = patch.display_name.trim();
      if (patch.is_active !== undefined) target.is_active = patch.is_active;
      target.updated_at = new Date().toISOString();
      saveDemoStore(store);
      return { ...target };
    },

    async listClients() {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role === 'admin') return [...store.clients];
      const assignedIds = new Set(
        store.assignments.filter((a) => a.therapist_id === me.id).map((a) => a.client_id),
      );
      const sessionClientIds = new Set(
        store.sessions.filter((s) => s.therapist_id === me.id).map((s) => s.client_id),
      );
      return store.clients.filter((c) => assignedIds.has(c.id) || sessionClientIds.has(c.id));
    },

    async createClient(name) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat menambah klien.');
      const ts = new Date().toISOString();
      const client: Client = {
        id: newDemoUuid(),
        name: name.trim(),
        is_active: true,
        created_at: ts,
        updated_at: ts,
      };
      store.clients.push(client);
      saveDemoStore(store);
      return client;
    },

    async updateClient(id, patch) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat mengubah klien.');
      const client = store.clients.find((c) => c.id === id);
      if (!client) throw new Error('Klien tidak ditemukan.');
      if (patch.name !== undefined) client.name = patch.name.trim();
      if (patch.is_active !== undefined) client.is_active = patch.is_active;
      client.updated_at = new Date().toISOString();
      saveDemoStore(store);
      return { ...client };
    },

    async listServiceTypes() {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role === 'admin') return [...store.serviceTypes];
      const sessionServiceIds = new Set(
        store.sessions.filter((s) => s.therapist_id === me.id).map((s) => s.service_type_id),
      );
      return store.serviceTypes.filter((st) => st.is_active || sessionServiceIds.has(st.id));
    },

    async createServiceType(name) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat menambah layanan.');
      const ts = new Date().toISOString();
      const srv: ServiceType = {
        id: newDemoUuid(),
        name: name.trim(),
        is_active: true,
        created_at: ts,
        updated_at: ts,
      };
      store.serviceTypes.push(srv);
      saveDemoStore(store);
      return srv;
    },

    async updateServiceType(id, patch) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat mengubah layanan.');
      const srv = store.serviceTypes.find((st) => st.id === id);
      if (!srv) throw new Error('Jenis layanan tidak ditemukan.');
      if (patch.name !== undefined) srv.name = patch.name.trim();
      if (patch.is_active !== undefined) srv.is_active = patch.is_active;
      srv.updated_at = new Date().toISOString();
      saveDemoStore(store);
      return { ...srv };
    },

    async listAssignments() {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role === 'admin') return [...store.assignments];
      return store.assignments.filter((a) => a.therapist_id === me.id);
    },

    async assignClient(therapistId, clientId) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat menugaskan klien.');
      const exists = store.assignments.some(
        (a) => a.therapist_id === therapistId && a.client_id === clientId,
      );
      if (!exists) {
        store.assignments.push({
          therapist_id: therapistId,
          client_id: clientId,
          created_at: new Date().toISOString(),
        });
        saveDemoStore(store);
      }
    },

    async unassignClient(therapistId, clientId) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin yang dapat melepas penugasan.');
      store.assignments = store.assignments.filter(
        (a) => !(a.therapist_id === therapistId && a.client_id === clientId),
      );
      saveDemoStore(store);
    },

    async listSessions(filter) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      let rows = store.sessions;
      if (me.role !== 'admin') {
        rows = rows.filter((s) => s.therapist_id === me.id);
      }
      if (filter?.startDate) {
        rows = rows.filter((s) => s.service_date >= filter.startDate!);
      }
      if (filter?.nextMonthStartDate) {
        rows = rows.filter((s) => s.service_date < filter.nextMonthStartDate!);
      }
      if (filter?.status) {
        rows = rows.filter((s) => s.status === filter.status);
      }
      if (filter?.therapistId) {
        rows = rows.filter((s) => s.therapist_id === filter.therapistId);
      }
      return rows
        .map((s) => hydrateSession(s, store))
        .sort((a, b) => b.service_date.localeCompare(a.service_date) || b.created_at.localeCompare(a.created_at));
    },

    async submitSession(input) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'terapis') {
        throw new Error('FORBIDDEN: Hanya terapis aktif yang dapat menginput sesi.');
      }

      // Idempotent check on UUID
      const existing = store.sessions.find((s) => s.id === input.id);
      if (existing) {
        if (existing.therapist_id !== me.id) {
          throw new Error('FORBIDDEN: Sesi tidak dapat diakses.');
        }
        return { session: { ...existing }, wasDuplicate: true };
      }

      const assigned = store.assignments.some(
        (a) => a.therapist_id === me.id && a.client_id === input.client_id,
      );
      if (!assigned) {
        throw new Error('Klien ini tidak ditugaskan kepada Anda.');
      }

      const client = store.clients.find((c) => c.id === input.client_id && c.is_active);
      if (!client) {
        throw new Error('Klien tidak aktif atau tidak ditemukan.');
      }

      const srv = store.serviceTypes.find((st) => st.id === input.service_type_id && st.is_active);
      if (!srv) {
        throw new Error('Jenis layanan tidak aktif atau tidak ditemukan.');
      }

      if (!Number.isInteger(input.duration_minutes) || input.duration_minutes <= 0) {
        throw new Error('Durasi sesi harus bilangan bulat positif (menit).');
      }

      const ts = new Date().toISOString();
      const record: SessionRecord = {
        id: input.id,
        therapist_id: me.id,
        client_id: input.client_id,
        service_type_id: input.service_type_id,
        service_date: input.service_date,
        duration_minutes: input.duration_minutes,
        status: 'pending',
        submitted_by: me.id,
        created_at: ts,
        updated_at: ts,
        updated_by: me.id,
        verified_by: null,
        verified_at: null,
      };
      store.sessions.push(record);
      saveDemoStore(store);
      return { session: { ...record }, wasDuplicate: false };
    },

    async correctSession(input) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin aktif yang dapat mengoreksi.');
      const row = store.sessions.find((s) => s.id === input.session_id);
      if (!row) throw new Error('SESSION_NOT_FOUND: Sesi tidak ditemukan.');
      if (row.status === 'verified') {
        throw new Error('SESSION_ALREADY_VERIFIED: Sesi terverifikasi bersifat hanya-baca.');
      }
      if (row.updated_at !== input.expected_updated_at) {
        throw new Error('SESSION_CONFLICT: Sesi telah berubah oleh pembaruan lain. Muat ulang sebelum melanjutkan.');
      }
      if (!Number.isInteger(input.duration_minutes) || input.duration_minutes <= 0) {
        throw new Error('Durasi sesi harus bilangan bulat positif.');
      }

      row.therapist_id = input.therapist_id;
      row.client_id = input.client_id;
      row.service_type_id = input.service_type_id;
      row.service_date = input.service_date;
      row.duration_minutes = input.duration_minutes;
      row.updated_at = new Date().toISOString();
      row.updated_by = me.id;
      saveDemoStore(store);
      return { ...row };
    },

    async verifySession(sessionId, expectedUpdatedAt) {
      const store = loadDemoStore();
      const me = requireActiveProfile(store);
      if (me.role !== 'admin') throw new Error('FORBIDDEN: Hanya admin aktif yang dapat memverifikasi.');
      const row = store.sessions.find((s) => s.id === sessionId);
      if (!row) throw new Error('SESSION_NOT_FOUND: Sesi tidak ditemukan.');
      if (row.status === 'verified') {
        throw new Error('SESSION_ALREADY_VERIFIED: Sesi sudah diverifikasi sebelumnya.');
      }
      if (row.updated_at !== expectedUpdatedAt) {
        throw new Error('SESSION_CONFLICT: Sesi telah berubah oleh pembaruan lain. Muat ulang sebelum memverifikasi.');
      }
      const ts = new Date().toISOString();
      row.status = 'verified';
      row.verified_by = me.id;
      row.verified_at = ts;
      row.updated_at = ts;
      row.updated_by = me.id;
      saveDemoStore(store);
      return { ...row };
    },

    resetDemoData() {
      const fresh = createInitialDemoState();
      saveDemoStore(fresh);
    },
  };
}

interface SupabaseSessionRow extends SessionRecord {
  therapist?: { display_name: string } | null;
  client?: { name: string } | null;
  service_type?: { name: string } | null;
  submitter?: { display_name: string } | null;
  verifier?: { display_name: string } | null;
}

export function createSupabaseDataService(client: SupabaseClient = supabase!): DataService {

  return {
    mode: 'supabase',

    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Gagal masuk ke Supabase Auth.');
      }

      const { data: profile, error: profileErr } = await client
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (profileErr || !profile) {
        await client.auth.signOut();
        throw new Error(
          'Akun berhasil masuk tetapi belum memiliki profil aktif di tabel profiles. Hubungi admin atau pengelola Supabase.',
        );
      }

      return profile as Profile;
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw new Error(error.message);
    },

    async getCurrentProfile() {
      const {
        data: { user },
      } = await client.auth.getUser();
      if (!user) return null;

      const { data: profile, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw new Error(error.message);
      return (profile as Profile | null) ?? null;
    },

    async listProfiles() {
      const query = client
        .from('profiles')
        .select('*')
        .order('display_name', { ascending: true }).order('id');
      return readAllRows<Profile>((from, to) => query.range(from, to));
    },

    async updateProfile(id, patch) {
      const { data, error } = await client
        .from('profiles')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Profile;
    },

    async listClients() {
      const query = client
        .from('clients')
        .select('*')
        .order('name', { ascending: true }).order('id');
      return readAllRows<Client>((from, to) => query.range(from, to));
    },

    async createClient(name) {
      const { data, error } = await client
        .from('clients')
        .insert({ name: name.trim(), is_active: true })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Client;
    },

    async updateClient(id, patch) {
      const { data, error } = await client
        .from('clients')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Client;
    },

    async listServiceTypes() {
      const query = client
        .from('service_types')
        .select('*')
        .order('name', { ascending: true }).order('id');
      return readAllRows<ServiceType>((from, to) => query.range(from, to));
    },

    async createServiceType(name) {
      const { data, error } = await client
        .from('service_types')
        .insert({ name: name.trim(), is_active: true })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as ServiceType;
    },

    async updateServiceType(id, patch) {
      const { data, error } = await client
        .from('service_types')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as ServiceType;
    },

    async listAssignments() {
      const query = client.from('therapist_clients').select('*').order('therapist_id').order('client_id');
      return readAllRows<TherapistClient>((from, to) => query.range(from, to));
    },

    async assignClient(therapistId, clientId) {
      const { error } = await client
        .from('therapist_clients')
        .insert({ therapist_id: therapistId, client_id: clientId });
      if (error && error.code !== '23505') throw new Error(error.message);
    },

    async unassignClient(therapistId, clientId) {
      const { error } = await client
        .from('therapist_clients')
        .delete()
        .eq('therapist_id', therapistId)
        .eq('client_id', clientId);
      if (error) throw new Error(error.message);
    },

    async listSessions(filter) {
      let query = client
        .from('sessions')
        .select(
          `
          *,
          therapist:profiles!sessions_therapist_id_fkey(display_name),
          client:clients(name),
          service_type:service_types(name),
          submitter:profiles!sessions_submitted_by_fkey(display_name),
          verifier:profiles!sessions_verified_by_fkey(display_name)
        `,
        )
        .order('service_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true });

      if (filter?.startDate) {
        query = query.gte('service_date', filter.startDate);
      }
      if (filter?.nextMonthStartDate) {
        query = query.lt('service_date', filter.nextMonthStartDate);
      }
      if (filter?.status) {
        query = query.eq('status', filter.status);
      }
      if (filter?.therapistId) {
        query = query.eq('therapist_id', filter.therapistId);
      }

      const data = await readAllRows<SupabaseSessionRow>((from, to) => query.range(from, to));

      return ((data ?? []) as SupabaseSessionRow[]).map((row) => ({
        id: row.id,
        therapist_id: row.therapist_id,
        client_id: row.client_id,
        service_type_id: row.service_type_id,
        service_date: row.service_date,
        duration_minutes: row.duration_minutes,
        status: row.status,
        submitted_by: row.submitted_by,
        created_at: row.created_at,
        updated_at: row.updated_at,
        updated_by: row.updated_by,
        verified_by: row.verified_by,
        verified_at: row.verified_at,
        therapist_name: row.therapist?.display_name ?? 'Terapis',
        client_name: row.client?.name ?? 'Klien',
        service_type_name: row.service_type?.name ?? 'Layanan',
        submitted_by_name: row.submitter?.display_name ?? 'Pengirim',
        verified_by_name: row.verifier?.display_name ?? null,
      }));
    },

    async submitSession(input) {
      const {
        data: { user },
      } = await client.auth.getUser();
      if (!user) throw new Error('Anda belum masuk.');

      // Retry can occur after an admin correction or master deactivation.
      // Read under caller RLS before revalidating the original insert payload.
      const { data: saved, error: savedError } = await client.from('sessions')
        .select('*').eq('id', input.id).maybeSingle();
      if (savedError) throw new Error(savedError.message);
      if (saved) return { session: saved as SessionRecord, wasDuplicate: true };

      const { data, error } = await client
        .from('sessions')
        .insert({
          id: input.id,
          therapist_id: user.id,
          client_id: input.client_id,
          service_type_id: input.service_type_id,
          service_date: input.service_date,
          duration_minutes: input.duration_minutes,
        })
        .select('*')
        .single();

      if (!error && data) {
        return { session: data as SessionRecord, wasDuplicate: false };
      }

      // Idempotent retry: primary key conflict (23505) -> read back existing row
      if (error && error.code === '23505') {
        const { data: existing, error: readErr } = await client
          .from('sessions')
          .select('*')
          .eq('id', input.id)
          .single();
        if (readErr || !existing) {
          throw new Error('Permintaan ganda terdeteksi, namun data sesi gagal dibaca kembali.');
        }
        return { session: existing as SessionRecord, wasDuplicate: true };
      }

      throw new Error(error?.message ?? 'Gagal menyimpan sesi.');
    },

    async correctSession(input) {
      const { data, error } = await client.rpc('admin_correct_session', {
        p_session_id: input.session_id,
        p_expected_updated_at: input.expected_updated_at,
        p_therapist_id: input.therapist_id,
        p_client_id: input.client_id,
        p_service_type_id: input.service_type_id,
        p_service_date: input.service_date,
        p_duration_minutes: input.duration_minutes,
      });

      if (error) throw new Error(error.message);
      return data as SessionRecord;
    },

    async verifySession(sessionId, expectedUpdatedAt) {
      const { data, error } = await client.rpc('admin_verify_session', {
        p_session_id: sessionId,
        p_expected_updated_at: expectedUpdatedAt,
      });

      if (error) throw new Error(error.message);
      return data as SessionRecord;
    },
  };
}

export const dataService: DataService = isSupabaseConfigured
  ? createSupabaseDataService()
  : isDemoEnabled ? createDemoDataService() : createSupabaseDataService();
