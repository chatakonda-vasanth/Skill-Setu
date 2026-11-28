# Skill Setu — implementation plan

## Scope

Continue the existing Kurnool pilot interface without replacing its visual system. The current vertical slice is a useful local prototype: customer request creation, browser speech/typed fallback, deterministic local classification, safety guardrails, worker availability and quote acceptance, and admin oversight. The production slice remains a separate integration phase and must not be represented by demo state.

## Design

The existing chosen direction is **civic utility / warm modernism**: mobile civic-tech with the warmth of a neighborhood help desk. Legibility, visible trust cues, equal voice/touch input, plain-language high-stakes actions, ink navy, warm paper, Setu teal and restrained coral remain the governing design principles.

## Current architecture

- `src/main.tsx` mounts the React shell and registers the service worker only in production.
- `src/App.tsx` retains the existing responsive customer, worker and admin surfaces while coordinating local state, lifecycle callbacks, safety routing and truthful capability messaging.
- `src/lib/domain.ts` contains typed job states, deterministic classification, multilingual keyword rules, safety detection, draft validation and quote parsing.
- `src/lib/persistence.ts` stores only versioned local workflow state; it deliberately excludes exact addresses, documents and raw image bytes.
- `src/lib/speech.ts` detects browser speech recognition and text-to-speech and maps EN/TE/HI to Indian locales. It is a browser capability adapter, not Sarvam.
- `src/lib/supabase.ts` detects optional browser-safe Supabase configuration but does not claim authentication, database execution or RLS verification.
- `src/lib/backend.ts` is the official-client backend boundary. It implements phone OTP, session/profile operations, customer job reads/writes, atomic lifecycle RPC calls and job-scoped realtime subscriptions. It uses only the anon key and relies on RLS.
- `supabase/migrations/001_skillsetu_core.sql` is a reviewed migration draft for profiles, worker profiles, jobs, assignments, quotes, histories, audit logs, protection triggers and RLS.
- `supabase/migrations/002_phase2_security.sql` hardens role insertion, adds a database state machine, status history trigger and security-definer quote/cancel/accept functions.
- `supabase/migrations/003_phase3_marketplace.sql` adds private job locations, worker document/reverification history, expiry handling, private storage policies, PostGIS matching, notification idempotency/queue state and authenticated rate-limit primitives.
- `src/*.test.*`, `vitest.config.ts`, `eslint.config.js` and `scripts/smoke.mjs` provide local automated checks.
- `public/sw.js`, `index.html`, `Dockerfile`, `.env.example` and `public/manus-routes.json` define the current static/container handoff.

## Current product behavior

The browser can preserve the selected language, theme, typed description, active request, availability, quote and review state across refresh. Classification is intentionally labeled local rules. Safety terms route to the safety center and block ordinary matching. Photo selection is filename/size validated only; image bytes are not uploaded or classified. Worker speech playback uses browser text-to-speech when available. Admin/customer/worker role buttons are view switches for this local prototype, not protected sessions.

## Production boundary and next implementation phase

The configured path now introduces phone OTP authentication and session gating, then persists customer jobs and lifecycle operations through RLS-backed Supabase calls. The next required phase is to apply both migrations to a non-production Supabase project and exercise them with independent customer, worker and admin users. Add PostGIS matching, private document storage, worker verification, rate limits and abuse controls before enabling a pilot. Only then should Sarvam speech/vision, SMS/IVR, payments and support integrations be connected through server adapters with secret management, failure handling and structured schema validation.

Phase 3 adds the safe backend seams for those requirements without claiming live delivery: document upload and signed-URL adapters, privacy-preserving distance matching, notification idempotency state and rate-limit primitives. A server-side queue worker and external provider configuration remain mandatory for actual SMS/IVR delivery and retries.

No live provider credentials, Supabase execution, OTP, matching, vision, notification, payment or production admin authorization is verified in this repository state.
