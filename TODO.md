# Skill Setu delivery checklist

## Preserved Phase 2 and Phase 3 outcomes

- [x] Customer can switch language, choose a trade, enter an issue through browser speech or typed fallback, review deterministic local classification, validate an optional photo filename, and publish only after confirmation.
- [x] Safety rules flag gas, fire, electrical and structural hazards; dangerous jobs open safety guidance and cannot enter ordinary matching.
- [x] Customer request state, worker availability, quote acceptance, cancellation and admin review survive refresh through privacy-conscious versioned local storage.
- [x] Worker has keyboard-operable availability, a voice-readable job summary, bounded quote validation and an acceptance path with truthful local/backend messaging.
- [x] Admin has verification queue, monitoring surface, live-jobs navigation and local review state; role switching remains a demo view switch, not authentication.
- [x] Responsive UI, focus styles, reduced-motion support, language switching, light/dark theme, accessible labels and mobile navigation are retained.
- [x] Runtime serves `/manus-routes.json`; project has README, `.env.example`, metadata, PWA manifest, service worker, CSP strategy, Dockerfile and reproducible build/smoke commands.
- [x] Automated checks cover domain rules, safety detection, validation, quote parsing, local persistence, component rendering, accessible names, TypeScript, ESLint, build, preview assets and dependency audit.
- [x] Supabase migration draft includes profiles, workers, jobs, assignments, quotes, status history, audit logs, protection triggers and RLS policies; it has not been applied or integration-tested here.
- [x] Optional configured Supabase path uses official-client OTP/session handling, profile lookup, customer job CRUD, atomic quote/cancel/accept RPC calls and job realtime subscriptions; it does not fall back silently to local state after a configured cloud error.
- [x] Phase 3 migration adds private job locations, spatial worker matching, private worker-document storage policies, verification history/expiry fields, notification queue/idempotency records and authenticated rate-limit primitives.
- [x] Phase 3 client adapters validate and upload worker documents, create short-lived signed URLs, call spatial matching and enqueue idempotent notifications; unavailable cloud paths fail closed.
- [x] Static migration contract checks cover ordered files, service-role absence, policy syntax and required Phase 3 security objects.

## Phase 4 outcomes

- [x] Voice-first job creation keeps typed/manual entry available and exposes truthful listening, processing, error, retry and offline states. MediaRecorder capture is used when the public server boundary is configured; browser-native recognition and typed entry remain fallbacks.
- [x] Speech-to-text contracts support English, Telugu and Hindi through a server-only provider boundary, with browser/manual fallback and no private key in frontend output. Live provider execution remains externally unverified.
- [x] A Node 22 server runtime exposes secure `/api/ai/transcribe` and `/api/ai/extract-job` routes with request validation, auth hooks, rate limiting, provider timeouts/retries and typed failures. Live provider execution remains externally unverified.
- [x] Step 3 security hardening fails closed for production auth, validates media signatures, ignores spoofed forwarding headers by default, applies IP/user rate-limit keys and caps concurrent audio processing; the limiter remains process-local.
- [x] Step 4 adds camera/gallery photo intake, up to three non-persistent previews, image signature/dimension/size validation, private authenticated `customer-photos` storage migration, manual fallback and a server-only non-diagnostic vision classification boundary.
- [x] Step 4.1 associates uploaded photo metadata with the correct customer job through an idempotent transactional RPC and stable request UUID, rolls back failed association/job creation, and adds admin-only expiry claims, Storage-first finalization, stale-claim retry, active-job/retention-hold protection and metadata-only audit logging.
- [x] Phase 4 Step 5 wires validated server structured extraction into voice/text intake with deterministic/manual fallback, canonical six-category normalization, ambiguity clarification, and mandatory review/confirmation.
- [x] Photo intake validates size/type and exposes a non-diagnostic classification boundary with manual category selection when the provider is unavailable.
- [x] Phase 4 Step 5 extends the Phase 3 PostGIS matching RPC (does not create a duplicate matcher), filters current verification/availability/category/service radius, returns only permitted profile details and approximate distance, ranks by proximity, explains facts, and records a customer preference without assignment.
- [x] Phase 4 Step 5.1 adds explicit device-location permission and manual coordinate entry; coordinate state is ephemeral and excluded from local persistence. Migration 007 atomically writes the validated private location with the idempotent customer job/photo creation transaction.
- [ ] Multilingual assistant and AI support responses are provider-backed only when configured, identify escalation needs, do not fabricate account state and provide typed fallback otherwise.
- [ ] Safety-aware guidance keeps deterministic hazard rules as the first layer, treats AI as uncertain, shows immediate guidance and routes high-risk cases away from ordinary matching.
- [ ] Loading, timeout, retry, rate-limit, malformed-response, offline and manual-fallback behavior is covered by unit, integration, security, accessibility and end-to-end state tests.
- [x] Documentation records provider choices, changed files, secret boundaries, retention expectations and the difference between local functionality and live integration.

## External verification still required

- [ ] Apply migrations `20261202120001_skillsetu_core.sql` and `20261202120002_phase2_security.sql` to a non-production Supabase project and run authenticated multi-user RLS tests.
- [ ] Apply `20261202120003_phase3_marketplace.sql` to a non-production project and run independent customer/worker/admin, private-storage, matching, concurrent-acceptance, realtime-authorization and notification-queue tests.
- [ ] Configure a server runtime and provider secrets, then run live Sarvam STT/TTS, structured LLM, vision, timeout/retry, privacy and rate-limit tests.
- [ ] Replace the process-local AI rate limiter with a shared store before running more than one production instance; configure trusted proxy behavior at the edge and verify forwarded-header rewriting.
- [ ] Apply `20261202120004_phase4_customer_photos.sql` and `20261202120005_phase4_1_photo_lifecycle.sql` to a non-production Supabase project, verify customer/admin ownership and job association with independent accounts, test private signed access, duplicate requests, failed creation, dispute holds and run the admin cleanup worker.
- [ ] Apply and test `20261202120007_phase4_step5_1_private_job_location.sql` in non-production Supabase; verify location/job/photo transaction, retry/concurrency behavior, ownership, private coordinates and rollback with separate identities. No Supabase project or credentials are configured in this workspace.
- [ ] Apply `20261202120006_phase4_step5_recommendations.sql` to non-production Supabase and test PostGIS output, customer/worker/admin authorization, privacy, worker eligibility, preference replacement, selected-worker quote gating and no-assignment behavior with independent identities.
- [ ] Configure a vision provider and execute live image classification, timeout, malformed-response and privacy/retention tests; mocked tests do not establish live integration.
- [ ] Production integration remains open: server-side notification worker/provider, retry execution, PostGIS deployment validation, customer-controlled quote acceptance/booking flow, worker verification UI, SMS/IVR, Razorpay, abuse controls, operational monitoring and complete production admin workflows require provider configuration and end-to-end tests. Recommendation results do not establish live Supabase/PostGIS operation.
