# Skill Setu database grants contract

This contract applies to the eight ordered migrations in `supabase/migrations/`. Row-level security (RLS) remains mandatory wherever enabled; SQL grants permit an operation but do not authorize any row beyond the applicable RLS policies. The migrations revoke each table/function's direct ACL from `PUBLIC` and `anon`, clear any prior direct `authenticated` grant where necessary, then grant only the operations listed below. No `GRANT ALL`, all-tables grant, or default-privilege grant is part of this contract.

## Table privileges

| Table | `authenticated` privileges | RLS purpose / restriction |
| --- | --- | --- |
| `public.profiles` | `SELECT, INSERT, UPDATE` | Own profile/admin policies; protected role changes remain trigger-guarded. |
| `public.worker_profiles` | `SELECT, INSERT, UPDATE` | Verified directory/self/admin policies; verification status remains trigger-guarded. |
| `public.jobs` | `SELECT, INSERT, UPDATE` | Customer/eligible-worker reads and customer writes are RLS/trigger constrained; no direct delete. |
| `public.job_assignments` | `SELECT, INSERT` | Participant reads and worker-scoped insert policy; no update/delete grant. |
| `public.job_quotes` | `SELECT, INSERT, UPDATE` | Participant reads and worker/admin policies; quote acceptance remains the existing RPC/state flow. |
| `public.job_status_history` | `SELECT` | Participant/admin visibility; status-history writes are trigger-owned. |
| `public.audit_logs` | `SELECT, INSERT` | Admin-only RLS policies; migration RPCs perform their own audited writes. |
| `public.job_private_locations` | `SELECT, INSERT, UPDATE` | Customer/participant policies preserve exact-coordinate privacy. |
| `public.worker_documents` | `SELECT, INSERT, UPDATE, DELETE` | Owner/admin RLS and database trigger enforce pending initial state and admin-only review changes. |
| `public.worker_verification_history` | `SELECT` | Worker/admin visibility; history writes are trigger-owned. |
| `public.notifications` | `SELECT, INSERT, UPDATE` | Recipient/admin read and admin-only writes; no direct delete. |
| `public.rate_limit_buckets` | None | Only the security-definer rate-limit RPC may access it; no client table policy. |
| `public.customer_photos` | `SELECT, INSERT, UPDATE, DELETE` | RLS limits customer metadata creation and admin/lifecycle mutations; the 008 policies preserve photo retention and ownership restrictions. |
| `public.job_worker_preferences` | `SELECT` | Participant/admin read; writes only through the authenticated selection RPC. |
| `public.job_private_addresses` | `SELECT` | Customer/admin-only RLS after 008; never exposed on the worker-readable jobs row. |

Storage-owned relations are not included in direct table grants. The migrations manage only bucket metadata and policies on `storage.objects`; actual object operations continue through Supabase Storage and its platform-managed grants/RLS.

## Function privileges

Every function has explicit ACL statements. API-callable RPCs revoke `PUBLIC`, `anon`, and inherited/direct `authenticated` privileges first, then grant `EXECUTE` to `authenticated`. The callable RPCs are `public.is_admin()`, `cancel_job(uuid)`, `submit_job_quote(uuid, numeric)`, `accept_job(uuid, uuid)`, `find_matching_workers(uuid, numeric)`, `enqueue_notification(uuid, uuid, text, text, jsonb, text)`, `consume_rate_limit(text, integer, integer)`, both `create_customer_job_with_photos` signatures in their respective migration stages, `claim_expired_customer_photos(integer)`, `finalize_customer_photo_cleanup(uuid, boolean)`, `is_worker_eligible_for_job(uuid)`, and `select_recommended_worker(uuid, uuid)`. Each remains constrained by its own identity/admin checks and existing business conditions.

Trigger-only functions—`set_updated_at()`, `prevent_protected_role_changes()`, `prevent_verification_changes()`, `validate_job_transition()`, `record_job_status_history()`, `expire_worker_verification()`, `protect_document_review_fields()`, and `record_verification_history()`—revoke `EXECUTE` from `PUBLIC`, `anon`, and `authenticated`. PostgreSQL invokes them through their attached triggers; clients do not call them as RPCs.

`service_role` is not granted explicitly by these migrations. Service-role operation remains governed by Supabase's privileged role behavior and is not a client-access workaround. No default privileges are changed; each migration states object ACLs on each affected object.
