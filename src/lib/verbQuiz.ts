import { VERBS, type Verb } from './verbs';
import { fetchProgress, pushProgress } from './cloud';

export type Tense = 'past' | 'pp';
export type Kind = 'sentence' | 'forms';
export type Focus = 'mixed' | 'past' | 'pp' | 'weak';

export interface Question {
  verb: Verb;
  tense: Tense;
  kind: Kind;
  options: string[];
  answer: number;
}

export interface VerbStat {
  c: number; // correct answers
  w: number; // wrong answers
  last: string; // ISO time of the last answer
}
export type VerbStats = Record<string, VerbStat>;

/** "was/were" -> "was / were" (the form shown on a button, and the one that counts as right). */
export const show = (form: string) => form.split('/').join(' / ');
const alts = (form: string) => form.split('/').map((f) => f.trim().toLowerCase());
export const formOf = (v: Verb, t: Tense) => (t === 'past' ? v.past : v.pp);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** What a learner would wrongly write: go -> goed, stop -> stopped, try -> tried. */
export function regularEd(base: string): string {
  if (/e$/.test(base)) return base + 'd';
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + 'ied';
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(base)) return base + base[base.length - 1] + 'ed';
  return base + 'ed';
}

function makeOptions(v: Verb, tense: Tense): { options: string[]; answer: number } {
  const correct = formOf(v, tense);
  const taken = new Set(alts(correct));
  const picks: string[] = [];
  const add = (form: string) => {
    const keys = alts(form);
    if (picks.length >= 3 || keys.some((k) => taken.has(k))) return;
    keys.forEach((k) => taken.add(k));
    picks.push(form);
  };

  // Mistakes learners really make with this verb: wrong tense form, base form, -ed.
  const other = tense === 'past' ? v.pp : v.past;
  shuffle([other, v.base, regularEd(v.base)]).forEach(add);
  // Fill up with the same tense of other verbs.
  for (const o of shuffle(VERBS)) {
    if (picks.length >= 3) break;
    if (o.base !== v.base) add(formOf(o, tense));
  }
  const options = shuffle([correct, ...picks]).map(show);
  return { options, answer: options.indexOf(show(correct)) };
}

export function pickVerbs(count: number, stats: VerbStats, focus: Focus, pool: Verb[] = VERBS): Verb[] {
  let candidates = pool;
  if (focus === 'weak') {
    const weak = pool.filter((v) => (stats[v.base]?.w ?? 0) > 0);
    if (weak.length > 0) candidates = weak;
  }
  // Weighted draw without replacement: verbs you miss (or have not seen) come up more often.
  const weight = (v: Verb) => {
    const s = stats[v.base];
    if (!s) return 2;
    return 1 + (4 * s.w) / (s.c + s.w + 1);
  };
  const left = [...candidates];
  const out: Verb[] = [];
  while (out.length < count && left.length > 0) {
    const total = left.reduce((n, v) => n + weight(v), 0);
    let r = Math.random() * total;
    let idx = 0;
    for (; idx < left.length - 1; idx++) {
      r -= weight(left[idx]);
      if (r <= 0) break;
    }
    out.push(left.splice(idx, 1)[0]);
  }
  return out;
}

export function buildQuestions(verbs: Verb[], kind: Kind, focus: Focus): Question[] {
  return verbs.map((verb) => {
    const tense: Tense = focus === 'past' ? 'past' : focus === 'pp' ? 'pp' : Math.random() < 0.5 ? 'past' : 'pp';
    return { verb, tense, kind, ...makeOptions(verb, tense) };
  });
}

/** Sentence with the blank, e.g. "He ___ the door." */
export const sentenceFor = (q: Question) => (q.tense === 'past' ? q.verb.sPast : q.verb.sPP);
/** Sentence with the answer filled in. */
export const filledSentence = (q: Question) => sentenceFor(q).replace('___', show(formOf(q.verb, q.tense)));

/* ---------------- progress (localStorage + optional cloud) ---------------- */

const KEY = 'lexicraft300.verbs.v1';

export function loadStats(): VerbStats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as VerbStats) : {};
  } catch {
    return {};
  }
}

export function saveStats(stats: VerbStats): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch {
    /* storage unavailable: keep going in memory */
  }
}

export function recordAnswer(stats: VerbStats, base: string, right: boolean): VerbStats {
  const prev = stats[base] ?? { c: 0, w: 0, last: '' };
  return { ...stats, [base]: { c: prev.c + (right ? 1 : 0), w: prev.w + (right ? 0 : 1), last: new Date().toISOString() } };
}

/** Per verb, keep whichever side was answered most recently. */
export function mergeStats(a: VerbStats, b: VerbStats): VerbStats {
  const out: VerbStats = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || v.last > out[k].last) out[k] = v;
  return out;
}

export const pullStats = () => fetchProgress<VerbStats>('verbs');
export const pushStats = (s: VerbStats) => pushProgress('verbs', s);
