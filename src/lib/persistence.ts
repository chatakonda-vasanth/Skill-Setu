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
  workerAvailable: false,
  workerAcceptedJobId: null,
  workerQuote: null,
  notificationCount: 0,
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

export function saveState(state: PersistedState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...state,
      version: 1,
      // Private coordinates, address text, photo filenames, documents and image bytes are never persisted here.
      activeJob: state.activeJob ? { ...state.activeJob, locality: '', photoName: undefined } : null,
      customerJobs: state.customerJobs?.map((job) => ({ ...job, locality: '', photoName: undefined })) ?? [],
    }));
    return true;
  } catch {
    return false;
  }
}

export function clearState(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function persistenceLabel(): string {
  return 'This device';
}
