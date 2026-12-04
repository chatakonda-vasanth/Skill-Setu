-- Runtime checks after local migrations 001-007. Runs only against the disposable CLI stack.
DO $$
DECLARE
  postgis_schema text;
  owner_type text;
  expected_worker uuid := 'b4f7b2f2-8d7a-4c0f-90d1-000000000001';
  expected_admin uuid := 'b4f7b2f2-8d7a-4c0f-90d1-000000000002';
  rows_changed bigint;
BEGIN
  SELECT n.nspname INTO postgis_schema
  FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'postgis';
  IF postgis_schema IS DISTINCT FROM 'extensions' THEN
    RAISE EXCEPTION 'PostGIS expected in extensions, found %', postgis_schema;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'worker_profiles'
      AND column_name = 'work_location' AND udt_schema = 'extensions' AND udt_name = 'geography'
  ) THEN RAISE EXCEPTION 'worker_profiles.work_location is not extensions.geography'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'job_private_locations'
      AND column_name = 'location' AND udt_schema = 'extensions' AND udt_name = 'geography'
  ) THEN RAISE EXCEPTION 'job_private_locations.location is not extensions.geography'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_class t ON t.oid = i.indrelid JOIN pg_class x ON x.oid = i.indexrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace JOIN pg_am am ON am.oid = x.relam
    WHERE n.nspname = 'public' AND t.relname = 'worker_profiles'
      AND x.relname = 'worker_profiles_location_idx' AND i.indisvalid AND i.indisready
      AND i.indisprimary = false AND am.amname = 'gist'
  ) THEN RAISE EXCEPTION 'worker_profiles_location_idx missing or not a valid GiST index'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_class t ON t.oid = i.indrelid JOIN pg_class x ON x.oid = i.indexrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace JOIN pg_am am ON am.oid = x.relam
    WHERE n.nspname = 'public' AND t.relname = 'job_private_locations'
      AND x.relname = 'job_private_locations_geo_idx' AND i.indisvalid AND i.indisready
      AND i.indisprimary = false AND am.amname = 'gist'
  ) THEN RAISE EXCEPTION 'job_private_locations_geo_idx missing or not a valid GiST index'; END IF;

  SELECT format_type(a.atttypid, a.atttypmod) INTO owner_type
  FROM pg_attribute a
  WHERE a.attrelid = 'storage.objects'::regclass AND a.attname = 'owner_id' AND NOT a.attisdropped;
  RAISE NOTICE 'storage.objects.owner_id catalog type: %', owner_type;
  IF owner_type IS DISTINCT FROM 'text' THEN
    RAISE EXCEPTION 'storage.objects.owner_id expected text, found %', owner_type;
  END IF;

  BEGIN
    PERFORM public.consume_rate_limit('ci-invalid-window-zero', 1, 0);
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'test failure: zero rate-limit window did not raise';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'test failure: zero rate-limit window did not raise' THEN RAISE; END IF;
    IF SQLERRM <> 'p_window_seconds must be at least 1' THEN
      RAISE EXCEPTION 'zero window raised unexpected error: %', SQLERRM;
    END IF;
  END;
  BEGIN
    PERFORM public.consume_rate_limit('ci-invalid-window-negative', 1, -1);
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'test failure: negative rate-limit window did not raise';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'test failure: negative rate-limit window did not raise' THEN RAISE; END IF;
    IF SQLERRM <> 'p_window_seconds must be at least 1' THEN
      RAISE EXCEPTION 'negative window raised unexpected error: %', SQLERRM;
    END IF;
  END;

  INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (expected_worker, 'authenticated', 'authenticated', 'step546b-worker@example.invalid', '', now(),
     '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()),
    (expected_admin, 'authenticated', 'authenticated', 'step546b-admin@example.invalid', '', now(),
     '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());
  INSERT INTO public.profiles (id, role, display_name)
  VALUES (expected_worker, 'worker', 'CI synthetic worker'), (expected_admin, 'admin', 'CI synthetic admin');
  INSERT INTO public.worker_profiles (user_id, trade) VALUES (expected_worker, 'plumbing');
END;
$$;

-- The authenticated worker is denied forged INSERT values by both RLS and the trigger.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b4f7b2f2-8d7a-4c0f-90d1-000000000001', true);
DO $$
DECLARE denied boolean;
BEGIN
  denied := false;
  BEGIN
    INSERT INTO public.worker_documents (worker_id, document_type, storage_path, status, reviewed_by, reviewed_at)
    VALUES ('b4f7b2f2-8d7a-4c0f-90d1-000000000001', 'government_id', 'ci/forged-approved.pdf', 'approved',
            'b4f7b2f2-8d7a-4c0f-90d1-000000000002', now());
  EXCEPTION WHEN OTHERS THEN denied := true;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'worker inserted an approved/self-reviewed document'; END IF;

  denied := false;
  BEGIN
    INSERT INTO public.worker_documents (worker_id, document_type, storage_path, status, reviewed_by)
    VALUES ('b4f7b2f2-8d7a-4c0f-90d1-000000000001', 'government_id', 'ci/forged-reviewer.pdf', 'pending',
            'b4f7b2f2-8d7a-4c0f-90d1-000000000002');
  EXCEPTION WHEN OTHERS THEN denied := true;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'worker inserted review fields on a pending document'; END IF;

  INSERT INTO public.worker_documents (id, worker_id, document_type, storage_path)
  VALUES ('b4f7b2f2-8d7a-4c0f-90d1-000000000003', 'b4f7b2f2-8d7a-4c0f-90d1-000000000001', 'government_id', 'ci/valid-pending.pdf');
END;
$$;
DO $$
DECLARE changed bigint;
BEGIN
  UPDATE public.worker_documents
  SET status = 'approved', reviewed_by = 'b4f7b2f2-8d7a-4c0f-90d1-000000000001', reviewed_at = now()
  WHERE id = 'b4f7b2f2-8d7a-4c0f-90d1-000000000003';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'worker updated review fields; affected % rows', changed; END IF;
END;
$$;
RESET ROLE;
COMMIT;

-- An admin may review the pending document.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b4f7b2f2-8d7a-4c0f-90d1-000000000002', true);
DO $$
DECLARE changed bigint;
BEGIN
  UPDATE public.worker_documents
  SET status = 'approved',
      reviewed_by = 'b4f7b2f2-8d7a-4c0f-90d1-000000000002',
      reviewed_at = now()
  WHERE id = 'b4f7b2f2-8d7a-4c0f-90d1-000000000003';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'admin could not review the document'; END IF;
END;
$$;
RESET ROLE;
COMMIT;

-- An owner cannot alter metadata of the approved document.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b4f7b2f2-8d7a-4c0f-90d1-000000000001', true);
DO $$
DECLARE changed bigint;
BEGIN
  UPDATE public.worker_documents
  SET storage_path = 'ci/owner-replaced.pdf', document_type = 'selfie'
  WHERE id = 'b4f7b2f2-8d7a-4c0f-90d1-000000000003';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'non-admin owner updated approved document metadata'; END IF;
END;
$$;
RESET ROLE;
COMMIT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.worker_documents
    WHERE id = 'b4f7b2f2-8d7a-4c0f-90d1-000000000003'
      AND status = 'approved'
      AND storage_path = 'ci/valid-pending.pdf'
      AND document_type = 'government_id'
  ) THEN RAISE EXCEPTION 'approved document was missing or its metadata changed'; END IF;
END;
$$;

SELECT format_type(a.atttypid, a.atttypmod) AS storage_owner_id_catalog_type
FROM pg_attribute a
WHERE a.attrelid = 'storage.objects'::regclass AND a.attname = 'owner_id' AND NOT a.attisdropped;
SELECT 'PASS: 001-007 PostGIS, Storage type, rate-limit, and worker/admin document checks' AS result;
