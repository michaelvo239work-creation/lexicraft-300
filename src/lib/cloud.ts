import type { SessionRecord } from '../types';
import { normalizeEssay } from './essay';

/**
 * Optional cloud history (Cloudflare D1 behind the Worker). localStorage stays the offline cache;
 * when the API has no D1 (local dev) every call quietly does nothing.
 * Records are scoped by a random sync key that lives in this browser; the server stores only its hash.
 */
const SYNC_KEY = 'lexicraft300.sync.v1';

export function getSyncKey(): string {
  try {
    let k = localStorage.getItem(SYNC_KEY);
    if (!k || k.length < 32) {
      k = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
      localStorage.setItem(SYNC_KEY, k);
    }
    return k;
  } catch {
    return '';
  }
}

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

export async function fetchRemoteHistory(): Promise<SessionRecord[] | null> {
  const res = await call('/api/history');
  if (!res) return null;
  const { records } = (await res.json().catch(() => ({ records: null }))) as { records: unknown };
  if (!Array.isArray(records)) return null;
  const out: SessionRecord[] = [];
  for (const r of records) {
    try {
      out.push({ ...(r as SessionRecord), essay: normalizeEssay((r as SessionRecord).essay) });
    } catch {
      /* skip unreadable record */
    }
  }
  return out;
}

export const pushRecord = async (r: SessionRecord): Promise<boolean> =>
  (await call(`/api/history/${encodeURIComponent(r.id)}`, { method: 'PUT', body: JSON.stringify({ record: r }) })) !== null;

export const deleteRecord = async (id: string): Promise<boolean> =>
  (await call(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' })) !== null;

const stamp = (r: SessionRecord) => r.updatedAt ?? r.date;

/** Union by id; the record changed most recently wins. */
export function mergeHistory(local: SessionRecord[], remote: SessionRecord[]): SessionRecord[] {
  const map = new Map<string, SessionRecord>();
  for (const r of [...remote, ...local]) {
    const cur = map.get(r.id);
    if (!cur || stamp(r) > stamp(cur)) map.set(r.id, r);
  }
  return [...map.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Small per-user progress blobs (irregular-verb stats). Null when there is no cloud. */
export async function fetchProgress<T>(key: string): Promise<T | null> {
  const res = await call(`/api/progress/${key}`);
  if (!res) return null;
  const body = (await res.json().catch(() => null)) as { data?: T | null } | null;
  return body?.data ?? null;
}

export const pushProgress = async (key: string, data: unknown): Promise<boolean> =>
  (await call(`/api/progress/${key}`, { method: 'PUT', body: JSON.stringify({ data }) })) !== null;
