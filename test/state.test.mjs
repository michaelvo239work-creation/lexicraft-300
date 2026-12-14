import { describe, expect, it } from 'vitest';
import { handleApi } from '../server/core.mjs';
import { hashKey, mergeState } from '../server/state.mjs';

const kv = () => {
  const map = new Map();
  let writes = 0;
  return {
    map,
    get writes() { return writes; },
    get: async (k) => (map.has(k) ? JSON.parse(map.get(k)) : null),
    put: async (k, v) => { writes++; map.set(k, v); },
  };
};
const rec = (id, extra = {}) => ({ id, date: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', attempts: 0, bestWpm: 0, bestAccuracy: 0, ...extra });
const call = (env, method, { key, body, header } = {}) =>
  handleApi(
    new Request(`http://x/api/state${key ? `?key=${key}` : ''}`, { method, headers: header ? { 'x-sync-key': header } : {}, body: body && JSON.stringify(body) }),
    env,
  ).then(async (r) => ({ status: r.status, body: await r.json() }));

describe('/api/state', () => {
  it('seeds default sources for a new key and keeps keys separate', async () => {
    const env = { LEXICRAFT_KV: kv() };
    const fresh = await call(env, 'GET', { key: 'alpha-key-1' });
    expect(fresh.status).toBe(200);
    expect(fresh.body.sources).toHaveLength(5);
    await call(env, 'POST', { key: 'alpha-key-1', body: { sources: [], history: [rec('e1')] } });
    expect((await call(env, 'GET', { header: 'alpha-key-1' })).body.history.map((r) => r.id)).toEqual(['e1']);
    expect((await call(env, 'GET', { key: 'other-key-2' })).body.history).toEqual([]);
    expect([...env.LEXICRAFT_KV.map.keys()][0]).toBe(`state:${await hashKey('alpha-key-1')}`); // key itself is never stored
  });

  it('rejects missing or short keys, and uses DEFAULT_SYNC_KEY when none is passed', async () => {
    const env = { LEXICRAFT_KV: kv() };
    expect((await call(env, 'GET')).status).toBe(401);
    expect((await call(env, 'GET', { key: 'short' })).status).toBe(401);
    const withDefault = { ...env, DEFAULT_SYNC_KEY: 'server-default-key' };
    await call(withDefault, 'POST', { body: { sources: [], history: [rec('d1')] } });
    expect((await call(withDefault, 'GET')).body.history).toHaveLength(1);
  });

  it('answers 501 without KV and 400 for a bad body', async () => {
    expect((await call({}, 'GET', { key: 'alpha-key-1' })).status).toBe(501);
    expect((await call({ LEXICRAFT_KV: kv() }, 'POST', { key: 'alpha-key-1', body: { history: 1 } })).status).toBe(400);
  });

  it('does not spend a KV write when nothing changed', async () => {
    const env = { LEXICRAFT_KV: kv() };
    const body = { sources: [], history: [rec('e1')] };
    const first = await call(env, 'POST', { key: 'alpha-key-1', body });
    await call(env, 'POST', { key: 'alpha-key-1', body: first.body });
    expect(env.LEXICRAFT_KV.writes).toBe(1);
  });

  it('migrates history saved in D1 by the previous version', async () => {
    const DB = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [{ data: JSON.stringify(rec('old1')) }] }) }) }) };
    const out = await call({ LEXICRAFT_KV: kv(), DB }, 'GET', { key: 'alpha-key-1' });
    expect(out.body.history.map((r) => r.id)).toEqual(['old1']);
  });
});

describe('mergeState', () => {
  it('unions two devices and keeps the best scores', () => {
    const a = { history: [rec('e1', { attempts: 2, bestWpm: 50 }), rec('e2')], sources: [] };
    const b = { history: [rec('e1', { updatedAt: '2026-02-01T00:00:00Z', attempts: 1, bestWpm: 40 })], sources: [] };
    const out = mergeState(a, b);
    expect(out.history).toHaveLength(2);
    expect(out.history.find((r) => r.id === 'e1')).toMatchObject({ attempts: 2, bestWpm: 50, updatedAt: '2026-02-01T00:00:00Z' });
  });

  it('keeps an essay that a stale cloud copy does not have yet', () => {
    const local = { history: [rec('e1'), rec('e2')], sources: [] };
    expect(mergeState(local, { history: [rec('e1')], sources: [] }).history).toHaveLength(2);
  });

  it('keeps deletions deleted, but lets a newer copy revive', () => {
    const stored = { history: [rec('e1')], sources: [] };
    const deleted = mergeState(stored, { history: [], sources: [], deleted: { history: { e1: '2026-03-01T00:00:00Z' } } });
    expect(deleted.history).toEqual([]);
    expect(mergeState(deleted, { history: [rec('e1')], sources: [] }).history).toEqual([]); // stale device
    expect(mergeState(deleted, { history: [rec('e1', { updatedAt: '2026-04-01T00:00:00Z' })], sources: [] }).history).toHaveLength(1);
  });
});
