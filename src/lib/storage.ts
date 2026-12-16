import type { AppData, ConfiguredSource, Essay, SessionRecord, SessionResult, Source, ToolkitSection, WritingAttempt } from '../types';
import { DEFAULT_SOURCES } from '../../shared/defaultSources.mjs';
import { normalizeEssay } from './essay';

/**
 * The local copy of everything (sources + history). Changes are plain functions on `AppData`;
 * `useSync` persists the result here and mirrors it to the Worker (Workers KV).
 */
const KEY = 'lexicraft300.state.v2';
const OLD_HISTORY_KEY = 'lexicraft300.history.v1';

export const emptyData = (): AppData => ({
  sources: DEFAULT_SOURCES.map((s) => ({ ...s })),
  history: [],
  deleted: { sources: {}, history: {} },
  toolkit: {},
});

export function essayId(essay: Essay): string {
  const s = essay.paragraphs.map((p) => p.text).join('\n');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return 'e' + (h >>> 0).toString(36);
}

/** Repair records coming from storage or the server; unreadable ones are skipped. */
export function cleanData(raw: Partial<AppData> | null | undefined): AppData {
  const history: SessionRecord[] = [];
  for (const r of Array.isArray(raw?.history) ? raw.history : []) {
    try {
      history.push({ ...r, essay: normalizeEssay(r.essay) });
    } catch {
      /* skip unreadable record */
    }
  }
  return {
    sources: Array.isArray(raw?.sources) ? raw.sources.filter((s) => s && s.id && s.url) : emptyData().sources,
    history,
    deleted: { sources: { ...raw?.deleted?.sources }, history: { ...raw?.deleted?.history } },
    toolkit: { ...raw?.toolkit },
  };
}

export function loadData(): AppData {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) return cleanData(JSON.parse(raw));
    // First run of this version: bring over the history saved by the previous one.
    raw = localStorage.getItem(OLD_HISTORY_KEY);
    return { ...emptyData(), history: raw ? cleanData({ history: JSON.parse(raw) }).history : [] };
  } catch {
    // Keep a copy of anything we could not parse instead of silently overwriting it.
    try {
      if (raw) localStorage.setItem(KEY + '.corrupt', raw);
    } catch {
      /* ignore */
    }
    return emptyData();
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full or unavailable: keep working in memory */
  }
}

/** Older copies kept in this browser, cleared on log out. */
export function forgetOldCopies(): void {
  try {
    localStorage.removeItem(OLD_HISTORY_KEY);
    localStorage.removeItem(KEY + '.corrupt');
  } catch {
    /* ignore */
  }
}

/* ---------------- history ---------------- */

const blankRecord = (essay: Essay, source: Source, now: string, topic?: string): SessionRecord => ({
  id: essayId(essay),
  date: now,
  updatedAt: now,
  essay,
  source,
  topic,
  wpm: 0,
  accuracy: 0,
  bestWpm: 0,
  bestAccuracy: 0,
  attempts: 0,
  mode: 'shadow',
  durationSec: 0,
  peeks: 0,
});

/** Save a freshly generated essay straight away (0 attempts), so nothing is lost before the first practice run. */
export function recordGenerated(data: AppData, essay: Essay, source: Source, topic?: string): AppData {
  const id = essayId(essay);
  if (data.history.some((r) => r.id === id)) return data;
  return { ...data, history: [blankRecord(essay, source, new Date().toISOString(), topic), ...data.history] };
}

function update(data: AppData, essay: Essay, source: Source, change: (r: SessionRecord, now: string) => Partial<SessionRecord>): AppData {
  const base = recordGenerated(data, essay, source);
  const id = essayId(essay);
  const now = new Date().toISOString();
  // Same essay saved before grammar notes existed: take the richer copy.
  const richer = (r: SessionRecord) =>
    (!r.essay.grammar_structures.length && essay.grammar_structures.length) || (!r.essay.sentence_builders?.length && essay.sentence_builders?.length)
      ? essay
      : r.essay;
  return { ...base, history: base.history.map((r) => (r.id === id ? { ...r, essay: richer(r), ...change(r, now), updatedAt: now } : r)) };
}

export function recordCompletion(data: AppData, essay: Essay, source: Source, result: SessionResult): AppData {
  const next = update(data, essay, source, (prev, now) => ({
    date: now,
    wpm: result.wpm,
    accuracy: result.accuracy,
    bestWpm: Math.max(prev.bestWpm, result.wpm),
    bestAccuracy: Math.max(prev.bestAccuracy, result.accuracy),
    attempts: prev.attempts + 1,
    mode: result.mode,
    durationSec: result.durationSec,
    peeks: result.peeks,
  }));
  next.history.sort((a, b) => b.date.localeCompare(a.date));
  return next;
}

export const recordCloze = (data: AppData, essay: Essay, source: Source, score: number, total: number) =>
  update(data, essay, source, () => ({ cloze: { score, total } }));

export const recordGame = (data: AppData, essay: Essay, source: Source, firstTry: number, total: number, hard: boolean) =>
  update(data, essay, source, (prev, now) => ({
    game: {
      best: Math.max(prev.game?.best ?? 0, firstTry),
      total,
      plays: (prev.game?.plays ?? 0) + 1,
      hardDone: Boolean(prev.game?.hardDone || hard),
      completedAt: now,
    },
  }));

export const recordWriting = (data: AppData, essay: Essay, source: Source, writing: WritingAttempt) =>
  update(data, essay, source, () => ({ writing }));

export const isCompleted = (r: SessionRecord) => r.attempts > 0 || Boolean(r.game);

export function deleteEssay(data: AppData, id: string): AppData {
  return {
    ...data,
    history: data.history.filter((r) => r.id !== id),
    deleted: { ...data.deleted, history: { ...data.deleted.history, [id]: new Date().toISOString() } },
  };
}

/* ---------------- writing toolkit ---------------- */

export const saveToolkit = (data: AppData, kind: ToolkitSection, items: object[]): AppData => ({
  ...data,
  toolkit: { ...data.toolkit, [kind]: { items, updatedAt: new Date().toISOString() } },
});

/** Fill in Vietnamese meaning and usage guidance, by lower-cased phrase or pattern. */
export function applyVietnamese(data: AppData, found: Map<string, { meaning_vi: string; usage_tip_vi: string }>): AppData {
  const now = new Date().toISOString();
  const history = data.history.map((r) => {
    let touched = false;
    const paragraphs = r.essay.paragraphs.map((p) => ({
      ...p,
      highlights: p.highlights.map((h) => {
        const hit = found.get(h.phrase.toLowerCase());
        if (!hit) return h;
        touched = true;
        return { ...h, meaning: hit.meaning_vi, usage_tip: hit.usage_tip_vi };
      }),
    }));
    const grammar_structures = r.essay.grammar_structures.map((g) => {
      const hit = found.get(g.pattern.toLowerCase());
      if (!hit) return g;
      touched = true;
      return { ...g, explanation: hit.meaning_vi, how_to_use: hit.usage_tip_vi };
    });
    return touched ? { ...r, essay: { ...r.essay, paragraphs, grammar_structures }, updatedAt: now } : r;
  });
  return { ...data, history };
}

/* ---------------- sources ---------------- */

export function saveSource(data: AppData, source: ConfiguredSource): AppData {
  const next = { ...source, updatedAt: new Date().toISOString() };
  const exists = data.sources.some((s) => s.id === source.id);
  return { ...data, sources: exists ? data.sources.map((s) => (s.id === source.id ? next : s)) : [...data.sources, next] };
}

export function deleteSource(data: AppData, id: string): AppData {
  return {
    ...data,
    sources: data.sources.filter((s) => s.id !== id),
    deleted: { ...data.deleted, sources: { ...data.deleted.sources, [id]: new Date().toISOString() } },
  };
}
