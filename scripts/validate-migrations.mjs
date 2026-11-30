import { readdir, readFile } from 'node:fs/promises';

const files = (await readdir('supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
if (files.length < 6) throw new Error('Expected the six ordered Skill Setu migrations.');
for (const file of files) {
  const sql = await readFile(`supabase/migrations/${file}`, 'utf8');
  if (/service_role|SUPABASE_SERVICE_ROLE/i.test(sql)) throw new Error(`${file} contains a service-role reference.`);
  if (/create\s+policy\s+if\s+not\s+exists/i.test(sql)) throw new Error(`${file} uses unsupported CREATE POLICY IF NOT EXISTS syntax.`);
}
const phase3 = await readFile('supabase/migrations/003_phase3_marketplace.sql', 'utf8');
for (const required of ['worker_documents', 'job_private_locations', 'find_matching_workers', 'notifications', 'consume_rate_limit', 'worker-documents']) {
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
console.log(`Migration contract checks passed for ${files.join(', ')}.`);
