# Skill Setu delivery checklist

- [x] Customer can switch language, choose a trade, enter an issue through browser speech or typed fallback, review deterministic local classification, validate an optional photo filename, and publish only after confirmation.
- [x] Safety rules flag gas, fire, electrical and structural hazards; dangerous jobs open safety guidance and cannot enter ordinary matching.
- [x] Customer request state, worker availability, quote acceptance, cancellation and admin review survive refresh through privacy-conscious versioned local storage.
- [x] Worker has keyboard-operable availability, a voice-readable job summary, bounded quote validation and an acceptance path with truthful local/backend messaging.
- [x] Admin has verification queue, monitoring surface, live-jobs navigation and local review state; role switching remains a demo view switch, not authentication.
- [x] Responsive UI, focus styles, reduced-motion support, language switching, light/dark theme, accessible labels and mobile navigation are retained.
- [x] Runtime serves `/manus-routes.json`; project has README, `.env.example`, metadata, PWA manifest, service worker, CSP strategy, Dockerfile and reproducible build/smoke commands.
- [x] Automated checks cover domain rules, safety detection, validation, quote parsing, local persistence, component rendering, accessible names, TypeScript, ESLint, build, preview assets and dependency audit.
- [x] Supabase migration draft includes profiles, workers, jobs, assignments, quotes, status history, audit logs, protection triggers and RLS policies; it has not been applied or integration-tested here.
- [x] Optional configured Supabase path now uses official-client OTP/session handling, profile lookup, customer job CRUD, atomic quote/cancel/accept RPC calls and job realtime subscriptions; it does not fall back silently to local state after a configured cloud error.
- [x] Phase 3 migration adds private job locations, spatial worker matching, private worker-document storage policies, verification history/expiry fields, notification queue/idempotency records and authenticated rate-limit primitives.
- [x] Phase 3 client adapters validate and upload worker documents, create short-lived signed URLs, call spatial matching and enqueue idempotent notifications; unavailable cloud paths fail closed.
- [x] Static migration contract checks cover ordered files, service-role absence, policy syntax and required Phase 3 security objects.
- [ ] Apply migrations `001_skillsetu_core.sql` and `002_phase2_security.sql` to a non-production Supabase project and run authenticated multi-user RLS tests.
- [ ] Apply `003_phase3_marketplace.sql` to a non-production project and run independent customer/worker/admin, private-storage, matching, concurrent-acceptance, realtime-authorization and notification-queue tests.
- [ ] Production integration remains open: a server-side notification worker/provider, retry execution, PostGIS deployment validation, worker verification UI, Sarvam speech/vision, SMS/IVR, Razorpay, abuse controls, operational monitoring and complete production admin workflows require provider configuration and end-to-end tests.
