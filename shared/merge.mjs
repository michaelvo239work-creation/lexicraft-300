/**
 * Merging two copies of { sources, history, deleted }: newest item wins, deletions leave a timestamp,
 * best scores never go backwards. The Worker uses it on writes; the browser uses it on whatever it
 * receives, so a stale KV read can never remove something this device already has.
 */
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const validItems = (list) =>
  (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && ID_RE.test(x.id));
const stamp = (x) => String(x.updatedAt ?? x.date ?? '');
const max = (a, b) => Math.max(a ?? 0, b ?? 0);

function mergeTombstones(a = {}, b = {}) {
  const out = { ...a };
  for (const [id, ts] of Object.entries(b ?? {})) {
    if (ID_RE.test(id) && typeof ts === 'string' && (!out[id] || ts > out[id])) out[id] = ts;
  }
  return out;
}

/** Best scores never go backwards, whichever copy of a record is newer. */
function mergeRecord(older, newer) {
  const out = { ...newer };
  if ('attempts' in older || 'attempts' in newer) {
    out.attempts = max(older.attempts, newer.attempts);
    out.bestWpm = max(older.bestWpm, newer.bestWpm);
    out.bestAccuracy = max(older.bestAccuracy, newer.bestAccuracy);
  }
  if (older.cloze && !newer.cloze) out.cloze = older.cloze;
  if (older.game) {
    const g = newer.game;
    out.game = g
      ? { ...g, best: max(older.game.best, g.best), plays: max(older.game.plays, g.plays), hardDone: Boolean(older.game.hardDone || g.hardDone) }
      : older.game;
  }
  return out;
}

function mergeList(a, b, tombstones) {
  const map = new Map();
  for (const item of [...validItems(a), ...validItems(b)]) {
    const cur = map.get(item.id);
    if (!cur) map.set(item.id, item);
    else map.set(item.id, stamp(item) >= stamp(cur) ? mergeRecord(cur, item) : mergeRecord(item, cur));
  }
  return [...map.values()].filter((x) => !(tombstones[x.id] && tombstones[x.id] >= stamp(x)));
}

/** Writing Toolkit lists: each section is one document, and the newest copy wins. */
function mergeToolkit(a, b) {
  const out = {};
  for (const kind of ['verbs', 'grammar', 'core', 'drills']) {
    const valid = [a?.[kind], b?.[kind]].filter((s) => s && Array.isArray(s.items) && typeof s.updatedAt === 'string');
    if (!valid.length) continue;
    const win = valid.length === 1 || valid[0].updatedAt > valid[1].updatedAt ? valid[0] : valid[1];
    out[kind] = { items: win.items.filter((x) => x && typeof x === 'object' && !Array.isArray(x)).slice(0, 1000), updatedAt: win.updatedAt };
  }
  return out;
}

export function mergeState(stored, incoming) {
  const deleted = {
    sources: mergeTombstones(stored?.deleted?.sources, incoming?.deleted?.sources),
    history: mergeTombstones(stored?.deleted?.history, incoming?.deleted?.history),
  };
  return {
    sources: mergeList(stored?.sources, incoming?.sources, deleted.sources),
    history: mergeList(stored?.history, incoming?.history, deleted.history).sort((x, y) => String(y.date).localeCompare(String(x.date))),
    deleted,
    toolkit: mergeToolkit(stored?.toolkit, incoming?.toolkit),
  };
}
