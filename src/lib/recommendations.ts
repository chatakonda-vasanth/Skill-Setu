import { parseServiceCategory } from './categories';
import type { ServiceCategory } from './categories';

export type WorkerRecommendation = {
  workerId: string;
  displayName: string;
  trade: string;
  category: ServiceCategory;
  experienceYears: number;
  distanceKm: number;
  verificationStatus: 'verified';
  isAvailable: true;
  serviceRadiusKm: number;
  reasons: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function buildWorkerRecommendations(value: unknown, requestedCategory: string): WorkerRecommendation[] {
  const category = parseServiceCategory(requestedCategory);
  if (!category || !Array.isArray(value)) return [];
  const results: WorkerRecommendation[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const workerCategory = typeof row.worker_trade === 'string' ? parseServiceCategory(row.worker_trade) : null;
    const distanceKm = Number(row.distance_km);
    const experienceYears = Number(row.experience_years);
    const serviceRadiusKm = Number(row.service_radius_km);
    const verified = row.verification_status === 'verified';
    const available = row.is_available === true;
    if (typeof row.worker_id !== 'string' || !row.worker_id || typeof row.display_name !== 'string' || row.display_name.trim().length < 1 || row.display_name.length > 120) continue;
    if (!workerCategory || workerCategory !== category || !verified || !available) continue;
    if (!Number.isFinite(distanceKm) || distanceKm < 0 || !Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 80 || !Number.isFinite(serviceRadiusKm) || serviceRadiusKm < 1 || distanceKm > serviceRadiusKm) continue;
    const reasons = [
      `Skill match: ${workerCategory}`,
      'Identity verification is current',
      'Marked available now',
      `Within ${distanceKm.toFixed(1)} km (${serviceRadiusKm.toFixed(1)} km service radius)`,
    ];
    results.push({
      workerId: row.worker_id,
      displayName: row.display_name.trim(),
      trade: String(row.worker_trade),
      category: workerCategory,
      experienceYears,
      distanceKm,
      verificationStatus: 'verified',
      isAvailable: true,
      serviceRadiusKm,
      reasons,
    });
  }
  return results.sort((left, right) => left.distanceKm - right.distanceKm || left.workerId.localeCompare(right.workerId)).slice(0, 50);
}
