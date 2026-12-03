import { readdir, readFile } from 'node:fs/promises';

const files = (await readdir('supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
const expectedFiles = [
  '20261202120001_skillsetu_core.sql',
  '20261202120002_phase2_security.sql',
  '20261202120003_phase3_marketplace.sql',
  '20261202120004_phase4_customer_photos.sql',
  '20261202120005_phase4_1_photo_lifecycle.sql',
  '20261202120006_phase4_step5_recommendations.sql',
  '20261202120007_phase4_step5_1_private_job_location.sql',
  '20261202120008_phase4_step5_3_security_remediation.sql',
];
if (JSON.stringify(files) !== JSON.stringify(expectedFiles)) throw new Error(`Migration filenames/order mismatch: ${files.join(', ')}`);
if (files.some((file) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(file))) throw new Error('Migration filenames must use YYYYMMDDHHMMSS_name.sql.');
for (const file of files) {
  const sql = await readFile(`supabase/migrations/${file}`, 'utf8');
  if (/service_role|SUPABASE_SERVICE_ROLE/i.test(sql)) throw new Error(`${file} contains a service-role reference.`);
  if (/create\s+policy\s+if\s+not\s+exists/i.test(sql)) throw new Error(`${file} uses unsupported CREATE POLICY IF NOT EXISTS syntax.`);
  if (/drop\s+policy\s+(?:if\s+exists\s+)?[a-z_][a-z0-9_]*\s*;/i.test(sql)) throw new Error(`${file} contains DROP POLICY without its required ON table clause.`);
}
const core = await readFile('supabase/migrations/20261202120001_skillsetu_core.sql', 'utf8');
const phase3 = await readFile('supabase/migrations/20261202120003_phase3_marketplace.sql', 'utf8');
for (const required of ['worker_documents', 'job_private_locations', 'private_location_participant_read', 'private_location_customer_insert', 'private_location_customer_update', 'find_matching_workers', 'notifications', 'consume_rate_limit', 'worker-documents']) {
  if (!phase3.includes(required)) throw new Error(`Phase 3 migration is missing ${required}.`);
}
const phase4 = await readFile('supabase/migrations/20261202120004_phase4_customer_photos.sql', 'utf8');
for (const required of ['customer_photos', 'customer-photos', 'customer_photos_storage_read', 'expires_at']) {
  if (!phase4.includes(required)) throw new Error(`Phase 4 migration is missing ${required}.`);
}
const phase41 = await readFile('supabase/migrations/20261202120005_phase4_1_photo_lifecycle.sql', 'utf8');
for (const required of ['create_customer_job_with_photos', 'client_request_id', 'jobs_customer_client_request_idx', 'customer_id = auth.uid()', 'job_id = created_job.id', 'claim_expired_customer_photos', 'finalize_customer_photo_cleanup', 'retention_hold', 'job_id is null', 'expires_at < now()', 'for update skip locked', 'cleanup_claimed_at', 'customer_photo_cleanup_retry', 'customer_photo_cleanup_completed']) {
  if (!phase41.includes(required)) throw new Error(`Phase 4.1 migration is missing ${required}.`);
}
const phase5 = await readFile('supabase/migrations/20261202120006_phase4_step5_recommendations.sql', 'utf8');
for (const required of ['find_matching_workers', 'st_dwithin', 'service_radius_km', 'verification_expires_at', 'job_worker_preferences', 'select_recommended_worker', 'is_worker_eligible_for_job', 'distance_km', 'customer_worker_preference_selected', 'non_binding', 'submit_job_quote', 'auth.uid()', 'j.customer_id = auth.uid()', 'actor.role = \'worker\'', 'NOT j.safety_flag', 'w.is_available', 'w.verification_status = \'verified\'']) {
  if (!phase5.includes(required)) throw new Error(`Phase 4 Step 5 migration is missing ${required}.`);
}
const phase5Code = phase5.replace(/--[^\n]*/g, '');
if (/exact_address|phone\s+text|rating/i.test(phase5Code)) throw new Error('Phase 4 Step 5 matching migration must not return or store address, phone or rating data.');
const selectionFunction = phase5Code.match(/create\s+or\s+replace\s+function\s+public\.select_recommended_worker[\s\S]*?\$\$;/i)?.[0] ?? '';
if (!selectionFunction || /insert\s+into\s+public\.job_assignments/i.test(selectionFunction) || !/job_worker_preferences/i.test(selectionFunction)) throw new Error('Worker selection must only save a preference and never create an assignment.');
const phase51 = await readFile('supabase/migrations/20261202120007_phase4_step5_1_private_job_location.sql', 'utf8');
for (const required of ['auth.uid() IS NULL', "p.role = 'customer'", 'p_latitude < -90', 'p_longitude > 180', 'ON CONFLICT (customer_id, client_request_id)', 'job_private_locations(job_id, location, exact_address)', 'ON CONFLICT (job_id) DO UPDATE SET location', 'public.customer_photos', 'RAISE EXCEPTION', 'RETURNS public.jobs', "'Private service area'", 'GRANT EXECUTE']) {
  if (!phase51.includes(required)) throw new Error(`Phase 4 Step 5.1 migration is missing ${required}.`);
}
const jobInsert = phase51.match(/INSERT INTO public\.jobs[\s\S]*?RETURNING \* INTO created_job;/i)?.[0] ?? '';
if (!jobInsert || /\bp_locality\b/i.test(jobInsert)) throw new Error('Step 5.1 job creation must use a privacy-safe server-controlled locality label.');
if (/returns\s+table\s*\([^)]*(latitude|longitude|coordinates)/i.test(phase51)) throw new Error('Step 5.1 job creation RPC must not return exact coordinates.');
const phase53 = await readFile('supabase/migrations/20261202120008_phase4_step5_3_security_remediation.sql', 'utf8');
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
  'REVOKE ALL ON TABLE public.customer_photos FROM PUBLIC, anon',
  'GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_photos TO authenticated',
  'REVOKE ALL ON TABLE public.worker_documents FROM PUBLIC, anon',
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


// Step 5.4.5 compatibility/security regression contracts.
const phase2 = await readFile('supabase/migrations/20261202120002_phase2_security.sql', 'utf8');
const phase4Code = await readFile('supabase/migrations/20261202120004_phase4_customer_photos.sql', 'utf8');
const phase41Code = await readFile('supabase/migrations/20261202120005_phase4_1_photo_lifecycle.sql', 'utf8');
const compatPhase5 = await readFile('supabase/migrations/20261202120006_phase4_step5_recommendations.sql', 'utf8');
const compatPhase51 = await readFile('supabase/migrations/20261202120007_phase4_step5_1_private_job_location.sql', 'utf8');
const compatPhase53 = await readFile('supabase/migrations/20261202120008_phase4_step5_3_security_remediation.sql', 'utf8');
if (!/create extension if not exists postgis with schema extensions/i.test(core)) throw new Error('PostGIS must be installed in extensions in migration 001.');
if (!/n\.nspname\s*=\s*'extensions'/i.test(core)) throw new Error('Migration 001 must reject an existing PostGIS extension outside extensions.');
if (!/work_location\s+extensions\.geography\s*\(point,\s*4326\)/i.test(core)) throw new Error('Core geography column must resolve explicitly from extensions.');
if (!/worker_profiles_location_idx[\s\S]*?using gist\s*\(work_location\)/i.test(core)) throw new Error('Core worker geography must retain its GiST index.');
for (const [label, sql] of [['003', phase3], ['006', compatPhase5], ['007', compatPhase51]]) {
  const code = sql.replace(/--[^\n]*/g, '');
  if (/\b(?<!\.)st_(?:distance|dwithin|setsrid|makepoint|x|y)\s*\(/i.test(code)) throw new Error(`${label} contains an unqualified PostGIS function call.`);
  if (/::\s*geography\b|\sgeography\s*\(point/i.test(code) && !/extensions\.geography/i.test(code)) throw new Error(`${label} has an unqualified geography type.`);
}
if (!/location\s+extensions\.geography\s*\(point,\s*4326\)/i.test(phase3) || !/job_private_locations_geo_idx[\s\S]*?using gist\s*\(location\)/i.test(phase3)) throw new Error('Phase 3 private geography must use extensions and retain its GiST index.');
if ((phase3.match(/owner_id\s*=\s*\(select auth\.uid\(\)::text\)/gi) ?? []).length !== 3) throw new Error('All three worker-document Storage owner comparisons must use the Auth UUID text form.');
const rateLimit = phase3.match(/create or replace function public\.consume_rate_limit\([\s\S]*?\n\$\$;/i)?.[0] ?? '';
const windowGuard = rateLimit.indexOf("if p_window_seconds is null or p_window_seconds < 1");
const division = rateLimit.indexOf('started := to_timestamp(');
if (!rateLimit || windowGuard < 0 || division < 0 || windowGuard > division || !/raise exception 'p_window_seconds must be at least 1'/i.test(rateLimit)) throw new Error('Rate-limit window must be validated with an explicit error before any division.');
for (const [label, sql] of [['003', phase3], ['008', compatPhase53]]) {
  const trigger = sql.match(/create or replace function public\.protect_document_review_fields\([\s\S]*?\n\$\$;/i)?.[0] ?? '';
  if (!/tg_op\s*=\s*'INSERT'/i.test(trigger) || !/new\.status is distinct from 'pending'/i.test(trigger) || !/new\.reviewed_by is not null/i.test(trigger) || !/new\.reviewed_at is not null/i.test(trigger) || !/new\.rejection_reason is not null/i.test(trigger)) throw new Error(`${label} must force every new worker document to start pending and unreviewed.`);
  if (!/new\.status is distinct from old\.status/i.test(trigger) || !/new\.reviewed_by is distinct from old\.reviewed_by/i.test(trigger) || !/new\.reviewed_at is distinct from old\.reviewed_at/i.test(trigger) || !/new\.rejection_reason is distinct from old\.rejection_reason/i.test(trigger)) throw new Error(`${label} must prevent non-admin review-field changes on update.`);
  if (!/before insert or update on public\.worker_documents/i.test(sql)) throw new Error(`${label} review trigger must cover INSERT and UPDATE.`);
  if (!/status = 'pending'[\s\S]*?reviewed_by is null[\s\S]*?reviewed_at is null/i.test(sql)) throw new Error(`${label} worker-document insert policy must require pending/unreviewed state.`);
}
const grantsDoc = await readFile('supabase/GRANTS_CONTRACT.md', 'utf8');
for (const required of ['public.profiles', 'public.worker_profiles', 'public.jobs', 'public.job_assignments', 'public.job_quotes', 'public.job_status_history', 'public.audit_logs', 'public.job_private_locations', 'public.worker_documents', 'public.worker_verification_history', 'public.notifications', 'public.rate_limit_buckets', 'public.customer_photos', 'public.job_worker_preferences', 'public.job_private_addresses', 'service_role']) {
  if (!grantsDoc.includes(required)) throw new Error(`Grant contract is missing ${required}.`);
}
const everyMigration = [core, phase2, phase3, phase4Code, phase41Code, compatPhase5, compatPhase51, compatPhase53].join('\n');
if (/grant\s+all\s+on\s+(?:all\s+)?(?:tables|table)|alter\s+default\s+privileges/i.test(everyMigration)) throw new Error('Blanket table grants/default ACLs are not allowed by the approved grant contract.');
for (const [table, migration] of [
  ['profiles', core], ['worker_profiles', core], ['jobs', core], ['job_assignments', core], ['job_quotes', core],
  ['job_status_history', core], ['audit_logs', core], ['job_private_locations', phase3], ['worker_documents', phase3],
  ['worker_verification_history', phase3], ['notifications', phase3], ['rate_limit_buckets', phase3],
  ['customer_photos', phase4Code], ['job_worker_preferences', compatPhase5], ['job_private_addresses', compatPhase53],
]) {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const revoke = new RegExp(`revoke\\s+all\\s+on\\s+table\\s+public\\.${escaped}\\s+from\\s+public,\\s*anon,\\s*authenticated`, 'i');
  if (!revoke.test(migration)) throw new Error(`Table ${table} must explicitly revoke inherited client privileges.`);
}
const expectedTableGrants = [
  ['profiles', ['select', 'insert', 'update'], core], ['worker_profiles', ['select', 'insert', 'update'], core],
  ['jobs', ['select', 'insert', 'update'], core], ['job_assignments', ['select', 'insert'], core],
  ['job_quotes', ['select', 'insert', 'update'], core], ['job_status_history', ['select'], core],
  ['audit_logs', ['select', 'insert'], core], ['job_private_locations', ['select', 'insert', 'update'], phase3],
  ['worker_documents', ['select', 'insert', 'update', 'delete'], phase3],
  ['worker_verification_history', ['select'], phase3], ['notifications', ['select', 'insert', 'update'], phase3],
  ['rate_limit_buckets', [], phase3], ['customer_photos', ['select', 'insert', 'update', 'delete'], phase4Code],
  ['job_worker_preferences', ['select'], compatPhase5], ['job_private_addresses', ['select'], compatPhase53],
];
for (const [table, allowed, migration] of expectedTableGrants) {
  const statements = [...migration.matchAll(new RegExp(`grant\\s+([a-z,\\s]+?)\\s+on\\s+(?:table\\s+)?public\\.${table}\\s+to\\s+authenticated\\s*;`, 'gi'))];
  const actual = statements.flatMap((match) => match[1].split(',').map((privilege) => privilege.trim().toLowerCase())).sort();
  if (actual.join(',') !== [...allowed].sort().join(',')) throw new Error(`Table ${table} authenticated privileges differ from the least-privilege contract.`);
}
const allCode = everyMigration.replace(/--[^\n]*/g, '');
for (const [label, sql] of files.map((file, index) => [file, [core, phase2, phase3, phase4Code, phase41Code, compatPhase5, compatPhase51, compatPhase53][index]])) {
  const declarations = [...sql.replace(/--[^\n]*/g, '').matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z0-9_]+)\s*\(/gi)];
  for (const [, functionName] of declarations) {
    if (!new RegExp(`revoke\\s+all\\s+on\\s+function\\s+public\\.${functionName}\\s*\\(`, 'i').test(sql)) throw new Error(`${label} function ${functionName} lacks an explicit client ACL revocation.`);
  }
}
const callableFunctions = ['is_admin', 'cancel_job', 'submit_job_quote', 'accept_job', 'find_matching_workers', 'enqueue_notification', 'consume_rate_limit', 'create_customer_job_with_photos', 'claim_expired_customer_photos', 'finalize_customer_photo_cleanup', 'is_worker_eligible_for_job', 'select_recommended_worker'];
for (const functionName of callableFunctions) {
  const escaped = functionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!new RegExp(`revoke\\s+all\\s+on\\s+function\\s+public\\.${escaped}\\s*\\(`, 'i').test(allCode) || !new RegExp(`grant\\s+execute\\s+on\\s+function\\s+public\\.${escaped}\\s*\\([^;]*?\\)\\s+to\\s+authenticated\\s*;`, 'i').test(allCode)) throw new Error(`RPC ${functionName} must revoke prior access and explicitly grant authenticated EXECUTE.`);
}
const triggerFunctions = ['set_updated_at', 'prevent_protected_role_changes', 'prevent_verification_changes', 'validate_job_transition', 'record_job_status_history', 'expire_worker_verification', 'protect_document_review_fields', 'record_verification_history'];
for (const functionName of triggerFunctions) {
  const escaped = functionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!new RegExp(`revoke\\s+all\\s+on\\s+function\\s+public\\.${escaped}\\s*\\(\\s*\\)`, 'i').test(allCode) || new RegExp(`grant\\s+execute\\s+on\\s+function\\s+public\\.${escaped}\\s*\\(\\s*\\)`, 'i').test(allCode)) throw new Error(`Trigger-only function ${functionName} must be revoked from clients and never granted as an RPC.`);
}
for (const [statement] of allCode.matchAll(/grant\s+execute\s+on\s+function\s+[^;]+;/gi)) {
  if (!/\bto\s+authenticated\s*;$/i.test(statement)) throw new Error('Function EXECUTE grants must be limited to authenticated RPCs.');
}
if (/owner_id\s*=\s*auth\.uid\(\)/i.test(phase3)) throw new Error('Storage owner_id must not compare text directly to a UUID.');
console.log('Step 5.4.5 migration compatibility, security, naming, and grants contract checks passed.');
