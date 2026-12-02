# Phase 4 Step 5.3 — Security Remediation Review Report

**Repository:** `chatakonda-vasanth/Skill-Setu`
**Branch:** `phase-4/ai-powered-intelligence`
**Baseline `HEAD`:** `0cc7c2f34e61a3d69d25174fa11e6788b0451dec`
**Scope:** Local source changes and regression coverage based on the Step 5.2 static audit. No database was contacted or changed; migration 008 was not applied. No production or real customer data was accessed. Nothing was pushed, merged, deployed, or started for Step 6.

## Status

**Implementation ready for review; database validation remains BLOCKED.** The remediation is an additive forward migration, plus static migration contracts and an opt-in staging authenticated-role harness. These are local source changes only—not a live security sign-off. SQL syntax, RLS behavior, transaction behavior, migration upgrade compatibility, PostGIS runtime resolution, and Storage integration remain unverified on PostgreSQL/Supabase because no SQL/Supabase/Docker tooling or staging configuration was available.

The existing untracked `PHASE4_STEP5_2_STATIC_AUDIT.md` was preserved unchanged.

## Findings and remediation

| Step 5.2 finding | Step 5.3 change | Evidence/status |
|---|---|---|
| Exact customer address may be returned with worker-readable `jobs` rows, including legacy values. | Migration 008 copies non-null `jobs.exact_address` values into `job_private_addresses` before clearing the original column. An idempotent constraint requires `jobs.exact_address IS NULL`. The new table has RLS and authenticated SELECT only; its policy permits the owning customer or an admin. The existing worker-facing `jobs` projection retains the server-controlled `Private service area` locality. | Static migration contract PASS. Authenticated customer/admin/worker API assertions are in the gated staging harness; **not run against a database**. Verify realtime payloads after upgrade in staging. |
| A worker could insert forged worker-document review fields; review fields need database protection. | `protect_document_review_fields` now runs on INSERT and UPDATE. Non-admin inserts must remain `pending` with null reviewer/timestamp/rejection metadata, and non-admin updates cannot change those fields. The owner INSERT policy repeats the pending/null checks. | Static contract PASS. Harness tests valid owner insert, forged INSERT, and forged UPDATE with separate worker/admin JWTs; **staging-only and not run**. |
| Customer-photo owner UPDATE could alter association, path, ownership, expiry, and retention metadata; owner path was not bound to Storage namespace. | Owner UPDATE policy is removed; a separate admin-only UPDATE policy remains. Owner INSERT requires an owner-prefixed storage path, no job association, no retention hold, zero cleanup attempts, no cleanup claim, and expiry within the default 24-hour window. Existing owner/admin read and delete policies remain. Explicit table privileges are paired with RLS. The job-association/retention RPC remains the only normal mutation path. | Static contract PASS. Harness includes authentic upload/metadata insert, wrong-folder and forged-lifecycle insert denials, protected-field UPDATE attempts, admin update, and owner Storage/metadata deletion; **staging-only and not run**. |
| Migration 005's first-insert lookup could race; migration 007 could overwrite coordinates and extend photo expiry on replay. | The replacement RPC in 008 uses `INSERT ... ON CONFLICT ... DO NOTHING`, then locks and reads the winning row. It checks immutable job payload and existing private coordinates, rejecting mismatches. A legacy idempotent job lacking a recorded location fails closed instead of acquiring unverified coordinates. Photo expiry changes only for newly associated photos; already-associated photos are not refreshed. Replay audit entries are emitted only for a newly created job or new photo associations. | Static contract PASS. Opt-in staging RPC tests exercise simultaneous first-use calls, identical replay, changed payload/coordinates, and unchanged expiry; **not run**. This is a mutation test and must be explicitly enabled only on a disposable staging project. |
| Exhausted cleanup rows could occupy the limited candidate batch and starve eligible rows. | The cleanup CTE filters `cleanup_attempts < 20` before ordering/limiting, retains `FOR UPDATE SKIP LOCKED`, and rechecks the attempt bound when updating. | Static contract PASS. Batch fairness and concurrent-claim behavior remain **staging-only and unverified**; the authenticated-role harness does not call the cleanup worker because doing so could claim unrelated expired staging objects. |
| Worker preference changes and quote submissions could race. | `select_recommended_worker` and `submit_job_quote` now both lock the same `jobs` row before checking status/eligibility/preference and writing. This serializes the two operations on a per-job basis. | Static contract PASS. Concurrent RPC semantics and resulting quote/preference state remain **staging-only and unverified**. |
| Security-definer search paths, grants/default privileges, and PostGIS schema placement were deployment-dependent. | Migration 008 revokes untrusted `CREATE` on `public`, explicitly declares authenticated table privileges for private-address/location, document, and photo tables, and revokes direct trigger-function execution. It discovers the installed PostGIS extension schema from the catalogs, fails closed if anon/authenticated can create in that schema or if spatial function names there are not extension members, and sets the matching/location routines' search paths to `pg_catalog` plus that discovered schema. | Static contract PASS. The migration's catalog checks and altered function paths have **not run on the target project**. Existing project-wide default ACLs and other historical definer functions still need staging inspection. |
| Migration 005 logged association audit events on every successful replay; migration 007 is not safely rerunnable. | The replacement RPC avoids no-op replay audit entries. Migration 008 itself uses `CREATE OR REPLACE`, guarded constraint addition, and drop/recreate policies/triggers inside a transaction. Historical migration 007 was deliberately not rewritten. | Static contract PASS for replay audit behavior and migration ordering. **Remote migration history is unknown.** The migration runner must use the project’s applied-version ledger and must not replay 007. |

## Files changed

- `supabase/migrations/20261202120008_phase4_step5_3_security_remediation.sql` — additive SQL remediation. Historical migrations 001–007 were not edited.
- `scripts/validate-migrations.mjs` — static contracts for address transfer ordering, document/photo controls, cleanup filtering, idempotency and replay rules, shared row locks, grants/search paths, and PostGIS discovery.
- `scripts/test-step53-supabase.mjs` — opt-in tests using only authenticated user JWTs and the project anon key; no service-role key is read or required. It refuses to send requests unless `STEP53_ENVIRONMENT=staging` and the exact explicit non-production confirmation are supplied. Set `STEP53_RUN_MUTATING_RPC_TESTS=1` to enable synthetic job creation/concurrency checks; this may leave a cancelled synthetic job in staging and must not be enabled against production.
- `package.json` — adds `pnpm test:integration:step53`.

No frontend source change was needed: the existing upload path already uses the authenticated user UUID folder and the current job/photo mutation already goes through the SECURITY DEFINER RPC.

## Migration compatibility and rollback

Migration 008 is forward-only and transaction-wrapped. It does not drop tables or delete the original address values: it first copies each non-null job address into the restricted table, then clears the broadly readable column and constrains that column to remain null. All table/column assumptions still require upgrade testing against a disposable clone of the actual staging schema and migration history.

Do not treat a simple downgrade as safe. Dropping `job_private_addresses` would lose preserved address data; copying those values back into `jobs.exact_address` would restore the exposure. If rollback is required after deployment, retain the private-address table and use a separately reviewed forward correction or a downgrade that preserves customer/admin-only access. The new job RPC deliberately rejects an existing request that has no private-location row rather than silently inventing location history.

The migration explicitly tightens `public` schema object-creation privileges. Confirm in staging that no supported client workflow depends on authenticated schema DDL. Verify the catalog detection and function search paths on the target PostGIS schema, and inspect effective grants/default ACLs and migration version history before applying.

## Local test results

**PASS (static/local):** `pnpm lint`; `pnpm build`; `pnpm test` (44 tests / 10 files); `pnpm test:server` (9/9); `pnpm test:a11y` (1/1); `pnpm test:smoke`; `pnpm test:migrations`; JavaScript syntax checks; and `git diff --check`.

**Gated / not run:** `pnpm test:integration:step53` was invoked without staging configuration. It refused to run with exit code 2 and printed that no request was sent. No live RLS/RPC/Storage assertion occurred.

**BLOCKED:** Migration execution or database parsing; fresh-install and upgrade tests; all RLS/API/Realtime/Storage checks; retry and concurrency execution; cleanup fairness; rollback testing; PostGIS calls/performance; effective grants/default-privilege inspection; and remote migration history. `psql`, Supabase CLI, Docker, `sqlfluff`, `pglast`, and Gitleaks were unavailable.

**Dependency audit:** `pnpm audit --audit-level=moderate` exited nonzero and reported one **critical** advisory: `cross-spawn@7.0.6` via the ESLint development dependency chain, advisory `GHSA-ghv9-86vm-4v8m`, with patched versions reported as `>=7.1.0`. No unrelated dependency override was made in this database-focused task. This audit blocker means the overall security/audit gate is not all-green and is a reason to review before committing.

## Staging checks required before application

1. Use a dedicated disposable non-production Supabase project with a known migration ledger; never use production credentials or real customer data.
2. Inspect existing `jobs.exact_address` and private-location rows using an authorized migration operator. Confirm address counts before and after migration and verify that only the intended legacy job addresses are moved. Test the constraint and owner/admin access with ordinary authenticated JWTs.
3. Verify worker reads of `jobs`, Realtime events, and direct reads of both private tables; confirm an eligible worker sees only the approved locality and no exact address/coordinates. Test customer A/B, worker A/B, admin, and unauthenticated access separately.
4. Exercise valid/forged document insert/update; photo owner-prefixed upload, wrong-folder metadata insert, attempts to change each protected field, owner/admin deletion/update; and confirm failed operations leave rows/objects unchanged.
5. Run the explicitly gated synthetic concurrent request-id test; confirm identical requests return one job, changed payload/location fails, and retries do not change `expires_at`. Inspect the cancelled synthetic job afterward and clean it up using the project's approved staging-only fixture process.
6. With synthetic expired photos, verify cleanup batch fairness at the attempt limit, retry recovery, `SKIP LOCKED` behavior, and audit logging. Do not invoke a broad cleanup claim against an unreviewed dataset.
7. Check `pg_extension` PostGIS schema, function/type resolution, role `CREATE` privileges, extension-member spatial overloads, project `pg_default_acl`, relevant `proconfig`/function grants, and all dependencies before applying. The migration intentionally fails closed on detected PostGIS schema creation/shadowing conditions.
8. Test fresh install, upgrade from the actual prior migration state, and failure rollback on disposable data. Do not replay historical 007 as a workaround.

## Review stop / repository state

No local commit was made: the database-backed checks remain unavailable and the dependency audit is not green. `HEAD` remains `0cc7c2f34e61a3d69d25174fa11e6788b0451dec`; changes are uncommitted on `phase-4/ai-powered-intelligence`. The Step 5.2 audit report remains preserved. Nothing was pushed or deployed. This work stops here for review; Step 6 has not begun.
