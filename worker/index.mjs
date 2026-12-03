/**
 * Cloudflare Worker entry. Static files (dist/) are served by the assets binding; the Worker only
 * runs for /api/* (see run_worker_first in wrangler.jsonc).
 *
 * Bindings / secrets:
 *   DB              D1 database (history)
 *   GEMINI_API_KEY  secret, set by the GitHub Action (or `npx wrangler secret put GEMINI_API_KEY`)
 *   GEMINI_MODEL    optional var
 */
import { handleApi } from '../server/core.mjs';

export default {
  fetch(request, env) {
    return handleApi(request, env);
  },
};
