import type { AuthChangeEvent, RealtimeChannel, Session, SupabaseClient } from '@supabase/supabase-js';
import type { Language, ServiceJob } from './domain';
import { supabase } from './supabase';
import { buildWorkerRecommendations } from './recommendations';
import type { WorkerRecommendation } from './recommendations';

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

export async function createJobWithPhotos(input: { clientRequestId: string; trade: string; issue: string; urgency: 'Normal' | 'High'; language: Language; safetyFlag: boolean; safetyReasons: string[]; locality: string; photoPaths: string[] }): Promise<BackendResult<ServiceJob>> {
  if (!/^[0-9a-f-]{36}$/i.test(input.clientRequestId) || input.photoPaths.length > 3) return { data: null, error: new Error('The photo job request is invalid.') };
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.rpc('create_customer_job_with_photos', { p_request_id: input.clientRequestId, p_trade: input.trade, p_issue: input.issue.trim(), p_urgency: input.urgency, p_language: input.language, p_safety_flag: input.safetyFlag, p_safety_reasons: input.safetyReasons, p_locality: input.locality.trim(), p_photo_paths: input.photoPaths });
  return response.error ? { data: null, error: new Error(response.error.message) } : { data: mapJob(response.data as Record<string, unknown>), error: null };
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

export async function uploadWorkerDocument(input: { workerId: string; documentType: 'government_id' | 'trade_certificate' | 'selfie' | 'address_proof'; file: File }): Promise<BackendResult<{ id: string; path: string }>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (input.file.size > 10 * 1024 * 1024) return { data: null, error: new Error('Document must be 10 MB or smaller.') };
  if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(input.file.type)) return { data: null, error: new Error('Use a JPG, PNG, WEBP or PDF document.') };
  const session = await client.data.auth.getSession();
  if (session.data.session?.user.id !== input.workerId) return { data: null, error: new Error('You may upload documents only for your own worker profile.') };
  const path = `${input.workerId}/${crypto.randomUUID()}-${input.file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const upload = await client.data.storage.from('worker-documents').upload(path, input.file, { upsert: false, contentType: input.file.type });
  if (upload.error) return { data: null, error: new Error(upload.error.message) };
  const record = await client.data.from('worker_documents').insert({ worker_id: input.workerId, document_type: input.documentType, storage_path: path }).select('id, storage_path').single();
  if (record.error) { await client.data.storage.from('worker-documents').remove([path]); return { data: null, error: new Error(record.error.message) }; }
  return { data: { id: String(record.data.id), path: String(record.data.storage_path) }, error: null };
}

export async function verifyCustomerPhotoBucket(): Promise<BackendResult<true>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.storage.from('customer-photos').list('', { limit: 1 });
  return response.error ? { data: null, error: new Error('Private customer photo storage is unavailable or not configured.') } : { data: true, error: null };
}

export async function uploadCustomerPhoto(file: File): Promise<BackendResult<{ path: string }>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (file.size > 8 * 1024 * 1024) return { data: null, error: new Error('Photo must be 8 MB or smaller.') };
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return { data: null, error: new Error('Use a JPG, PNG or WEBP image.') };
  const session = await client.data.auth.getSession();
  const userId = session.data.session?.user.id;
  if (!userId) return { data: null, error: new Error('Sign in before uploading a customer photo.') };
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.slice('image/'.length);
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const bucket = await verifyCustomerPhotoBucket();
  if (bucket.error) return { data: null, error: bucket.error };
  const upload = await client.data.storage.from('customer-photos').upload(path, file, { upsert: false, contentType: file.type });
  if (upload.error) return { data: null, error: new Error('Photo upload failed. Nothing was saved.') };
  const record = await client.data.from('customer_photos').insert({ customer_id: userId, storage_path: path, mime_type: file.type, byte_size: file.size }).select('storage_path').single();
  if (record.error) { await client.data.storage.from('customer-photos').remove([path]); return { data: null, error: new Error('Photo metadata could not be saved. The upload was removed.') }; }
  return { data: { path: String(record.data.storage_path) }, error: null };
}

export async function removeCustomerPhoto(path: string): Promise<BackendResult<null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const session = await client.data.auth.getSession();
  const userId = session.data.session?.user.id;
  if (!userId || !path.startsWith(`${userId}/`) || path.includes('..')) return { data: null, error: new Error('You may remove only your own customer photos.') };
  const response = await client.data.storage.from('customer-photos').remove([path]);
  return response.error ? { data: null, error: new Error('Photo cleanup failed.') } : { data: null, error: null };
}

export async function cleanupExpiredCustomerPhotos(limit = 50): Promise<BackendResult<{ claimed: number; deleted: number }>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const claimed = await client.data.rpc('claim_expired_customer_photos', { p_limit: Math.max(1, Math.min(200, Math.floor(limit))) });
  if (claimed.error) return { data: null, error: new Error(claimed.error.message) };
  let deleted = 0;
  for (const item of (claimed.data ?? []) as Array<{ id: string; storage_path: string }>) {
    const removed = await client.data.storage.from('customer-photos').remove([item.storage_path]);
    const finalized = await client.data.rpc('finalize_customer_photo_cleanup', { p_photo_id: item.id, p_deleted: !removed.error });
    if (!finalized.error && finalized.data === true) deleted += 1;
  }
  return { data: { claimed: (claimed.data ?? []).length, deleted }, error: null };
}

export async function createPrivateDocumentUrl(path: string, expiresInSeconds = 300): Promise<BackendResult<string>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (!path || path.includes('..')) return { data: null, error: new Error('Invalid private document path.') };
  const response = await client.data.storage.from('worker-documents').createSignedUrl(path, expiresInSeconds);
  return response.error ? { data: null, error: new Error(response.error.message) } : { data: response.data.signedUrl, error: null };
}

export async function reviewWorkerDocument(documentId: string, status: 'approved' | 'rejected' | 'expired', rejectionReason?: string): Promise<BackendResult<null>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.from('worker_documents').update({ status, reviewed_by: (await client.data.auth.getUser()).data.user?.id, reviewed_at: new Date().toISOString(), rejection_reason: rejectionReason?.trim() || null }).eq('id', documentId);
  return result(null, response.error);
}

export async function findMatchingWorkers(jobId: string, requestedCategory: string, radiusKm?: number): Promise<BackendResult<WorkerRecommendation[]>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return { data: null, error: new Error('The job identifier is invalid.') };
  const response = await client.data.rpc('find_matching_workers', { p_job_id: jobId, p_radius_km: radiusKm ?? null });
  if (response.error) return { data: null, error: new Error(response.error.message) };
  return { data: buildWorkerRecommendations(response.data, requestedCategory), error: null };
}

export async function selectRecommendedWorker(jobId: string, workerId: string): Promise<BackendResult<true>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  if (!/^[0-9a-f-]{36}$/i.test(jobId) || !/^[0-9a-f-]{36}$/i.test(workerId)) return { data: null, error: new Error('The job or worker identifier is invalid.') };
  const response = await client.data.rpc('select_recommended_worker', { p_job_id: jobId, p_worker_id: workerId });
  if (response.error) return { data: null, error: new Error(response.error.message) };
  return response.data === true ? { data: true, error: null } : { data: null, error: new Error('Worker preference was not saved.') };
}

export async function enqueueNotification(input: { recipientId: string; jobId: string; channel: 'sms' | 'ivr' | 'in_app'; templateKey: string; payload: Record<string, unknown>; idempotencyKey: string }): Promise<BackendResult<{ id: string; status: string }>> {
  const client = clientOrError();
  if (client.error) return { data: null, error: client.error };
  const response = await client.data.rpc('enqueue_notification', { p_recipient_id: input.recipientId, p_job_id: input.jobId, p_channel: input.channel, p_template_key: input.templateKey, p_payload: input.payload, p_idempotency_key: input.idempotencyKey });
  return response.error ? { data: null, error: new Error(response.error.message) } : { data: { id: String(response.data.id), status: String(response.data.status) }, error: null };
}

export function subscribeToJob(jobId: string, callback: (job: ServiceJob) => void): { unsubscribe: () => void } {
  const client = supabase;
  if (!client) return { unsubscribe: () => undefined };
  let lastEvent = '';
  const channel: RealtimeChannel = client.channel(`job:${jobId}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'jobs', filter: `id=eq.${jobId}` }, (payload) => {
    const eventKey = `${payload.commit_timestamp ?? ''}:${JSON.stringify(payload.new)}`;
    if (eventKey === lastEvent) return;
    lastEvent = eventKey;
    callback(mapJob(payload.new));
  });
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
