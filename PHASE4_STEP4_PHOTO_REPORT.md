# Skill Setu Phase 4 — Step 4 Photo Intake and AI Classification Report

## Scope

Implemented only Phase 4 Step 4 on `phase-4/ai-powered-intelligence`. Phase 4 Steps 1–3 were preserved. No Step 5 or later work was started.

## Implemented features

- Camera/gallery photo selection through the browser file input with `capture="environment"`.
- Up to three JPG, PNG or WEBP photos per draft.
- Local object-URL previews with removal through draft reset; raw image bytes are not written to local storage.
- Browser-side size/type checks and meaningful unavailable/error states.
- Server-side image validation for base64, MIME type, JPEG/PNG/WEBP signatures, dimensions and an 8 MB decoded limit.
- Authenticated customer upload helpers for the private `customer-photos` Supabase Storage bucket.
- Ownership-scoped storage paths using the authenticated Supabase user ID.
- Customer-photo metadata table with expiry timestamp for abandoned-upload cleanup.
- Provider-neutral `/api/ai/classify-photo` server route.
- OpenAI-compatible vision adapter using server-only credentials and strict structured output.
- Approved categories: plumbing, electrical, carpentry, appliance repair, AC repair and painting.
- Non-diagnostic observations, possible safety signals, confidence and human-review flag.
- Manual category and description entry remains available when storage, vision or network access is unavailable.
- Classification results remain editable and do not publish, assign, authorize payment or change lifecycle state.
- Existing customer confirmation remains required before job creation.
- Step 4.1 adds transactional customer-job/photo association with a customer-scoped request UUID and duplicate-safe retry behavior.
- Failed association rolls back the newly created job; unassociated uploads remain expiry-eligible rather than being reported as attached.
- Admin-only cleanup claims expired, unassociated and non-held metadata with row locks, deletes Storage objects first, finalizes metadata only after success, retries stale claims and audits claim/retry/completion actions without image contents.

## Storage implementation

Migration `20261202120004_phase4_customer_photos.sql` creates:

- Private `customer-photos` bucket.
- `customer_photos` metadata table.
- Customer/admin metadata ownership policies.
- Storage object policies based on the authenticated user-ID path prefix.
- Expiry metadata for abandoned uploads.

The client verifies the bucket through the Supabase Storage boundary before upload. If storage or metadata persistence fails, the object is removed where possible and the UI reports failure rather than claiming upload success.

The client boundary exposes the claim/delete/finalize sequence for a scheduled admin retention worker. Associated jobs and `retention_hold` rows are excluded from cleanup.

## AI provider status

The vision adapter is implemented but no live provider request was executed. Automated provider tests use mocked responses and explicitly cover missing credentials and malformed structured output. No provider key is included in browser code or built frontend output.

## Security controls

- Authentication is inherited from the hardened Step 3 server boundary.
- Both existing AI routes and `/api/ai/classify-photo` share the same authentication and rate-limit boundary.
- Provider credentials remain server-only.
- Image signatures and dimensions are checked before provider forwarding.
- Image size, request body and provider processing are bounded.
- Raw images are not persisted in browser local storage.
- Private storage is customer-owned by default.
- Image-derived text is treated as untrusted data.
- Vision instructions prohibit diagnosis, hidden-damage inference and safety certification.
- Low-confidence or human-review results are shown as uncertain suggestions.
- Customer confirmation remains mandatory.
- No automatic publication, worker assignment, payment authorization or lifecycle mutation is performed by vision output.

## Tests and verification

Passed:

- Server tests: 8 passed.
- Frontend tests: 21 passed across 7 files.
- Accessibility test: 1 passed.
- Migration contract checks: 5 migrations passed.
- TypeScript: passed.
- ESLint: passed.
- Production build: passed.
- Node production smoke test: passed.
- `git diff --check`: passed.
- Production dependency audit: no known vulnerabilities.
- Source and built-bundle secret scan: clean.

The production build still emits non-fatal third-party `lucide-react` module-directive warnings.

## Live verification and limitations

- No live Supabase project was configured or modified.
- No live Supabase Storage bucket/RLS test was executed.
- No live vision provider request was executed.
- Docker/Podman was unavailable, so no actual container image build was performed.
- No live scheduled cleanup execution was run; the admin worker still requires deployment scheduling and operational monitoring.
- Live ownership, RLS, Storage, duplicate-request, failed-transaction, dispute-hold and cleanup tests remain outstanding.

## Changed files

- `.env.example`
- `README.md`
- `SECURITY.md`
- `TODO.md`
- `PHASE4_STEP4_PHOTO_REPORT.md`
- `scripts/validate-migrations.mjs`
- `server/contracts.mjs`
- `server/image.mjs`
- `server/index.mjs`
- `server/index.test.mjs`
- `server/providers.mjs`
- `src/App.tsx`
- `src/lib/ai-client.ts`
- `src/lib/ai.ts`
- `src/lib/backend.ts`
- `src/styles.css`
- `supabase/migrations/20261202120004_phase4_customer_photos.sql`
- `supabase/migrations/20261202120005_phase4_1_photo_lifecycle.sql`

## Delivery status

This report is for local review. The implementation must not be treated as production-ready until live Supabase ownership/storage tests, live vision-provider tests, retention execution and deployment verification are completed.
