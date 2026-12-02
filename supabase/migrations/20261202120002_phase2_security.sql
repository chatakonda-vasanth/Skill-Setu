-- Phase 2 security and lifecycle hardening. Apply after 20261202120001_skillsetu_core.sql.

-- New accounts are always customers. Worker/admin promotion is an administrative operation.
drop policy if exists profiles_self_insert on public.profiles;
create policy profiles_self_insert on public.profiles
for insert with check (id = auth.uid() and role = 'customer');

drop policy if exists worker_self_insert on public.worker_profiles;
create policy worker_self_insert on public.worker_profiles
for insert with check (public.is_admin() or (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'worker')));

-- Enforce the finite job state machine in the database, not in browser state.
create or replace function public.validate_job_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed boolean := false;
begin
  if new.status = old.status then return new; end if;
  allowed := (old.status, new.status) in (
    ('draft'::public.job_status, 'searching'::public.job_status),
    ('draft'::public.job_status, 'safety_escalated'::public.job_status),
    ('searching'::public.job_status, 'matched'::public.job_status),
    ('searching'::public.job_status, 'cancelled'::public.job_status),
    ('matched'::public.job_status, 'accepted'::public.job_status),
    ('matched'::public.job_status, 'cancelled'::public.job_status),
    ('accepted'::public.job_status, 'in_progress'::public.job_status),
    ('accepted'::public.job_status, 'cancelled'::public.job_status),
    ('in_progress'::public.job_status, 'completed'::public.job_status),
    ('safety_escalated'::public.job_status, 'cancelled'::public.job_status)
  );
  if not allowed then raise exception 'Invalid job status transition from % to %', old.status, new.status; end if;
  return new;
end;
$$;

drop trigger if exists validate_job_transition on public.jobs;
create trigger validate_job_transition before update of status on public.jobs for each row execute function public.validate_job_transition();

create or replace function public.record_job_status_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.job_status_history(job_id, actor_id, from_status, to_status, note)
    values (new.id, auth.uid(), old.status, new.status, null);
  end if;
  return new;
end;
$$;

drop trigger if exists job_status_history_trigger on public.jobs;
create trigger job_status_history_trigger after update of status on public.jobs for each row execute function public.record_job_status_history();

-- Security-definer functions perform ownership, verification and race checks atomically.
create or replace function public.cancel_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.jobs
  set status = 'cancelled'
  where id = p_job_id and customer_id = auth.uid() and status in ('draft', 'searching', 'matched', 'accepted');
  if not found then raise exception 'Job cannot be cancelled by this user in its current state'; end if;
end;
$$;

create or replace function public.submit_job_quote(p_job_id uuid, p_amount numeric)
returns public.job_quotes
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_quote public.job_quotes;
begin
  if p_amount < 0 or p_amount > 100000 or p_amount <> trunc(p_amount) then raise exception 'Quote amount is invalid'; end if;
  if not exists (select 1 from public.worker_profiles where user_id = auth.uid() and verification_status = 'verified' and is_available) then raise exception 'Only verified available workers may quote'; end if;
  if not exists (select 1 from public.jobs where id = p_job_id and status = 'searching') then raise exception 'Job is not accepting quotes'; end if;
  insert into public.job_quotes(job_id, worker_id, amount) values (p_job_id, auth.uid(), p_amount)
  on conflict (job_id, worker_id) do update set amount = excluded.amount, status = 'submitted'
  returning * into inserted_quote;
  return inserted_quote;
end;
$$;

create or replace function public.accept_job(p_job_id uuid, p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_quote public.job_quotes;
begin
  select * into selected_quote from public.job_quotes where id = p_quote_id and job_id = p_job_id and worker_id = auth.uid() and status = 'submitted' for update;
  if not found then raise exception 'Quote is not owned by this worker or is no longer available'; end if;
  update public.jobs set status = 'matched' where id = p_job_id and status = 'searching';
  if not found then raise exception 'Job is no longer available'; end if;
  insert into public.job_assignments(job_id, worker_id, accepted_at) values (p_job_id, auth.uid(), now());
  update public.job_quotes set status = 'approved' where id = p_quote_id;
  update public.jobs set status = 'accepted' where id = p_job_id;
end;
$$;

revoke all on function public.cancel_job(uuid) FROM PUBLIC, anon, authenticated;
grant execute on function public.cancel_job(uuid) to authenticated;
revoke all on function public.submit_job_quote(uuid, numeric) FROM PUBLIC, anon, authenticated;
grant execute on function public.submit_job_quote(uuid, numeric) to authenticated;
revoke all on function public.accept_job(uuid, uuid) FROM PUBLIC, anon, authenticated;
grant execute on function public.accept_job(uuid, uuid) to authenticated;

-- Direct worker updates would bypass the atomic acceptance function.
drop policy if exists jobs_assigned_worker_update on public.jobs;

-- Trigger entry points are not callable directly by API roles.
revoke all on function public.validate_job_transition() FROM PUBLIC, anon, authenticated;
revoke all on function public.record_job_status_history() FROM PUBLIC, anon, authenticated;
