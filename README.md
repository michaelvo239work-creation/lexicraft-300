# LexiCraft 300

Micro-essay shadowing and collocation trainer. Paste an article URL or text, get a ~300-word essay with
tagged idioms / collocations / syntactic frames, then type it out word-for-word to build writing muscle memory.

## Run locally

macOS / Linux:

```bash
npm install
cp .env.example .env    # then put your key in GEMINI_API_KEY (https://aistudio.google.com/apikey)
npm run dev             # http://localhost:5173
```

Windows PowerShell:

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

"Load Sample Essay" works without any key. Changing `.env` needs a dev-server restart.
Locally, history lives in `localStorage` only; the cloud sync below needs the Worker.

## Deploy to Cloudflare (Worker + D1)

One Worker serves the built site (static assets) and the API (`/api/*`). Practice history is stored in a
Cloudflare D1 database, so it survives clearing the browser and follows you across devices.

**One-time setup**

1. Cloudflare dashboard > *My Profile > API Tokens > Create Token* > template **Edit Cloudflare Workers**, and add
   permission **Account > D1 > Edit**. Copy the token. Your Account ID is on the dashboard sidebar / Workers overview.
2. GitHub repo > *Settings > Secrets and variables > Actions > New repository secret*, add:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `GEMINI_API_KEY`
3. Push to `main` (or run the *Deploy to Cloudflare* workflow by hand). The workflow builds, deploys the Worker,
   sets `GEMINI_API_KEY` as a Worker secret and auto-creates the `lexicraft-300` D1 database on first deploy.
   The URL is `https://lexicraft-300.<your-subdomain>.workers.dev`.

Manual deploy from your machine: `npx wrangler login`, then `npm run deploy`, and
`npx wrangler secret put GEMINI_API_KEY`. Test the Worker locally (with a simulated D1) using `npm run cf:dev`.

**Cloud history:** every generated essay is saved immediately (0 attempts), then updated by typing results and the cloze score; a badge in the top bar shows the sync state and failed saves retry automatically. Each browser generates a random sync key (kept in `localStorage`) and sends it with every
history request; the server stores only its SHA-256 hash. Anyone holding that key can read that history, and there
are no accounts. History merges by essay id (newer wins); an essay deleted on one device can reappear from another.

**Protect the Gemini quota:** a public `workers.dev` URL lets anyone call `/api/generate` with your key. Put the
Worker behind Cloudflare Access (Zero Trust, free for up to 50 users) or keep the URL private.

## What's in it

- **Irregular Verbs** tab: tap-to-answer quiz (no typing, built for phones) on the 116 verbs of the Cambridge English irregular verb list. Fill the gap in a sentence or pick the form, past simple / past participle / mixed, 10-50 questions. Verbs you miss come up more often, there is a "my weak verbs" mode, and progress syncs to D1 (`/api/progress/verbs`). Verb data: `src/lib/verbs.ts`.

- **New Session**: URL or raw text, loading stages ("Extracting source text..." then "Crafting 300-word essay & tagging collocations..."), sample essay.
- **Practice Studio**: annotated essay (amber = idioms/phrasal verbs, sky = collocations, emerald = syntactic frames) with hover/click popovers.
  - *Shadow*: word-by-word check; a wrong word turns red and the space is refused; live Meaning Bar for the phrase you've reached.
  - *Ghost*: the sentence you're typing blurs at its first letter; Peek reveals it (counted).
  - *Cloze quiz*: every highlighted phrase hidden, with clues and first-letter hints.
  - Live words / accuracy / WPM; completion modal; auto-save.
- **History Archive**: saved essays (re-practising updates the same record, keeps best WPM/accuracy), plus a searchable, filterable **Collocation Bank** with CSV export.

## Architecture

- `src/lib/essay.ts`: normalises AI output (drops/repairs highlights that aren't exact substrings), tokenises into words/sentences/render segments.
- `src/lib/typing.ts`: pure typing engine (the single source of truth is the typed string).
- `src/lib/storage.ts`: history in `localStorage` (corrupt data is backed up, never silently overwritten). `src/lib/cloud.ts`: optional D1 sync via the API.
- `server/core.mjs`: dependency-free, web-standard API (`Request` -> `Response`):
  `GET /api/health`, `POST /api/extract` (r.jina.ai), `POST /api/generate` (Gemini default `gemini-3.5-flash-lite`, override with `GEMINI_MODEL`; JSON schema output, retries for bad JSON / word count), `GET/PUT/DELETE /api/history` and `GET /api/vocabulary` (D1: `sessions` = one row per essay, `vocabulary` = one row per tagged phrase).
  URL import fetches the page directly (browser-like request, built-in HTML-to-text) and only falls back to r.jina.ai (optional `JINA_API_KEY` secret) if the site refuses.
  `server/api.mjs` mounts it into Vite (dev and `vite preview`); `worker/index.mjs` runs it on Cloudflare.
  The API key is read server-side only and never reaches the browser.
