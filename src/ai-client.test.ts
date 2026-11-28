import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestJobExtraction } from './lib/ai-client';

describe('AI server boundary', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('fails closed when no application AI endpoint is configured', async () => {
    const result = await requestJobExtraction({ text: 'A leaking tap in the kitchen', language: 'en' });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('unavailable');
  });

  it('maps a rate limit to a retryable user-facing failure', async () => {
    vi.stubEnv('VITE_AI_API_BASE_URL', 'https://ai.example.test');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 429 }));
    const result = await requestJobExtraction({ text: 'A leaking tap in the kitchen', language: 'en' });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.error?.code).toBe('rate_limited');
    expect(result.error?.retryable).toBe(true);
  });

  it('rejects a server response that does not satisfy the extraction contract', async () => {
    vi.stubEnv('VITE_AI_API_BASE_URL', 'https://ai.example.test');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ serviceCategory: 'Doctor' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const result = await requestJobExtraction({ text: 'A leaking tap in the kitchen', language: 'en' });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('malformed');
  });
});
