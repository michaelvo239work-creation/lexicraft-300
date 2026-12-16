/**
 * Per-user state in Workers KV: { sources, history, deleted }.
 * Writes are merged (newest item wins, deletions leave a timestamp) so two devices don't wipe each other.
 */
import { HttpError, json, readJson } from './http.mjs';
import { DEFAULT_SOURCES } from '../shared/defaultSources.mjs';
import { mergeState } from '../shared/merge.mjs';

export { mergeState };

const MAX_STATE_BYTES = 10_000_000;

export function resolveKey(request, env) {
  const url = new URL(request.url);
  const key = (url.searchParams.get('key') || request.headers.get('x-sync-key') || env.DEFAULT_SYNC_KEY || '').trim();
  if (key.length < 8 || key.length > 128) throw new HttpError(401, 'The sync key must be 8 to 128 characters.');
  return key;
}

export async function hashKey(key) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** History saved by the previous (D1-only) version of the app, so upgrading loses nothing. */
async function legacyHistory(env, userId) {
  if (!env.DB) return [];
  try {
    const { results } = await env.DB.prepare('SELECT data FROM sessions WHERE user_id = ?1').bind(userId).all();
    return (results ?? []).flatMap((row) => {
      try {
        return [JSON.parse(row.data)];
      } catch {
        return [];
      }
    });
  } catch {
    return []; // table never created
  }
}

async function load(env, userId) {
  const stored = await env.LEXICRAFT_KV.get(`state:${userId}`, 'json');
  if (stored) return stored;
  return { sources: DEFAULT_SOURCES, history: await legacyHistory(env, userId), deleted: { sources: {}, history: {} }, toolkit: {} };
}

export async function handleState(request, env) {
  if (!env.LEXICRAFT_KV) throw new HttpError(501, 'Cloud sync is not configured (no LEXICRAFT_KV binding).');
  const userId = await hashKey(resolveKey(request, env));

  if (request.method === 'GET') return json(200, await load(env, userId));

  if (request.method === 'POST') {
    const incoming = await readJson(request, MAX_STATE_BYTES);
    if (!Array.isArray(incoming.sources) || !Array.isArray(incoming.history)) {
      throw new HttpError(400, 'Expected { sources: [...], history: [...] }.');
    }
    const current = await load(env, userId);
    const merged = mergeState(current, incoming);
    const body = JSON.stringify(merged);
    if (body.length > MAX_STATE_BYTES) throw new HttpError(413, 'Saved data is too large. Delete some old essays.');
    // KV allows one write per second per key and 1,000 writes a day on the free plan: skip no-op writes.
    if (body !== JSON.stringify(current)) await env.LEXICRAFT_KV.put(`state:${userId}`, body);
    return json(200, merged);
  }

  throw new HttpError(405, 'Method not allowed.');
}

/* ---------------- irregular-verb quiz progress (D1) ---------------- */

export async function handleProgress(request, env) {
  const db = env.DB;
  if (!db) throw new HttpError(501, 'Progress storage is not configured (no D1 binding).');
  const userId = await hashKey(resolveKey(request, env));
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS progress (user_id TEXT NOT NULL, key TEXT NOT NULL, updated_at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, key))',
    ),
  ]);

  if (request.method === 'GET') {
    const row = await db.prepare('SELECT data, updated_at FROM progress WHERE user_id = ?1 AND key = ?2').bind(userId, 'verbs').first();
    let data = null;
    try {
      data = row ? JSON.parse(row.data) : null;
    } catch {
      /* ignore unreadable row */
    }
    return json(200, { data, updatedAt: row?.updated_at ?? null });
  }
  if (request.method === 'PUT') {
    const { data } = await readJson(request);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'Invalid progress data.');
    const text = JSON.stringify(data);
    if (text.length > 100_000) throw new HttpError(413, 'Progress too large.');
    await db
      .prepare(
        'INSERT INTO progress (user_id, key, updated_at, data) VALUES (?1, ?2, ?3, ?4) ' +
          'ON CONFLICT (user_id, key) DO UPDATE SET updated_at = excluded.updated_at, data = excluded.data',
      )
      .bind(userId, 'verbs', new Date().toISOString(), text)
      .run();
    return json(200, { ok: true });
  }
  throw new HttpError(405, 'Method not allowed.');
}
