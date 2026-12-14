/**
 * Node adapter: mounts the web-standard API core (server/core.mjs) as Vite middleware for both
 * `vite` and `vite preview`. In production the same core runs in the Cloudflare Worker.
 * Under `npm run dev` there is no KV or D1, so the app stays on localStorage (`npm run cf:dev` simulates both).
 */
import { handleApi } from './core.mjs';

const MAX_BODY_BYTES = 10_000_000; // per-route limits are enforced in core.mjs

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createApiMiddleware(env = {}) {
  return async (req, res, next) => {
    const path = (req.url || '').split('?')[0];
    if (!path.startsWith('/api/')) return next();

    let body;
    try {
      body = req.method === 'GET' || req.method === 'HEAD' || req.method === 'DELETE' ? undefined : await readBody(req);
    } catch (e) {
      res.statusCode = e.status || 400;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'Request body too large.' }));
    }

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    const request = new Request(`http://${req.headers.host || 'localhost'}${req.url}`, { method: req.method, headers, body });

    const response = await handleApi(request, env);
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await response.arrayBuffer()));
  };
}
