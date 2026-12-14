import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleApi } from '../server/core.mjs';
import { LOCK_MS, MAX_TRIES } from '../server/auth.mjs';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

/** The D1 calls the API makes, on a real in-memory SQLite. */
function d1() {
  const db = new DatabaseSync(':memory:');
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind: (...a) => ((args = a), stmt),
        first: async () => db.prepare(sql).get(...args) ?? null,
        run: async () => ({ meta: { changes: db.prepare(sql).run(...args).changes } }),
      };
      return stmt;
    },
  };
}

const newEnv = () => ({ DB: d1(), LEXICRAFT_KV: {} });
const call = (env, action, username, password) =>
  handleApi(new Request(`http://x/api/auth/${action}`, { method: 'POST', body: JSON.stringify({ username, password }) }), env).then(async (r) => ({
    status: r.status,
    body: await r.json(),
  }));

afterEach(() => vi.useRealTimers());

describe('accounts', () => {
  it('gives every device the same sync key after login, without storing the password', async () => {
    const env = newEnv();
    const made = await call(env, 'register', 'Tester', 'pass-word');
    expect(made.status).toBe(200);
    expect(made.body.syncKey).toMatch(/^[0-9a-f]{64}$/);
    const again = await call(env, 'login', ' tester ', 'pass-word');
    expect(again.body).toEqual({ username: 'tester', syncKey: made.body.syncKey });
    const row = await env.DB.prepare('SELECT * FROM accounts').first();
    expect(JSON.stringify(row)).not.toContain('pass-word');
  });

  it('refuses a taken name, an unknown name, a wrong password and a too short one', async () => {
    const env = newEnv();
    await call(env, 'register', 'tester', 'pass-word');
    expect((await call(env, 'register', 'tester', 'other-pass')).status).toBe(409);
    expect((await call(env, 'login', 'nobody', 'pass-word')).status).toBe(404);
    expect((await call(env, 'login', 'tester', 'wrong')).status).toBe(401);
    expect((await call(env, 'register', 'shorty', 'abc')).status).toBe(400);
    expect((await call({}, 'login', 'tester', 'pass-word')).status).toBe(501);
  });

  it(`locks after ${MAX_TRIES} wrong passwords, even for the right one, then opens again`, async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const env = newEnv();
    await call(env, 'register', 'tester', 'pass-word');
    const statuses = [];
    for (let i = 0; i < MAX_TRIES; i++) statuses.push((await call(env, 'login', 'tester', 'wrong')).status);
    expect(statuses).toEqual([401, 401, 401, 401, 429]);
    expect((await call(env, 'login', 'tester', 'pass-word')).status).toBe(429);
    vi.setSystemTime(Date.now() + LOCK_MS + 1);
    expect((await call(env, 'login', 'tester', 'pass-word')).status).toBe(200);
  });
});
