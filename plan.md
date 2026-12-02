# Skill Setu — implementation plan

## Scope

Continue the existing Kurnool pilot interface without replacing its visual system. Phase 4 adds truthful AI-assisted workflows while preserving Phase 2 authentication/backend seams, Phase 3 marketplace/security foundations, and the current customer, worker and admin surfaces.

## Design

The existing chosen direction is **civic utility / warm modernism**: mobile civic-tech with the warmth of a neighborhood help desk. Legibility, visible trust cues, equal voice/touch input, plain-language high-stakes actions, ink navy, warm paper, Setu teal and restrained coral remain the governing design principles. AI states must be calm and explicit: listening, processing, review required, unavailable, retry and manual entry are all visible states rather than hidden automation.

## Current architecture

- `src/main.tsx` mounts the React shell and registers the service worker only in production.
- `src/App.tsx` retains the responsive customer, worker and admin surfaces while coordinating local state, lifecycle callbacks, safety routing and truthful capability messaging.
- `src/lib/domain.ts` contains typed job states, deterministic classification, multilingual keyword rules, safety detection, draft validation and quote parsing.
- `src/lib/persistence.ts` stores only versioned local workflow state; it deliberately excludes exact addresses, documents and raw image bytes.
- `src/lib/speech.ts` detects browser speech recognition and text-to-speech and maps EN/TE/HI to Indian locales. It is a browser capability adapter, not Sarvam.
- `src/lib/supabase.ts` detects optional browser-safe Supabase configuration but does not claim authentication, database execution or RLS verification.
- `src/lib/backend.ts` is the official-client backend boundary. It implements phone OTP, session/profile operations, customer job reads/writes, atomic lifecycle RPC calls and job-scoped realtime subscriptions. It uses only the anon key and relies on RLS.
- `supabase/migrations/20261202120001_skillsetu_core.sql`, `20261202120002_phase2_security.sql` and `20261202120003_phase3_marketplace.sql` provide the reviewed database, state-machine, privacy, storage, matching, notification and rate-limit foundations.
- `src/*.test.*`, `vitest.config.ts`, `eslint.config.js` and `scripts/smoke.mjs` provide local automated checks.
- `public/sw.js`, `index.html`, `Dockerfile`, `.env.example` and `public/manus-routes.json` define the current static/container handoff.

## Phase 4 architecture

The frontend remains a capability-aware client. It may record short audio, accept photos, show draft extraction and require customer confirmation. It never receives Sarvam, LLM, vision or other private provider keys. A future server adapter owns provider requests, timeouts, retries, request IDs, privacy filters and schema validation. The browser calls only narrow application endpoints or Supabase RPCs exposed by the server-safe boundary.

The intelligence contract is versioned and typed. Transcription, extraction, photo classification, worker recommendations, assistant/support responses and safety results each have explicit schemas, bounded enums and business-rule validation. Refusal, timeout, malformed output, rate limit and offline results become typed failures. Existing deterministic rules remain the first safety layer and the fallback category layer.

## Implementation order

1. Add provider-neutral Phase 4 contracts and capability states without changing publishing behavior.
2. Extend voice-first job creation with recording/loading/error/retry/offline/manual states and EN/TE/HI locale handling.
3. Add the server-boundary adapter contract for multilingual transcription and structured job extraction; keep it unavailable and truthful until a server/provider is configured.
4. Add photo intake contracts and a non-diagnostic vision adapter boundary with manual review fallback.
5. Add bounded smart categorization and worker-category recommendations that can suggest but never assign.
6. Add multilingual assistant and support contracts with typed escalation and optional TTS playback.
7. Add conservative safety-aware guidance that always treats AI as uncertain and never as a medical, electrical, structural or emergency diagnosis.
8. Keep customer review/edit/confirmation as a hard gate before local or cloud publication, and add tests proving AI output cannot bypass it.
9. Add provider-safe environment documentation, retry/timeout behavior, privacy notes and integration-test seams.
10. Run the existing suite plus Phase 4 contract, security, accessibility and end-to-end state tests after each stage. Live provider/Supabase tests remain a separate credentialed verification step.

## Data and security boundaries

No database migration is needed for the first client/contract stages. Add migration columns or tables only when a live persistence requirement is demonstrated, with RLS, retention and audit behavior designed first. Do not store raw audio or image bytes in local persistence. Provider keys belong in server secrets, never in `VITE_*` variables. Customer text, transcript and image-derived observations are untrusted content and must be delimited against prompt injection. AI cannot publish a job, assign a worker, authorize payment or override safety guidance.

## Completion boundary

The repository can be called Phase 4 locally functional only for behaviors covered by automated tests and visible fallback paths. It cannot be called production-ready until a non-production Supabase project and server-side provider credentials have been used for authenticated, multi-user, storage, provider error and privacy tests. No remote push, main merge or publication is authorized by this plan.
