-- !!! WARNING: MANUAL STAGING-ONLY DRAFT. DESTRUCTIVE. NEVER RUN THIS FILE FROM CI. !!!
-- Review the target project and every object before executing in the Supabase SQL Editor.
-- This draft is intentionally not referenced by any workflow.
BEGIN;

-- Application tables created by Skill Setu migrations, in dependency order.
DROP TABLE IF EXISTS public.job_private_addresses CASCADE;
DROP TABLE IF EXISTS public.job_worker_preferences CASCADE;
DROP TABLE IF EXISTS public.customer_photos CASCADE;
DROP TABLE IF EXISTS public.rate_limit_buckets CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.worker_verification_history CASCADE;
DROP TABLE IF EXISTS public.worker_documents CASCADE;
DROP TABLE IF EXISTS public.job_private_locations CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.job_status_history CASCADE;
DROP TABLE IF EXISTS public.job_quotes CASCADE;
DROP TABLE IF EXISTS public.job_assignments CASCADE;
DROP TABLE IF EXISTS public.jobs CASCADE;
DROP TABLE IF EXISTS public.worker_profiles CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- Storage metadata is managed by Supabase. Delete only these explicitly named staging buckets.
DELETE FROM storage.buckets WHERE id IN ('worker-documents', 'customer-photos');

-- Do not drop extensions here. Other staging objects may depend on them.
COMMIT;
