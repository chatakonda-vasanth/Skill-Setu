WITH
app_tables AS (
  SELECT c.oid, c.relname, c.relrowsecurity
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
),
expected_tables(table_name, privileges) AS (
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
),
expected_functions(signature, authenticated_execute) AS (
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
),
checks AS (
  SELECT 'postgis_schema' AS check_name,
    CASE WHEN to_regclass('public.profiles') IS NULL THEN 'SKIPPED'
         WHEN EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='postgis' AND n.nspname='extensions') THEN 'PASS' ELSE 'FAIL' END AS status,
    'PostGIS is installed in extensions when migration 001 objects exist' AS detail
  UNION ALL SELECT 'geography_columns', CASE WHEN to_regclass('public.worker_profiles') IS NULL THEN 'SKIPPED' WHEN (SELECT count(*) FROM information_schema.columns WHERE (table_schema,table_name,column_name,udt_schema,udt_name) IN (('public','worker_profiles','work_location','extensions','geography'),('public','job_private_locations','location','extensions','geography'))) = 2 THEN 'PASS' ELSE 'FAIL' END, 'worker_profiles.work_location and job_private_locations.location'
  UNION ALL SELECT 'gist_indexes', CASE WHEN to_regclass('public.worker_profiles') IS NULL THEN 'SKIPPED' WHEN (SELECT count(*) FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid JOIN pg_class x ON x.oid=i.indexrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_am am ON am.oid=x.relam WHERE n.nspname='public' AND ((t.relname='worker_profiles' AND x.relname='worker_profiles_location_idx') OR (t.relname='job_private_locations' AND x.relname='job_private_locations_geo_idx')) AND i.indisvalid AND i.indisready AND am.amname='gist') = 2 THEN 'PASS' ELSE 'FAIL' END, 'required spatial indexes'
  UNION ALL SELECT 'storage_owner_id_type', CASE WHEN to_regclass('storage.objects') IS NULL THEN 'SKIPPED' WHEN (SELECT format_type(a.atttypid,a.atttypmod) FROM pg_attribute a WHERE a.attrelid='storage.objects'::regclass AND a.attname='owner_id' AND NOT a.attisdropped) = 'text' THEN 'PASS' ELSE 'FAIL' END, 'storage.objects.owner_id is text'
  UNION ALL SELECT 'application_table_rls', CASE WHEN count(*)=0 THEN 'SKIPPED' WHEN bool_and(relrowsecurity) THEN 'PASS' ELSE 'FAIL' END, format('%s application tables checked', count(*)) FROM app_tables
  UNION ALL SELECT 'anon_table_privileges', CASE WHEN count(*)=0 THEN 'SKIPPED' WHEN bool_and(NOT has_table_privilege('anon', format('public.%I',relname),'SELECT') AND NOT has_table_privilege('anon', format('public.%I',relname),'INSERT') AND NOT has_table_privilege('anon', format('public.%I',relname),'UPDATE') AND NOT has_table_privilege('anon', format('public.%I',relname),'DELETE')) THEN 'PASS' ELSE 'FAIL' END, format('%s application tables checked', count(*)) FROM app_tables
  UNION ALL SELECT 'grant_contract', CASE WHEN count(*)=0 THEN 'SKIPPED' WHEN bool_and(coalesce((SELECT array_agg(p ORDER BY p) FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE has_table_privilege('authenticated',format('public.%I',e.table_name),p)), '{}'::text[]) = coalesce((SELECT array_agg(p ORDER BY p) FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE p = ANY(e.privileges)), '{}'::text[])) THEN 'PASS' ELSE 'FAIL' END, format('%s contract tables present', count(*)) FROM expected_tables e WHERE to_regclass(format('public.%I', e.table_name)) IS NOT NULL
  UNION ALL SELECT 'function_contract', CASE WHEN count(*)=0 THEN 'SKIPPED' WHEN bool_and(to_regprocedure(signature) IS NOT NULL AND has_function_privilege('authenticated',to_regprocedure(signature),'EXECUTE') = authenticated_execute AND NOT has_function_privilege('anon',to_regprocedure(signature),'EXECUTE')) THEN 'PASS' ELSE 'FAIL' END, format('%s contract functions present', count(*) FILTER (WHERE to_regprocedure(signature) IS NOT NULL)) FROM expected_functions WHERE to_regprocedure(signature) IS NOT NULL
)
SELECT check_name, status, detail FROM checks ORDER BY check_name;
