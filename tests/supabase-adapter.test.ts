import { createClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import { createSupabaseDataService } from '../src/services/dataService';

function setup(responses: unknown[]) {
  const requests: {url: string; body: unknown; method: string}[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null, method: init?.method ?? 'GET'});
    return new Response(JSON.stringify(responses.shift()), {status: 200, headers: {'Content-Type': 'application/json'}});
  });
  const client = createClient('https://test.supabase.co', 'public-test-key', {
    global: {fetch}, auth: {persistSession: false, autoRefreshToken: false},
  });
  vi.spyOn(client.auth, 'getUser').mockResolvedValue({data: {user: {id: 'therapist-a'}}, error: null} as never);
  return {service: createSupabaseDataService(client), requests, client};
}
const input = {id: 'session-1', client_id: 'client-1', service_type_id: 'service-1', service_date: '2026-11-20', duration_minutes: 30};

it('uses Auth login then loads the active profile', async () => {
  const profile = {id: 'therapist-a', role: 'terapis', is_active: true};
  const {service, client, requests} = setup([profile]);
  const login = vi.spyOn(client.auth, 'signInWithPassword').mockResolvedValue({data: {user: {id: profile.id}}, error: null} as never);
  expect(await service.signIn(' a@example.com ', 'test-only')).toEqual(profile);
  expect(login).toHaveBeenCalledWith({email: 'a@example.com', password: 'test-only'});
  expect(requests[0].url).toContain('is_active=eq.true');
});

it('inserts authenticated therapist and business columns only, leaving audit to DB', async () => {
  const {service, requests} = setup([null, {...input, status: 'pending'}]);
  expect((await service.submitSession(input)).wasDuplicate).toBe(false);
  expect(requests[1].body).toEqual({...input, therapist_id: 'therapist-a'});
  expect(requests[1].method).toBe('POST');
});

it('retry reads corrected server result without overwriting or reinserting it', async () => {
  const saved = {...input, duration_minutes: 25, status: 'verified'};
  const {service, requests} = setup([saved]);
  expect(await service.submitSession(input)).toEqual({session: saved, wasDuplicate: true});
  expect(requests).toHaveLength(1);
  expect(requests[0].method).toBe('GET');
});

it('passes the exact server version to correction and verification RPCs', async () => {
  const {service, requests} = setup([{}, {}]);
  const version = '2026-12-02T01:00:00.123456+00:00';
  await service.correctSession({session_id: input.id, expected_updated_at: version,
    therapist_id: 'therapist-a', client_id: input.client_id, service_type_id: input.service_type_id,
    service_date: input.service_date, duration_minutes: 25});
  await service.verifySession(input.id, version);
  expect(requests[0].url).toContain('/rpc/admin_correct_session');
  expect(requests[0].body).toMatchObject({p_expected_updated_at: version, p_duration_minutes: 25});
  expect(requests[1].url).toContain('/rpc/admin_verify_session');
  expect(requests[1].body).toEqual({p_session_id: input.id, p_expected_updated_at: version});
});
