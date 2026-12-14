import type { AppData } from '../types';

/**
 * Talking to the Worker. The sync key is sent as a header (not in the URL, which ends up in logs);
 * the server also accepts `?key=`. localStorage stays the offline cache.
 */
const SYNC_KEY = 'lexicraft300.sync.v1';
const CUSTOM_FLAG = 'lexicraft300.sync.custom';
export const MIN_KEY_LENGTH = 8;

const randomKey = () => crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');

export function getSyncKey(): string {
  try {
    let k = localStorage.getItem(SYNC_KEY);
    if (!k || k.length < MIN_KEY_LENGTH) {
      k = randomKey();
      localStorage.setItem(SYNC_KEY, k);
    }
    return k;
  } catch {
    return '';
  }
}

/** True once the learner typed a key themselves (a server default must not override it). */
export function hasCustomKey(): boolean {
  try {
    return localStorage.getItem(CUSTOM_FLAG) === '1';
  } catch {
    return false;
  }
}

export function setSyncKey(key: string, custom: boolean): void {
  try {
    localStorage.setItem(SYNC_KEY, key);
    if (custom) localStorage.setItem(CUSTOM_FLAG, '1');
  } catch {
    /* storage unavailable */
  }
}

export const newSyncKey = randomKey;

async function call(path: string, init: RequestInit = {}): Promise<Response | null> {
  const key = getSyncKey();
  if (!key) return null;
  try {
    const res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', 'x-sync-key': key, ...(init.headers ?? {}) },
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

async function readState(res: Response | null): Promise<AppData | null> {
  if (!res) return null;
  const body = (await res.json().catch(() => null)) as AppData | null;
  return body && Array.isArray(body.sources) && Array.isArray(body.history) ? body : null;
}

export const pullState = async () => readState(await call('/api/state'));

/** Sends this device's copy; the server merges it and returns the result. */
export const pushState = async (data: AppData) => readState(await call('/api/state', { method: 'POST', body: JSON.stringify(data) }));

/** Irregular-verb stats. Null when there is no cloud. */
export async function fetchProgress<T>(key: string): Promise<T | null> {
  const res = await call(`/api/progress/${key}`);
  if (!res) return null;
  const body = (await res.json().catch(() => null)) as { data?: T | null } | null;
  return body?.data ?? null;
}

export const pushProgress = async (key: string, data: unknown): Promise<boolean> =>
  (await call(`/api/progress/${key}`, { method: 'PUT', body: JSON.stringify({ data }) })) !== null;
