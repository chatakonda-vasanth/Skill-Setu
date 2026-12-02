# Skill Setu

Skill Setu is a voice-first skilled-help platform concept for the Kurnool pilot. This repository now contains a responsive React/Vite application with privacy-conscious local persistence, deterministic local classification and explicit provider boundaries. It is not yet a production-connected marketplace.

## Run locally

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Production build and checks:

```bash
pnpm build
pnpm test
pnpm test:a11y
pnpm lint
pnpm test:smoke
pnpm audit
```

## Implemented and verified locally

- Customer, worker and admin views retain selected language, theme, draft text, active request, worker availability, quote and review state in versioned `localStorage`.
- English, Telugu and Hindi labels are available. When the public server AI boundary is configured, the browser records mono microphone audio with MediaRecorder and sends it to the server transcription endpoint; otherwise browser-native speech recognition is used when available, followed by explicit typed fallback. Browser-native text-to-speech is used for worker summaries when supported.
- Deterministic categorization uses the six canonical categories (Plumbing, Electrical, AC repair, Carpentry, Painting and Appliance repair). Vague/conflicting text asks for clarification; user category selection remains available. Existing trade synonyms are normalized at validated boundaries.
- Gas, fire, electrical and structural keywords are safety flagged. Safety-flagged requests are routed to the safety center and ordinary matching is blocked.
- Draft, photo filename and quote validation run before publication/acceptance. Raw image bytes, exact addresses and identity documents are not persisted by the local adapter.
- Customer cancellation, worker availability, quote acceptance and admin review update local state. The UI calls out when a backend is required for real notifications or shared state.
- Unit/component tests, accessibility smoke tests, ESLint, TypeScript, production build, preview smoke checks and `pnpm audit` are configured.
- A reviewed Supabase migration exists at `supabase/migrations/20261202120001_skillsetu_core.sql` with profiles, workers, jobs, assignments, quotes, status history, audit logs, triggers and RLS policies.
- Phase 2 adds `src/lib/backend.ts`: Supabase phone OTP, session/profile lookup, customer job CRUD, quote/cancel/accept RPC calls and per-job realtime subscriptions. These paths activate only when Supabase URL and anon key are configured and a real session exists; they never use a service-role key.
- Phase 3 adds private worker-document metadata/storage policies, verification history and expiry handling, a privacy-preserving PostGIS matching RPC, notification queue/idempotency records, authenticated rate-limit primitives and fail-closed document/matching/notification adapters. `pnpm test:migrations` performs static migration contract checks when no live database is available.
- Phase 4 planning and contracts are recorded in `plan.md` and `PHASE4_PROVIDER_REPORT.md`. `src/lib/ai.ts` validates untrusted transcription, extraction, photo, assistant and safety-shaped responses; invalid or unavailable provider results fail closed. The customer voice flow now exposes recording, secure transcription processing, offline and retry/manual-entry states while preserving browser-native EN/TE/HI recognition and typed fallback.
- Phase 4 Step 3 adds a Node 22 server in `server/` and changes the container entrypoint from static `vite preview` to `node server/index.mjs`. It serves `/api/ai/transcribe` and `/api/ai/extract-job`, validates audio with FFmpeg/ffprobe, supports server-only Sarvam and OpenAI-compatible adapters, rate limits requests and validates structured responses. `PHASE4_STEP3_SERVER_REPORT.md` documents deployment and secrets.
- Phase 4 Step 4 adds camera/gallery multi-photo intake with non-persistent previews, actual image signature/dimension/size validation, authenticated uploads to the private `customer-photos` Supabase bucket, and `/api/ai/classify-photo` with provider-neutral non-diagnostic structured output. Photo classification remains advisory and manual category/description entry remains available.
- Phase 4 Step 4.1 adds an idempotent transactional `create_customer_job_with_photos` RPC, preserving the customer/request UUID across retries and associating only owned uploaded metadata after job creation. Admin-only cleanup claims expired unassociated rows with `FOR UPDATE SKIP LOCKED`, deletes Storage objects through the client boundary, finalizes metadata only after successful deletion, retries stale claims, protects job-associated and dispute-held photos, and records metadata-only audit actions.
- Phase 4 Step 5 connects configured voice/text extraction to the existing validated server schema and keeps local/manual categorization as fallback. It extends—not replaces—the Phase 3 PostGIS matching RPC to return verified profile facts and approximate distance only, enforces both job and worker service radii, ranks eligible candidates by proximity, and lets a customer save a non-binding preference. Recommendation explanations derive only from category/skill, verification, availability, distance and radius; no ratings are shown because none are available. See `PHASE4_STEP5_REPORT.md`.
- Phase 4 Step 5.1 requests device location only after an explicit customer action, supports manually entered coordinates, and keeps coordinates in transient UI state until confirmed publication. Migration `20261202120007_phase4_step5_1_private_job_location.sql` extends the idempotent photo/job creation RPC to atomically create/reuse the job and upsert its private PostGIS location; public job RPC responses contain no coordinates. This remains a mock/static-reviewed integration until the migration is applied and independently tested in non-production Supabase.

## Simulated, incomplete or credential-dependent

The following remain unverified or incomplete and must not be inferred from the UI: applying or exercising migrations against a real project; production PostGIS accuracy; worker document review, profile quality and customer quote acceptance; live Sarvam/LLM/vision requests; SMS/IVR, payment settlement, support handoff and multi-instance rate-limit storage. Recommendation retrieval requires the new migration 007 and an authenticated customer job-creation RPC; these are not configured or live-tested here. Matching/profile results and provider calls use mocks in tests and do not establish live AI, RLS, Storage or marketplace integration. When Supabase is configured, authentication is required and operations rely on RLS; without configuration, the app remains local and does not invent matching results.

`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are optional browser-safe configuration values for the adapter status indicator. Supplying them does not create tables, authenticate users or make the UI production-ready. Provider secrets such as Sarvam, SMS and Razorpay keys must never be placed in Vite client variables; they require server-side adapters and secret storage. The Step 3 Node server fails closed in production unless `AI_REQUIRE_AUTH=true`; `AI_ALLOW_UNAUTH_DEV=false` disables the explicit development-only unauthenticated mode.

## Deployment

The Dockerfile installs from the lockfile, installs FFmpeg, builds the app and starts the Node 22 server on `PORT` (default `3000`). The server serves the static `dist` output and exposes `/health` plus the Step 3 AI routes. The public service worker caches only same-origin shell assets and excludes `/api/`, Supabase and other future private responses. The HTML shell contains a conservative CSP; production hosting should additionally send HTTP security headers (HSTS, `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy` and appropriate cache controls) at the edge/container. Do not enable `AI_TRUST_PROXY` unless the edge overwrites forwarding headers. The in-memory limiter is single-instance only.

Apply `supabase/migrations/20261202120001_skillsetu_core.sql` followed by `20261202120002_phase2_security.sql` through the Supabase CLI to a non-production project. The second migration blocks self-assigned worker/admin roles, enforces job state transitions, records status history and exposes atomic quote/accept/cancel RPCs. Run authenticated/RLS integration tests with independent customer, worker and admin users before any pilot deployment. OTP delivery must be enabled and rate-limited in the Supabase Auth project.

Then apply `20261202120003_phase3_marketplace.sql`. It creates private job locations, worker document records/history, a non-public `worker-documents` storage bucket, spatial matching, notification queue/idempotency state and authenticated rate-limit buckets. A server-side notification worker/provider is still required to deliver SMS/IVR and retry failed deliveries; the queue is not a claim of delivery.

Then apply `20261202120004_phase4_customer_photos.sql` and `20261202120005_phase4_1_photo_lifecycle.sql`. The latter requires authenticated customer RPC calls for association and admin credentials for cleanup claims/finalization; schedule the cleanup boundary only after verifying RLS, private Storage policies, dispute/retention holds and audit behavior in a non-production project.

Then apply `20261202120006_phase4_step5_recommendations.sql` after reviewing it. It replaces the existing `find_matching_workers` return contract with safe profile facts and adds non-binding worker preferences plus same-radius eligibility for worker reads/quotes. Apply `20261202120007_phase4_step5_1_private_job_location.sql` next; it extends the idempotent job/photo creation RPC to require valid coordinates and atomically write the private location. Test both migrations with independent customer, worker and admin identities and real PostGIS fixtures before use; neither has been applied in this environment. Selecting a worker records a preference only; it does not create an assignment, and a live customer-controlled quote-acceptance flow remains a production blocker.

Never use demo UI state as evidence that a payment succeeded, a worker identity was verified, a notification was delivered or a customer was authenticated.
