import { describe, expect, it } from 'vitest';
import { buildWorkerRecommendations } from './lib/recommendations';

const worker = (overrides: Record<string, unknown> = {}) => ({
  worker_id: '00000000-0000-4000-8000-000000000001',
  display_name: 'Asha Rao',
  worker_trade: 'Plumber',
  experience_years: 7,
  distance_km: 1.4,
  verification_status: 'verified',
  is_available: true,
  service_radius_km: 5,
  exact_address: 'should never be mapped to public cards',
  ...overrides,
});

describe('worker recommendation response validation', () => {
  it('ranks eligible workers by proximity and explains only actual fields', () => {
    const results = buildWorkerRecommendations([worker({ worker_id: 'b', distance_km: 3 }), worker({ worker_id: 'a', distance_km: 1 })], 'Plumbing');
    expect(results.map((item) => item.workerId)).toEqual(['a', 'b']);
    expect(results[0].reasons).toContain('Identity verification is current');
    expect(results[0].reasons.some((reason) => /rating|years of experience/i.test(reason))).toBe(false);
    expect(results[0]).not.toHaveProperty('exact_address');
  });
  it('rejects unverified, unavailable, wrong-skill, malformed and out-of-radius workers', () => {
    const results = buildWorkerRecommendations([
      worker({ worker_id: 'unverified', verification_status: 'pending' }),
      worker({ worker_id: 'offline', is_available: false }),
      worker({ worker_id: 'skill', worker_trade: 'Electrician' }),
      worker({ worker_id: 'far', distance_km: 8, service_radius_km: 5 }),
      worker({ worker_id: 'bad', distance_km: -2 }),
    ], 'Plumbing');
    expect(results).toEqual([]);
  });
  it('returns no candidates for unsupported service categories or absent RPC rows', () => {
    expect(buildWorkerRecommendations([worker()], 'doctor')).toEqual([]);
    expect(buildWorkerRecommendations(null, 'Plumbing')).toEqual([]);
  });
});
