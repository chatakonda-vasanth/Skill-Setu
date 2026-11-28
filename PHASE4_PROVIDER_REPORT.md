# Skill Setu Phase 4 — provider and dependency report

**Status:** planning only; no provider call has been made from this repository.

## Decision

Phase 4 will preserve the existing browser experience and add a provider-safe intelligence boundary. The browser may capture audio, select a photo, and display progress, but private provider credentials must never enter the Vite bundle. Provider calls will be made by a server-side adapter when a deployable server boundary and credentials are available. Without that boundary, the UI must report the capability as unavailable and offer typed/manual fallback rather than simulating AI.

Sarvam is the preferred first provider for Indian-language speech because its official API documents Saaras v4 for multilingual transcription and several output modes. Its synchronous REST endpoint accepts short recordings up to 30 seconds and supports common formats including WAV, MP3, OGG/Opus, M4A/MP4 and WebM. The API uses the `api-subscription-key` header, so the key belongs only on the server. Longer recordings require Sarvam Batch or streaming APIs. [1] [2]

Sarvam is also a strong TTS option: Bulbul supports Telugu, Hindi, English (Indian accent) and other Indian languages, returns base64-encoded audio, and has documented text-length and rate-limit errors. This is suitable for assistant/support playback, but the application still needs caching, timeout handling and browser playback fallback. [3]

A general structured-output LLM remains necessary for extraction, categorization, assistant/support responses and safety uncertainty. OpenAI’s official documentation shows JSON Schema constrained output, but also explicitly requires applications to handle refusals, incomplete responses and API errors and to validate business rules beyond the schema. The Phase 4 adapter will therefore validate both schema shape and domain rules before any result can influence a draft. [4]

OpenAI’s current transcription documentation describes bounded file transcription, a 25 MB input limit, language hints and language detection. It is a suitable fallback or second provider if credentials are supplied, but Sarvam remains the primary India-language STT candidate for this phase. [5]

## Capability matrix

| Capability | Primary design | Fallback | Status without server credentials |
| --- | --- | --- | --- |
| English/Telugu/Hindi speech capture | Browser recording plus server Sarvam Saaras v4 | Browser-native recognition or typed input | Browser recognition may work; provider STT unavailable |
| Transcript normalization | Server provider response mapped to a versioned schema | Manual transcript editing | Not live |
| Job extraction | Server LLM structured output plus domain validator | Existing deterministic local classifier and manual fields | Local rules only |
| Photo classification | Server vision-capable model through private upload boundary | Filename/size validation and manual category selection | Not live; never claim image understanding |
| Smart categorization/recommendations | Server LLM constrained to known trade/category enums | Existing category rules | Local rules only |
| Multilingual assistant/support | Server LLM response schema, locale-aware prompt, optional Sarvam Bulbul playback | Static safety guidance and typed support path | Not live |
| Safety classification | Conservative local hazard rules first, optional AI uncertainty signal second | Safety center and human escalation | Local guardrails work; AI is not a diagnosis |
| Customer confirmation | Existing review gate remains mandatory | Manual review/edit | Functional locally; must also be enforced server-side when cloud publishing is enabled |

## Proposed schemas

All provider responses are treated as untrusted input. The server adapter will parse JSON, reject unknown or malformed values where practical, validate enum membership and length limits, attach a provider/model/request identifier, and return a typed failure on refusal, timeout, rate limit, malformed output or policy block.

- **Transcription:** `text`, detected `language` (`en`, `te`, `hi`, or `unknown`), optional `translatedText`, `mode`, `confidence` when supplied, and `providerRequestId`.
- **Job extraction:** `serviceCategory`, `problemDescription`, `urgency` (`routine`, `soon`, `urgent`, `emergency`), optional `schedule` with ISO date/time or a clearly unresolved natural-language value, `missingFields`, `confidence`, and `needsConfirmation`.
- **Photo classification:** `candidateCategory`, `observations`, `possibleHazards`, `confidence`, `needsHumanReview`, and a disclaimer that it is not a definitive diagnosis.
- **Recommendations:** a bounded array of known worker categories with reason, confidence and required skills; no direct assignment is permitted from AI output.
- **Assistant/support:** `message`, `language`, `suggestedActions`, `requiresHumanSupport`, and `safetyNotice` when relevant. No fabricated order, worker, payment or support-ticket state.
- **Safety:** `riskLevel`, `signals`, `immediateGuidance`, `escalationRequired`, `uncertainty`, and a mandatory non-diagnostic disclaimer.

## Security and reliability requirements

Provider keys will be server-only environment variables or managed secrets. The frontend will receive only narrow application responses. Audio and photos will be size/type/duration validated before upload, stored privately when persistence is needed, and deleted or expired according to the eventual retention policy. Prompts will delimit customer content as untrusted data and the server will ignore instructions embedded in transcripts or images.

Every provider operation will have a timeout, bounded retry for transient errors, a user-visible loading state, a retry action, an offline state, and a manual fallback. Rate limits and request identifiers will be logged without raw audio, raw images or unnecessary personal data. AI outputs will assist review only; they will not publish a job, assign a worker, diagnose an emergency, or authorize a payment.

## Dependency decision

No new frontend dependency is required for the planning stage. The existing React, TypeScript, Vitest and Supabase packages are sufficient for the browser adapters and tests. A server implementation may use the official Sarvam JavaScript SDK or direct HTTPS, but this repository must not add a client-side Sarvam dependency that could imply browser key exposure. Structured validation will initially be implemented in the server boundary with a small explicit schema/contract module; a runtime schema library may be added only if the chosen server runtime requires it.

## Verification boundary

Provider documentation confirms API contracts, not this project’s live integration. The current environment has no verified live Supabase project or provider credentials. Therefore this report does not claim live STT, vision, LLM, TTS, OTP, storage or production readiness. Those claims require a non-production integration environment, server secrets, authenticated multi-user tests and provider request/response evidence.

## References

[1]: https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api "Sarvam Speech-to-Text REST API"
[2]: https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview "Sarvam Speech-to-Text overview"
[3]: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api "Sarvam Text-to-Speech REST API"
[4]: https://developers.openai.com/api/docs/guides/structured-outputs "OpenAI Structured Outputs"
[5]: https://developers.openai.com/api/docs/guides/speech-to-text "OpenAI Speech-to-Text"
