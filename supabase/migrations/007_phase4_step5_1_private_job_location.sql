-- Phase 4 Step 5.1: transactionally create an idempotent job and its private matching location.
-- Apply after 006_phase4_step5_recommendations.sql in a non-production project first.

DROP FUNCTION IF EXISTS public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[]);

CREATE FUNCTION public.create_customer_job_with_photos(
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
SET search_path = public
AS $$
DECLARE
  created_job public.jobs;
  requested_count integer := coalesce(array_length(p_photo_paths, 1), 0);
  associated_count integer := 0;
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
  IF exists (select 1 from unnest(coalesce(p_photo_paths, '{}'::text[])) path group by path having count(*) > 1) THEN RAISE EXCEPTION 'Photo paths must be unique'; END IF;

  -- Partial unique index from 005 makes repeated/concurrent request IDs resolve to one job.
  INSERT INTO public.jobs(customer_id, client_request_id, trade, issue, urgency, language, safety_flag, safety_reasons, locality, status)
  VALUES (auth.uid(), p_request_id, p_trade, p_issue, p_urgency, p_language, p_safety_flag, p_safety_reasons, 'Private service area',
    CASE WHEN p_safety_flag THEN 'safety_escalated'::public.job_status ELSE 'searching'::public.job_status END)
  ON CONFLICT (customer_id, client_request_id) WHERE client_request_id IS NOT NULL
  DO UPDATE SET client_request_id = excluded.client_request_id
  RETURNING * INTO created_job;

  -- Location is private and one-to-one with the job. Do not store or return a street address.
  INSERT INTO public.job_private_locations(job_id, location, exact_address)
  VALUES (created_job.id, st_setsrid(st_makepoint(p_longitude, p_latitude), 4326)::geography, NULL)
  ON CONFLICT (job_id) DO UPDATE SET location = excluded.location;

  IF requested_count > 0 THEN
    UPDATE public.customer_photos
      SET job_id = created_job.id, expires_at = now() + interval '30 days'
      WHERE customer_id = auth.uid()
        AND storage_path = any(p_photo_paths)
        AND retention_hold = false
        AND (job_id IS NULL OR job_id = created_job.id);
    GET DIAGNOSTICS associated_count = ROW_COUNT;
    IF associated_count <> requested_count THEN RAISE EXCEPTION 'One or more photos are not owned by this customer or are already associated'; END IF;
  END IF;

  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), 'customer_job_location_saved', 'job', created_job.id,
    jsonb_build_object('photo_count', requested_count, 'location_private', true));
  RETURN created_job;
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[], double precision, double precision) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[], double precision, double precision) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[], double precision, double precision) TO authenticated;
