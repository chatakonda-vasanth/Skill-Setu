\set ON_ERROR_STOP on
SET default_transaction_read_only = on;

SELECT CASE WHEN to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN 'true' ELSE 'false' END AS history_exists \gset verify_
\if :verify_history_exists
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
    WHERE version::text = '20261202120008'
  ) THEN 'true' ELSE 'false' END AS migration_008_recorded \gset verify_
\else
  \set verify_migration_008_recorded false
\endif

\echo MIGRATION_008_RECORDED=:verify_migration_008_recorded

SELECT 'postgis_schema' AS check_name,
  CASE WHEN to_regclass('public.profiles') IS NULL THEN 'SKIPPED'
       WHEN EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'postgis' AND n.nspname = 'extensions') THEN 'PASS'
       ELSE 'FAIL' END AS status,
  'PostGIS is installed in extensions when profiles exists' AS detail
UNION ALL
SELECT 'worker_profiles_geography',
  CASE WHEN to_regclass('public.worker_profiles') IS NULL THEN 'SKIPPED'
       WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'worker_profiles' AND column_name = 'work_location' AND udt_schema = 'extensions' AND udt_name = 'geography') THEN 'PASS'
       ELSE 'FAIL' END,
  'worker_profiles.work_location'
UNION ALL
SELECT 'job_private_locations_geography',
  CASE WHEN to_regclass('public.job_private_locations') IS NULL THEN 'SKIPPED'
       WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'job_private_locations' AND column_name = 'location' AND udt_schema = 'extensions' AND udt_name = 'geography') THEN 'PASS'
       ELSE 'FAIL' END,
  'job_private_locations.location'
UNION ALL
SELECT 'worker_profiles_gist_index',
  CASE WHEN to_regclass('public.worker_profiles') IS NULL THEN 'SKIPPED'
       WHEN EXISTS (SELECT 1 FROM pg_index i JOIN pg_class t ON t.oid = i.indrelid JOIN pg_class x ON x.oid = i.indexrelid JOIN pg_namespace n ON n.oid = t.relnamespace JOIN pg_am am ON am.oid = x.relam WHERE n.nspname = 'public' AND t.relname = 'worker_profiles' AND x.relname = 'worker_profiles_location_idx' AND i.indisvalid AND i.indisready AND am.amname = 'gist') THEN 'PASS'
       ELSE 'FAIL' END,
  'worker_profiles_location_idx'
UNION ALL
SELECT 'job_private_locations_gist_index',
  CASE WHEN to_regclass('public.job_private_locations') IS NULL THEN 'SKIPPED'
       WHEN EXISTS (SELECT 1 FROM pg_index i JOIN pg_class t ON t.oid = i.indrelid JOIN pg_class x ON x.oid = i.indexrelid JOIN pg_namespace n ON n.oid = t.relnamespace JOIN pg_am am ON am.oid = x.relam WHERE n.nspname = 'public' AND t.relname = 'job_private_locations' AND x.relname = 'job_private_locations_geo_idx' AND i.indisvalid AND i.indisready AND am.amname = 'gist') THEN 'PASS'
       ELSE 'FAIL' END,
  'job_private_locations_geo_idx'
UNION ALL
SELECT 'storage_owner_id_type',
  CASE WHEN to_regclass('storage.objects') IS NULL THEN 'SKIPPED'
       WHEN (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a WHERE a.attrelid = 'storage.objects'::regclass AND a.attname = 'owner_id' AND NOT a.attisdropped) = 'text' THEN 'PASS'
       ELSE 'FAIL' END,
  'storage.objects.owner_id is text'
UNION ALL
SELECT 'application_table_rls',
  CASE WHEN count(*) = 0 THEN 'SKIPPED' WHEN bool_and(c.relrowsecurity) THEN 'PASS' ELSE 'FAIL' END,
  format('%s application tables checked', count(*))
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
UNION ALL
SELECT 'anon_table_privileges',
  CASE WHEN count(*) = 0 THEN 'SKIPPED'
       WHEN bool_and(NOT has_table_privilege('anon', format('public.%I', c.relname), 'SELECT') AND NOT has_table_privilege('anon', format('public.%I', c.relname), 'INSERT') AND NOT has_table_privilege('anon', format('public.%I', c.relname), 'UPDATE') AND NOT has_table_privilege('anon', format('public.%I', c.relname), 'DELETE')) THEN 'PASS'
        ELSE (CASE WHEN :'verify_migration_008_recorded' = 'true' THEN 'FAIL' ELSE 'INFO' END) END,
  format('%s application tables checked', count(*))
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
ORDER BY check_name;

\if :verify_migration_008_recorded
  WITH expected_tables(table_name, privileges) AS (
    VALUES
      ('profiles', ARRAY['SELECT','INSERT','UPDATE']::text[]),
      ('worker_profiles', ARRAY['SELECT','INSERT','UPDATE']::text[]),
      ('jobs', ARRAY['SELECT','INSERT','UPDATE']::text[]),
      ('job_assignments', ARRAY['SELECT','INSERT']::text[]),
      ('job_quotes', ARRAY['SELECT','INSERT','UPDATE']::text[]),
      ('job_status_history', ARRAY['SELECT']::text[]),
      ('audit_logs', ARRAY['SELECT','INSERT']::text[]),
      ('job_private_locations', ARRAY['SELECT','INSERT','UPDATE']::text[]),
      ('worker_documents', ARRAY['SELECT','INSERT','UPDATE','DELETE']::text[]),
      ('worker_verification_history', ARRAY['SELECT']::text[]),
      ('notifications', ARRAY['SELECT','INSERT','UPDATE']::text[]),
      ('rate_limit_buckets', ARRAY[]::text[]),
      ('customer_photos', ARRAY['SELECT','INSERT','UPDATE','DELETE']::text[]),
      ('job_worker_preferences', ARRAY['SELECT']::text[]),
      ('job_private_addresses', ARRAY['SELECT']::text[])
  )
  SELECT 'grant_contract' AS check_name,
    CASE WHEN count(*) = 0 THEN 'SKIPPED'
         WHEN bool_and(coalesce((SELECT array_agg(p ORDER BY p) FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE has_table_privilege('authenticated', format('public.%I', e.table_name), p)), '{}'::text[]) = coalesce((SELECT array_agg(p ORDER BY p) FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE p = ANY(e.privileges)), '{}'::text[])) THEN 'PASS'
         ELSE 'FAIL' END AS status,
    format('%s contract tables present', count(*)) AS detail
  FROM expected_tables e
  WHERE to_regclass(format('public.%I', e.table_name)) IS NOT NULL;

  WITH expected_functions(signature, authenticated_execute) AS (
    VALUES
      ('public.is_admin()', true),
      ('public.cancel_job(uuid)', true),
      ('public.submit_job_quote(uuid,numeric)', true),
      ('public.accept_job(uuid,uuid)', true),
      ('public.find_matching_workers(uuid,numeric)', true),
      ('public.enqueue_notification(uuid,uuid,text,text,jsonb,text)', true),
      ('public.consume_rate_limit(text,integer,integer)', true),
      ('public.create_customer_job_with_photos(uuid,text,text,text,text,boolean,text[],text,text[],double precision,double precision)', true),
      ('public.claim_expired_customer_photos(integer)', true),
      ('public.finalize_customer_photo_cleanup(uuid,boolean)', true),
      ('public.is_worker_eligible_for_job(uuid)', true),
      ('public.select_recommended_worker(uuid,uuid)', true),
      ('public.set_updated_at()', false),
      ('public.prevent_protected_role_changes()', false),
      ('public.prevent_verification_changes()', false),
      ('public.validate_job_transition()', false),
      ('public.record_job_status_history()', false),
      ('public.expire_worker_verification()', false),
      ('public.protect_document_review_fields()', false),
      ('public.record_verification_history()', false)
  )
  SELECT 'function_contract' AS check_name,
    CASE WHEN count(*) = 0 THEN 'SKIPPED'
         WHEN bool_and(to_regprocedure(signature) IS NOT NULL AND has_function_privilege('authenticated', to_regprocedure(signature), 'EXECUTE') = authenticated_execute AND NOT has_function_privilege('anon', to_regprocedure(signature), 'EXECUTE')) THEN 'PASS'
         ELSE 'FAIL' END AS status,
    format('%s contract functions present', count(*)) AS detail
  FROM expected_functions
  WHERE to_regprocedure(signature) IS NOT NULL;
\else
  SELECT 'grant_contract' AS check_name, 'SKIPPED' AS status, 'migration 008 is not recorded' AS detail;
  SELECT 'function_contract' AS check_name, 'SKIPPED' AS status, 'migration 008 is not recorded' AS detail;
\endif
