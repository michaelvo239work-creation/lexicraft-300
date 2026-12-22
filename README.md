# LexiCraft 300

Micro-essay learning and practice. Pick a saved source (link or RSS feed) or paste a URL or text, get a
essay in plain, clear English (as long as the topic needs) with a vocabulary bank (Vietnamese meanings, usage tips, examples) and grammar notes, then
type it, rebuild it from blocks, or quiz yourself on it. Essays and sources sync across devices.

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
With `npm run dev`, data lives in `localStorage` only; cloud sync needs the Worker (`npm run cf:dev` simulates it).
`npm test` runs the unit tests (CI runs them before each deploy).

## Deploy to Cloudflare (Worker + KV + D1)

One Worker serves the built site (static assets) and the API (`/api/*`). Sources and essay history are stored
in Workers KV (binding `LEXICRAFT_KV`); irregular-verb quiz progress stays in D1 (binding `DB`).

**One-time setup**

1. Cloudflare dashboard > *My Profile > API Tokens > Create Token* > template **Edit Cloudflare Workers**, and add
   permission **Account > D1 > Edit** (the template already includes Workers KV Storage). Your Account ID is on the
   Workers overview.
2. GitHub repo > *Settings > Secrets and variables > Actions > New repository secret*, add
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `GEMINI_API_KEY`.
3. Push to `main` (or run the *Deploy to Cloudflare* workflow by hand). The workflow tests, builds and deploys,
   sets `GEMINI_API_KEY` as a Worker secret, and creates the KV namespace and D1 database on first deploy.
   The URL is `https://lexicraft-300.<your-subdomain>.workers.dev`.

Manual deploy: `npx wrangler login`, `npm run deploy`, `npx wrangler secret put GEMINI_API_KEY`.

## Accounts and sync

Click **Log in** in the top bar, type a name and password and choose **Create account** once; on every other device
use **Log in** with the same pair. Logging out clears that device.

- Passwords are stored in D1 only as a salted hash. Five wrong passwords lock the account for 15 minutes (devices
  already logged in keep working). A short password can still be guessed over time, so use a long one if the essays
  matter to you.
- Behind an account is a random sync key. Without an account each browser has its own key (**Advanced: sync key**).
  Anyone holding a key can read and change that data.

- `GET /api/state` returns `{ sources, history, deleted }`; `POST /api/state` merges `{ sources, history, deleted }`
  into what is stored. The key goes in the `x-sync-key` header (the app) or `?key=` (URLs end up in logs, so prefer
  the header).
- Merging is per item: newest wins, best scores are kept, deletions stay deleted.
- KV is eventually consistent: another device can lag by about a minute.
- History saved in D1 by the previous version is picked up automatically on first sync with the same key.
- Optional `DEFAULT_SYNC_KEY` secret (`npx wrangler secret put DEFAULT_SYNC_KEY`) pre-fills every visitor's key.
  **On a public URL this gives everyone who visits read and write access to your history.** Only set it if the
  Worker is behind Cloudflare Access.

**Protect the Gemini quota:** a public `workers.dev` URL lets anyone call `/api/generate` with your key. Put the
Worker behind Cloudflare Access (Zero Trust, free for up to 50 users) or keep the URL private.

## Sources

Defaults: World Bank Open Data Blog, IMF Blogs, Our World in Data, OECD Blogs, Pew Research Center. Add, edit and
categorize your own under *New Session > Manage sources*. Pages are read through r.jina.ai, then directly.
IMF usually refuses automated readers and OECD sometimes shows a CAPTCHA; paywalled sites (NYT, WSJ, The
Economist) generally block scraping too. In those cases paste the article text.

## What's in it

- **AI Creativity** (New Session, the Custom Prompt Studio): describe what you want to learn, optionally steer the angle or start from a track (BA Interview & Behavioral, Office & Excel Mindset, Workplace Soft Skills, Coding & Problem Decomposition, Random Deep-Dive). The AI writes an essay that teaches a mental model, workflow or interview approach, with the full lesson; interview requests get a Situation -> Tension -> Action -> Result flow in the Writing Studio. Essays in every mode have a flexible length (about 250 to 650 words, as deep as the topic needs). Figures are written by the model and are not verified.
- **New Session**: the newest headlines from all your feeds are fetched on every visit (or pick one source), or paste a
  link, article or topic. Pasting an exported essay JSON loads it without calling the AI.
- **Practice Studio**, with a task switcher and a collapsible vocabulary and grammar reference:
  - *Typing Studio*: Shadow (word-by-word check with a live Meaning Bar) or Ghost (the active sentence blurs; Peek).
  - *Sentence Assembly*: rebuild each sentence from 5-8 blocks, highlighted phrases kept whole; Hard mode adds
    preposition / collocation traps. No extra AI call.
  - *Sentence Lab*: 4-6 sentences from the essay, each with four steps: rebuild it from AI-made chunks, fix a clunky
    before/after version, combine short facts into one sentence, write a new sentence with the same flow.
  - *Writing Studio*: write one short paragraph from facts, so nothing has to be invented. A *Source Facts & Data* card
    (Vietnamese fact plus English anchor terms you can click to insert, all verified against the essay), one
    Actor -> Action -> Impact cue per sentence, and C1 collocation chips that tick off when you type their verb.
    A Pre-Submit Self-Check appears once you have written 25 words. Submit (`POST /api/review`) sends the facts, the
    chunks and your draft to an editor prompt: clarity score, line-by-line fixes tagged Characters & Actions,
    Conciseness, Punctuation & Rhythm, Fact Accuracy or C1 Vocabulary, used and missed chunks, and a polished rewrite.
    After each review a 1-Sentence Drill asks you to retype the corrected sentence by hand and write one of your own
    before you resubmit (it can be skipped). The latest draft and feedback are saved with the essay and sync.
  - *Vocab & Grammar*: the essay's vocabulary, its core writing verbs and patterns, and a cloze self-test.
- **History Archive**: search and filter by topic, date, source and completion; replay any task, or rewrite an older
  essay in the current plain style (the original is kept).
- **Vocabulary & Verb Bank**: every saved word and collocation with its Vietnamese meaning and usage note, searchable,
  plus 35 built-in Core Writing Verbs; CSV and Anki export. Missing Vietnamese notes on older items are filled in when
  the Bank opens (`POST /api/translate`). On phones the tables become cards.
- **Writing Toolkit**, each tab with fill-in-the-blank and type-to-fix drills, a **Generate New AI Set** button
  (`POST /api/drill`, grounded in your verb list, the chosen focus and a topic) and JSON / CSV import and export.
  Your edits, additions and generated exercises sync with your account.
  - *Irregular Verbs*: the 116 verbs of the Cambridge English list, with a tap-to-answer quiz.
  - *Minimum Grammar & 12 Connectors*: four rules of clear prose, connectors by function, and quick checks.
  - *Core Analytical Verbs*: adds Vietnamese-to-English matching.
- **Core Verb Stream**: a ticker of the core verbs under the top bar. Tap a verb for its usage note and an example; it can be hidden.

## Architecture

- `server/core.mjs` routes the API (`Request` -> `Response`): `extract.mjs`, `feed.mjs`, `ai.mjs` (essay prompt and
  checks), `review.mjs` (writing feedback), `gemini.mjs` (JSON schema output, retries and model fallback), `state.mjs`. `server/api.mjs` mounts it into Vite;
  `worker/index.mjs` runs it on Cloudflare. The API key never reaches the browser.
- `shared/`: default sources, merge rules and the essay + `vocabulary_bank` JSON format, used by server and browser.
- Writing rules (length, banned words, topic sentences, vocabulary count) live in `server/ai.mjs`; a draft that breaks
  them is sent back to the model up to twice. CEFR level and word-list labels are the model's estimate, not checked
  against the Oxford or Cambridge lists.
- `src/lib/`: `storage.ts` (local data), `useSync.ts` (cloud sync), `essay.ts` (normalises AI output),
  `typing.ts` (typing engine), `chunks.ts` (assembly game), `bank.ts`.
