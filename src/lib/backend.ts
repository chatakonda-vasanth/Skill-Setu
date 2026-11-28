import type { AuthChangeEvent, RealtimeChannel, Session, SupabaseClient } from '@supabase/supabase-js';
import type { Language, ServiceJob } from './domain';
import { supabase } from './supabase';

export type AppRole = 'customer' | 'worker' | 'admin';

export type Profile = {
  id: string;
  role: AppRole;
  display_name: string;
  phone: string | null;
  preferred_language: Language;
};

export type BackendResult<T> = { data: T; error: null } | { data: null; error: Error };

function unavailable<T>(): BackendResult<T> {
  return { data: null, error: new Error('Supabase is not configured. Local device mode remains active.') };
}

function clientOrError(): BackendResult<SupabaseClient> {
  return supabase ? { data: supabase, error: null } : unavailable();
}

function result<T>(data: T, error: { message: string } | null): BackendResult<T> {
  return error ? { data: null, error: new Error(error.message) } : { data, error: null };
}

export async function getSession(): Promise<BackendResult<Session | null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.auth.getSession();
  return result(response.data.session, response.error);
}

export async function signInWithOtp(phone: string): Promise<BackendResult<{ message: string }>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const normalized = phone.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) return { data: null, error: new Error('Use an international phone number such as +919876543210.') };
  const response = await client.data.auth.signInWithOtp({ phone: normalized, options: { shouldCreateUser: true } });
  return response.error ? { data: null, error: new Error(response.error.message) } : { data: { message: 'OTP sent by the configured Supabase provider.' }, error: null };
}

export async function verifyOtp(phone: string, token: string): Promise<BackendResult<Session>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (!/^\d{6}$/.test(token.trim())) return { data: null, error: new Error('Enter the six-digit OTP.') };
  const response = await client.data.auth.verifyOtp({ phone: phone.trim(), token: token.trim(), type: 'sms' });
  return response.data.session ? { data: response.data.session, error: null } : { data: null, error: new Error(response.error?.message ?? 'OTP verification failed.') };
}

export async function signOut(): Promise<BackendResult<null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.auth.signOut();
  return result(null, response.error);
}

export function onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): { unsubscribe: () => void } {
  if (!supabase) return { unsubscribe: () => undefined };
  const { data } = supabase.auth.onAuthStateChange(callback);
  return { unsubscribe: () => data.subscription.unsubscribe() };
}

export async function getCurrentProfile(): Promise<BackendResult<Profile | null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.from('profiles').select('id, role, display_name, phone, preferred_language').maybeSingle();
  return result(response.data as Profile | null, response.error);
}

export async function upsertCustomerProfile(input: { displayName: string; preferredLanguage: Language }): Promise<BackendResult<Profile>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const session = await client.data.auth.getSession();
  const userId = session.data.session?.user.id;
  if (!userId) return { data: null, error: new Error('Sign in before creating a profile.') };
  const response = await client.data.from('profiles').upsert({ id: userId, display_name: input.displayName.trim(), preferred_language: input.preferredLanguage, role: 'customer' }, { onConflict: 'id' }).select('id, role, display_name, phone, preferred_language').single();
  return result(response.data as Profile, response.error);
}

export async function createJob(input: { trade: string; issue: string; urgency: 'Normal' | 'High'; language: Language; safetyFlag: boolean; safetyReasons: string[]; locality: string }): Promise<BackendResult<ServiceJob>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.from('jobs').insert({ trade: input.trade, issue: input.issue.trim(), urgency: input.urgency, language: input.language, safety_flag: input.safetyFlag, safety_reasons: input.safetyReasons, locality: input.locality.trim(), status: input.safetyFlag ? 'safety_escalated' : 'searching' }).select('*').single();
  if (response.error) return { data: null, error: new Error(response.error.message) };
  return { data: mapJob(response.data), error: null };
}

export async function listCustomerJobs(): Promise<BackendResult<ServiceJob[]>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.from('jobs').select('*').order('created_at', { ascending: false });
  return response.error ? { data: null, error: new Error(response.error.message) } : { data: (response.data ?? []).map(mapJob), error: null };
}

export async function listEligibleWorkerJobs(): Promise<BackendResult<ServiceJob[]>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.from('jobs').select('*').eq('status', 'searching').order('created_at', { ascending: false });
  return response.error ? { data: null, error: new Error(response.error.message) } : { data: (response.data ?? []).map(mapJob), error: null };
}

export async function cancelJob(jobId: string): Promise<BackendResult<null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.rpc('cancel_job', { p_job_id: jobId });
  return result(null, response.error);
}

export async function submitQuote(jobId: string, amount: number): Promise<BackendResult<{ id: string }>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (!Number.isInteger(amount) || amount < 0 || amount > 100000) return { data: null, error: new Error('Quote must be an integer between ₹0 and ₹100,000.') };
  const response = await client.data.rpc('submit_job_quote', { p_job_id: jobId, p_amount: amount });
  return result(response.data as { id: string }, response.error);
}

export async function acceptJob(jobId: string, quoteId: string): Promise<BackendResult<null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.rpc('accept_job', { p_job_id: jobId, p_quote_id: quoteId });
  return result(null, response.error);
}

export function subscribeToJob(jobId: string, callback: (job: ServiceJob) => void): { unsubscribe: () => void } {
  const client = supabase;
  if (!client) return { unsubscribe: () => undefined };
  const channel: RealtimeChannel = client.channel(`job:${jobId}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'jobs', filter: `id=eq.${jobId}` }, (payload) => callback(mapJob(payload.new)));
  void channel.subscribe();
  return { unsubscribe: () => { void client.removeChannel(channel); } };
}

function mapJob(row: Record<string, unknown>): ServiceJob {
  return {
    id: String(row.id),
    createdAt: String(row.created_at),
    trade: String(row.trade),
    issue: String(row.issue),
    urgency: row.urgency === 'High' ? 'High' : 'Normal',
    language: String(row.language),
    status: row.status as ServiceJob['status'],
    safetyFlag: Boolean(row.safety_flag),
    safetyReasons: Array.isArray(row.safety_reasons) ? row.safety_reasons as ServiceJob['safetyReasons'] : [],
    locality: String(row.locality),
    inputSource: 'manual',
    classificationSource: 'manual',
  };
}