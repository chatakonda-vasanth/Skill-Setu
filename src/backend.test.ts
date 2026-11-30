import { describe, expect, it } from 'vitest';
import { cleanupExpiredCustomerPhotos, createJobWithPhotos, findMatchingWorkers, signInWithOtp, uploadWorkerDocument } from './lib/backend';

describe('Supabase backend boundary', () => {
  it('fails closed when cloud configuration is absent', async () => {
    const result = await createJobWithPhotos({ clientRequestId: crypto.randomUUID(), trade: 'Plumbing', issue: 'Kitchen tap is leaking', urgency: 'High', language: 'EN', safetyFlag: false, safetyReasons: [], locality: 'Kurnool', photoPaths: [], latitude: 15.8281, longitude: 78.0373 });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/Supabase is not configured/);
  });

  it('does not claim or delete photos in local mode', async () => {
    const result = await cleanupExpiredCustomerPhotos(50);
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/Supabase is not configured/);
  });

  it('does not present photo association as successful without Supabase', async () => {
    const result = await createJobWithPhotos({ clientRequestId: crypto.randomUUID(), trade: 'Plumber', issue: 'Tap leak', urgency: 'High', language: 'EN', safetyFlag: false, safetyReasons: [], locality: 'Kurnool', photoPaths: ['customer/photo.jpg'], latitude: 15.8281, longitude: 78.0373 });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/Supabase is not configured/);
  });

  it('rejects malformed lifecycle requests before any cloud call', async () => {
    const base = { trade: 'Plumber', issue: 'Tap leak', urgency: 'High' as const, language: 'EN' as const, safetyFlag: false, safetyReasons: [], locality: 'Kurnool', latitude: 15.8281, longitude: 78.0373 };
    expect((await createJobWithPhotos({ ...base, clientRequestId: 'not-a-uuid', photoPaths: [] })).error?.message).toMatch(/request, private location or photo list is invalid/);
    expect((await createJobWithPhotos({ ...base, clientRequestId: crypto.randomUUID(), photoPaths: ['1', '2', '3', '4'] })).error?.message).toMatch(/request, private location or photo list is invalid/);
    expect((await createJobWithPhotos({ ...base, clientRequestId: crypto.randomUUID(), photoPaths: [], latitude: 95 })).error?.message).toMatch(/request, private location or photo list is invalid/);
  });

  it('does not present local data as OTP or matching success', async () => {
    expect((await signInWithOtp('+919876543210')).error?.message).toMatch(/Supabase is not configured/);
    expect((await findMatchingWorkers('not-a-live-job', 'Plumbing')).error?.message).toMatch(/Supabase is not configured/);
  });

  it('fails closed before accepting a document upload in local mode', async () => {
    const file = new File(['not-a-document'], 'id.pdf', { type: 'application/pdf' });
    expect((await uploadWorkerDocument({ workerId: 'worker', documentType: 'government_id', file })).error?.message).toMatch(/Supabase is not configured/);
  });
});
