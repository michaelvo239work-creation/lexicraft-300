/**
 * Cloudflare Worker entry. Static files (dist/) are served by the assets binding; the Worker only
 * runs for /api/* (see run_worker_first in wrangler.jsonc).
 *
 * Bindings / secrets:
 *   LEXICRAFT_KV    KV namespace (sources + essay history)
 *   DB              D1 database (verb quiz progress; history saved by older versions is migrated from it)
 *   DEFAULT_SYNC_KEY  optional secret; see README before setting it
 *   GEMINI_API_KEY  secret, set by the GitHub Action (or `npx wrangler secret put GEMINI_API_KEY`)
 *   GEMINI_MODEL    optional var
 */
import { handleApi } from '../server/core.mjs';

export default {
  fetch(request, env) {
    return handleApi(request, env);
  },
};
