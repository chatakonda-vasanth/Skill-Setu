# Skill Setu Phase 4 — Step 3 server report

## Selected runtime

The repository previously built a static Vite bundle and started `vite preview` in Docker. It had no API route runtime. Step 3 changes the container to Node 22 running a small built-in `node:http` server. This avoids adding an unnecessary web framework, serves the existing `dist` frontend and exposes `/health`, `/api/ai/transcribe` and `/api/ai/extract-job` from the same origin.

The container installs FFmpeg so `ffprobe` can validate recorded audio duration before a provider call. The runtime listens on `PORT` and defaults to `3000`. Static hosting alone is not sufficient for these endpoints; deployment must use the container/server configuration.

## Implemented endpoints

`POST /api/ai/transcribe` accepts the current frontend JSON contract: base64 audio, MIME type and `en`, `te` or `hi` language. The server validates base64, supported formats, container signatures, a 10 MB decoded size limit and a 30-second duration limit through `ffprobe`. It caps concurrent audio processing at two jobs and removes its restrictive temporary file in `finally`. It requires `SARVAM_API_KEY` only on the server, calls Sarvam Saaras v4, maps the provider response into the application contract and returns safe typed errors for unavailable credentials, timeout, retryable provider failures, rate limits and malformed responses.

`POST /api/ai/extract-job` accepts a bounded transcript and supported language. It calls a configured OpenAI-compatible structured-output endpoint using a strict JSON schema and a system instruction that treats the transcript as untrusted data. The response is validated against approved categories, urgency values, bounded fields and `needsConfirmation: true`. The endpoint never publishes a job or assigns a worker.

## Security controls

The server fails closed in production unless `AI_REQUIRE_AUTH=true`; development unauthenticated access is explicit and can be disabled with `AI_ALLOW_UNAUTH_DEV=false`. Both routes require the same boundary. Supabase bearer tokens are validated through Supabase Auth and must return a user ID. Rate limiting applies to socket-derived IP and authenticated user keys. Forwarded headers are ignored unless `AI_TRUST_PROXY=true`, preventing spoofed-header bypass by default. Provider keys are never read from or shipped in frontend `VITE_*` variables.

The server does not log raw audio, transcripts, images or provider request bodies. Temporary audio files used for duration inspection are created with restrictive permissions and deleted in a `finally` block. AI output remains advisory and cannot bypass deterministic safety rules or customer confirmation.

## Required server environment

- `SARVAM_API_KEY`: server-only Sarvam subscription key for Saaras v4 transcription.
- `AI_LLM_API_KEY`: server-only structured extraction provider key. `OPENAI_API_KEY` is accepted as a compatibility fallback for an OpenAI-compatible service.
- `AI_LLM_BASE_URL`: optional OpenAI-compatible API base URL; defaults to `https://api.openai.com/v1`.
- `AI_LLM_MODEL`: structured extraction model name.
- `AI_REQUIRE_AUTH`: set to `true` when Supabase bearer validation is required.
- `AI_ALLOW_UNAUTH_DEV`: optional development-only switch; set to `false` to disable unauthenticated development access. It never enables production access.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY`: server-side auth validation configuration when authentication is enabled.
- `AI_RATE_LIMIT_PER_MINUTE`: optional per-client request limit; defaults to 10.
- `AI_TRUST_PROXY`: set to `true` only when a trusted edge overwrites `X-Forwarded-For`; otherwise socket addresses are used.
- `PORT`: container listener; defaults to 3000.

The browser only needs the public `VITE_AI_API_BASE_URL`, such as `/` for same-origin container deployment. It must never receive the provider keys above.

## Tests

`pnpm test:server` covers supported audio validation, invalid signatures and format, oversized input, English/Telugu/Hindi mocked transcription, missing credentials, malformed provider output, valid structured extraction, invalid category, prompt-injection text handling, unauthorized requests, production fail-closed behavior and spoofed-forwarding-header rate-limit resistance. The existing frontend suite remains unchanged and is run separately by `pnpm test`.

## Live integration status

No real Sarvam, LLM or Supabase request was executed in this environment. Provider calls are mocked in tests. Docker/Podman image build tooling was unavailable in the sandbox, so the Docker image itself was not built here. The runtime foundation is implemented, but production readiness still requires server deployment, credentials, live provider tests, authenticated Supabase tests, a shared rate limiter for multi-instance deployments and a verified retention/privacy policy.
