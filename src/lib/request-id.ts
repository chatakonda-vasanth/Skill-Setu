const REQUEST_ID_KEY = 'skillsetu-client-request-id-v1';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getOrCreateClientRequestId(storage?: Pick<Storage, 'getItem' | 'setItem'>): string {
  try {
    const target = storage ?? (typeof sessionStorage === 'undefined' ? undefined : sessionStorage);
    const existing = target?.getItem(REQUEST_ID_KEY);
    if (existing && UUID_PATTERN.test(existing)) return existing;
    const next = crypto.randomUUID();
    target?.setItem(REQUEST_ID_KEY, next);
    return next;
  } catch {
    return crypto.randomUUID();
  }
}

export function renewClientRequestId(storage?: Pick<Storage, 'setItem' | 'removeItem'>): string {
  const next = crypto.randomUUID();
  try {
    const target = storage ?? (typeof sessionStorage === 'undefined' ? undefined : sessionStorage);
    target?.setItem(REQUEST_ID_KEY, next);
  } catch {
    // The in-memory UUID still supports retries in this tab if storage is unavailable.
  }
  return next;
}
