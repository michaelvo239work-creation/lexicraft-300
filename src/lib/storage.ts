import type { Essay, SessionRecord, SessionResult, Source } from '../types';
import { normalizeEssay } from './essay';

/**
 * History persistence. Everything lives in localStorage so nothing is ever lost offline.
 * `src/lib/cloud.ts` mirrors it to Cloudflare D1 when the API has a database.
 */
const KEY = 'lexicraft300.history.v1';

export function essayId(essay: Essay): string {
  const s = essay.paragraphs.map((p) => p.text).join('\n');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return 'e' + (h >>> 0).toString(36);
}

export function loadHistory(): SessionRecord[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) throw new Error('not an array');
    const out: SessionRecord[] = [];
    for (const r of arr) {
      try {
        out.push({ ...r, essay: normalizeEssay(r.essay) });
      } catch {
        /* skip unreadable record */
      }
    }
    return out;
  } catch {
    // Keep a copy of anything we could not parse instead of silently overwriting it.
    try {
      if (raw) localStorage.setItem(KEY + '.corrupt', raw);
    } catch {
      /* ignore */
    }
    return [];
  }
}

export function saveHistory(list: SessionRecord[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or unavailable: keep working in memory */
  }
}

/** Add a completed session, or update the existing record if this essay was practised before. */
export function recordCompletion(
  list: SessionRecord[],
  essay: Essay,
  source: Source,
  result: SessionResult,
): SessionRecord[] {
  const id = essayId(essay);
  const now = new Date().toISOString();
  const prev = list.find((r) => r.id === id);
  const rec: SessionRecord = {
    id,
    date: now,
    essay,
    source: prev?.source ?? source,
    wpm: result.wpm,
    accuracy: result.accuracy,
    bestWpm: Math.max(prev?.bestWpm ?? 0, result.wpm),
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, result.accuracy),
    attempts: (prev?.attempts ?? 0) + 1,
    mode: result.mode,
    durationSec: result.durationSec,
    peeks: result.peeks,
    cloze: prev?.cloze,
    updatedAt: now,
  };
  return [rec, ...list.filter((r) => r.id !== id)];
}

/** Save a freshly generated essay straight away (0 attempts), so nothing is lost before the first practice run. */
export function recordGenerated(list: SessionRecord[], essay: Essay, source: Source): SessionRecord[] {
  const id = essayId(essay);
  if (list.some((r) => r.id === id)) return list;
  const now = new Date().toISOString();
  const rec: SessionRecord = {
    id,
    date: now,
    updatedAt: now,
    essay,
    source,
    wpm: 0,
    accuracy: 0,
    bestWpm: 0,
    bestAccuracy: 0,
    attempts: 0,
    mode: 'shadow',
    durationSec: 0,
    peeks: 0,
  };
  return [rec, ...list];
}

export function recordCloze(
  list: SessionRecord[],
  essay: Essay,
  source: Source,
  score: number,
  total: number,
): SessionRecord[] {
  const id = essayId(essay);
  const base = list.some((r) => r.id === id) ? list : recordGenerated(list, essay, source);
  const now = new Date().toISOString();
  return base.map((r) => (r.id === id ? { ...r, cloze: { score, total }, updatedAt: now } : r));
}
