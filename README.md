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
- English, Telugu and Hindi labels are available. Browser-native speech recognition is used when the browser exposes it; otherwise the UI provides an explicit typed fallback. Browser-native text-to-speech is used for worker summaries when supported.
- Deterministic local rules classify common plumbing, electrical, carpentry and appliance descriptions and label the result `local-rules`; this is not an AI-provider response.
- Gas, fire, electrical and structural keywords are safety flagged. Safety-flagged requests are routed to the safety center and ordinary matching is blocked.
- Draft, photo filename and quote validation run before publication/acceptance. Raw image bytes, exact addresses and identity documents are not persisted by the local adapter.
- Customer cancellation, worker availability, quote acceptance and admin review update local state. The UI calls out when a backend is required for real notifications or shared state.
- Unit/component tests, accessibility smoke tests, ESLint, TypeScript, production build, preview smoke checks and `pnpm audit` are configured.
- A reviewed Supabase migration exists at `supabase/migrations/001_skillsetu_core.sql` with profiles, workers, jobs, assignments, quotes, status history, audit logs, triggers and RLS policies.

## Simulated, incomplete or credential-dependent

The following are not live and must not be inferred from the UI: Supabase Auth/session handling, OTP, applying or exercising the migration against a real project, server-side job matching/PostGIS, realtime updates, durable profiles/jobs/statuses, worker identity/document verification, Sarvam transcription, photo/vision classification, SMS/IVR, Razorpay, payment settlement, support handoff, rate limiting, abuse monitoring and production admin authorization.

`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are optional browser-safe configuration values for the adapter status indicator. Supplying them does not create tables, authenticate users or make the UI production-ready. Provider secrets such as Sarvam, SMS and Razorpay keys must never be placed in Vite client variables; they require server-side adapters and secret storage.

## Deployment

The Dockerfile installs from the lockfile, builds the app and serves Vite preview on `PORT` (default `3000`). The static build output is `dist`. The public service worker caches only same-origin shell assets and excludes `/api/`, Supabase and other future private responses. The HTML shell contains a conservative CSP; production hosting should additionally send HTTP security headers (HSTS, `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy` and appropriate cache controls) at the edge/container.

The migration has not been applied to a live Supabase project in this environment. Review it, apply it through the Supabase CLI to a non-production project, and run authenticated/RLS integration tests before any pilot deployment.

Never use demo UI state as evidence that a payment succeeded, a worker identity was verified, a notification was delivered or a customer was authenticated.
