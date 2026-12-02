-- Phase 4 Step 4.1 photo lifecycle hardening. Apply after 20261202120004_phase4_customer_photos.sql.

alter table public.jobs add column if not exists client_request_id uuid;
create unique index if not exists jobs_customer_client_request_idx on public.jobs(customer_id, client_request_id) where client_request_id is not null;

alter table public.customer_photos add column if not exists retention_hold boolean not null default false;
alter table public.customer_photos add column if not exists cleanup_claimed_at timestamptz;
alter table public.customer_photos add column if not exists cleanup_attempts integer not null default 0 check (cleanup_attempts between 0 and 20);
create index if not exists customer_photos_cleanup_idx on public.customer_photos(expires_at, cleanup_claimed_at) where job_id is null and retention_hold = false;

create or replace function public.create_customer_job_with_photos(
  p_request_id uuid,
  p_trade text,
  p_issue text,
  p_urgency text,
  p_language text,
  p_safety_flag boolean,
  p_safety_reasons text[],
  p_locality text,
  p_photo_paths text[] default '{}'
)
returns public.jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  created_job public.jobs;
  requested_count integer := coalesce(array_length(p_photo_paths, 1), 0);
  associated_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Authentication is required'; end if;
  if p_request_id is null then raise exception 'A client request id is required'; end if;
  if requested_count > 3 then raise exception 'At most three photos may be associated'; end if;
  if exists (select 1 from unnest(coalesce(p_photo_paths, '{}'::text[])) path group by path having count(*) > 1) then raise exception 'Photo paths must be unique'; end if;

  select * into created_job from public.jobs where customer_id = auth.uid() and client_request_id = p_request_id for update;
  if not found then
    insert into public.jobs(customer_id, client_request_id, trade, issue, urgency, language, safety_flag, safety_reasons, locality, status)
    values (auth.uid(), p_request_id, p_trade, p_issue, p_urgency, p_language, p_safety_flag, p_safety_reasons, p_locality, case when p_safety_flag then 'safety_escalated'::public.job_status else 'searching'::public.job_status end)
    returning * into created_job;
  end if;

  if requested_count > 0 then
    update public.customer_photos
      set job_id = created_job.id, expires_at = now() + interval '30 days'
      where customer_id = auth.uid()
        and storage_path = any(p_photo_paths)
        and retention_hold = false
        and (job_id is null or job_id = created_job.id);
    get diagnostics associated_count = row_count;
    if associated_count <> requested_count then raise exception 'One or more photos are not owned by this customer or are already associated'; end if;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'customer_job_photo_associated', 'job', created_job.id, jsonb_build_object('photo_count', requested_count));
  return created_job;
end;
$$;

revoke all on function public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[]) FROM PUBLIC, anon, authenticated;
grant execute on function public.create_customer_job_with_photos(uuid, text, text, text, text, boolean, text[], text, text[]) to authenticated;

create or replace function public.claim_expired_customer_photos(p_limit integer default 50)
returns table (id uuid, storage_path text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only an administrator may claim photo cleanup'; end if;
  return query
    with candidates as (
      select cp.id, cp.storage_path
      from public.customer_photos cp
      where cp.job_id is null
        and cp.retention_hold = false
        and cp.expires_at < now()
        and (cp.cleanup_claimed_at is null or cp.cleanup_claimed_at < now() - interval '1 hour')
      order by cp.expires_at
      limit greatest(1, least(coalesce(p_limit, 50), 200))
      for update skip locked
    ), claimed as (
      update public.customer_photos cp
      set cleanup_claimed_at = now(), cleanup_attempts = cp.cleanup_attempts + 1
      from candidates c
      where cp.id = c.id and cp.cleanup_attempts < 20
      returning cp.id, cp.storage_path
    ),
    audited as (
      insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
        select auth.uid(), 'customer_photo_cleanup_claimed', 'customer_photo', id, jsonb_build_object('storage_path', storage_path)
        from claimed
      returning entity_id
    )
    select claimed.id, claimed.storage_path
    from claimed
    join audited on audited.entity_id = claimed.id;
end;
$$;

create or replace function public.finalize_customer_photo_cleanup(p_photo_id uuid, p_deleted boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted boolean := false;
  deleted_count integer := 0;
begin
  if not public.is_admin() then raise exception 'Only an administrator may finalize photo cleanup'; end if;
  if p_deleted then
    delete from public.customer_photos where id = p_photo_id and job_id is null and retention_hold = false and cleanup_claimed_at is not null;
    get diagnostics deleted_count = row_count;
    deleted := deleted_count > 0;
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
      values (auth.uid(), 'customer_photo_cleanup_completed', 'customer_photo', p_photo_id, jsonb_build_object('deleted', deleted));
    return deleted;
  end if;
  update public.customer_photos set cleanup_claimed_at = null where id = p_photo_id and job_id is null and retention_hold = false;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), 'customer_photo_cleanup_retry', 'customer_photo', p_photo_id, jsonb_build_object('deleted', false));
  return false;
end;
$$;

revoke all on function public.claim_expired_customer_photos(integer) FROM PUBLIC, anon, authenticated;
grant execute on function public.claim_expired_customer_photos(integer) to authenticated;
revoke all on function public.finalize_customer_photo_cleanup(uuid, boolean) FROM PUBLIC, anon, authenticated;
grant execute on function public.finalize_customer_photo_cleanup(uuid, boolean) to authenticated;
