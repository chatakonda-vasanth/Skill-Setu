-- Phase 4 Step 4 private customer photo storage. Apply after 20261202120003_phase3_marketplace.sql.

create table if not exists public.customer_photos (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  storage_path text not null unique check (char_length(storage_path) between 8 and 500),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint not null check (byte_size between 1 and 8388608),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

alter table public.customer_photos enable row level security;
drop policy if exists customer_photos_owner_read on public.customer_photos;
create policy customer_photos_owner_read on public.customer_photos for select using (customer_id = auth.uid() or public.is_admin());
drop policy if exists customer_photos_owner_insert on public.customer_photos;
create policy customer_photos_owner_insert on public.customer_photos for insert with check (customer_id = auth.uid());
drop policy if exists customer_photos_owner_update on public.customer_photos;
create policy customer_photos_owner_update on public.customer_photos for update using (customer_id = auth.uid() or public.is_admin()) with check (customer_id = auth.uid() or public.is_admin());
drop policy if exists customer_photos_owner_delete on public.customer_photos;
create policy customer_photos_owner_delete on public.customer_photos for delete using (customer_id = auth.uid() or public.is_admin());

insert into storage.buckets (id, name, public) values ('customer-photos', 'customer-photos', false) on conflict (id) do update set public = false;
drop policy if exists customer_photos_storage_read on storage.objects;
create policy customer_photos_storage_read on storage.objects for select using (bucket_id = 'customer-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists customer_photos_storage_insert on storage.objects;
create policy customer_photos_storage_insert on storage.objects for insert with check (bucket_id = 'customer-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists customer_photos_storage_update on storage.objects;
create policy customer_photos_storage_update on storage.objects for update using (bucket_id = 'customer-photos' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'customer-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists customer_photos_storage_delete on storage.objects;
create policy customer_photos_storage_delete on storage.objects for delete using (bucket_id = 'customer-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- A scheduled retention worker should delete abandoned rows and objects after expires_at.

-- Explicit metadata ACL; Storage object access is governed separately by Storage RLS.
revoke all on table public.customer_photos from public, anon, authenticated;
grant select, insert, update, delete on table public.customer_photos to authenticated;
