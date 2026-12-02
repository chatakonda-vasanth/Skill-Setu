import { readdir, readFile } from 'node:fs/promises';

const files = (await readdir('supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
if (files.length < 8) throw new Error('Expected the eight ordered Skill Setu migrations.');
for (const file of files) {
  const sql = await readFile(`supabase/migrations/${file}`, 'utf8');
  if (/service_role|SUPABASE_SERVICE_ROLE/i.test(sql)) throw new Error(`${file} contains a service-role reference.`);
  if (/create\s+policy\s+if\s+not\s+exists/i.test(sql)) throw new Error(`${file} uses unsupported CREATE POLICY IF NOT EXISTS syntax.`);
}
const phase3 = await readFile('supabase/migrations/003_phase3_marketplace.sql', 'utf8');
for (const required of ['worker_documents', 'job_private_locations', 'private_location_participant_read', 'private_location_customer_insert', 'private_location_customer_update', 'find_matching_workers', 'notifications', 'consume_rate_limit', 'worker-documents']) {
  if (!phase3.includes(required)) throw new Error(`Phase 3 migration is missing ${required}.`);
}
const phase4 = await readFile('supabase/migrations/004_phase4_customer_photos.sql', 'utf8');
for (const required of ['customer_photos', 'customer-photos', 'customer_photos_storage_read', 'expires_at']) {
  if (!phase4.includes(required)) throw new Error(`Phase 4 migration is missing ${required}.`);
}
const phase41 = await readFile('supabase/migrations/005_phase4_1_photo_lifecycle.sql', 'utf8');
for (const required of ['create_customer_job_with_photos', 'client_request_id', 'jobs_customer_client_request_idx', 'customer_id = auth.uid()', 'job_id = created_job.id', 'claim_expired_customer_photos', 'finalize_customer_photo_cleanup', 'retention_hold', 'job_id is null', 'expires_at < now()', 'for update skip locked', 'cleanup_claimed_at', 'customer_photo_cleanup_retry', 'customer_photo_cleanup_completed']) {
  if (!phase41.includes(required)) throw new Error(`Phase 4.1 migration is missing ${required}.`);
}
const phase5 = await readFile('supabase/migrations/006_phase4_step5_recommendations.sql', 'utf8');
for (const required of ['find_matching_workers', 'st_dwithin', 'service_radius_km', 'verification_expires_at', 'job_worker_preferences', 'select_recommended_worker', 'is_worker_eligible_for_job', 'distance_km', 'customer_worker_preference_selected', 'non_binding', 'submit_job_quote', 'auth.uid()', 'j.customer_id = auth.uid()', 'actor.role = \'worker\'', 'NOT j.safety_flag', 'w.is_available', 'w.verification_status = \'verified\'']) {
  if (!phase5.includes(required)) throw new Error(`Phase 4 Step 5 migration is missing ${required}.`);
}
const phase5Code = phase5.replace(/--[^\n]*/g, '');
if (/exact_address|phone\s+text|rating/i.test(phase5Code)) throw new Error('Phase 4 Step 5 matching migration must not return or store address, phone or rating data.');
const selectionFunction = phase5Code.match(/create\s+or\s+replace\s+function\s+public\.select_recommended_worker[\s\S]*?\$\$;/i)?.[0] ?? '';
if (!selectionFunction || /insert\s+into\s+public\.job_assignments/i.test(selectionFunction) || !/job_worker_preferences/i.test(selectionFunction)) throw new Error('Worker selection must only save a preference and never create an assignment.');
const phase51 = await readFile('supabase/migrations/007_phase4_step5_1_private_job_location.sql', 'utf8');
for (const required of ['auth.uid() IS NULL', "p.role = 'customer'", 'p_latitude < -90', 'p_longitude > 180', 'ON CONFLICT (customer_id, client_request_id)', 'job_private_locations(job_id, location, exact_address)', 'ON CONFLICT (job_id) DO UPDATE SET location', 'public.customer_photos', 'RAISE EXCEPTION', 'RETURNS public.jobs', "'Private service area'", 'GRANT EXECUTE']) {
  if (!phase51.includes(required)) throw new Error(`Phase 4 Step 5.1 migration is missing ${required}.`);
}
const jobInsert = phase51.match(/INSERT INTO public\.jobs[\s\S]*?RETURNING \* INTO created_job;/i)?.[0] ?? '';
if (!jobInsert || /\bp_locality\b/i.test(jobInsert)) throw new Error('Step 5.1 job creation must use a privacy-safe server-controlled locality label.');
if (/returns\s+table\s*\([^)]*(latitude|longitude|coordinates)/i.test(phase51)) throw new Error('Step 5.1 job creation RPC must not return exact coordinates.');
const phase53 = await readFile('supabase/migrations/008_phase4_step5_3_security_remediation.sql', 'utf8');
for (const required of [
  'job_private_addresses',
  'jobs_exact_address_must_be_private',
  'CHECK (exact_address IS NULL)',
  'Existing private address conflicts with jobs.exact_address',
  'protect_document_review_fields',
  'BEFORE INSERT OR UPDATE ON public.worker_documents',
  "NEW.status IS DISTINCT FROM 'pending'",
  'NEW.created_at = now()',
  'NEW.created_at IS DISTINCT FROM OLD.created_at',
  'reviewed_by IS NULL',
  'reviewed_at IS NULL',
  'rejection_reason IS NULL',
  'DROP POLICY IF EXISTS customer_photos_owner_update',
  'customer_photos_admin_update',
  'DROP POLICY IF EXISTS customer_photos_owner_delete',
  'customer_photos_admin_delete',
  'DROP POLICY IF EXISTS customer_photos_storage_delete ON storage.objects',
  'customer_photos_storage_delete ON storage.objects',
  'cp.storage_path = storage.objects.name',
  'cp.job_id IS NOT NULL',
  "split_part(storage_path, '/', 1) = auth.uid()::text",
  'cleanup_attempts = 0',
  'cleanup_claimed_at IS NULL',
  "expires_at <= now() + interval '24 hours'",
  'cleanup_attempts < 20',
  'ORDER BY cp.expires_at, cp.id',
  'ON CONFLICT (customer_id, client_request_id)',
  'DO NOTHING',
  'different job payload',
  'different private location',
  'different photo set',
  'already_associated_count + new_association_count <> requested_count',
  'Photo association changed concurrently',
  'PERFORM cp.id',
  'cp.cleanup_claimed_at IS NULL',
  'cp.expires_at > now()',
  'CASE WHEN cp.job_id IS NULL THEN now() + interval \'30 days\' ELSE cp.expires_at END',
  'FOR UPDATE',
  'REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated',
  'SET search_path = pg_catalog, public',
  'REVOKE ALL ON public.customer_photos FROM PUBLIC, anon',
  'GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_photos TO authenticated',
  'REVOKE ALL ON public.worker_documents FROM PUBLIC, anon',
  'GRANT SELECT, INSERT, UPDATE, DELETE ON public.worker_documents TO authenticated',
  "WHERE e.extname = 'postgis'",
  'has_schema_privilege',
  'PostGIS schema contains shadowing spatial functions',
  'ALTER FUNCTION public.find_matching_workers(uuid, numeric) SET search_path',
  'ALTER FUNCTION public.is_worker_eligible_for_job(uuid) SET search_path',
  'cannot be safely replayed',
]) {
  if (!phase53.includes(required)) throw new Error(`Phase 4 Step 5.3 migration is missing ${required}.`);
}
const addressCopy = phase53.indexOf('INSERT INTO public.job_private_addresses');
const addressClear = phase53.indexOf('UPDATE public.jobs SET exact_address = NULL');
if (addressCopy < 0 || addressClear <= addressCopy) throw new Error('Existing exact addresses must be preserved before clearing the broadly readable jobs column.');
const addressConflictGuard = phase53.match(/DO \$\$[\s\S]*?Existing private address conflicts with jobs\.exact_address[\s\S]*?\$\$;/i)?.[0] ?? '';
if (!addressConflictGuard || !/a\.exact_address IS DISTINCT FROM j\.exact_address/i.test(addressConflictGuard) || phase53.indexOf(addressConflictGuard) > addressCopy) {
  throw new Error('Step 5.3 must abort before address migration if an existing private value conflicts with the legacy jobs value.');
}
const photoCreate = phase53.match(/CREATE OR REPLACE FUNCTION public\.create_customer_job_with_photos\([\s\S]*?\n\$\$;/i)?.[0] ?? '';
if (!photoCreate || !/ON CONFLICT \(customer_id, client_request_id\)[\s\S]*?DO NOTHING/i.test(photoCreate) || !/FOR UPDATE/i.test(photoCreate)) throw new Error('Step 5.3 job creation must resolve the unique request race and lock replayed rows.');
if (!/ST_X\(existing_location::geometry\)[\s\S]*?different private location/i.test(photoCreate)) throw new Error('Step 5.3 job creation must reject changed-coordinate replays.');
if (!/expires_at = CASE WHEN cp\.job_id IS NULL THEN now\(\) \+ interval '30 days' ELSE cp\.expires_at END/i.test(photoCreate)) throw new Error('Step 5.3 retries must not refresh photo retention.');
if (!/PERFORM cp\.id[\s\S]*?FOR UPDATE/i.test(photoCreate) || !/already_associated_count \+ new_association_count <> requested_count/i.test(photoCreate)) {
  throw new Error('Step 5.3 photo association must lock eligible rows and fail atomically if a concurrent change prevents the full requested set.');
}
if (!/existing_photo_paths IS DISTINCT FROM requested_photo_paths/i.test(photoCreate)) throw new Error('Step 5.3 retries must reject a changed photo set.');
if (!/CREATE POLICY customer_photos_admin_delete[\s\S]*?FOR DELETE USING \(public\.is_admin\(\)\)/i.test(phase53)) throw new Error('Only administrators may directly delete customer photo metadata.');
const cleanup = phase53.match(/CREATE OR REPLACE FUNCTION public\.claim_expired_customer_photos\([\s\S]*?\n\$\$;/i)?.[0] ?? '';
if (!cleanup || !/cleanup_attempts < 20[\s\S]*?LIMIT/i.test(cleanup)) throw new Error('Cleanup must filter exhausted photos before applying its batch limit.');
for (const functionName of ['select_recommended_worker', 'submit_job_quote']) {
  const fn = phase53.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${functionName}\\([\\s\\S]*?\\n\\$\\$;`, 'i'))?.[0] ?? '';
  if (!fn || !/FROM public\.jobs[\s\S]*?FOR UPDATE/i.test(fn)) throw new Error(`${functionName} must serialize on the job row.`);
}
const jobInsert53 = photoCreate.match(/INSERT INTO public\.jobs[\s\S]*?RETURNING \* INTO created_job;/i)?.[0] ?? '';
if (!jobInsert53 || /\bp_locality\b/i.test(jobInsert53)) throw new Error('Step 5.3 job creation must keep the server-controlled public locality.');
console.log(`Migration contract checks passed for ${files.join(', ')}.`);
