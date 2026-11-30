import { readdir, readFile } from 'node:fs/promises';

const files = (await readdir('supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
if (files.length < 5) throw new Error('Expected the five ordered Skill Setu migrations.');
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
console.log(`Migration contract checks passed for ${files.join(', ')}.`);
