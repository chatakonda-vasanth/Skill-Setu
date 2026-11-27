# Skill Setu — implementation plan

## Scope
Build a polished, responsive product demo for the Kurnool pilot described in the brief. The first vertical slice is intentionally complete at the interface and state-management level: customer request creation, voice-first AI confirmation, safety guardrails, worker availability and job acceptance, transparent quote states, and a protected-feeling admin oversight surface. External provider integrations are represented as explicit demo adapters, not claimed as live.

## Design

### Style options
- **Civic utility / warm modernism** — 0.05
- **Quiet fintech dashboard** — 0.08
- **Vernacular service counter** — 0.07

### Chosen direction: Civic utility / warm modernism
- **Design movement:** mobile civic-tech with the warmth of a neighborhood help desk.
- **Core principles:** legibility before decoration; trust is visible in small repeated cues; voice and touch are equal first-class inputs; every high-stakes action has a plain-language explanation.
- **Color philosophy:** ink navy anchors trust and readability, warm paper reduces digital coldness, teal signals verified help and progress, and marigold coral is reserved for human action and urgency.
- **Layout paradigm:** a left rail for role and context, a wide working canvas of stacked cards, and one strong primary action per surface rather than dense dashboard grids.
- **Signature elements:** rounded service cards with a small colored status rail; “Setu dots” (three connected dots) beside verified people; pill-shaped language and mode controls.
- **Interaction philosophy:** tap targets are generous, voice actions use plain verbs (“Speak your problem”, “Accept this job”), and confirmations expose the structured data before publishing.
- **Animation:** 180–240ms ease-out entrances, a soft pulse around the recording control, and subtle status transitions; respect reduced-motion preferences.
- **Typography system:** Inter for UI clarity, with system fallbacks for Telugu/Hindi; bold 800 display numerals, 700 section labels, 450 body copy.
- **Brand essence:** trusted local skilled help, made easy for households and fair for independent workers. Personality: practical, neighborly, accountable.
- **Brand voice:** direct and reassuring. Example: “Tell us what went wrong.” / “You stay in control before anyone is dispatched.”
- **Wordmark & logo:** a small bridge/connection mark made from three dots and two short rails, suggesting a setu (bridge) between need and skill.
- **Signature brand color:** Setu Teal `#0B6F66`.

## Architecture
- `src/main.tsx`: React entry and global app state.
- `src/App.tsx`: responsive application shell, role switching, customer/worker/admin views, demo interactions.
- `src/styles.css`: design tokens, layout, responsive states, motion and dark theme.
- `public/manus-routes.json`: route manifest for the managed runtime.
- `app.config.ts`: project logo metadata.
- `README.md`, `.env.example`: integration boundaries and handoff guidance.

## Product behavior in this build
- Customer starts with a text fallback or simulated Telugu voice capture.
- A structured confirmation card shows trade, issue, urgency and safety state before publishing.
- Safety warnings block normal matching for gas/fire/electrical danger and point to emergency guidance.
- Worker mode has availability, readable job alert cards, quote submission, and an accept flow.
- Admin mode shows verification queue, job monitoring, notification adapter state and pilot metrics.
- Language switch changes core navigation and CTAs across English, Telugu and Hindi.
- Theme toggle, responsive mobile bottom navigation, toasts, empty/loading-style states and accessible labels are included.

## Production boundary
The UI uses deterministic demo data and local state. Supabase Auth, Postgres/PostGIS, Storage, Sarvam speech, SMS/IVR, Razorpay test mode and RLS policies are documented as next integration seams. No identity document, payment credential or exact customer address is stored in the demo.
