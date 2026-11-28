import { describe, expect, it } from 'vitest';
import { createJob, findMatchingWorkers, signInWithOtp, uploadWorkerDocument } from './lib/backend';

describe('Supabase backend boundary', () => {
  it('fails closed when cloud configuration is absent', async () => {
    const result = await createJob({ trade: 'Plumber', issue: 'Kitchen tap is leaking', urgency: 'High', language: 'EN', safetyFlag: false, safetyReasons: [], locality: 'Kurnool' });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/Supabase is not configured/);
  });

  it('does not present local data as OTP or matching success', async () => {
    expect((await signInWithOtp('+919876543210')).error?.message).toMatch(/Supabase is not configured/);
    expect((await findMatchingWorkers('not-a-live-job')).error?.message).toMatch(/Supabase is not configured/);
  });

  it('fails closed before accepting a document upload in local mode', async () => {
    const file = new File(['not-a-document'], 'id.pdf', { type: 'application/pdf' });
    expect((await uploadWorkerDocument({ workerId: 'worker', documentType: 'government_id', file })).error?.message).toMatch(/Supabase is not configured/);
  });
});
