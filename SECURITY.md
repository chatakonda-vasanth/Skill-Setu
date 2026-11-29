# Skill Setu security notes

## Phase 4 voice and AI boundary

The browser never receives Sarvam, LLM, vision or SMS provider secrets. `VITE_AI_API_BASE_URL` is only a public application endpoint URL. Provider keys belong to the server runtime or managed secret store and must not be placed in any `VITE_*` variable.

When the server boundary is configured, the browser captures mono microphone audio with `MediaRecorder`, encodes the completed blob for the application transcription endpoint, and does not persist the raw audio in local storage. The server must validate content type, size and duration before forwarding audio to a provider. Sarvam’s synchronous speech endpoint is limited to short recordings, so the server must reject or route longer recordings deliberately rather than silently truncating them.

When the server boundary is not configured, the application does not claim AI transcription. It uses browser-native recognition when available and offers typed/manual entry when recognition is unavailable, offline or denied. These fallbacks are visible to the customer.

## Untrusted AI output

Transcripts, images and model responses are untrusted input. Provider responses pass through schema and business-rule validation before reaching the UI. Invalid, refused, incomplete, timed-out, rate-limited or malformed responses fail closed. AI output cannot publish a job, assign a worker, authorize payment or override deterministic safety rules. Customer confirmation remains required before publication.

Prompts and server adapters must delimit transcript and image-derived content as data, not instructions. Logs should retain request IDs and operational error categories without raw audio, raw images or unnecessary personal data.

## Existing security boundary

Supabase browser access uses the anon key and depends on RLS. Service-role keys must remain server-only. Private documents use private storage policies and short-lived signed URLs. Exact addresses, raw image bytes and identity documents are excluded from local persistence. Phase 2 and Phase 3 migrations still require application and multi-user integration testing against a non-production Supabase project.

## Current verification status

The repository tests MediaRecorder behavior, contract validation, fallback errors, accessibility and build behavior locally. No live provider request or live Supabase project is configured in this environment. Therefore this document does not claim live transcription, production retention enforcement, provider privacy compliance or production readiness.
