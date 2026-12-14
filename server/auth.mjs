/**
 * Accounts (D1). An account is just a way to get the same sync key on every device: the password is
 * checked here, stored only as a salted hash, and wrong guesses lock the account for a while.
 */
import { HttpError, json, readJson } from './http.mjs';

const NAME_RE = /^[a-z0-9._-]{3,32}$/;
const MIN_PASSWORD = 4;
// Low on purpose: the Workers free plan allows little CPU per request. The lockout is what stops guessing.
const ITERATIONS = 10_000;
export const MAX_TRIES = 5;
export const LOCK_MS = 15 * 60_000;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = () => hex(crypto.getRandomValues(new Uint8Array(32)));

async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITERATIONS }, key, 256));
}

function sameText(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const locked = (ms) => new HttpError(429, `Too many wrong passwords. Try again in ${Math.max(1, Math.ceil(ms / 60_000))} minutes.`);

async function register(db, username, password) {
  const salt = randomHex();
  const syncKey = randomHex();
  const result = await db
    .prepare('INSERT OR IGNORE INTO accounts (username, salt, hash, sync_key) VALUES (?1, ?2, ?3, ?4)')
    .bind(username, salt, await hashPassword(password, salt), syncKey)
    .run();
  if (!result.meta.changes) throw new HttpError(409, 'That name is taken. Use Log in instead.');
  return syncKey;
}

async function login(db, username, password) {
  const now = Date.now();
  // Count the attempt before checking it, so parallel guesses cannot slip past the limit.
  const row = await db
    .prepare('UPDATE accounts SET tries = tries + 1 WHERE username = ?1 AND locked_until <= ?2 RETURNING salt, hash, sync_key, tries')
    .bind(username, now)
    .first();
  if (!row) {
    const account = await db.prepare('SELECT locked_until FROM accounts WHERE username = ?1').bind(username).first();
    if (account) throw locked(account.locked_until - now);
    throw new HttpError(404, 'No account with that name. Use Create account first.');
  }
  if (row.tries > MAX_TRIES) throw locked(LOCK_MS);
  if (sameText(await hashPassword(password, row.salt), row.hash)) {
    await db.prepare('UPDATE accounts SET tries = 0 WHERE username = ?1').bind(username).run();
    return row.sync_key;
  }
  if (row.tries === MAX_TRIES) {
    await db.prepare('UPDATE accounts SET tries = 0, locked_until = ?2 WHERE username = ?1').bind(username, now + LOCK_MS).run();
    throw locked(LOCK_MS);
  }
  throw new HttpError(401, 'Wrong password.');
}

export async function handleAuth(request, path, env) {
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
  const db = env.DB;
  if (!db || !env.LEXICRAFT_KV) throw new HttpError(501, 'Accounts need the Cloudflare Worker (D1 and KV).');

  const body = await readJson(request, 2000);
  const username = String(body.username ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!NAME_RE.test(username)) throw new HttpError(400, 'Use 3 to 32 letters or numbers for the name.');
  if (password.length < MIN_PASSWORD || password.length > 128) throw new HttpError(400, 'The password needs at least 4 characters.');

  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS accounts (username TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, sync_key TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0)',
    )
    .run();

  const action = path === '/api/auth/register' ? register : login;
  return json(200, { username, syncKey: await action(db, username, password) });
}
