-- Skill Setu core schema. Apply with Supabase CLI after reviewing for the pilot.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists postgis with schema extensions;

do $$ begin
  if not exists (
    select 1 from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'postgis' and n.nspname = 'extensions'
  ) then
    raise exception 'PostGIS must be installed in the extensions schema';
  end if;
end $$;

do $$ begin
  create type public.app_role as enum ('customer', 'worker', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.job_status as enum ('draft', 'searching', 'matched', 'accepted', 'in_progress', 'completed', 'cancelled', 'safety_escalated');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'customer',
  display_name text not null check (char_length(display_name) between 1 and 120),
  phone text,
  preferred_language text not null default 'EN' check (preferred_language in ('EN', 'TE', 'HI')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.worker_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  trade text not null check (char_length(trade) between 2 and 80),
  experience_years integer not null default 0 check (experience_years between 0 and 80),
  service_radius_km numeric(5,2) not null default 5 check (service_radius_km between 1 and 100),
  is_available boolean not null default false,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'under_review', 'verified', 'rejected', 'suspended')),
  work_location extensions.geography(point, 4326),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  trade text not null check (char_length(trade) between 2 and 80),
  issue text not null check (char_length(issue) between 8 and 500),
  urgency text not null default 'Normal' check (urgency in ('Normal', 'High')),
  language text not null default 'EN',
  status public.job_status not null default 'draft',
  safety_flag boolean not null default false,
  safety_reasons text[] not null default '{}',
  locality text not null check (char_length(locality) between 2 and 120),
  exact_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.job_assignments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.jobs(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(user_id) on delete restrict,
  assigned_at timestamptz not null default now(),
  accepted_at timestamptz,
  arrival_code_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.job_quotes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(user_id) on delete restrict,
  amount numeric(10,2) not null check (amount between 0 and 100000),
  visit_charge_disclosed boolean not null default true,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (job_id, worker_id)
);

create table if not exists public.job_status_history (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  from_status public.job_status,
  to_status public.job_status not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (char_length(action) between 2 and 120),
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists worker_profiles_location_idx on public.worker_profiles using gist (work_location);
create index if not exists worker_profiles_trade_available_idx on public.worker_profiles (trade, is_available, verification_status);
create index if not exists jobs_customer_created_idx on public.jobs (customer_id, created_at desc);
create index if not exists jobs_status_trade_idx on public.jobs (status, trade, created_at desc);
create index if not exists assignments_worker_idx on public.job_assignments (worker_id, created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$ begin
  new.updated_at = now();
  return new;
end; $$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists worker_profiles_updated_at on public.worker_profiles;
create trigger worker_profiles_updated_at before update on public.worker_profiles for each row execute function public.set_updated_at();
drop trigger if exists jobs_updated_at on public.jobs;
create trigger jobs_updated_at before update on public.jobs for each row execute function public.set_updated_at();

create or replace function public.prevent_protected_role_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin
  if not public.is_admin() and (new.role is distinct from old.role) then
    raise exception 'role changes require an administrator';
  end if;
  return new;
end; $$;

drop trigger if exists protected_role_changes on public.profiles;
create trigger protected_role_changes before update on public.profiles for each row execute function public.prevent_protected_role_changes();

create or replace function public.prevent_verification_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin
  if not public.is_admin() and (new.verification_status is distinct from old.verification_status) then
    raise exception 'verification changes require an administrator';
  end if;
  return new;
end; $$;

drop trigger if exists protected_verification_changes on public.worker_profiles;
create trigger protected_verification_changes before update on public.worker_profiles for each row execute function public.prevent_verification_changes();

alter table public.profiles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.job_assignments enable row level security;
alter table public.job_quotes enable row level security;
alter table public.job_status_history enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
drop policy if exists profiles_self_insert on public.profiles;
create policy profiles_self_insert on public.profiles for insert with check (id = auth.uid());

drop policy if exists worker_directory_read on public.worker_profiles;
create policy worker_directory_read on public.worker_profiles for select using (verification_status = 'verified' or user_id = auth.uid() or public.is_admin());
drop policy if exists worker_self_update on public.worker_profiles;
create policy worker_self_update on public.worker_profiles for update using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
drop policy if exists worker_self_insert on public.worker_profiles;
create policy worker_self_insert on public.worker_profiles for insert with check (user_id = auth.uid());

drop policy if exists jobs_customer_read on public.jobs;
create policy jobs_customer_read on public.jobs for select using (customer_id = auth.uid() or public.is_admin() or exists (select 1 from public.job_assignments a where a.job_id = jobs.id and a.worker_id = auth.uid()));
drop policy if exists jobs_verified_worker_read on public.jobs;
create policy jobs_verified_worker_read on public.jobs for select using (
  status = 'searching' and exists (
    select 1 from public.worker_profiles w
    where w.user_id = auth.uid() and w.verification_status = 'verified' and w.is_available and w.trade = jobs.trade
  )
);
drop policy if exists jobs_customer_insert on public.jobs;
create policy jobs_customer_insert on public.jobs for insert with check (customer_id = auth.uid());
drop policy if exists jobs_customer_update on public.jobs;
create policy jobs_customer_update on public.jobs for update using (customer_id = auth.uid() or public.is_admin()) with check (customer_id = auth.uid() or public.is_admin());
drop policy if exists jobs_assigned_worker_update on public.jobs;
create policy jobs_assigned_worker_update on public.jobs for update using (exists (select 1 from public.job_assignments a where a.job_id = jobs.id and a.worker_id = auth.uid())) with check (exists (select 1 from public.job_assignments a where a.job_id = jobs.id and a.worker_id = auth.uid()));

drop policy if exists assignments_participant_read on public.job_assignments;
create policy assignments_participant_read on public.job_assignments for select using (worker_id = auth.uid() or public.is_admin() or exists (select 1 from public.jobs j where j.id = job_assignments.job_id and j.customer_id = auth.uid()));
drop policy if exists assignments_worker_insert on public.job_assignments;
create policy assignments_worker_insert on public.job_assignments for insert with check (worker_id = auth.uid());

drop policy if exists quotes_participant_read on public.job_quotes;
create policy quotes_participant_read on public.job_quotes for select using (worker_id = auth.uid() or public.is_admin() or exists (select 1 from public.jobs j where j.id = job_quotes.job_id and j.customer_id = auth.uid()));
drop policy if exists quotes_worker_insert on public.job_quotes;
create policy quotes_worker_insert on public.job_quotes for insert with check (worker_id = auth.uid());
drop policy if exists quotes_worker_update on public.job_quotes;
create policy quotes_worker_update on public.job_quotes for update using (worker_id = auth.uid() or public.is_admin()) with check (worker_id = auth.uid() or public.is_admin());

drop policy if exists history_participant_read on public.job_status_history;
create policy history_participant_read on public.job_status_history for select using (actor_id = auth.uid() or public.is_admin() or exists (select 1 from public.jobs j where j.id = job_status_history.job_id and j.customer_id = auth.uid()));
drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs for select using (public.is_admin());
drop policy if exists audit_admin_insert on public.audit_logs;
create policy audit_admin_insert on public.audit_logs for insert with check (public.is_admin());

-- Explicit client ACLs. RLS remains the row-level boundary for authenticated access.
grant usage on schema public to authenticated;
revoke all on table public.profiles from public, anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;
revoke all on table public.worker_profiles from public, anon, authenticated;
grant select, insert, update on table public.worker_profiles to authenticated;
revoke all on table public.jobs from public, anon, authenticated;
grant select, insert, update on table public.jobs to authenticated;
revoke all on table public.job_assignments from public, anon, authenticated;
grant select, insert on table public.job_assignments to authenticated;
revoke all on table public.job_quotes from public, anon, authenticated;
grant select, insert, update on table public.job_quotes to authenticated;
revoke all on table public.job_status_history from public, anon, authenticated;
grant select on table public.job_status_history to authenticated;
revoke all on table public.audit_logs from public, anon, authenticated;
grant select, insert on table public.audit_logs to authenticated;

revoke all on function public.is_admin() FROM PUBLIC, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.set_updated_at() FROM PUBLIC, anon, authenticated;
revoke all on function public.prevent_protected_role_changes() FROM PUBLIC, anon, authenticated;
revoke all on function public.prevent_verification_changes() FROM PUBLIC, anon, authenticated;
