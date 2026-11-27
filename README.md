# Skill Setu

Skill Setu is a voice-first skilled-help platform concept for the Kurnool pilot. This repository contains a responsive, interactive demo of the core customer, worker and admin journeys.

## Run locally

```bash
pnpm install
pnpm dev
```

Production build:

```bash
pnpm build
```

## What is functional in the demo

- Customer job creation with voice-first simulation and typed fallback.
- Structured AI-style confirmation before publishing.
- Safety guardrails for gas, fire, electrical and structural hazards.
- Worker availability, readable job cards, acceptance and quote submission.
- Admin verification queue, job monitoring and pilot metrics.
- English / Telugu / Hindi labels, dark theme and responsive mobile navigation.

## Explicit integration boundary

The demo deliberately does not claim live OTP, Sarvam transcription, SMS/IVR, Razorpay, Supabase persistence, PostGIS matching or identity verification. Those belong behind server-side adapters with rate limits, RLS, audit logs, input validation and human confirmation. The next production slice should add Supabase Auth and Postgres tables for users, jobs, assignments, quotes and audit logs, then connect Sarvam only after transcript correction and schema validation.

Never use the demo UI as evidence that a payment succeeded or that a worker identity has been verified in production.
