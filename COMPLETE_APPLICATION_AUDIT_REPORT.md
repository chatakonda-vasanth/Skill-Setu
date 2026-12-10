# Skill Setu complete application audit

**Audit date:** 10 December 2026  
**Repository:** `chatakonda-vasanth/Skill-Setu`  
**Branch:** `step-5.5-staging-deploy`  
**Audited commit before the safe fix:** `5e4948629cca921b2f8650bf1789bc5f6d386528`  
**Author:** Manus AI

## Executive summary

Skill Setu is a well-structured pilot application with a React/Vite client, a Node HTTP server, optional Supabase integration, guarded AI adapters, ordered Supabase migrations, and staging deployment checks. The repository is buildable and testable in the local environment. The safe fix made during this audit adds cleanup for photo preview object URLs in `src/App.tsx`.

The application is not ready to be called production-connected. With no Supabase environment configured, the UI deliberately runs in local/demo mode. Cloud authentication, database connectivity, storage, realtime subscriptions, live AI providers, worker matching, payment, SMS, IVR, and hosted migration execution were not proven in this environment. The release decision is therefore **pilot/demo-ready for local review, not production-ready**.

The final verification suite passed: 44 frontend tests, 9 server tests, migration contract checks, the explicit accessibility smoke test, dependency security checks, smoke checks, lint, build, production dependency audit, shell syntax checks, staging guard tests, migration hash-table tests, and `git diff --check`. The build still emits two upstream `lucide-react` module-level directive warnings. pnpm still emits a warning because the existing `pnpm.overrides` location is ignored by the pinned toolchain; the security test nevertheless confirms that the lockfile and installed ESLint dependency resolve `cross-spawn@7.1.1`.

## Project overview

The client is a React 19 application built with Vite 8 and TypeScript. The main composition is in `src/App.tsx`, with domain rules in `src/lib/domain.ts`, local persistence in `src/lib/persistence.ts`, speech and AI clients in `src/lib/speech.ts` and `src/lib/ai-client.ts`, and Supabase boundaries in `src/lib/backend.ts` and `src/lib/supabase.ts`.

The backend is a Node 22 HTTP server in `server/index.mjs`. It exposes `/health` and three guarded AI endpoints: transcription, structured job extraction, and photo classification. It validates request sizes, media signatures, dimensions, response contracts, authentication settings, rate limits, and provider failures.

The database layer consists of eight ordered Supabase migrations under `supabase/migrations/`. The repository also contains a grants contract, staging preflight and verification SQL, a migration hash table, guarded deployment scripts, and GitHub Actions workflows. No hosted or local Supabase database was contacted during this audit.

## Architecture and data boundaries

```mermaid
flowchart LR
  UI[React/Vite client] --> Local[This-device localStorage]
  UI --> Auth[Optional Supabase Auth]
  UI --> DB[Optional Supabase RPC/Storage/Realtime]
  UI --> Node[Node AI server]
  Node --> Sarvam[Sarvam speech API]
  Node --> LLM[OpenAI-compatible LLM/vision API]
  CI[GitHub Actions staging workflow] --> Guard[Migration preflight/hash/verify]
  Guard --> DB
```

The default local path is intentionally conservative. `src/lib/persistence.ts:39-50` persists workflow state while excluding raw image bytes and exact addresses. `src/lib/supabase.ts:3-13` treats Supabase as optional and exposes a truthful local-device status when credentials are absent. `server/index.mjs:100-113` fails closed for production AI requests unless authentication is required and configured.

## Findings by audit area

### Frontend and product readiness

**F-01 — High — Product remains a local/demo experience.** `src/App.tsx:513-517` exposes customer, worker, and admin role switching when Supabase is not configured. The customer, worker, and admin screens contain explicit labels such as `DEMO MODE`, `LOCAL PREVIEW`, and `SANDBOX`; examples appear at `src/App.tsx:614`, `src/App.tsx:686`, and `src/App.tsx:699`. Request creation falls back to local state at `src/App.tsx:421-426`, and the UI itself says that a configured backend is required for worker alerts. This is a product-readiness limitation, not a defect in the stated demo mode. **Recommendation:** keep demo mode for local review, but require a configured environment and authenticated role for any pilot release. **Status:** unfixed by design. **Verification:** local fallback behavior was exercised by the test suite and screenshots; hosted behavior remains unverified.

**F-02 — Medium — Demo identity and fixed historical content are embedded in the UI.** `src/App.tsx:614`, `src/App.tsx:686`, `src/App.tsx:699`, and the header content contain names such as Vasanth, Ramesh, and Anitha, a fixed date of 27 May 2026, and static activity metrics. This can make a production user see another person’s identity or stale operational data if demo content is not replaced. **Recommendation:** make identity, date, and metrics data-driven before production. **Status:** unfixed because changing it would alter product content and business behavior. **Verification:** confirmed by source inspection and viewport screenshots.

**F-03 — Low — `CustomerView` uses an `any` props escape hatch.** `src/App.tsx:609` declares the entire customer view props object as `any`. This weakens TypeScript’s ability to detect incorrect callbacks, state shapes, or missing props in the most complex screen. **Recommendation:** introduce a typed `CustomerViewProps` interface using existing domain and recommendation types. **Status:** unfixed; no broad refactor was authorized during this audit. **Verification:** `pnpm lint` and `pnpm build` pass, but the type weakness remains.

**F-04 — Low, fixed — Photo preview object URLs were not cleaned up on unmount.** `src/App.tsx:482-483` revoked URLs when replacing photos, and `src/App.tsx:455-463` revoked them during reset, but no unmount cleanup existed. Long-lived sessions that mounted and unmounted the workflow could retain browser blob URLs longer than necessary. A cleanup effect was added after the online/offline effect at `src/App.tsx:224-226`. **Status:** fixed. **Verification:** TypeScript, lint, frontend tests, build, and smoke checks pass after the change.

### Backend and API security

**F-05 — Medium — Static responses do not carry the server-side security headers described for production.** JSON responses use `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` at `server/index.mjs:24-26`, but static responses at `server/index.mjs:155-156` only set cache headers. The HTML contains a CSP meta tag at `index.html:8`, but response headers are stronger and apply before document parsing. **Recommendation:** add a centrally applied, tested header policy for static responses, including CSP, frame protection, referrer policy, and permissions policy, after confirming the hosting and asset contract. **Status:** unfixed because the CSP must be checked against the final hosting path and Supabase/provider requirements before changing it. **Verification:** static headers were inspected on the standalone server; API health and JSON behavior passed.

**F-06 — Medium — The in-memory rate limiter is process-local and retains bucket keys.** `server/index.mjs:21` stores rate buckets in a process-local `Map`; `server/index.mjs:37-45` filters timestamps when a key is used but does not periodically remove inactive keys. Multiple server replicas will not share limits, and a sustained stream of distinct client IPs can leave stale keys in memory. **Recommendation:** use a bounded external limiter for multi-instance production and add bounded cleanup for the local implementation. **Status:** unfixed; this is an architecture change that needs deployment decisions. **Verification:** endpoint tests confirm per-client limiting and production authentication behavior in one process.

**F-07 — Low — Provider request identifiers are accepted but are not visibly correlated in application logs.** The provider contracts preserve optional request IDs in `server/contracts.mjs:19`, `server/contracts.mjs:28`, and `server/contracts.mjs:39`, but the server returns generic safe errors and does not establish a structured audit log correlation path. This makes provider incident diagnosis harder. **Recommendation:** add privacy-safe request correlation at the server boundary without logging transcripts, image bytes, authorization headers, or provider keys. **Status:** unfixed. **Verification:** response validation and safe failure tests pass.

**F-08 — Positive control — Media validation is layered.** Audio is bounded by bytes, allowed MIME type, base64 syntax, signatures, duration, and concurrency at `server/index.mjs:18-20` and `server/index.mjs:61-97`. Images are bounded by MIME type, base64 syntax, signatures, dimensions, and 8 MB size at `server/image.mjs:1-47`. Provider output is constrained by explicit contracts in `server/contracts.mjs`. The server tests cover these controls and passed.

### Database and Supabase

**F-09 — High release gate — Hosted database connectivity and runtime migration application were not verified.** The repository contains eight migration files and static validation passed. The runtime validator `scripts/ci/validate-migrations-runtime.sh` was inspected but not run because no local Supabase stack was started and no hosted project was contacted. There is no evidence in this audit that a real project accepted the full migration sequence, RLS policies, Storage behavior, PostGIS objects, grants, or cleanup functions. **Recommendation:** run the disposable local Supabase runtime validation in CI, then perform a separately authorized staging apply with read-only verification. **Status:** unverified, not a failure. **Verification:** static migration contract and staging guard/hash tests passed; runtime database verification is skipped.

**F-10 — Medium release gate — Supabase authentication, Storage, realtime, and RPC paths are environment-dependent.** `src/lib/supabase.ts:3-13` requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The authenticated UI path and `src/lib/backend.ts` integrations cannot be proven without a configured project and test account. **Recommendation:** add a non-production integration environment with seeded test data and read-only evidence capture. **Status:** unverified. **Verification:** client boundary tests pass; no project was contacted.

**F-11 — Positive control — Staging migration deployment is guarded.** The current branch contains history-aware preflight, `APPLY_UP_TO` control handling, exposed-set hashing, password masking, read-only verification, guard stubs, and a hash table. `bash scripts/ci/test-staging-deploy-guards.sh` and `bash scripts/staging/test-migrations-hash-table.sh` both passed. These tests do not replace a real database apply.

### Accessibility and responsive UI

**F-12 — Low release confidence — Accessibility coverage is smoke-level, not a complete WCAG audit.** `pnpm test:a11y` passes one test covering accessible names and a main landmark. The source includes labels, live regions, keyboard handling for the worker switch, focus-visible CSS, and reduced-motion support. A single smoke test does not establish full keyboard traversal, contrast compliance, screen-reader order, focus return, error association, or touch target compliance. **Recommendation:** add automated axe coverage and a manual keyboard/screen-reader pass before pilot launch. **Status:** unfixed. **Verification:** the explicit smoke test passed.

The responsive screenshots at 375, 768, 1280, and 1920 pixels showed the intended mobile navigation, tablet layout, desktop two-column layout, and wide-screen composition without obvious clipping in the captured initial state. Browser automation was performed with local headless Chromium. These screenshots are visual evidence for the initial route only, not a full interaction audit.

![Mobile preview at 375 pixels](audit-assets/shot-375x900.png)

![Tablet preview at 768 pixels](audit-assets/shot-768x1000.png)

![Desktop preview at 1280 pixels](audit-assets/shot-1280x900.png)

![Wide desktop preview at 1920 pixels](audit-assets/shot-1920x1080.png)

### Performance and build quality

**F-13 — Low — Dependency declarations use floating `latest` ranges.** `package.json:29-34` declares `@vitejs/plugin-react`, `lucide-react`, React, React DOM, and Vite using `latest`. The lockfile currently makes the build reproducible, but a future lockfile update can introduce unreviewed major changes. **Recommendation:** pin direct dependencies to tested versions or use controlled update automation. **Status:** unfixed. **Verification:** frozen installation, build, tests, and production audit passed.

**F-14 — Informational — Build emits upstream `lucide-react` directive warnings.** Vite reports two `use client` module-level directive warnings from `lucide-react` during `pnpm build`. The build completes successfully and the warning originates in the dependency, not application code. **Recommendation:** monitor the dependency and suppress only after confirming the bundler behavior is harmless. **Status:** unfixed upstream warning. **Verification:** build passed with the warning recorded.

**F-15 — Medium — The container runs the Node process as root and includes ffmpeg in every image.** `Dockerfile:1-3` uses `node:22-alpine` and installs ffmpeg; `Dockerfile:16` starts the server without a non-root user. ffmpeg is needed for server-side duration validation, but the image should run the application with least privilege. **Recommendation:** create or use a non-root runtime user and document the ffmpeg requirement. **Status:** unfixed. **Verification:** Docker build was not run in this audit; application build and server tests passed.

### Testing and deployment

**F-16 — Medium — No complete end-to-end cloud test is available in this environment.** The repository has frontend, server, migration contract, smoke, staging guard, and hash-table tests. The Supabase integration script exists as `pnpm test:integration:step53`, but it requires external project configuration and was not run. **Recommendation:** run it only against disposable staging with explicit credentials and test data. **Status:** skipped by safety constraint. **Verification:** all local suites listed below passed.

**F-17 — Low — The smoke test validates the built server path but not user journeys.** `pnpm test:smoke` passed and confirmed Node health, public assets, and production AI authentication behavior. It does not submit a request, upload a photo to Storage, exercise RLS, or verify realtime updates. **Status:** accepted as a smoke-test scope limitation. **Recommendation:** add disposable browser journeys for authenticated and local/demo modes.

## Consolidated issue register

| ID | Severity | Area | Finding | Status | Verification |
|---|---|---|---|---|---|
| F-01 | High | Product | Local/demo fallback is not production connectivity | Unfixed by design | Local route verified; cloud skipped |
| F-02 | Medium | Product | Hardcoded identity/date/demo metrics | Unfixed | Source and screenshots |
| F-03 | Low | Frontend | `CustomerView` uses `any` | Unfixed | Build/lint pass |
| F-04 | Low | Frontend | Photo object URL unmount cleanup | Fixed | Full local suite pass |
| F-05 | Medium | Security | Static responses lack production header policy | Unfixed | Headers inspected |
| F-06 | Medium | Security | Rate limiter is process-local and stale keys persist | Unfixed | Server tests pass |
| F-07 | Low | Operations | Provider IDs lack structured correlation | Unfixed | Contract tests pass |
| F-08 | Control | Security | Layered audio and image validation | Passing control | Server tests pass |
| F-09 | High | Database | Hosted/runtime migration apply unverified | Unverified | Static checks only |
| F-10 | Medium | Integrations | Supabase Auth/Storage/RPC/realtime unverified | Unverified | Client tests only |
| F-12 | Low | Accessibility | One smoke test is not a full accessibility audit | Unfixed | 1 test passed |
| F-13 | Low | Dependencies | Direct dependencies use `latest` | Unfixed | Frozen install/audit pass |
| F-14 | Info | Build | Upstream lucide directive warnings | Unfixed upstream | Build pass with warning |
| F-15 | Medium | Deployment | Container runs as root | Unfixed | Docker build skipped |
| F-16 | Medium | Testing | Cloud end-to-end integration skipped | Skipped | No external project contacted |
| F-17 | Low | Testing | Smoke test does not cover user journeys | Accepted limitation | Smoke pass |

### Summary counts

- **17** registered findings and controls.
- **2** high or high-release-gate items: F-01 and F-09 are release blockers for production claims.
- **6** medium findings or release gates: F-02, F-05, F-06, F-10, F-15, and F-16.
- **6** low findings: F-03, F-04, F-07, F-12, F-13, and F-17.
- **1** informational build warning: F-14.
- **1** safe code fix applied: F-04.
- **2** high-confidence unverified external areas: F-09 and F-10.

## Fix applied

The only code fix applied in this audit is a React effect that revokes every photo preview object URL when the component unmounts. It preserves the existing replacement and reset cleanup and does not change request publishing, photo upload, local persistence, or business logic.

The attempted relocation of the pnpm override was not retained. With the pinned pnpm 9.15 toolchain, moving `overrides` into `pnpm-workspace.yaml` removed the lockfile override and caused the repository’s dependency-security guard to fail. The original configuration was restored. The remaining pnpm warning is recorded as F-13-related maintenance debt rather than presented as fixed.

## Verification results

| Check | Result | Evidence |
|---|---|---|
| `pnpm install --frozen-lockfile` | Passed with pnpm warning | Lockfile current; override warning recorded |
| `pnpm test` | Passed | 10 files, 44 tests |
| `pnpm test:server` | Passed | 9 tests |
| `pnpm test:migrations` | Passed | 8 migrations and compatibility checks |
| `pnpm test:a11y` | Passed | 1 accessibility smoke test |
| `pnpm test:dependency-security` | Passed | `cross-spawn@7.1.1` lockfile and ESLint resolution |
| `pnpm test:smoke` | Passed | Health, assets, production AI auth |
| `pnpm lint` | Passed | No ESLint errors |
| `pnpm build` | Passed with 2 upstream warnings | JS 298.39 kB / 91.90 kB gzip; CSS 38.26 kB / 8.03 kB gzip |
| `pnpm audit --prod --audit-level=moderate` | Passed | No known vulnerabilities |
| Shell syntax checks | Passed | Guard, hash, and test scripts |
| Staging guard tests | Passed | 6 guard cases |
| Migration hash-table tests | Passed | 8 migration entries |
| `git diff --check` | Passed | No whitespace errors |
| Frontend preview | Passed | HTTP 200 at `http://127.0.0.1:3000/` |
| Backend health | Passed | `http://127.0.0.1:4173/health` returned `{"ok":true}` |
| Database connectivity | Not run | No local or hosted Supabase contact |
| Supabase runtime migration apply | Not run | Requires disposable database stack |
| Cloud integration test | Skipped | Requires configured external project |
| Docker build | Not run | No container build evidence collected |

## Preview and deployment status

The Vite development preview is available locally at `http://127.0.0.1:3000/`. The sandbox forwarding URL is `https://3000-iwrqy532ojk5fvoxwv8m3-91cb8413.sg1.manus.computer/`; the root response was checked locally and returned HTTP 200.

The standalone Node server was started separately on port 4173. Its health endpoint returned `{"ok":true}`. Its static root returned HTTP 200 but only emitted cache headers, which is the evidence for F-05.

Frontend status is **working locally**. Backend status is **health endpoint working locally; provider integrations not configured**. Database status is **not connected or tested**. Build status is **passed with upstream warnings**.

## Priority actions before production

1. Provision a disposable staging Supabase project and run the runtime migration validator with read-only verification.
2. Configure authenticated staging and prove Auth, RLS, Storage, RPC, realtime, and cleanup behavior with test data.
3. Replace demo identity, dates, metrics, and role switching with authenticated data paths.
4. Add a tested server-side security-header policy for static responses.
5. Replace the process-local rate limiter with a bounded shared limiter before horizontal scaling.
6. Pin direct dependency versions and resolve the pnpm override configuration warning in a toolchain-supported way.
7. Add automated accessibility assertions and authenticated browser journeys.
8. Run a non-root container build and runtime check.

## Health assessment

**Local engineering health: good.** The repository has clear boundaries, passing local checks, guarded provider contracts, conservative media validation, ordered migrations, and useful staging guard tests.

**Production readiness: not yet established.** The principal gap is evidence from a real disposable Supabase environment and real authenticated integration paths. The demo fallback is useful for product review but must not be mistaken for a connected production deployment.

## Evidence files and references

The audit used the repository at commit `5e4948629cca921b2f8650bf1789bc5f6d386528`, the final local verification commands listed above, and the screenshots stored under `audit-assets/`. Key source evidence is in `src/App.tsx`, `src/lib/persistence.ts`, `src/lib/supabase.ts`, `server/index.mjs`, `server/image.mjs`, `server/contracts.mjs`, `Dockerfile`, `package.json`, `supabase/migrations/`, `supabase/tests/`, and `.github/workflows/`.
