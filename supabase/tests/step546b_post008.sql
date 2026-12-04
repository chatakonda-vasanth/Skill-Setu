-- Runtime checks after applying migration 008 alone on the disposable local stack.
DO $$
DECLARE
  legacy_address text := 'CI synthetic address 12 Example Road';
  moved_address text;
  public_address text;
  table_name text;
  privilege_name text;
  allowed text[];
  actual boolean;
  expected record;
  fn_signature text;
  auth_allowed boolean;
  anon_allowed boolean;
BEGIN
  SELECT exact_address INTO moved_address
  FROM public.job_private_addresses
  WHERE job_id = 'b4f7b2f2-8d7a-4c0f-90d1-000000000005';
  IF moved_address IS DISTINCT FROM legacy_address THEN
    RAISE EXCEPTION 'legacy address was not preserved in job_private_addresses';
  END IF;
  SELECT exact_address INTO public_address FROM public.jobs
  WHERE id = 'b4f7b2f2-8d7a-4c0f-90d1-000000000005';
  IF public_address IS NOT NULL THEN RAISE EXCEPTION 'jobs.exact_address was not cleared'; END IF;

  IF to_regprocedure('public.create_customer_job_with_photos(uuid,text,text,text,text,boolean,text[],text,text[])') IS NOT NULL THEN
    RAISE EXCEPTION 'obsolete pre-location create_customer_job_with_photos overload remains';
  END IF;

  FOR expected IN
    SELECT * FROM (VALUES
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
    ) AS contract(table_name, allowed_privileges)
  LOOP
    table_name := expected.table_name;
    allowed := expected.allowed_privileges;
    FOREACH privilege_name IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      actual := has_table_privilege('authenticated', format('public.%I', table_name), privilege_name);
      IF actual IS DISTINCT FROM (privilege_name = ANY(allowed)) THEN
        RAISE EXCEPTION 'authenticated privilege mismatch for %.%: expected %, got %', table_name, privilege_name, privilege_name = ANY(allowed), actual;
      END IF;
      actual := has_table_privilege('anon', format('public.%I', table_name), privilege_name);
      IF actual THEN RAISE EXCEPTION 'anon unexpectedly has % on public.%', privilege_name, table_name; END IF;
    END LOOP;
  END LOOP;

  FOR expected IN
    SELECT * FROM (VALUES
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
    ) AS contract(signature, authenticated_execute)
  LOOP
    fn_signature := expected.signature;
    auth_allowed := expected.authenticated_execute;
    IF to_regprocedure(fn_signature) IS NULL THEN RAISE EXCEPTION 'expected function missing: %', fn_signature; END IF;
    actual := has_function_privilege('authenticated', to_regprocedure(fn_signature), 'EXECUTE');
    IF actual IS DISTINCT FROM auth_allowed THEN RAISE EXCEPTION 'authenticated EXECUTE mismatch for %: got %', fn_signature, actual; END IF;
    anon_allowed := false;
    actual := has_function_privilege('anon', to_regprocedure(fn_signature), 'EXECUTE');
    IF actual IS DISTINCT FROM anon_allowed THEN RAISE EXCEPTION 'anon unexpectedly has EXECUTE on %', fn_signature; END IF;
  END LOOP;
END;
$$;

SELECT format_type(a.atttypid, a.atttypmod) AS storage_owner_id_catalog_type
FROM pg_attribute a
WHERE a.attrelid = 'storage.objects'::regclass AND a.attname = 'owner_id' AND NOT a.attisdropped;
SELECT 'PASS: migration 008 preserved synthetic address, cleared jobs address, and enforced documented ACLs' AS result;
