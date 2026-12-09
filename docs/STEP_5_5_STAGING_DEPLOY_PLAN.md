# Step 5.5 staging deployment plan

The Step 5.5 workflow is limited to a push on `staging-deploy`. It validates a committed control file, rejects a staging URL that does not match the configured staging project reference, rejects a production reference match, exposes only migrations through `APPLY_UP_TO`, and never uses `--include-all` or migration repair.

## Part 1 audit

The audit covers the eight ordered files in `supabase/migrations/`. No migration changes the `auth` schema, creates a role, alters a role, changes default privileges, or changes a Realtime publication.

### Migration 001

`20261202120001_skillsetu_core.sql:2` runs `CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions` and `CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions`. Supabase documents enabling extensions with `CREATE EXTENSION ... WITH SCHEMA extensions`; the workflow records the hosted-role permission as **NOT VERIFIED** and proves it only by a controlled first apply. [1]

`20261202120001_skillsetu_core.sql:24` creates a foreign key to `auth.users(id)`. This reads the managed Auth table but does not alter it. Supabase documents referencing `auth.users` from public application tables and recommends `ON DELETE CASCADE`. The migration follows that pattern. [2]

The migration creates application objects in `public`, including the `profiles` and `worker_profiles` tables, RLS policies, triggers on public tables, explicit grants, and security-definer functions. These are ordinary application-schema changes. Supabase's hosted roles document identifies `postgres` as the admin role and `authenticated` and `anon` as API roles; the workflow does not assume those API roles can apply migrations. [3]

### Migration 002

`20261202120002_phase2_security.sql` replaces public-table policies, creates triggers on `public.jobs`, `public.worker_profiles`, and related application tables, and grants or revokes privileges on public functions. It contains no Auth, Storage, extension, role, default-privilege, publication, or Realtime statement.

### Migration 003

`20261202120003_phase3_marketplace.sql:58` creates `public.rate_limit_buckets.subject_id` as a foreign key to `auth.users(id)`. This is a reference only and follows the supported public-table-to-Auth pattern. [2]

`20261202120003_phase3_marketplace.sql:177` inserts or updates the `storage.buckets` row for `worker-documents`. This is **documented as supported; hosted-role permission not verified; will be proven by the first apply**. Supabase's Storage access-control documentation describes bucket metadata and its required operations, and the Storage quickstart documents creating a bucket by inserting into `storage.buckets`. [4]

`20261202120003_phase3_marketplace.sql:178` drops the named `worker_documents_storage_read` policy on `storage.objects`. `:179` creates the private-bucket SELECT policy. `:180` drops `worker_documents_storage_insert`; `:181` creates the INSERT policy. `:182` drops `worker_documents_storage_delete`; `:183` creates the DELETE policy. These policies are documented as supported Storage customizations. The migration compares the documented text `storage.objects.owner_id` to `auth.uid()::text`. [4] [5]

The migration also creates PostGIS geography columns, GiST indexes, public-table RLS policies, triggers, and explicit public-table/function ACLs. It does not create a Realtime publication entry.

### Migration 004

`20261202120004_phase4_customer_photos.sql:24` inserts or updates the `storage.buckets` row for `customer-photos`. This is **documented as supported; hosted-role permission not verified; will be proven by the first apply**. [4]

`:25` drops the named `customer_photos_storage_read` policy on `storage.objects`; `:26` creates the SELECT policy. `:27` drops the INSERT policy; `:28` creates it. `:29` drops the UPDATE policy; `:30` creates it. `:31` drops the DELETE policy; `:32` creates it. These are supported Storage RLS policy operations. The bucket is private, so object access remains policy-controlled. [4]

The remaining statements create `public.customer_photos`, enable RLS, and grant explicit metadata ACLs. There is no Auth-schema alteration, role change, default-privilege change, or Realtime publication change.

### Migration 005

`20261202120005_phase4_1_photo_lifecycle.sql` changes public application tables, indexes, functions, and grants only. It contains no Auth, Storage, extension, role, default-privilege, publication, or Realtime statement.

### Migration 006

`20261202120006_phase4_step5_recommendations.sql` changes public application functions, policies, tables, and grants only. Its PostGIS calls are schema-qualified as `extensions.st_distance` and `extensions.st_dwithin`. It contains no Auth, Storage, extension, role, default-privilege, publication, or Realtime statement.

### Migration 007

`20261202120007_phase4_step5_1_private_job_location.sql` changes public application functions and the public PostGIS geography table only. Its PostGIS calls are schema-qualified as `extensions.st_setsrid`, `extensions.st_makepoint`, and `extensions.geography`. It contains no Auth, Storage, role, default-privilege, publication, or Realtime statement.

### Migration 008

`20261202120008_phase4_step5_3_security_remediation.sql:135` drops the named `customer_photos_storage_delete` policy on `storage.objects`; `:136–150` recreates it with a protected delete predicate. This is a supported Storage policy customization. [4]

The migration revokes `CREATE` on `public`, changes public application tables and functions, and preserves legacy addresses before clearing the public job value. It contains no Auth-schema alteration, role creation, default-privilege change, or Realtime publication change.

### Dashboard-only settings

Phone authentication and its SMS provider are configured in the hosted project's Auth Providers dashboard. OTP expiry is also a hosted Auth setting and is not represented in these SQL migrations. Supabase documents phone-provider setup for hosted projects and states the default phone OTP expiry separately. [6]

## Part 2 controls

`APPLY_UP_TO` must contain an existing migration filename. The workflow copies only files whose numeric version is less than or equal to that filename's version into a temporary Supabase workspace. Migration 008 is additionally excluded unless `INCLUDE_008=true` and `CONFIRM_008=YES`.

The control-file hash is calculated over the exposed migration filenames and their SHA-256 digests in sorted order. The workflow rejects an empty or mismatched hash. `MODE=apply` also requires `CONFIRM=APPLY-<staging project ref>`.

The preflight uses `PGOPTIONS='-c default_transaction_read_only=on'` and the Supabase CLI's read-only query mode. It emits only server version, PostGIS availability and schema, the Storage owner-ID type, application-table count, and migration-history presence. It refuses to continue when application tables already exist.

After an apply, `supabase/tests/staging_verify_readonly.sql` checks only objects that are present. It reports `SKIPPED` for checks whose prerequisite objects are absent, which allows partial applies to be inspected without pretending that missing objects passed. It checks PostGIS placement, geography columns, GiST indexes, `storage.objects.owner_id`, RLS on present public application tables, absence of direct `anon` table privileges, and the documented table/function privilege contract.

## Guidance-only skill suggestions

The Supabase and Supabase PostgreSQL Best Practices guidance was used only to review the workflow shape, read-only verification, explicit grants, RLS checks, and Storage policy boundaries. No migration or application file was changed because of a skill suggestion. The suggestions are recorded here for later review: keep hosted schema assumptions behind preflight checks; keep Storage object policies least-privilege; keep application tables RLS-enabled; and use explicit ACLs rather than blanket grants.

## References

[1]: https://supabase.com/docs/guides/database/extensions "Postgres Extensions Overview"
[2]: https://supabase.com/docs/guides/auth/managing-user-data "Supabase User Management"
[3]: https://supabase.com/docs/guides/database/postgres/roles "Supabase Postgres Roles"
[4]: https://supabase.com/docs/guides/storage/security/access-control "Supabase Storage Access Control"
[5]: https://supabase.com/docs/guides/storage/schema "Supabase Storage Schema"
[6]: https://supabase.com/docs/guides/auth/phone-login "Supabase Phone Sign-in"
