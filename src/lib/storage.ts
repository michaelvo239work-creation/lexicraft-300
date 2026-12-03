import type { Essay, SessionRecord, SessionResult, Source } from '../types';
import { normalizeEssay } from './essay';

/**
 * History persistence. Everything lives in localStorage so nothing is ever lost offline.
 * (The original brief mentions an optional cloud DB; this app is local-first and keeps the
 * storage behind these few functions so a cloud backend could be added later.)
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
  };
  return [rec, ...list.filter((r) => r.id !== id)];
}

export function recordCloze(list: SessionRecord[], essay: Essay, score: number, total: number): SessionRecord[] {
  const id = essayId(essay);
  return list.map((r) => (r.id === id ? { ...r, cloze: { score, total } } : r));
}
