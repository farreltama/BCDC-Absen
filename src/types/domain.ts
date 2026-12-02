export type UserRole = 'admin' | 'terapis';

export type SessionStatus = 'pending' | 'verified';

export interface Profile {
  id: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceType {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TherapistClient {
  therapist_id: string;
  client_id: string;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  therapist_id: string;
  client_id: string;
  service_type_id: string;
  service_date: string; // YYYY-MM-DD
  duration_minutes: number;
  status: SessionStatus;
  submitted_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string;
  verified_by: string | null;
  verified_at: string | null;
}

export interface SessionWithDetails extends SessionRecord {
  therapist_name: string;
  client_name: string;
  service_type_name: string;
  submitted_by_name: string;
  verified_by_name: string | null;
}

export interface SubmitSessionInput {
  id: string; // Client-generated UUID for idempotency
  client_id: string;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
}

export interface CorrectSessionInput {
  session_id: string;
  expected_updated_at: string;
  therapist_id: string;
  client_id: string;
  service_type_id: string;
  service_date: string;
  duration_minutes: number;
}

export interface TherapistRecapRow {
  therapist_id: string;
  therapist_name: string;
  session_count: number;
  total_minutes: number;
  unique_client_count: number;
}

export interface MonthlyRecapSummary {
  year: number;
  month: number; // 1-12
  verified_session_count: number;
  verified_total_minutes: number;
  pending_session_count: number;
  therapist_rows: TherapistRecapRow[];
}

export interface RecapDetailFilter {
  year: number;
  month: number;
  status: SessionStatus;
  therapist_id?: string;
  client_id?: string;
  group_by_client?: boolean;
  title: string;
}
