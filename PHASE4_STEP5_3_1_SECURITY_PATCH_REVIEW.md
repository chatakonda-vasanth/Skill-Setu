# Phase 4 Step 5.3.1 — Security Patch Review

**Review date:** 2026-12-01
**Branch:** `phase-4/ai-powered-intelligence`
**Required baseline:** `0cc7c2f34e61a3d69d25174fa11e6788b0451dec`

## Dependency advisory and remediation

The vulnerable package was in the development dependency tree, not the application production dependency tree. The direct ESLint dependency and ESLint peer consumers resolved `cross-spawn` through ESLint 10.15.0. `pnpm why cross-spawn` showed paths from root dev dependencies `eslint`, `@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, and `typescript-eslint` and its parser, plugin, utility, and type-utils packages. Every reported path now resolves `cross-spawn@7.1.1`.

GitHub lists GHSA-ghv9-86vm-4v8m / CVE-2026-137199 as critical, CVSS v4 9.2. Its vulnerable 7.x range is `>=7.0.0 <7.1.0`; 7.1.0 is the stated fix for that advisory. The issue is Windows command injection when crafted arguments reach non-executable batch files through `cmd.exe` [1]. However, upstream's 7.1.1 release notes disclose and fix a separate Windows command-injection vulnerability in 7.1.0, GHSA-w3gc-668g-rf8f. Therefore, 7.1.0 is not an acceptable final version; 7.1.1 is the smallest compatible secure 7.x version verified for this tree [2]. npm metadata for 7.1.1 declares Node.js `>=8`, so it does not require a Node runtime upgrade [3].

The change is limited to a root `cross-spawn: 7.1.1` override, the corresponding lockfile override/resolution/integrity and ESLint snapshot, plus a regression command and check. No direct or major ESLint dependency upgrade was made. A clean, disposable resolution probe using the project's pinned pnpm 9.15.0 confirmed that the root manifest override resolves 7.1.1. The same pnpm binary prints a warning that the `pnpm` package.json field is no longer read; a workspace-YAML override probe did not override in that exact toolchain. The warning and this observed version-specific behavior are documented rather than hidden. pnpm's settings reference describes workspace configuration as the current home for settings [4]. The added regression test checks the manifest pin, lockfile resolution, and actual ESLint resolution.

`pnpm audit --audit-level=moderate` completed successfully and reported **No known vulnerabilities found**.

## Migration review findings

The reviewed migration is `supabase/migrations/20261202120008_phase4_step5_3_security_remediation.sql`. It has not been applied.

- **Address isolation:** The migration aborts before changing legacy rows if a pre-existing private-address row conflicts with `jobs.exact_address`. It copies legacy addresses into `job_private_addresses`, clears the broadly readable job column, and adds a constraint requiring that column to remain null. The new table grants authenticated users SELECT only, with an RLS predicate limited to admins or the customer who owns the related job. The ordinary worker jobs read path therefore no longer exposes the legacy exact-address value.
- **Private locations:** The migration retains the existing `job_private_locations` RLS policies: SELECT is restricted to admins or the job's customer; INSERT and UPDATE are restricted to the job's customer. The explicit authenticated grants in migration 008 do not bypass those policies. Actual deployed identities, API exposure, and policy behavior still require staging checks.
- **Worker documents:** The trigger prevents non-admin owners from setting review outcomes on INSERT or changing status, reviewer, review time, or rejection reason on UPDATE. It replaces owner-supplied `created_at` on insert and now rejects owner changes to that timestamp on update; `updated_at` is server-set. This review caught and closed the update-time timestamp gap before finalization. The staging harness includes regression assertions for forged review fields and for both insert-time and update-time timestamps.
- **Customer photos and Storage:** Owner INSERT requires the authenticated user's folder prefix and safe initial lifecycle values, including a short expiry window. Owners have no metadata UPDATE or DELETE policy; administrators retain the intended override. The Storage DELETE policy uses `storage.objects.name` to match metadata and blocks owners from deleting objects already associated with a job. The table and object policies appear internally aligned in static review, but deployed Storage policies and object/metadata consistency have not been exercised.
- **Idempotency, concurrency, and retention:** Job creation uses the unique customer/request key without overwriting an existing request, locks the resolved row, and rejects retries with changed job inputs, coordinates, or photo sets. Photo candidates are locked and checked for ownership, expiry, retention hold, cleanup claim, and association eligibility; the affected-row count must equal the requested set or the RPC raises, making a partial association fail transactionally. Retrying an already-associated set does not refresh its expiry. The gated harness adds concurrent identical-request and competing-photo-association tests, but those RPC tests have not run against staging.
- **Cleanup fairness and definer functions:** Cleanup filters exhausted retry rows before applying the batch limit and orders by expiry plus ID, while using `FOR UPDATE SKIP LOCKED` and a stale-claim interval. New security-definer functions revoke PUBLIC execution and grant only the needed authenticated entry points; their paths begin with `pg_catalog` and trusted schemas. The migration discovers the installed PostGIS extension schema, refuses untrusted CREATE privileges or shadow spatial functions, and sets the spatial functions' paths to `pg_catalog` plus that schema. Application objects are schema-qualified in the affected functions. The concern raised in one static review that `auth.uid()` would fail after removing `public` from the search path was a false positive: those calls are schema-qualified as `auth.uid()`.
- **Grants and defaults:** The migration explicitly revokes broad table/function privileges before applying intended grants. It does not change database-wide `ALTER DEFAULT PRIVILEGES`; actual defaults, role memberships, existing SECURITY DEFINER functions, and effective privileges must be checked in the target staging project. Static SQL review is not runtime authorization proof.

## Verification results

All local checks below passed after the final timestamp fix:

- `pnpm lint`
- `pnpm build` (`tsc -b` plus Vite production build)
- `pnpm test`: 44 tests across 10 files
- `pnpm test:server`: 9/9 tests
- `pnpm test:a11y`: 1/1 test
- `pnpm test:smoke`
- `pnpm test:migrations`
- `pnpm test:dependency-security`
- `pnpm audit --audit-level=moderate`
- JavaScript syntax checks and `git diff --check`

The build passed with existing non-blocking `lucide-react` `"use client"` directive warnings. The lockfile diff contains no `lucide-react` changes.

The staging integration harness was invoked without credentials or the explicit staging confirmation. It failed closed with exit code 2 and stated that no request was sent. No database was contacted. `gitleaks`, `trufflehog`, `psql`, and the Supabase CLI are unavailable in this environment, so secret scanning and SQL parse/application checks could not be run.

## Remaining staging-only checks

Before applying this migration anywhere, a reviewer should verify the target is disposable/non-production, inspect the migration history and actual SQL parse/application, and run the gated harness using synthetic staging-only identities and fixtures. Runtime checks still needed include RLS and API/Realtime grants; Storage RLS and object/metadata consistency; effective role memberships, default privileges, and historical definer functions; actual PostGIS schema, ACLs, and function resolution; address preservation and cross-customer isolation; cleanup failure and claim-expiry behavior; and the gated RPC idempotency/concurrency suite. No result in this report should be treated as proof of deployed authorization.

## Git and action status

At final review, `HEAD` remains `0cc7c2f34e61a3d69d25174fa11e6788b0451dec` on `phase-4/ai-powered-intelligence`. The tracked diff is confined to `package.json`, `pnpm-lock.yaml`, and `scripts/validate-migrations.mjs`. The preserved Step 5.2 audit and Step 5.3 report remain untracked and unchanged; Step 5.3's migration, staging harness, and this Step 5.3.1 report are also untracked. The new dependency regression script is untracked. No commit, push, merge, deployment, or migration application occurred. This work stops here for review; Step 6 has not begun.

## References

[1]: https://github.com/advisories/GHSA-ghv9-86vm-4v8m "GitHub Advisory GHSA-ghv9-86vm-4v8m"
[2]: https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.1 "cross-spawn v7.1.1 release notes"
[3]: https://registry.npmjs.org/cross-spawn/7.1.1 "npm registry metadata for cross-spawn 7.1.1"
[4]: https://pnpm.io/9.x/settings#overrides "pnpm 9 settings reference"
