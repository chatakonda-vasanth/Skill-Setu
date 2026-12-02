-- Phase 4 Step 5.3: additive security and data-integrity remediation.
-- Apply only to a disposable non-production Supabase project after reviewing data and policies.
-- Existing addresses are copied into a customer/admin-only table before the public job value is nulled.
BEGIN;

-- Stop authenticated/public roles from creating objects that could shadow names used by
-- SECURITY DEFINER functions. Existing migrations schema-qualify application objects.
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

-- Preserve legacy address values, but remove them from the worker-readable jobs row.
CREATE TABLE IF NOT EXISTS public.job_private_addresses (
  job_id uuid PRIMARY KEY REFERENCES public.jobs(id) ON DELETE CASCADE,
  exact_address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.job_private_addresses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS job_private_addresses_owner_admin_read ON public.job_private_addresses;
CREATE POLICY job_private_addresses_owner_admin_read ON public.job_private_addresses
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_private_addresses.job_id AND j.customer_id = auth.uid()
    )
  );
REVOKE ALL ON TABLE public.job_private_addresses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.job_private_addresses TO authenticated;
REVOKE ALL ON TABLE public.job_private_locations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.job_private_locations TO authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.jobs j
    JOIN public.job_private_addresses a ON a.job_id = j.id
    WHERE j.exact_address IS NOT NULL
      AND a.exact_address IS DISTINCT FROM j.exact_address
  ) THEN
    RAISE EXCEPTION 'Existing private address conflicts with jobs.exact_address; resolve before applying Step 5.3';
  END IF;
END;
$$;

INSERT INTO public.job_private_addresses(job_id, exact_address, created_at)
SELECT j.id, j.exact_address, j.created_at
FROM public.jobs j
WHERE j.exact_address IS NOT NULL
ON CONFLICT (job_id) DO NOTHING;
UPDATE public.jobs SET exact_address = NULL WHERE exact_address IS NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.jobs'::regclass AND conname = 'jobs_exact_address_must_be_private'
  ) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_exact_address_must_be_private CHECK (exact_address IS NULL);
  END IF;
END;
$$;

-- Workers may not self-assert document-review outcomes on INSERT or UPDATE.
CREATE OR REPLACE FUNCTION public.protect_document_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'pending'
      OR NEW.reviewed_by IS NOT NULL
      OR NEW.reviewed_at IS NOT NULL
      OR NEW.rejection_reason IS NOT NULL THEN
      RAISE EXCEPTION 'New worker documents must start pending and unreviewed';
    END IF;
    IF NOT public.is_admin() THEN
      NEW.created_at = now();
    END IF;
  ELSIF NOT public.is_admin() THEN
    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Document creation time cannot be changed by owner';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
      OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
      OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
      OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
      RAISE EXCEPTION 'Document review fields require an administrator';
    END IF;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_document_review_fields ON public.worker_documents;
CREATE TRIGGER protect_document_review_fields
  BEFORE INSERT OR UPDATE ON public.worker_documents
  FOR EACH ROW EXECUTE FUNCTION public.protect_document_review_fields();
REVOKE ALL ON FUNCTION public.protect_document_review_fields() FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS worker_documents_owner_insert ON public.worker_documents;
CREATE POLICY worker_documents_owner_insert ON public.worker_documents
  FOR INSERT WITH CHECK (
    worker_id = auth.uid()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND rejection_reason IS NULL
  );
REVOKE ALL ON TABLE public.worker_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worker_documents TO authenticated;

-- Customer upload metadata is immutable to owners after insert. Association and lifecycle
-- changes remain in the authenticated, ownership-checking SECURITY DEFINER RPCs.
DROP POLICY IF EXISTS customer_photos_owner_update ON public.customer_photos;
DROP POLICY IF EXISTS customer_photos_admin_update ON public.customer_photos;
CREATE POLICY customer_photos_admin_update ON public.customer_photos
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS customer_photos_owner_delete ON public.customer_photos;
DROP POLICY IF EXISTS customer_photos_admin_delete ON public.customer_photos;
CREATE POLICY customer_photos_admin_delete ON public.customer_photos
  FOR DELETE USING (public.is_admin());
DROP POLICY IF EXISTS customer_photos_owner_insert ON public.customer_photos;
CREATE POLICY customer_photos_owner_insert ON public.customer_photos
  FOR INSERT WITH CHECK (
    customer_id = auth.uid()
    AND split_part(storage_path, '/', 1) = auth.uid()::text
    AND job_id IS NULL
    AND retention_hold = false
    AND cleanup_attempts = 0
    AND cleanup_claimed_at IS NULL
    AND expires_at > now()
    AND expires_at <= now() + interval '24 hours'
  );
DROP POLICY IF EXISTS customer_photos_storage_delete ON storage.objects;
CREATE POLICY customer_photos_storage_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'customer-photos'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = auth.uid()::text
        AND NOT EXISTS (
          SELECT 1 FROM public.customer_photos cp
          WHERE cp.storage_path = storage.objects.name
            AND cp.customer_id = auth.uid()
            AND cp.job_id IS NOT NULL
        )
      )
    )
  );
REVOKE ALL ON TABLE public.customer_photos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_photos TO authenticated;

-- Atomically claim only rows that still have retry budget; exhausted rows cannot starve batches.
CREATE OR REPLACE FUNCTION public.claim_expired_customer_photos(p_limit integer DEFAULT 50)
RETURNS TABLE (id uuid, storage_path text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only an administrator may claim photo cleanup'; END IF;
  RETURN QUERY
    WITH candidates AS (
      SELECT cp.id, cp.storage_path
      FROM public.customer_photos cp
      WHERE cp.job_id IS NULL
        AND cp.retention_hold = false
        AND cp.expires_at < now()
        AND cp.cleanup_attempts < 20
        AND (cp.cleanup_claimed_at IS NULL OR cp.cleanup_claimed_at < now() - interval '1 hour')
      ORDER BY cp.expires_at, cp.id
      LIMIT greatest(1, least(coalesce(p_limit, 50), 200))
      FOR UPDATE SKIP LOCKED
    ), claimed AS (
      UPDATE public.customer_photos cp
      SET cleanup_claimed_at = now(), cleanup_attempts = cp.cleanup_attempts + 1
      FROM candidates c
      WHERE cp.id = c.id AND cp.cleanup_attempts < 20
      RETURNING cp.id, cp.storage_path
    ), audited AS (
      INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
      SELECT auth.uid(), 'customer_photo_cleanup_claimed', 'customer_photo', c.id,
        jsonb_build_object('storage_path', c.storage_path)
      FROM claimed c
      RETURNING entity_id
    )
    SELECT claimed.id, claimed.storage_path
    FROM claimed JOIN audited ON audited.entity_id = claimed.id;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_expired_customer_photos(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_expired_customer_photos(integer) TO authenticated;

-- Replace the location-aware RPC with conflict-safe, payload-stable retry semantics.
CREATE OR REPLACE FUNCTION public.create_customer_job_with_photos(
  p_request_id uuid,
  p_trade text,
  p_issue text,
  p_urgency text,
  p_language text,
  p_safety_flag boolean,
  p_safety_reasons text[],
  p_locality text,
  p_photo_paths text[] DEFAULT '{}',
  p_latitude double precision DEFAULT NULL,
  p_longitude double precision DEFAULT NULL
)
RETURNS public.jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  created_job public.jobs;
  existing_location public.job_private_locations.location%TYPE;
  requested_count integer := coalesce(cardinality(p_photo_paths), 0);
  owned_count integer := 0;
  already_associated_count integer := 0;
  new_association_count integer := 0;
  requested_photo_paths text[] := '{}'::text[];
  existing_photo_paths text[] := '{}'::text[];
  created_new_job boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'customer') THEN
    RAISE EXCEPTION 'A customer profile is required to create a request';
  END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'A client request id is required'; END IF;
  IF p_latitude IS NULL OR p_longitude IS NULL OR p_latitude < -90 OR p_latitude > 90 OR p_longitude < -180 OR p_longitude > 180 THEN
    RAISE EXCEPTION 'Valid customer-consented coordinates are required';
  END IF;
  IF requested_count > 3 THEN RAISE EXCEPTION 'At most three photos may be associated'; END IF;
  IF p_photo_paths IS NOT NULL AND requested_count > 0 AND array_ndims(p_photo_paths) <> 1 THEN
    RAISE EXCEPTION 'Photo paths must be a one-dimensional array';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(p_photo_paths, '{}'::text[])) path GROUP BY path HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Photo paths must be unique';
  END IF;
  SELECT coalesce(array_agg(requested.path ORDER BY requested.path), '{}'::text[])
  INTO requested_photo_paths
  FROM unnest(coalesce(p_photo_paths, '{}'::text[])) AS requested(path);

  INSERT INTO public.jobs(customer_id, client_request_id, trade, issue, urgency, language, safety_flag, safety_reasons, locality, status)
  VALUES (auth.uid(), p_request_id, p_trade, btrim(p_issue), p_urgency, p_language, p_safety_flag,
    coalesce(p_safety_reasons, '{}'::text[]), 'Private service area',
    CASE WHEN p_safety_flag THEN 'safety_escalated'::public.job_status ELSE 'searching'::public.job_status END)
  ON CONFLICT (customer_id, client_request_id) WHERE client_request_id IS NOT NULL
  DO NOTHING
  RETURNING * INTO created_job;
  created_new_job := FOUND;

  IF NOT created_new_job THEN
    SELECT j.* INTO created_job
    FROM public.jobs j
    WHERE j.customer_id = auth.uid() AND j.client_request_id = p_request_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The request could not be safely resolved; retry with the same request id'; END IF;
    IF created_job.trade IS DISTINCT FROM p_trade
      OR created_job.issue IS DISTINCT FROM btrim(p_issue)
      OR created_job.urgency IS DISTINCT FROM p_urgency
      OR created_job.language IS DISTINCT FROM p_language
      OR created_job.safety_flag IS DISTINCT FROM p_safety_flag
      OR created_job.safety_reasons IS DISTINCT FROM coalesce(p_safety_reasons, '{}'::text[]) THEN
      RAISE EXCEPTION 'The request id is already bound to a different job payload';
    END IF;
    SELECT coalesce(array_agg(cp.storage_path ORDER BY cp.storage_path), '{}'::text[])
    INTO existing_photo_paths
    FROM public.customer_photos cp
    WHERE cp.customer_id = auth.uid() AND cp.job_id = created_job.id;
    IF existing_photo_paths IS DISTINCT FROM requested_photo_paths THEN
      RAISE EXCEPTION 'The request id is already bound to a different photo set';
    END IF;
  END IF;

  SELECT l.location INTO existing_location
  FROM public.job_private_locations l
  WHERE l.job_id = created_job.id
  FOR UPDATE;
  IF FOUND THEN
    IF st_x(existing_location::geometry) IS DISTINCT FROM p_longitude
      OR st_y(existing_location::geometry) IS DISTINCT FROM p_latitude THEN
      RAISE EXCEPTION 'The request id is already bound to a different private location';
    END IF;
  ELSE
    IF NOT created_new_job THEN
      RAISE EXCEPTION 'The existing request has no recorded private location and cannot be safely replayed';
    END IF;
    INSERT INTO public.job_private_locations(job_id, location, exact_address)
    VALUES (created_job.id, st_setsrid(st_makepoint(p_longitude, p_latitude), 4326)::geography, NULL)
    ON CONFLICT (job_id) DO NOTHING;
    SELECT l.location INTO existing_location
    FROM public.job_private_locations l
    WHERE l.job_id = created_job.id
    FOR UPDATE;
    IF NOT FOUND OR st_x(existing_location::geometry) IS DISTINCT FROM p_longitude
      OR st_y(existing_location::geometry) IS DISTINCT FROM p_latitude THEN
      RAISE EXCEPTION 'The request id is already bound to a different private location';
    END IF;
  END IF;

  IF requested_count > 0 THEN
    PERFORM cp.id
    FROM public.customer_photos cp
    WHERE cp.customer_id = auth.uid()
      AND cp.storage_path = ANY(requested_photo_paths)
      AND cp.retention_hold = false
      AND cp.cleanup_claimed_at IS NULL
      AND ((cp.job_id IS NULL AND cp.expires_at > now()) OR cp.job_id = created_job.id)
    FOR UPDATE;
    GET DIAGNOSTICS owned_count = ROW_COUNT;
    IF owned_count <> requested_count THEN
      RAISE EXCEPTION 'One or more photos are expired, claimed for cleanup, or not eligible for this request';
    END IF;

    SELECT count(*) INTO already_associated_count
    FROM public.customer_photos cp
    WHERE cp.customer_id = auth.uid()
      AND cp.storage_path = ANY(requested_photo_paths)
      AND cp.job_id = created_job.id;

    UPDATE public.customer_photos cp
    SET job_id = created_job.id,
        expires_at = CASE WHEN cp.job_id IS NULL THEN now() + interval '30 days' ELSE cp.expires_at END
    WHERE cp.customer_id = auth.uid()
      AND cp.storage_path = ANY(requested_photo_paths)
      AND cp.retention_hold = false
      AND cp.cleanup_claimed_at IS NULL
      AND cp.expires_at > now()
      AND cp.job_id IS NULL;
    GET DIAGNOSTICS new_association_count = ROW_COUNT;
    IF already_associated_count + new_association_count <> requested_count THEN
      RAISE EXCEPTION 'Photo association changed concurrently; retry the request with the same id and payload';
    END IF;
  END IF;

  IF created_new_job OR new_association_count > 0 THEN
    INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    VALUES (auth.uid(), 'customer_job_location_saved', 'job', created_job.id,
      jsonb_build_object('photo_associations_added', new_association_count, 'location_private', true,
        'request_replay', NOT created_new_job));
  END IF;
  RETURN created_job;
END;
$$;
REVOKE ALL ON FUNCTION public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[], double precision, double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[], double precision, double precision) TO authenticated;

-- Serialize preference selection and quote submission on the same jobs row.
CREATE OR REPLACE FUNCTION public.select_recommended_worker(p_job_id uuid, p_worker_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  customer uuid := auth.uid();
  job_owner uuid;
  current_status public.job_status;
  unsafe_request boolean;
BEGIN
  IF customer IS NULL THEN RAISE EXCEPTION 'Only the owning customer may select a worker'; END IF;
  SELECT j.customer_id, j.status, j.safety_flag INTO job_owner, current_status, unsafe_request
  FROM public.jobs j WHERE j.id = p_job_id FOR UPDATE;
  IF NOT FOUND OR job_owner IS DISTINCT FROM customer OR current_status <> 'searching' OR unsafe_request THEN
    RAISE EXCEPTION 'Only the owning customer may select a worker for an ordinary searching request';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.find_matching_workers(p_job_id, NULL) m WHERE m.worker_id = p_worker_id) THEN
    RAISE EXCEPTION 'Worker is no longer eligible for this request';
  END IF;
  INSERT INTO public.job_worker_preferences(job_id, customer_id, worker_id)
  VALUES (p_job_id, customer, p_worker_id)
  ON CONFLICT (job_id) DO UPDATE SET customer_id = excluded.customer_id, worker_id = excluded.worker_id, created_at = now();
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  VALUES (customer, 'customer_worker_preference_selected', 'job', p_job_id,
    jsonb_build_object('worker_id', p_worker_id, 'non_binding', true));
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.select_recommended_worker(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.select_recommended_worker(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_job_quote(p_job_id uuid, p_amount numeric)
RETURNS public.job_quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid := auth.uid();
  current_status public.job_status;
  inserted_quote public.job_quotes;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  IF p_amount IS NULL OR p_amount < 0 OR p_amount > 100000 OR p_amount <> trunc(p_amount) THEN
    RAISE EXCEPTION 'Quote amount is invalid';
  END IF;
  SELECT j.status INTO current_status FROM public.jobs j WHERE j.id = p_job_id FOR UPDATE;
  IF NOT FOUND OR current_status <> 'searching' THEN RAISE EXCEPTION 'Job is not accepting quotes'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.worker_profiles w
    WHERE w.user_id = actor AND w.verification_status = 'verified' AND w.is_available
      AND (w.verification_expires_at IS NULL OR w.verification_expires_at > now())
  ) THEN RAISE EXCEPTION 'Only verified available workers may quote'; END IF;
  IF NOT public.is_worker_eligible_for_job(p_job_id) THEN RAISE EXCEPTION 'Worker is not eligible for this job or service area'; END IF;
  IF EXISTS (SELECT 1 FROM public.job_worker_preferences pref WHERE pref.job_id = p_job_id AND pref.worker_id <> actor) THEN
    RAISE EXCEPTION 'The customer selected another worker';
  END IF;
  INSERT INTO public.job_quotes(job_id, worker_id, amount)
  VALUES (p_job_id, actor, p_amount)
  ON CONFLICT (job_id, worker_id) DO UPDATE SET amount = excluded.amount, status = 'submitted'
  RETURNING * INTO inserted_quote;
  RETURN inserted_quote;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_job_quote(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_job_quote(uuid, numeric) TO authenticated;

-- Resolve the PostGIS extension schema rather than assuming it lives in public. The
-- affected functions qualify all application objects, so only trusted PostGIS objects
-- and pg_catalog remain on their execution paths.
DO $$
DECLARE
  postgis_schema name;
  postgis_extension_oid oid;
BEGIN
  SELECT n.nspname, e.oid INTO postgis_schema, postgis_extension_oid
  FROM pg_extension e
  JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'postgis';
  IF postgis_schema IS NULL THEN
    RAISE EXCEPTION 'PostGIS must be installed before applying Step 5.3';
  END IF;
  IF has_schema_privilege('anon', postgis_schema, 'CREATE')
    OR has_schema_privilege('authenticated', postgis_schema, 'CREATE') THEN
    RAISE EXCEPTION 'Untrusted Supabase roles may not CREATE in the PostGIS schema';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    LEFT JOIN pg_depend d ON d.classid = 'pg_proc'::regclass
      AND d.objid = p.oid AND d.refclassid = 'pg_extension'::regclass
      AND d.refobjid = postgis_extension_oid AND d.deptype = 'e'
    WHERE n.nspname = postgis_schema
      AND p.proname IN ('st_distance', 'st_dwithin', 'st_x', 'st_y', 'st_makepoint', 'st_setsrid')
      AND d.objid IS NULL
  ) THEN
    RAISE EXCEPTION 'PostGIS schema contains shadowing spatial functions; review before applying Step 5.3';
  END IF;

  EXECUTE format('ALTER FUNCTION public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[], double precision, double precision) SET search_path TO pg_catalog, %I', postgis_schema);
  EXECUTE format('ALTER FUNCTION public.find_matching_workers(uuid, numeric) SET search_path TO pg_catalog, %I', postgis_schema);
  EXECUTE format('ALTER FUNCTION public.is_worker_eligible_for_job(uuid) SET search_path TO pg_catalog, %I', postgis_schema);
END;
$$;

COMMIT;
