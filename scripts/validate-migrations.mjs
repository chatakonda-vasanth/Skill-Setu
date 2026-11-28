import { readdir, readFile } from 'node:fs/promises';

const files = (await readdir('supabase/migrations')).filter((name) => name.endsWith('.sql')).sort();
if (files.length < 3) throw new Error('Expected the three ordered Skill Setu migrations.');
for (const file of files) {
  const sql = await readFile(`supabase/migrations/${file}`, 'utf8');
  if (/service_role|SUPABASE_SERVICE_ROLE/i.test(sql)) throw new Error(`${file} contains a service-role reference.`);
  if (/create\s+policy\s+if\s+not\s+exists/i.test(sql)) throw new Error(`${file} uses unsupported CREATE POLICY IF NOT EXISTS syntax.`);
}
const phase3 = await readFile('supabase/migrations/003_phase3_marketplace.sql', 'utf8');
for (const required of ['worker_documents', 'job_private_locations', 'find_matching_workers', 'notifications', 'consume_rate_limit', 'worker-documents']) {
  if (!phase3.includes(required)) throw new Error(`Phase 3 migration is missing ${required}.`);
}
console.log(`Migration contract checks passed for ${files.join(', ')}.`);
