# Skill Setu security notes

## Phase 4 voice and AI boundary

The browser never receives Sarvam, LLM, vision or SMS provider secrets. `VITE_AI_API_BASE_URL` is only a public application endpoint URL. Provider keys belong to the server runtime or managed secret store and must not be placed in any `VITE_*` variable.

When the server boundary is configured, the browser captures mono microphone audio with `MediaRecorder`, encodes the completed blob for the application transcription endpoint, and does not persist the raw audio in local storage. The server must validate content type, size and duration before forwarding audio to a provider. Sarvam’s synchronous speech endpoint is limited to short recordings, so the server must reject or route longer recordings deliberately rather than silently truncating them.

When the server boundary is not configured, the application does not claim AI transcription. It uses browser-native recognition when available and offers typed/manual entry when recognition is unavailable, offline or denied. These fallbacks are visible to the customer.

## Phase 4 Step 4 photo boundary
Photo selection supports camera/gallery input and up to three JPG, PNG or WEBP files, each no larger than 8 MB. The browser keeps only temporary object-URL previews; raw image bytes are not written to local storage. The server checks base64, MIME type, file signatures and parseable dimensions before any vision request. The vision route uses a bounded request body and provider timeout/retry boundary and returns only approved, non-diagnostic observations.

Configured Supabase uploads use the private `customer-photos` bucket and an authenticated user-ID path prefix. Storage policies allow only the owning customer or an authorized admin to read/delete objects. The application verifies the bucket through the Supabase Storage boundary and reports unavailable storage rather than claiming success. `create_customer_job_with_photos` runs as one authenticated transaction, checks `customer_id = auth.uid()`, associates only unassociated owned paths, and uses a customer/request UUID unique key so retries cannot create duplicate jobs. If association fails, the transaction rolls back the newly created job; uploaded unassociated metadata remains expiry-eligible rather than being presented as attached.

Admin cleanup is a two-phase, retry-safe boundary: expired rows with no `job_id` and no `retention_hold` are claimed with `FOR UPDATE SKIP LOCKED`; Storage objects are deleted through the client boundary; metadata is finalized only after successful object deletion. Stale claims can be retried, active job associations and dispute/retention-held photos are excluded, and claim/retry/completion actions record only operational metadata—not image contents—in `audit_logs`.

Image classification cannot certify safety, diagnose medical or hidden damage, infer unseen conditions, publish a job or assign a worker. Low-confidence or review-required results are shown as uncertain suggestions, remain editable, and require explicit customer confirmation before job creation.

## Phase 4 Step 5 categories and worker recommendations

Only Plumbing, Electrical, AC repair, Carpentry, Painting and Appliance repair are accepted as canonical service categories. Legacy trade labels are normalized to those values at the response boundary; unknown labels are rejected. Typed text, transcripts and photo observations are not trusted as executable instructions. Vague or conflicting descriptions block continuation until the customer clarifies or selects a category manually. Server extraction and photo suggestions never publish a job; customer review/confirmation remains required. AI confidence is only an uncertainty signal and is never a worker-quality score.

The Step 5 migration extends the existing customer-authorized `find_matching_workers` PostGIS RPC. It filters for the matching service category, verified/non-expired profile, active availability, non-null worker location, and the lesser of the job search radius and worker service radius. The output is limited to worker ID, display name, trade, experience, verification/availability flags, radius, and rounded distance; it never returns coordinates, exact customer address, phone number or ratings. Client-side response validation rechecks category, verification, availability, numeric ranges and coverage. Ranking is increasing distance with a stable worker-ID tie break; experience and AI confidence do not determine rank. Recommendation explanations state only factual checks represented by returned fields.

Step 5.1 asks for device location only after an explicit button action and offers manual latitude/longitude entry. Coordinates are held in component memory, excluded from local storage, and required for configured-backend publication. The customer/job create RPC validates the customer role and coordinate ranges, uses the unique customer/request ID for retry safety, and atomically upserts a `job_private_locations` geography row together with job/photo creation. The RPC returns the ordinary `jobs` row only; coordinates are not copied to public job fields or audit metadata. Existing RLS limits direct private-location reads/writes to the job's customer/admin; the server-side matching RPC returns rounded distance only. Migration 007 has not been applied or exercised against Supabase here; static tests do not establish live RLS or PostGIS behavior.

`select_recommended_worker` is customer-owned, verifies that the worker remains eligible, audits a non-binding preference and does not create a `job_assignments` row. If a preference exists, the quote boundary limits further quotes to that worker; their quote and a separate customer acceptance are still needed. The preference table is protected by RLS and has no client insert/update grant. Worker-side job visibility and quote submission use the same verified/available/category/radius checks. These SQL contracts are static-review only until applied and tested with separate Supabase users; no live PostGIS/RLS claim is made.

## Untrusted AI output

Transcripts, images and model responses are untrusted input. Provider responses pass through schema and business-rule validation before reaching the UI. Invalid, refused, incomplete, timed-out, rate-limited or malformed responses fail closed. AI output cannot publish a job, assign a worker, authorize payment or override deterministic safety rules. Customer confirmation remains required before publication.

Prompts and server adapters must delimit transcript and image-derived content as data, not instructions. Logs should retain request IDs and operational error categories without raw audio, raw images or unnecessary personal data.

## Step 3 server hardening
The AI server fails closed in production unless `AI_REQUIRE_AUTH=true`; development-only unauthenticated access is explicit and can be disabled with `AI_ALLOW_UNAUTH_DEV=false`. Both AI routes use the same authentication boundary. Supabase bearer tokens are checked server-side through `/auth/v1/user`, and a valid returned user ID is required before an authenticated request proceeds.

Rate limiting applies to both the socket-derived client IP and authenticated user ID. Forwarded headers are ignored unless `AI_TRUST_PROXY=true`, so an untrusted client cannot rotate `X-Forwarded-For` values to bypass the limit. If proxy trust is enabled, the deployment must ensure that the edge overwrites—not appends untrusted client values to—forwarding headers. The current limiter is process-local memory: it is suitable for a single instance only and must be replaced or supplemented with a shared store before multi-instance production deployment.

Audio requests are bounded by JSON/body and decoded-byte limits, supported MIME types, container signatures, a 30-second `ffprobe` duration check, a four-second media inspection timeout and a two-job concurrency cap. Temporary files use restrictive permissions and are removed in `finally`. Provider requests use bounded timeouts/retries and return typed safe failures.

## Existing security boundary

Supabase browser access uses the anon key and depends on RLS. Service-role keys must remain server-only. Private documents use private storage policies and short-lived signed URLs. Exact addresses, raw image bytes and identity documents are excluded from local persistence. Phase 2 and Phase 3 migrations still require application and multi-user integration testing against a non-production Supabase project.

## Current verification status

The repository tests MediaRecorder behavior, contract validation, fallback errors, accessibility and build behavior locally. No live provider request or live Supabase project is configured in this environment. Therefore this document does not claim live transcription, production retention enforcement, provider privacy compliance or production readiness.
