# Skill Setu delivery checklist

- [x] Customer can switch language, see a trustworthy home dashboard, choose a trade, create a job with voice-first and typed fallback, review extracted details, and publish only after confirmation.
- [x] Safety intelligence clearly flags gas leaks, fire, shocks, live wires and structural hazards; dangerous jobs show emergency guidance and do not appear as ordinary matching results.
- [x] Customer can see active request status, worker verification cues, transparent visit/quote language, job history, and direct-payment pilot messaging without false payment claims.
- [x] Worker can complete the 18+ onboarding gate, toggle availability, view voice-readable job cards, accept/reject jobs, submit a quote, and see no-commission messaging.
- [x] Admin can review verification items, monitor live jobs, inspect notification adapter state, see pilot metrics, and understand which capabilities are demo-only versus provider-dependent.
- [x] Responsive UI works from mobile to desktop, with large touch targets, visible focus, reduced-motion support, language switching, light/dark theme, and no icon-only critical actions.
- [x] Runtime serves `/manus-routes.json`; project has README, `.env.example`, project metadata, PWA manifest, service worker, and a reproducible local build command.
- [ ] Production integration remains open: backend persistence, real OTP, Sarvam speech, SMS/IVR, Razorpay and RLS require configured provider credentials, server adapters and end-to-end tests. The current UI uses deterministic demo state and does not claim these dependencies are live.
