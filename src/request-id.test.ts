import { describe, expect, it } from 'vitest';
import { getOrCreateClientRequestId, renewClientRequestId } from './lib/request-id';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

describe('customer job idempotency key', () => {
  it('reuses an opaque request id across refresh-like reads', () => {
    const storage = memoryStorage();
    const first = getOrCreateClientRequestId(storage);
    const afterReload = getOrCreateClientRequestId(storage);
    expect(afterReload).toBe(first);
    expect(storage.values.size).toBe(1);
    expect([...storage.values.values()].some((value) => value.includes('15.8281') || value.includes('78.0373'))).toBe(false);
  });

  it('renews the idempotency key when starting a new request', () => {
    const storage = memoryStorage();
    const first = getOrCreateClientRequestId(storage);
    const next = renewClientRequestId(storage);
    expect(next).not.toBe(first);
    expect(getOrCreateClientRequestId(storage)).toBe(next);
  });

  it('replaces an invalid value with a new UUID', () => {
    const storage = memoryStorage();
    storage.setItem('skillsetu-client-request-id-v1', 'not-a-uuid');
    expect(getOrCreateClientRequestId(storage)).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
