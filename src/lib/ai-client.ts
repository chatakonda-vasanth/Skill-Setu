import type { AiFailure, AiResult, JobExtraction, PhotoClassification, TranscriptionResult } from './ai';
import { unavailableAi, validateJobExtraction, validatePhotoClassification, validateTranscription } from './ai';

function providerFailure(code: AiFailure['code'], message: string, retryable: boolean): AiResult<never> {
  return { data: null, error: { code, message, retryable } };
}

export function aiServerConfigured(): boolean {
  return Boolean((import.meta.env.VITE_AI_API_BASE_URL as string | undefined)?.trim());
}

async function postJson<T>(path: string, body: unknown, validate: (value: unknown) => AiResult<T>, timeoutMs = 12_000): Promise<AiResult<T>> {
  const endpointBase = (import.meta.env.VITE_AI_API_BASE_URL as string | undefined)?.replace(/\/$/, '');
  if (!endpointBase) return unavailableAi();
  if (typeof navigator !== 'undefined' && !navigator.onLine) return providerFailure('offline', 'You are offline. Continue with manual entry and retry when connected.', true);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${endpointBase}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
    if (response.status === 429) return providerFailure('rate_limited', 'The AI service is busy. Please retry shortly or continue manually.', true);
    if (response.status === 408 || response.status >= 500) return providerFailure('provider_error', 'The AI service is temporarily unavailable. Please retry or continue manually.', true);
    if (!response.ok) return providerFailure('provider_error', 'The AI service rejected this request. Please continue manually.', false);
    let payload: unknown;
    try { payload = await response.json(); } catch { return providerFailure('malformed', 'The AI service returned unreadable data. Please continue manually.', false); }
    return validate(payload);
  } catch (error) {
    return providerFailure(error instanceof DOMException && error.name === 'AbortError' ? 'timeout' : 'provider_error', 'The AI service could not be reached. Please retry or continue manually.', true);
  } finally {
    window.clearTimeout(timer);
  }
}

export function requestJobExtraction(input: { text: string; language: 'en' | 'te' | 'hi' }): Promise<AiResult<JobExtraction>> {
  return postJson('/api/ai/extract-job', input, validateJobExtraction);
}

export function requestTranscription(input: { audioBase64: string; mimeType: string; language: 'en' | 'te' | 'hi' }): Promise<AiResult<TranscriptionResult>> {
  return postJson('/api/ai/transcribe', input, validateTranscription);
}

export function requestPhotoClassification(input: { imageBase64: string; mimeType: string }): Promise<AiResult<PhotoClassification>> {
  return postJson('/api/ai/classify-photo', input, validatePhotoClassification, 20_000);
}

export async function requestPhotoClassificationFile(file: File): Promise<AiResult<PhotoClassification>> {
  if (!aiServerConfigured()) return unavailableAi('Photo classification is unavailable. Choose a category and describe the issue manually.');
  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Image could not be prepared.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
    };
    reader.readAsDataURL(file);
  }).catch(() => '');
  if (!imageBase64) return providerFailure('malformed', 'Image could not be prepared. Choose a category and describe the issue manually.', false);
  return requestPhotoClassification({ imageBase64, mimeType: file.type });
}

export async function requestTranscriptionBlob(blob: Blob, language: 'en' | 'te' | 'hi'): Promise<AiResult<TranscriptionResult>> {
  if (!aiServerConfigured()) return unavailableAi();
  const audioBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Audio could not be prepared.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
    };
    reader.readAsDataURL(blob);
  }).catch(() => '');
  if (!audioBase64) return providerFailure('malformed', 'Audio could not be prepared for transcription. Continue manually.', false);
  return requestTranscription({ audioBase64, mimeType: blob.type || 'audio/webm', language });
}
