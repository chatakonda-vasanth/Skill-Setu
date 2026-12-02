# Skill Setu implementation and integration audit

**Audit scope:** existing `/home/ubuntu/skillsetu` project, source, public assets, configuration, documentation, package metadata, migration draft and container recipe. **Audit posture:** evidence-based; no live provider or Supabase credentials were available, so unverified integrations are not claimed.

## Executive result

Skill Setu is now a stronger local prototype rather than a production marketplace. The existing design and React/Vite implementation were preserved. The customer, worker and admin journeys have local state transitions, validation, safety routing, browser speech capability detection, typed fallback, local persistence and automated checks. A reviewed Supabase/Postgres migration draft and optional adapter are present, but no live Supabase project was configured or exercised. Production readiness is therefore **not achieved**.

## Feature status

| Area | Status | Evidence and boundary |
|---|---|---|
| Customer UI, worker UI, admin UI | Functional locally | Existing `src/App.tsx` views render and component smoke test passes. Role buttons are view switches, not authenticated roles. |
| Language/theme/mobile navigation | Functional locally | React state and existing responsive CSS; component/accessibility tests pass. |
| Browser speech recognition | Capability-dependent | `src/lib/speech.ts` uses native `SpeechRecognition`/`webkitSpeechRecognition` for `en-IN`, `te-IN`, `hi-IN` when exposed. Unsupported browsers receive a typed fallback. No Sarvam integration. |
| Text-to-speech | Capability-dependent | Native `speechSynthesis` is requested for worker summaries. No server voice provider. |
| Classification | Functional deterministic fallback | `classifyIssue()` uses multilingual keyword rules and labels `classificationSource: local-rules`; it is not AI. |
| Photo classification | Missing | File size/name validation exists, but no image upload, vision model or classification exists. |
| Safety classification | Functional local guardrail | Gas, fire, electrical and structural terms are detected; safety jobs route to guidance and ordinary matching is blocked. This is not a complete emergency classifier. |
| Typed/manual fallback | Functional locally | Textarea and explicit structure action are available when speech is unavailable or unwanted. |
| Local persistence | Functional locally | Versioned `localStorage` adapter persists safe workflow state and intentionally excludes exact addresses, documents and raw image bytes. |
| Job lifecycle | Functional locally | Draft, searching, safety escalation, cancellation, worker acceptance and quote validation update local state and survive refresh. |
| Supabase adapter | Capability detection only | `src/lib/supabase.ts` reports whether browser-safe URL/key values exist. It does not authenticate, query, subscribe or persist records. |
| Database/RLS | Draft only | `supabase/migrations/20261202120001_skillsetu_core.sql` defines tables, indexes, triggers and policies. It was not applied or tested against a live project. |
| OTP/authentication | Missing | No auth UI, OTP provider, session enforcement or protected role switch exists. |
| Matching/PostGIS/realtime | Missing | Schema contains a worker location field, but there is no server matcher, distance query, realtime subscription or notification fan-out. |
| Worker verification | Simulated UI | Admin queue and messaging exist; documents, storage, review decisions and verified status are not connected to a backend. |
| SMS/IVR/notifications | Simulated/missing | Adapter status is truthful in the UI; no provider credentials or delivery queue exists. |
| Payments/Razorpay | Missing | No payment API, webhook, settlement or payment evidence exists. |

## Bugs and implementation failures fixed

The incomplete App integration was finished by replacing removed `Job` references with `ServiceJob`, initializing state from `loadState()`, persisting relevant workflow state, and removing timer-based fake voice completion. The new flow detects native speech capability, handles microphone/errors, exposes typed fallback, labels local classification, validates issue/photo/quote inputs, routes safety jobs away from ordinary matching, persists cancellation/acceptance/review state, adds browser TTS, and makes worker availability keyboard-operable.

Customer cancellation, worker acceptance and admin review were previously toast-only or local-only controls; they now change local state and communicate the backend boundary. Admin live-jobs and mobile navigation paths were corrected. The service worker was narrowed from “cache every GET” to same-origin shell assets only, with version cleanup and explicit exclusions for `/api/` and Supabase responses. A CSP meta strategy was added to the HTML shell. TypeScript was pinned to `5.9.3` to resolve the earlier TypeScript 7 / `typescript-eslint` incompatibility.

## Security findings and mitigations

The major original risk was that the polished UI could imply authentication, persistence, AI, verification, notifications or payments where none existed. Copy and documentation now distinguish local, simulated, optional and missing capabilities. Local serialization avoids raw image bytes, exact addresses and documents. Input validation bounds issue length, image extensions/size and quote amount. Safety keywords prevent ordinary local matching.

The Supabase migration enables RLS and includes participant-scoped reads, protected role/verification triggers, admin helper logic, status/history/audit tables and worker matching read policies. This is a draft and must be reviewed and tested in a real project. It does not by itself provide authentication, rate limiting, abuse prevention, storage policies, secure server endpoints or a complete state-machine authorization model.

The service worker no longer caches arbitrary future API/private responses. The HTML CSP limits script, object, base, image, media and connection origins while allowing optional Supabase HTTPS/WSS. Production hosting should additionally emit HTTP headers such as HSTS, `X-Content-Type-Options`, `Referrer-Policy`, frame policy and cache controls. Provider secrets remain absent from Vite client variables; `.env.example` documents the boundary.

Remaining high-priority security work is server-side auth/OTP, role enforcement independent of client state, Supabase integration tests for every RLS policy, private storage policies, upload malware/content validation, rate limiting, abuse/reporting controls, prompt-injection-resistant server prompts, webhook verification and payment idempotency.

## Validation evidence

The following checks passed in the final validation run:

- `pnpm install --frozen-lockfile`: passed after pinning TypeScript 5.9.3.
- `pnpm exec tsc -b`: passed.
- `pnpm build`: passed; Vite produced `dist` output. The build emitted non-fatal third-party `lucide-react` module-directive warnings.
- `pnpm test`: passed, 3 test files and 7 tests.
- `pnpm test:a11y`: passed, accessible-name and main-landmark smoke test.
- `pnpm lint`: passed with no errors.
- `pnpm test:smoke`: passed; preview served `/`, `/manus-routes.json`, `/manifest.webmanifest` and `/sw.js`.
- `pnpm audit --json`: passed with 0 info, low, moderate, high or critical vulnerabilities at audit time.

The checks are local/unit/static checks. They do not prove live authentication, RLS, OTP, provider delivery, payments, browser microphone permissions, visual quality across real devices or production deployment.

## Deployment readiness

The Dockerfile is structurally usable for a container deployment: it installs from the lockfile, builds in the image, honors `PORT` with a default of `3000`, exposes port `3000` and serves the built Vite preview. The project configuration already identifies a build output of `dist` and health path `/`. The static service worker and route manifest are present.

Readiness is **prototype/container-ready, not pilot-ready**. Before deployment to real users, apply and review the migration in a non-production Supabase project, configure auth and server adapters, add authenticated integration/E2E tests, exercise RLS with multiple roles, configure private storage and secrets, replace demo data, add HTTP security headers, and perform an operational review of emergency/safety language and payment/notification failure handling.

## Files added or materially changed

The implementation adds domain, persistence, speech and Supabase adapters under `src/lib/`; two migrations under `supabase/migrations/`; Vitest tests/configuration; ESLint configuration; a preview smoke script; a tightened service worker; CSP metadata; and updated README/TODO/plan documentation. The existing visual implementation remains in place.

## Phase 2 backend-foundation update

On branch `phase-2/backend-foundation`, `src/lib/backend.ts` uses the official Supabase browser client for phone OTP request/verification, session persistence, profile lookup, customer job creation/listing, worker-eligible job listing, quote submission, cancellation, acceptance and per-job Postgres realtime updates. The App shell gates configured deployments behind an OTP session and removes the unauthenticated role switch. Cloud failures are surfaced rather than silently presented as successful local operations; unconfigured development continues to use the explicit local adapter.

`supabase/migrations/20261202120002_phase2_security.sql` supplements the original draft by restricting self-created profiles to the customer role, preventing unapproved worker-profile insertion, enforcing a finite job status state machine, recording status changes, and exposing security-definer `cancel_job`, `submit_job_quote` and `accept_job` operations with verification, ownership and race checks. Direct worker job updates are removed in favor of those atomic functions.

This remains a backend foundation, not proof of a live production integration. The migrations have not been applied in this environment, no independent Supabase users were available for RLS tests, and PostGIS matching, private document storage, worker verification, provider speech/vision, notifications, payments, rate limiting and abuse monitoring remain open.

## Phase 3 marketplace/security update

Branch `phase-3/marketplace-security-matching` adds `20261202120003_phase3_marketplace.sql`. It separates customer coordinates into a participant-scoped private location table, adds configurable search radius and a PostGIS worker-distance RPC that returns distance but never coordinates, creates worker document metadata and verification history, adds expiry protection, creates a private storage bucket with owner/admin policies, and adds notification queue/idempotency records plus authenticated rate-limit buckets.

The client boundary now validates worker document type/size/path, uploads only through the private Supabase Storage bucket, removes an orphaned object if metadata insertion fails, requests short-lived signed URLs, calls the matching RPC and enqueues idempotent notifications. Realtime duplicate updates are deduplicated client-side. These operations fail closed when Supabase is absent. The notification table is a queue/state foundation; no provider worker is present and no SMS/IVR delivery is claimed.

`pnpm test:migrations` provides static migration contract checks for ordered files, absence of service-role references, unsupported policy syntax and required Phase 3 objects. Live SQL execution, independent RLS sessions, concurrent acceptance, private storage access, matching accuracy, realtime authorization and notification retry execution remain blocked until a non-production Supabase project and provider configuration are supplied.
