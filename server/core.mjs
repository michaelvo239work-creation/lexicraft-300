/**
 * LexiCraft API router: web-standard (Request -> Response). Shared by the Vite dev middleware
 * (server/api.mjs) and the Cloudflare Worker (worker/index.mjs).
 *
 *   GET      /api/health            -> { ai, model, cloud, defaultKey? }
 *   POST     /api/auth/register|login { username, password } -> { username, syncKey }
 *   GET|POST /api/state?key=        -> { sources, history, deleted }   (Workers KV, merged on write)
 *   GET      /api/feed?url=         -> { items: [{ title, link, date }] }
 *   POST     /api/extract  { url }  -> { text }
 *   POST     /api/generate { text, sourceUrl? } or { mode: 'creative', user_prompt?, steering_angle?, preset_category? } -> { essay }
 *   POST     /api/drill    { tab, mode, focus?, topic?, seed?, verbs?, avoid? } -> { items }
 *   POST     /api/review   { draft, context } -> { feedback }
 *   POST     /api/translate { items: [{ phrase, meaning, tip }] } -> { items: [{ phrase, meaning_vi, usage_tip_vi }] }
 *   GET|PUT  /api/progress/verbs    irregular-verb quiz progress (D1)
 *
 * The Gemini key stays on the server and is never sent to the browser. Sync keys are stored only as hashes.
 */
import { HttpError, json, readJson } from './http.mjs';
import { MAX_SOURCE_CHARS, extractFromUrl } from './extract.mjs';
import { fetchFeed } from './feed.mjs';
import { PRESETS, generateEssay } from './ai.mjs';
import { translateItems } from './translate.mjs';
import { generateDrill } from './drill.mjs';
import { MAX_DRAFT_CHARS, MIN_DRAFT_WORDS, reviewWriting } from './review.mjs';
import { handleProgress, handleState } from './state.mjs';
import { handleAuth } from './auth.mjs';

/**
 * @param {Request} request
 * @param {Record<string, any>} env  GEMINI_API_KEY, GEMINI_MODEL, DEFAULT_SYNC_KEY, LEXICRAFT_KV, DB
 * @returns {Promise<Response>}
 */
export async function handleApi(request, env = {}) {
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  const model = (env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const fallbacks = (env.GEMINI_FALLBACK_MODELS ?? 'gemini-flash-lite-latest,gemini-flash-latest')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const url = new URL(request.url);
  const path = url.pathname;
  try {
    if (request.method === 'GET' && path === '/api/health') {
      return json(200, {
        ai: Boolean(apiKey),
        model,
        cloud: Boolean(env.LEXICRAFT_KV),
        // Setting DEFAULT_SYNC_KEY deliberately shares that history with everyone who can open the site.
        ...(env.DEFAULT_SYNC_KEY ? { defaultKey: env.DEFAULT_SYNC_KEY } : {}),
      });
    }

    if (path === '/api/auth/register' || path === '/api/auth/login') return await handleAuth(request, path, env);
    if (path === '/api/state') return await handleState(request, env);
    if (path === '/api/progress/verbs') return await handleProgress(request, env);

    if (request.method === 'GET' && path === '/api/feed') return json(200, { items: await fetchFeed(url.searchParams.get('url')) });

    if (request.method === 'POST' && path === '/api/extract') {
      const body = await readJson(request);
      return json(200, { text: await extractFromUrl(body.url, env) });
    }

    if (request.method === 'POST' && path === '/api/generate') {
      if (!apiKey) {
        throw new HttpError(503, 'GEMINI_API_KEY is not set. Add it to .env (local) or as a Worker secret (Cloudflare).');
      }
      const body = await readJson(request);
      const { text, sourceUrl } = body;
      const clip = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
      // Custom Prompt Studio: what to learn, an optional angle and a preset track. `topic` is the older single field.
      const creative =
        body.mode === 'creative'
          ? { prompt: clip(body.user_prompt ?? body.topic, 1500), angle: clip(body.steering_angle, 400), preset: PRESETS.includes(body.preset_category) ? body.preset_category : '' }
          : null;
      const source = creative ? '' : String(text ?? '').trim().slice(0, MAX_SOURCE_CHARS);
      if (!creative && source.length < 10) throw new HttpError(400, 'Give a topic, some data or an article (at least 10 characters).');
      const essay = await generateEssay({ apiKey, models: [...new Set([model, ...fallbacks])], text: source, creative });
      essay.source_url = typeof sourceUrl === 'string' ? sourceUrl.slice(0, 2000) : '';
      essay.created_at = new Date().toISOString();
      return json(200, { essay });
    }

    if (request.method === 'POST' && path === '/api/review') {
      if (!apiKey) throw new HttpError(503, 'GEMINI_API_KEY is not set. Add it to .env (local) or as a Worker secret (Cloudflare).');
      const { draft, context } = await readJson(request);
      const text = String(draft ?? '').trim();
      if ((text.match(/\S+/g) ?? []).length < MIN_DRAFT_WORDS) throw new HttpError(400, `Write at least ${MIN_DRAFT_WORDS} words before submitting.`);
      if (text.length > MAX_DRAFT_CHARS) throw new HttpError(400, 'That draft is too long. Keep it under about 600 words.');
      const feedback = await reviewWriting({ apiKey, models: [...new Set([model, ...fallbacks])], context: context ?? {}, draft: text });
      return json(200, { feedback });
    }

    if (request.method === 'POST' && path === '/api/drill') {
      if (!apiKey) throw new HttpError(503, 'GEMINI_API_KEY is not set. Add it to .env (local) or as a Worker secret (Cloudflare).');
      const body = await readJson(request);
      return json(200, { items: await generateDrill({ apiKey, models: [...new Set([model, ...fallbacks])], body }) });
    }

    if (request.method === 'POST' && path === '/api/translate') {
      if (!apiKey) throw new HttpError(503, 'GEMINI_API_KEY is not set. Add it to .env (local) or as a Worker secret (Cloudflare).');
      const { items } = await readJson(request);
      return json(200, { items: await translateItems({ apiKey, models: [...new Set([model, ...fallbacks])], items }) });
    }

    throw new HttpError(404, 'Not found.');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (!(e instanceof HttpError)) console.error('[lexicraft-api]', e);
    return json(status, { error: e instanceof HttpError ? e.message : 'Unexpected server error.' });
  }
}
