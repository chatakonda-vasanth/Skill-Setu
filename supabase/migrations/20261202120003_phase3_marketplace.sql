-- Phase 3 marketplace/security foundations. Apply after 001 and 002 in a non-production project first.

-- Keep customer location and exact address out of the broadly readable jobs row.
create table if not exists public.job_private_locations (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  location extensions.geography(point, 4326) not null,
  exact_address text,
  created_at timestamptz not null default now()
);

alter table public.jobs add column if not exists matching_radius_km numeric(5,2) not null default 5 check (matching_radius_km between 1 and 100);

create table if not exists public.worker_documents (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(user_id) on delete cascade,
  document_type text not null check (document_type in ('government_id', 'trade_certificate', 'selfie', 'address_proof')),
  storage_path text not null unique check (char_length(storage_path) between 8 and 500),
  status text not null default 'pending' check (status in ('pending', 'under_review', 'approved', 'rejected', 'expired')),
  expires_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.worker_verification_history (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(user_id) on delete cascade,
  document_id uuid references public.worker_documents(id) on delete set null,
  from_status text,
  to_status text not null,
  actor_id uuid references public.profiles(id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);

alter table public.worker_profiles add column if not exists verification_expires_at timestamptz;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete cascade,
  channel text not null check (channel in ('sms', 'ivr', 'in_app')),
  template_key text not null check (char_length(template_key) between 2 and 100),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'processing', 'sent', 'failed', 'dead_letter')),
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 200),
  attempts integer not null default 0 check (attempts between 0 and 20),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error text check (last_error is null or char_length(last_error) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rate_limit_buckets (
  subject_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (char_length(action) between 2 and 80),
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (subject_id, action, window_started_at)
);

create index if not exists job_private_locations_geo_idx on public.job_private_locations using gist (location);
create index if not exists worker_documents_worker_status_idx on public.worker_documents(worker_id, status, expires_at);
create index if not exists worker_documents_review_idx on public.worker_documents(status, created_at);
create index if not exists notifications_delivery_idx on public.notifications(status, next_attempt_at);
create index if not exists notifications_recipient_idx on public.notifications(recipient_id, created_at desc);

-- Expired verification can never remain visible as verified after a write.
create or replace function public.expire_worker_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.verification_status = 'verified' and new.verification_expires_at is not null and new.verification_expires_at <= now() then
    new.verification_status = 'expired';
  end if;
  return new;
end;
$$;

drop trigger if exists expire_worker_verification on public.worker_profiles;
create trigger expire_worker_verification before insert or update on public.worker_profiles for each row execute function public.expire_worker_verification();

create or replace function public.protect_document_review_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'pending'
      or new.reviewed_by is not null
      or new.reviewed_at is not null
      or new.rejection_reason is not null then
      raise exception 'New worker documents must start pending and unreviewed';
    end if;
    if not public.is_admin() then
      new.created_at = now();
    end if;
  elsif not public.is_admin() then
    if new.created_at is distinct from old.created_at then
      raise exception 'Document creation time cannot be changed by owner';
    end if;
    if new.status is distinct from old.status
      or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at
      or new.rejection_reason is distinct from old.rejection_reason then
      raise exception 'Document review fields require an administrator';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists protect_document_review_fields on public.worker_documents;
create trigger protect_document_review_fields before insert or update on public.worker_documents for each row execute function public.protect_document_review_fields();

create or replace function public.record_verification_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.worker_verification_history(worker_id, document_id, from_status, to_status, actor_id, note)
    values (new.worker_id, new.id, old.status, new.status, auth.uid(), new.rejection_reason);
  end if;
  return new;
end;
$$;

drop trigger if exists record_verification_history on public.worker_documents;
create trigger record_verification_history after update of status on public.worker_documents for each row execute function public.record_verification_history();

-- Only authenticated participants can see their private location; matching returns distance, never coordinates.
alter table public.job_private_locations enable row level security;
drop policy if exists private_location_participant_read on public.job_private_locations;
create policy private_location_participant_read on public.job_private_locations for select using (
  public.is_admin() or exists (select 1 from public.jobs j where j.id = job_private_locations.job_id and j.customer_id = auth.uid())
);
drop policy if exists private_location_customer_insert on public.job_private_locations;
create policy private_location_customer_insert on public.job_private_locations for insert with check (exists (select 1 from public.jobs j where j.id = job_private_locations.job_id and j.customer_id = auth.uid()));
drop policy if exists private_location_customer_update on public.job_private_locations;
create policy private_location_customer_update on public.job_private_locations for update using (exists (select 1 from public.jobs j where j.id = job_private_locations.job_id and j.customer_id = auth.uid())) with check (exists (select 1 from public.jobs j where j.id = job_private_locations.job_id and j.customer_id = auth.uid()));

alter table public.worker_documents enable row level security;
drop policy if exists worker_documents_participant_read on public.worker_documents;
create policy worker_documents_participant_read on public.worker_documents for select using (worker_id = auth.uid() or public.is_admin());
drop policy if exists worker_documents_owner_insert on public.worker_documents;
create policy worker_documents_owner_insert on public.worker_documents for insert with check (worker_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and rejection_reason is null);
drop policy if exists worker_documents_owner_delete on public.worker_documents;
create policy worker_documents_owner_delete on public.worker_documents for delete using (worker_id = auth.uid() and status in ('pending', 'rejected', 'expired'));
drop policy if exists worker_documents_admin_update on public.worker_documents;
create policy worker_documents_admin_update on public.worker_documents for update using (public.is_admin()) with check (public.is_admin());

alter table public.worker_verification_history enable row level security;
drop policy if exists worker_verification_history_participant_read on public.worker_verification_history;
create policy worker_verification_history_participant_read on public.worker_verification_history for select using (worker_id = auth.uid() or public.is_admin());

alter table public.notifications enable row level security;
drop policy if exists notifications_recipient_read on public.notifications;
create policy notifications_recipient_read on public.notifications for select using (recipient_id = auth.uid() or public.is_admin());
drop policy if exists notifications_admin_insert on public.notifications;
create policy notifications_admin_insert on public.notifications for insert with check (public.is_admin());
drop policy if exists notifications_admin_update on public.notifications;
create policy notifications_admin_update on public.notifications for update using (public.is_admin()) with check (public.is_admin());

-- Private bucket and object policies. Provider workers must use signed URLs; public reads are disallowed.
insert into storage.buckets (id, name, public) values ('worker-documents', 'worker-documents', false) on conflict (id) do update set public = false;
drop policy if exists worker_documents_storage_read on storage.objects;
create policy worker_documents_storage_read on storage.objects for select using (bucket_id = 'worker-documents' and (owner_id = (select auth.uid()::text) or public.is_admin()));
drop policy if exists worker_documents_storage_insert on storage.objects;
create policy worker_documents_storage_insert on storage.objects for insert with check (bucket_id = 'worker-documents' and owner_id = (select auth.uid()::text));
drop policy if exists worker_documents_storage_delete on storage.objects;
create policy worker_documents_storage_delete on storage.objects for delete using (bucket_id = 'worker-documents' and owner_id = (select auth.uid()::text));

create or replace function public.find_matching_workers(p_job_id uuid, p_radius_km numeric default null)
returns table(worker_id uuid, distance_km numeric)
language sql
security definer
set search_path = public
as $$
  select w.user_id, round((extensions.st_distance(w.work_location, l.location) / 1000.0)::numeric, 2)
  from public.jobs j
  join public.job_private_locations l on l.job_id = j.id
  join public.worker_profiles w on w.trade = j.trade and w.is_available and w.verification_status = 'verified'
    and (w.verification_expires_at is null or w.verification_expires_at > now())
    and w.work_location is not null
  where j.id = p_job_id and j.status = 'searching'
    and (j.customer_id = auth.uid() or public.is_admin())
    and extensions.st_dwithin(w.work_location, l.location, coalesce(p_radius_km, j.matching_radius_km) * 1000)
  order by extensions.st_distance(w.work_location, l.location)
  limit 50;
$$;
revoke all on function public.find_matching_workers(uuid, numeric) FROM PUBLIC, anon, authenticated;
grant execute on function public.find_matching_workers(uuid, numeric) to authenticated;

create or replace function public.enqueue_notification(p_recipient_id uuid, p_job_id uuid, p_channel text, p_template_key text, p_payload jsonb, p_idempotency_key text)
returns public.notifications
language plpgsql
security definer
set search_path = public
as $$
declare n public.notifications;
begin
  if not public.is_admin() then raise exception 'Only server/admin operations may enqueue notifications'; end if;
  insert into public.notifications(recipient_id, job_id, channel, template_key, payload, idempotency_key)
  values (p_recipient_id, p_job_id, p_channel, p_template_key, coalesce(p_payload, '{}'::jsonb), p_idempotency_key)
  on conflict (idempotency_key) do update set updated_at = now()
  returning * into n;
  return n;
end;
$$;
revoke all on function public.enqueue_notification(uuid, uuid, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
grant execute on function public.enqueue_notification(uuid, uuid, text, text, jsonb, text) to authenticated;

create or replace function public.consume_rate_limit(p_action text, p_limit integer, p_window_seconds integer default 60)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare subject uuid := auth.uid(); started timestamptz; current_count integer;
begin
  if p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'p_window_seconds must be at least 1';
  end if;
  if subject is null or p_limit is null or p_limit < 1 then return false; end if;
  started := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limit_buckets(subject_id, action, window_started_at, request_count) values (subject, p_action, started, 1)
  on conflict (subject_id, action, window_started_at) do update set request_count = rate_limit_buckets.request_count + 1
  returning request_count into current_count;
  return current_count <= p_limit;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;

alter table public.rate_limit_buckets enable row level security;

-- Explicit ACLs; row visibility remains controlled by the policies above.
revoke all on table public.job_private_locations from public, anon, authenticated;
grant select, insert, update on table public.job_private_locations to authenticated;
revoke all on table public.worker_documents from public, anon, authenticated;
grant select, insert, update, delete on table public.worker_documents to authenticated;
revoke all on table public.worker_verification_history from public, anon, authenticated;
grant select on table public.worker_verification_history to authenticated;
revoke all on table public.notifications from public, anon, authenticated;
grant select, insert, update on table public.notifications to authenticated;
revoke all on table public.rate_limit_buckets from public, anon, authenticated;
revoke all on function public.expire_worker_verification() FROM PUBLIC, anon, authenticated;
revoke all on function public.protect_document_review_fields() FROM PUBLIC, anon, authenticated;
revoke all on function public.record_verification_history() FROM PUBLIC, anon, authenticated;
