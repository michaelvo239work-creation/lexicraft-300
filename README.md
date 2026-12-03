# LexiCraft 300

Micro-essay shadowing and collocation trainer. Paste an article URL or text, get a ~300-word essay with
tagged idioms / collocations / syntactic frames, then type it out word-for-word to build writing muscle memory.

## Run

```powershell
npm.cmd install
Copy-Item .env.example .env    # then put your key in GEMINI_API_KEY (https://aistudio.google.com/apikey)
npm.cmd run dev                # http://localhost:5173
```

"Load Sample Essay" works without any key. Changing `.env` needs a dev-server restart.

## What's in it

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
- `src/lib/storage.ts`: history in `localStorage` (corrupt data is backed up, never silently overwritten).
- `server/api.mjs`: dependency-free API mounted into Vite (dev and `vite preview`):
  `GET /api/health`, `POST /api/extract` (r.jina.ai), `POST /api/generate` (Gemini default `gemini-3.5-flash-lite`, override with `GEMINI_MODEL`; JSON schema output, one retry for bad JSON / word count).
  The API key is read server-side only and never reaches the browser.
