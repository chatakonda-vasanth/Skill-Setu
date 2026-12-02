# Phase 4 Step 5.2 — Static Audit and Staging Blocker Report

**Repository:** `chatakonda-vasanth/Skill-Setu`
**Branch:** `phase-4/ai-powered-intelligence`
**Audited commit:** `0cc7c2f34e61a3d69d25174fa11e6788b0451dec`
**Scope:** Safe static preparation only. No database was contacted, no migration was applied, and no data was created, deleted, or modified. Step 6 was not started; nothing was pushed, merged, or deployed.

## Executive status

**Staging integration: BLOCKED.** This environment has no Supabase CLI, project URL, anon key, database URL/host variables, or staging credentials. The only matching file found was `.env.example`; it is not a configured project credential file. `psql`, `pg_ctl`, Docker, `sqlfluff`, `pglint`, and `gitleaks` are also unavailable. Accordingly, all actual database, RLS, transaction, PostGIS, and application-to-Supabase scenarios below remain blocked. Migration contract tests and source inspection are static checks—not live tests.

Several potentially serious authorization/data-integrity findings need corrective migrations or policy changes. They are not represented as fixed. I did not change historical migrations or add an unverified corrective migration: the safest next step is to review remediation design and test it against a dedicated disposable staging database before any migration is considered for production. Do not treat this report as a security sign-off or deploy the currently audited schema on the strength of the static checks.

## Static migration audit

Migration ordering in the repository is 001 core schema, 002 security, 003 marketplace/private locations, 004 customer photos, 005 photo lifecycle/idempotency, 006 recommendations, and 007 private location during job creation. The reviewed migrations depend on earlier core tables, auth helpers, photo metadata/storage, the customer/request unique index, and private-location/PostGIS structures. Migration 007 replaces the nine-argument job/photo RPC with an eleven-argument location-aware RPC. This order is coherent by file dependency, but neither fresh-database application nor upgrade application has been tested. The target PostGIS schema and Supabase Storage/default-grant environment are unknown.

The independent read-only audit of 003–007 identified these code-level concerns. These are static findings; effective deployed grants, existing data, and runtime exploitability have not been checked. No corrective migration was applied because schema/grant changes can affect existing data and application behavior, and there is no isolated staging project in which to validate them.

| Severity | Migration(s) | Static finding and evidence | Suggested remediation for staging review |
|---|---|---|---|
| High | 001, 003, 006, 007 | `jobs.exact_address` is retained in the ordinary `jobs` table (001:46); verified worker read policies authorize whole job rows (001:177–183, replaced/extended in 006:102–105). Row-level security does not hide individual columns. Migration 007 stops writing this field for new jobs but does not remove or restrict legacy values. If any row has a non-null value, ordinary worker row reads may include it. | Inspect staging data and effective column/table grants. Design a privacy-preserving worker projection/RPC or a reviewed data migration that preserves any existing customer data while removing worker access to exact address. Test direct API and realtime paths with worker identities before rollout. |
| High | 003 | `protect_document_review_fields` is a `BEFORE UPDATE` trigger only (003:89–107), while the owner insert policy checks only `worker_id = auth.uid()` (003:141–142). If the deployed table grants allow the insert, a worker may submit forged `status`, `reviewed_by`, `reviewed_at`, or `rejection_reason` values on insertion. | Enforce pending/null review metadata on owner inserts through a trigger and/or `WITH CHECK`; reserve review-state updates for admin-authorized operations. Add an authenticated direct-insert regression test. |
| High | 004 | Customer photo UPDATE policy permits owners/admins to update any row field so long as the resulting `customer_id` remains theirs (004:19–20); mutable fields include `job_id`, `storage_path`, and `expires_at` (004:3–11). The policy does not validate referenced-job ownership or protect lifecycle metadata. | Remove direct owner updates if unnecessary, or restrict them to a validating RPC/column set. Preserve admin operations separately and test cross-customer job association attempts. |
| High | 005 (legacy RPC, superseded by 007 after application) | The function locks only a matching row that already exists (005:37–42). Two concurrent first calls can both see no row; the unique index prevents duplicate committed rows but one request can fail with a unique violation instead of returning the winner. | Keep the unique index and use an atomic conflict-safe insert/upsert that returns the same logical job. Verify behavior with concurrent staging requests. Migration 007 uses an `ON CONFLICT` strategy, but that strategy has not been exercised against PostgreSQL. |
| Medium | 005 | Cleanup candidate selection orders and limits expired rows before filtering `cleanup_attempts < 20` in the UPDATE (005:73–88). Exhausted rows may repeatedly occupy the candidate limit and starve later eligible rows. | Filter exhausted rows in the candidate query or move them to an explicit dead-letter/manual-review path. Verify claim fairness with disposable staging fixtures. |
| Medium | 005, 007 | 007 reuses a job on `(customer_id, client_request_id)` conflict but unconditionally upserts the private location (007:44–51); a repeated key with changed coordinates can move the existing request while other job fields remain unchanged. It also resets associated photo expiry to 30 days from each replay (007:54–56). | Define retry semantics: compare immutable request/location payload and reject conflicts, or make replay writes no-ops. Ensure retries do not extend retention without an intentional, bounded policy. |
| Medium | 006 | Preference selection and quote submission check the selected worker in separate unlocked operations (006:132–137, 163–168). A concurrent preference change may race a quote submission. | Serialize both operations on the same job row or enforce the invariant with an appropriate database mechanism. Add a concurrent staging test. |
| Medium | 004 | Storage object policies authorize by customer UUID folder, while the photo metadata policies do not enforce that `storage_path` begins with the authenticated customer's folder (004:7, 17–18, 26–32). Metadata ownership and object namespace are not intrinsically bound. | Enforce one canonical owner-prefixed path on metadata writes and test that metadata and object ownership remain aligned. |
| Low / environment-dependent | 004 | No explicit table `GRANT`/`REVOKE` appears for `customer_photos` (004:3–22). RLS policies do not themselves grant SQL privileges; effective access depends on project/default grants. | Inspect effective grants in staging; declare intended privileges explicitly in a reviewed migration if necessary. |
| Low / environment-dependent | 001, 003, 006, 007 | PostGIS types and functions are unqualified while security-definer routines set `search_path = public` (for example, 001:3; 003:6, 65, 175–184; 006:17, 23, 54–59; 007:21–22, 50). The extension schema and function resolution in the target Supabase project are not known. | Check `pg_extension`/function schema in staging and test function creation/invocation there; qualify PostGIS references or include the trusted extension schema in a controlled search path if required. |
| Low | 005, 007 | 005 writes an association audit event on every successful RPC call (005:55–56), including replays where no new association occurred. 007 also creates its new function without dropping its own eleven-argument signature; the migration is not safely rerunnable as written, and dependencies on the old signature are unknown. | Distinguish replay audit events from new associations. Confirm one-time migration-runner behavior and inspect function dependencies before any replacement migration. |

## Test evidence and status

| Scenario / gate | Status | Evidence or blocker |
|---|---|---|
| Staging connection | **BLOCKED** | No staging URL, anon key, DB connection variables, Supabase CLI, or connected project configuration. |
| Migrations applied/version history | **BLOCKED** | Remote migration history is unknown; no migration was applied during this session. |
| Migrations 001–007 order and static contracts | **STATIC CHECK ONLY** | `pnpm test:migrations` passed; this inspects source text and does not execute SQL. |
| Fresh database migration | **BLOCKED** | No PostgreSQL/Supabase environment or SQL client available. |
| Upgrade migration on prior schema | **BLOCKED** | No staging database or migration history available. |
| Job creation, private location, photo association | **STATIC CHECK ONLY** | 007 defines one RPC transaction and validates customer role/coordinates; no actual RPC request was issued. |
| Rollback after a late failure | **BLOCKED** | No disposable staging DB to induce failure and inspect committed state. PostgreSQL transaction rollback is inferred from the function's uncaught exceptions only, not observed. |
| Duplicate request ID | **BLOCKED** | 005's non-atomic read/insert and 007's conflict path were reviewed statically; duplicate requests were not run against PostgreSQL. |
| Concurrent duplicate request IDs | **BLOCKED** | The 005 race is visible in the SQL; no concurrent database calls were run. 007's conflict behavior remains untested against PostgreSQL. |
| Customer A/B, Worker A/B, admin, unauthenticated RLS | **BLOCKED** | No separate staging identities/JWT sessions or API endpoint. Static policy review is not proof of RLS. |
| PostGIS calculations/radius boundaries/index performance | **BLOCKED** | No PostGIS server access. The existing adapter tests are mocked and do not verify PostGIS. |
| Recommendation adapter filtering/ranking/privacy | **MOCKED PASS** | Existing frontend tests cover eligible-worker filtering, nearest-first ordering, and excluding exact-address fields; they do not contact Supabase. |
| Browser coordinate persistence | **MOCKED PASS** | Existing UI test confirms manually entered coordinates do not appear in local storage; this does not test a live browser/backend session. |
| End-to-end application-to-Supabase flow | **BLOCKED** | No configured project or staging credentials. |
| Worker preference/no automatic assignment | **STATIC CHECK ONLY** | Migration contract and code checks cover the non-binding preference design; no live RPC or assignment-table assertion was executed. |
| Build, TypeScript, ESLint | **STATIC CHECK ONLY** | `pnpm build` and `pnpm lint` passed; these are local quality checks, not integrations. |
| Frontend tests | **MOCKED PASS** | `pnpm test`: 44 tests passed across 10 files. |
| Server tests | **MOCKED PASS** | `pnpm test:server`: 9/9 passed. |
| Accessibility | **MOCKED PASS** | `pnpm test:a11y` passed. |
| Smoke tests | **MOCKED PASS** | `pnpm test:smoke` passed local Node/assets/provider-auth checks; no Supabase test. |
| Dependency audit | **STATIC CHECK ONLY** | `pnpm audit --audit-level=moderate`: no known vulnerabilities reported by the advisory feed. |
| Secret scan | **BLOCKED (Gitleaks unavailable)** | `gitleaks` is not installed; no credentials were present in the inspected environment. |
| Working-tree diff check | **STATIC CHECK ONLY** | `git diff --check` passed before this report was created; trailing whitespace in this report was also checked separately. |

## Access required to resume live testing

Provide access to a **dedicated non-production Supabase project only**, with its project URL/ref and anon/publishable key available through a secure secret mechanism rather than committed files. Provide a staging-only database connection route usable by the Supabase CLI (project ref/link and staging DB password or a restricted connection string) so migrations can be tested on a disposable database. The project must be identifiable as staging and must not share production credentials or data.

For RLS and end-to-end tests, provide or provision separate staging identities and valid authenticated sessions for Customer A, Customer B, Worker A, Worker B, and Admin, plus an unauthenticated client. Provide a way to create disposable synthetic profiles/jobs/photos/worker coordinates in staging. Service-role credentials are not needed as evidence for RLS and must never be used for those assertions; if a privileged fixture-provisioning mechanism is necessary, keep it staging-only, securely stored, and separate from all RLS test requests. Ensure the staging auth/OTP process can be exercised or supply user-controlled test access without exposing credentials in chat or source.

No service-role or production credentials should be sent in this report or checked into the repository. Once these staging prerequisites are available, run fresh-install and upgrade migration tests, then the transaction, retry/concurrency, RLS, PostGIS, privacy, storage, and end-to-end scenarios with synthetic data only.

## Repository status

No source code or migration files were changed during this Step 5.2 static-only pass. No migration was applied and no database data was touched. The current `HEAD` remains `0cc7c2f34e61a3d69d25174fa11e6788b0451dec` on `phase-4/ai-powered-intelligence`. This report is the only new untracked file; no commit, push, merge, or deployment was performed. Step 6 remains untouched.
