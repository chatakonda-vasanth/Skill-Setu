-- Phase 4 Step 5: transparent recommendations. Apply after 20261202120005_phase4_1_photo_lifecycle.sql.
-- Reuses the Phase 3 PostGIS RPC. Results contain no coordinates, exact addresses, phone numbers or ratings.
DROP FUNCTION IF EXISTS public.find_matching_workers(uuid, numeric);
CREATE FUNCTION public.find_matching_workers(p_job_id uuid, p_radius_km numeric DEFAULT NULL)
RETURNS TABLE(
  worker_id uuid,
  display_name text,
  worker_trade text,
  experience_years integer,
  distance_km numeric,
  verification_status text,
  is_available boolean,
  service_radius_km numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT w.user_id,
         p.display_name,
         w.trade,
         w.experience_years,
         round((extensions.st_distance(w.work_location, l.location) / 1000.0)::numeric, 2),
         w.verification_status,
         w.is_available,
         w.service_radius_km
  FROM public.jobs j
  JOIN public.job_private_locations l ON l.job_id = j.id
  JOIN public.worker_profiles w ON
    CASE lower(trim(j.trade))
      WHEN 'plumbing' THEN lower(trim(w.trade)) IN ('plumbing', 'plumber')
      WHEN 'plumber' THEN lower(trim(w.trade)) IN ('plumbing', 'plumber')
      WHEN 'electrical' THEN lower(trim(w.trade)) IN ('electrical', 'electrician')
      WHEN 'electrician' THEN lower(trim(w.trade)) IN ('electrical', 'electrician')
      WHEN 'ac repair' THEN lower(trim(w.trade)) IN ('ac repair', 'air conditioning', 'hvac')
      WHEN 'carpentry' THEN lower(trim(w.trade)) IN ('carpentry', 'carpenter')
      WHEN 'carpenter' THEN lower(trim(w.trade)) IN ('carpentry', 'carpenter')
      WHEN 'painting' THEN lower(trim(w.trade)) IN ('painting', 'painter')
      WHEN 'painter' THEN lower(trim(w.trade)) IN ('painting', 'painter')
      WHEN 'appliance repair' THEN lower(trim(w.trade)) IN ('appliance repair', 'appliance technician', 'appliance')
      WHEN 'appliance technician' THEN lower(trim(w.trade)) IN ('appliance repair', 'appliance technician', 'appliance')
      WHEN 'appliance' THEN lower(trim(w.trade)) IN ('appliance repair', 'appliance technician', 'appliance')
      ELSE false
    END
    AND w.is_available
    AND w.verification_status = 'verified'
    AND (w.verification_expires_at IS NULL OR w.verification_expires_at > now())
    AND w.work_location IS NOT NULL
  JOIN public.profiles p ON p.id = w.user_id AND p.role = 'worker'
  WHERE j.id = p_job_id
    AND j.status = 'searching'
    AND NOT j.safety_flag
    AND (j.customer_id = auth.uid() OR public.is_admin())
    AND extensions.st_dwithin(
      w.work_location,
      l.location,
      greatest(0, least(coalesce(p_radius_km, j.matching_radius_km), j.matching_radius_km, w.service_radius_km)) * 1000
    )
  ORDER BY extensions.st_distance(w.work_location, l.location), w.user_id
  LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.find_matching_workers(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_matching_workers(uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_worker_eligible_for_job(p_job_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.jobs j
    JOIN public.job_private_locations l ON l.job_id = j.id
    JOIN public.profiles actor ON actor.id = auth.uid() AND actor.role = 'worker'
    JOIN public.worker_profiles w ON w.user_id = auth.uid()
      AND CASE lower(trim(j.trade))
        WHEN 'plumbing' THEN lower(trim(w.trade)) IN ('plumbing', 'plumber')
        WHEN 'plumber' THEN lower(trim(w.trade)) IN ('plumbing', 'plumber')
        WHEN 'electrical' THEN lower(trim(w.trade)) IN ('electrical', 'electrician')
        WHEN 'electrician' THEN lower(trim(w.trade)) IN ('electrical', 'electrician')
        WHEN 'ac repair' THEN lower(trim(w.trade)) IN ('ac repair', 'air conditioning', 'hvac')
        WHEN 'carpentry' THEN lower(trim(w.trade)) IN ('carpentry', 'carpenter')
        WHEN 'carpenter' THEN lower(trim(w.trade)) IN ('carpentry', 'carpenter')
        WHEN 'painting' THEN lower(trim(w.trade)) IN ('painting', 'painter')
        WHEN 'painter' THEN lower(trim(w.trade)) IN ('painting', 'painter')
        WHEN 'appliance repair' THEN lower(trim(w.trade)) IN ('appliance repair', 'appliance technician', 'appliance')
        WHEN 'appliance technician' THEN lower(trim(w.trade)) IN ('appliance repair', 'appliance technician', 'appliance')
        WHEN 'appliance' THEN lower(trim(w.trade)) IN ('appliance repair', 'appliance technician', 'appliance')
        ELSE false
      END
    WHERE j.id = p_job_id AND j.status = 'searching' AND NOT j.safety_flag
      AND w.is_available AND w.verification_status = 'verified'
      AND (w.verification_expires_at IS NULL OR w.verification_expires_at > now())
      AND w.work_location IS NOT NULL
      AND extensions.st_dwithin(w.work_location, l.location, least(j.matching_radius_km, w.service_radius_km) * 1000)
  );
$$;
REVOKE ALL ON FUNCTION public.is_worker_eligible_for_job(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_worker_eligible_for_job(uuid) TO authenticated;
DROP POLICY IF EXISTS jobs_verified_worker_read ON public.jobs;
CREATE POLICY jobs_verified_worker_read ON public.jobs FOR SELECT USING (
  status = 'searching' AND public.is_worker_eligible_for_job(id)
);

-- A customer may express a non-binding preference; it never creates an assignment or bypasses quote acceptance.
CREATE TABLE IF NOT EXISTS public.job_worker_preferences (
  job_id uuid PRIMARY KEY REFERENCES public.jobs(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.worker_profiles(user_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS job_worker_preferences_worker_idx ON public.job_worker_preferences(worker_id, created_at DESC);
ALTER TABLE public.job_worker_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS job_worker_preferences_participant_read ON public.job_worker_preferences;
CREATE POLICY job_worker_preferences_participant_read ON public.job_worker_preferences FOR SELECT USING (customer_id = auth.uid() OR worker_id = auth.uid() OR public.is_admin());
REVOKE ALL ON TABLE public.job_worker_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.job_worker_preferences TO authenticated;

CREATE OR REPLACE FUNCTION public.select_recommended_worker(p_job_id uuid, p_worker_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE customer uuid := auth.uid();
BEGIN
  IF customer IS NULL OR NOT EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = p_job_id AND j.customer_id = customer AND j.status = 'searching' AND NOT j.safety_flag) THEN
    RAISE EXCEPTION 'Only the owning customer may select a worker for an ordinary searching request';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.find_matching_workers(p_job_id, NULL) m WHERE m.worker_id = p_worker_id) THEN
    RAISE EXCEPTION 'Worker is no longer eligible for this request';
  END IF;
  INSERT INTO public.job_worker_preferences(job_id, customer_id, worker_id)
  VALUES (p_job_id, customer, p_worker_id)
  ON CONFLICT (job_id) DO UPDATE SET customer_id = excluded.customer_id, worker_id = excluded.worker_id, created_at = now();
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  VALUES (customer, 'customer_worker_preference_selected', 'job', p_job_id, jsonb_build_object('worker_id', p_worker_id, 'non_binding', true));
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.select_recommended_worker(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.select_recommended_worker(uuid, uuid) TO authenticated;

-- After a customer makes a preference, only that worker may quote; customer acceptance remains a separate step.
CREATE OR REPLACE FUNCTION public.submit_job_quote(p_job_id uuid, p_amount numeric)
RETURNS public.job_quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE inserted_quote public.job_quotes;
BEGIN
  IF p_amount < 0 OR p_amount > 100000 OR p_amount <> trunc(p_amount) THEN RAISE EXCEPTION 'Quote amount is invalid'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.worker_profiles w
    WHERE w.user_id = auth.uid() AND w.verification_status = 'verified' AND w.is_available
      AND (w.verification_expires_at IS NULL OR w.verification_expires_at > now())
  ) THEN RAISE EXCEPTION 'Only verified available workers may quote'; END IF;
  IF NOT public.is_worker_eligible_for_job(p_job_id) THEN RAISE EXCEPTION 'Worker is not eligible for this job or service area'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.jobs WHERE id = p_job_id AND status = 'searching') THEN RAISE EXCEPTION 'Job is not accepting quotes'; END IF;
  IF EXISTS (SELECT 1 FROM public.job_worker_preferences pref WHERE pref.job_id = p_job_id AND pref.worker_id <> auth.uid()) THEN
    RAISE EXCEPTION 'The customer selected another worker';
  END IF;
  INSERT INTO public.job_quotes(job_id, worker_id, amount) VALUES (p_job_id, auth.uid(), p_amount)
  ON CONFLICT (job_id, worker_id) DO UPDATE SET amount = excluded.amount, status = 'submitted'
  RETURNING * INTO inserted_quote;
  RETURN inserted_quote;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_job_quote(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_job_quote(uuid, numeric) TO authenticated;
