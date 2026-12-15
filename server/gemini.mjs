/** Gemini transport shared by essay generation and writing feedback: one call, with retries and model fallback. */
import { HttpError } from './http.mjs';

/**
 * One generateContent call. `schema` is optional (JSON mode only when it is missing);
 * failures carry flags (schemaProblem, overloaded, modelMissing) so the caller can react.
 */
export async function callGemini({ apiKey, model, system, schema, userText, temperature = 0.7 }) {
  const generationConfig = { responseMimeType: 'application/json', temperature, maxOutputTokens: 16384 };
  if (schema) generationConfig.responseSchema = schema;

  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (e) {
    throw new HttpError(502, `Could not reach Gemini (${e?.name === 'TimeoutError' ? 'timed out' : 'network error'}).`);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    const err = new HttpError(res.status === 429 ? 429 : 502, `Gemini error: ${msg}`);
    err.schemaProblem = res.status === 400 && /schema|response_schema|responseSchema/i.test(msg);
    err.overloaded = res.status === 503 || res.status === 429 || res.status === 500 || /high demand|overloaded|unavailable/i.test(msg);
    err.modelMissing = res.status === 404 || /not found|no longer available|retired|not supported for generateContent/i.test(msg);
    throw err;
  }
  const out = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!out) {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || 'empty response';
    throw new HttpError(502, `Gemini returned no content (${reason}).`);
  }
  return out;
}

export const parseJson = (raw) => JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, ''));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Gemini models get overloaded (503 "high demand") or rate limited. Try the preferred model, retry it once
 * after a short pause, then move down the fallback list (env GEMINI_FALLBACK_MODELS, comma separated).
 */
export async function callGeminiResilient(args, models) {
  let lastError = null;
  let sawOverload = false;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await callGemini({ ...args, model });
      } catch (e) {
        lastError = e;
        if (e.schemaProblem) throw e; // handled by the caller (retry without a schema)
        if (e.modelMissing) break; // this model id is not usable: next model
        if (!e.overloaded) throw e;
        sawOverload = true;
        if (attempt === 0) await sleep(1500);
      }
    }
  }
  if (sawOverload) {
    throw new HttpError(503, 'Gemini is overloaded right now (every model tried is busy). Wait a minute and try again.');
  }
  throw lastError;
}
