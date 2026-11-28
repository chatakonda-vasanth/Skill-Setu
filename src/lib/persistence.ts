import type { PersistedState } from './domain';

const STORAGE_KEY = 'skillsetu-state-v1';

export const defaultState: PersistedState = {
  version: 1,
  language: 'EN',
  isDark: false,
  selectedCategory: 'Plumbing',
  typedIssue: '',
  transcript: '',
  activeJob: null,
  workerAvailable: true,
  workerAcceptedJobId: null,
  workerQuote: 650,
  notificationCount: 2,
  reviewedWorkerIds: [],
};

function isState(value: unknown): value is PersistedState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PersistedState>;
  return candidate.version === 1 && ['EN', 'TE', 'HI'].includes(candidate.language ?? '') && typeof candidate.isDark === 'boolean';
}

export function loadState(): PersistedState {
  if (typeof window === 'undefined') return defaultState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed: unknown = JSON.parse(raw);
    if (!isState(parsed)) return defaultState;
    return { ...defaultState, ...parsed, reviewedWorkerIds: Array.isArray(parsed.reviewedWorkerIds) ? parsed.reviewedWorkerIds : [] };
  } catch {
    return defaultState;
  }
}

export function saveState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...state,
      version: 1,
      // Exact addresses, documents and raw image bytes are intentionally not persisted here.
      activeJob: state.activeJob ? { ...state.activeJob, locality: state.activeJob.locality.slice(0, 120) } : null,
    }));
  } catch {
    // Private browsing or a full storage quota should not break the request flow.
  }
}

export function clearState(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function persistenceLabel(): string {
  return 'This device';
}
