import type { Category, Essay, GrammarStructure } from '../types';
import { prepareEssay, type PHighlight } from './essay';
import { isAbstractPattern } from './patterns';

/** Sentence Assembly Game: everything is derived from the essay JSON, no extra AI call. */
export interface Chunk {
  id: string;
  text: string;
  category?: Category;
  distractor?: boolean;
}

export interface GameSentence {
  text: string;
  /** Sentence-final punctuation, shown after the answer line so it does not give the last block away. */
  end: string;
  chunks: Chunk[];
  highlights: PHighlight[];
  grammar: GrammarStructure[];
}

export const MIN_BLOCKS = 5;
export const MAX_BLOCKS = 8;

/** A block should not end on these ("...of the" | "market"). */
const DANGLING = new Set(
  'a an the of to in on at for with by from and or but nor as than that its their his her our your my this these those is are was were be been has have had will would can could may might must should very more most not no into onto over under'.split(' '),
);
/** A block reads naturally when it starts with one of these. */
const OPENERS = new Set('of to in on at for with by from and or but while because although which that who when where than as if'.split(' '));

const bare = (w: string) => w.toLowerCase().replace(/[^a-z']/g, '');

/** Split a run of plain words into phrases of about `ideal` words, never longer than `max`. */
function splitRun(words: string[], ideal: number, max: number): string[] {
  const n = words.length;
  const best = new Array<number>(n + 1).fill(Infinity);
  const from = new Array<number>(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = Math.max(0, j - max); i < j; i++) {
      const len = j - i;
      let cost = (len - ideal) ** 2 + (len === 1 ? 1.5 : 0);
      if (j < n) {
        if (/[,;:]["')]?$/.test(words[j - 1])) cost -= 3; // break at punctuation
        else if (DANGLING.has(bare(words[j - 1]))) cost += 4;
        if (OPENERS.has(bare(words[j]))) cost -= 1;
      }
      if (words.slice(i, j - 1).some((w) => /[,;:]$/.test(w))) cost += 2; // punctuation buried mid-block
      if (best[i] + cost < best[j]) {
        best[j] = best[i] + cost;
        from[j] = i;
      }
    }
  }
  const out: string[] = [];
  for (let j = n; j > 0; j = from[j]) out.unshift(words.slice(from[j], j).join(' '));
  return out;
}

interface Run {
  words: string[];
  hl?: PHighlight;
}

/** Highlights stay whole; plain words are grouped so a sentence has MIN..MAX blocks where its length allows. */
function blocksFor(runs: Run[]): { text: string; category?: Category }[] {
  const build = (ideal: number, max: number) =>
    runs.flatMap((r) =>
      r.hl ? [{ text: r.words.join(' '), category: r.hl.category }] : splitRun(r.words, ideal, max).map((text) => ({ text })),
    ) as { text: string; category?: Category }[];

  let blocks = build(2.5, 3);
  // Long sentence: allow longer phrases until it fits.
  for (let max = 4; blocks.length > MAX_BLOCKS && max <= 14; max++) blocks = build(max - 0.5, max);
  // Short sentence: break the longest plain phrase until there are enough blocks.
  while (blocks.length < MIN_BLOCKS) {
    let pick = -1;
    blocks.forEach((b, i) => {
      const n = b.text.split(' ').length;
      if (!b.category && n > 1 && (pick < 0 || n > blocks[pick].text.split(' ').length)) pick = i;
    });
    if (pick < 0) break;
    const words = blocks[pick].text.split(' ');
    const half = Math.ceil(words.length / 2);
    blocks.splice(pick, 1, { text: words.slice(0, half).join(' ') }, { text: words.slice(half).join(' ') });
  }
  return blocks;
}

export function buildSentences(essay: Essay): GameSentence[] {
  const { tokens, highlights } = prepareEssay(essay);
  const bySentence = new Map<number, number[]>();
  tokens.forEach((t, i) => bySentence.set(t.sent, [...(bySentence.get(t.sent) ?? []), i]));

  const out: GameSentence[] = [];
  for (const [sent, idxs] of bySentence) {
    const runs: Run[] = [];
    for (const i of idxs) {
      const hl = highlights.find((h) => i >= h.startTok && i <= h.endTok);
      const last = runs[runs.length - 1];
      if (last && last.hl?.id === hl?.id) last.words.push(tokens[i].text);
      else runs.push({ words: [tokens[i].text], hl });
    }
    const text = idxs.map((i) => tokens[i].text).join(' ');
    const blocks = blocksFor(runs);
    if (blocks.length < 2) continue;
    const lastBlock = blocks[blocks.length - 1];
    const end = lastBlock.text.match(/[.!?]+["')\]]*$/)?.[0] ?? '';
    if (end) lastBlock.text = lastBlock.text.slice(0, -end.length);

    out.push({
      text,
      end,
      chunks: blocks.filter((b) => b.text).map((b, i) => ({ id: `s${sent}-${i}`, ...b })),
      highlights: highlights.filter((h) => tokens[h.startTok]?.sent === sent),
      grammar: essay.grammar_structures.filter((g) => {
        const ex = g.example_from_essay.replace(/[.!?]+$/, '').toLowerCase();
        return !isAbstractPattern(g.pattern) && ex.length > 8 && (text.toLowerCase().includes(ex) || ex.includes(text.replace(/[.!?]+$/, '').toLowerCase()));
      }),
    });
  }
  return out;
}

/* ---------------- Hard mode distractors ---------------- */

const PREP_TRAPS: Record<string, string> = {
  on: 'in', in: 'on', of: 'for', for: 'of', to: 'for', with: 'by', by: 'with', from: 'of', at: 'in', into: 'to', about: 'on', over: 'on', up: 'out', off: 'out',
};
const VERB_TRAPS: Record<string, string> = {
  make: 'do', makes: 'does', made: 'did', making: 'doing', do: 'make', does: 'makes', did: 'made', take: 'have', takes: 'has', took: 'had',
  have: 'take', pay: 'give', pays: 'gives', paid: 'gave', draw: 'pull', draws: 'pulls', raise: 'rise', raises: 'rises', rise: 'raise',
  build: 'make', builds: 'makes', reach: 'arrive', put: 'place',
};
const STOCK_TRAPS = ['despite of', 'discuss about', 'according with'];

function swap(text: string, table: Record<string, string>): string | null {
  const words = text.split(' ');
  for (let i = 0; i < words.length; i++) {
    const key = bare(words[i]);
    const repl = table[key];
    if (!repl || !words[i].toLowerCase().startsWith(key)) continue;
    const cased = /^[A-Z]/.test(words[i]) ? repl[0].toUpperCase() + repl.slice(1) : repl;
    words[i] = cased + words[i].slice(key.length);
    return words.join(' ');
  }
  return null;
}

/** One or two wrong-collocation / wrong-preposition blocks for a sentence. */
export function distractorsFor(sentence: GameSentence, random: () => number = Math.random): Chunk[] {
  const real = new Set(sentence.chunks.map((c) => c.text.toLowerCase()));
  const traps: { text: string; category?: Category }[] = [];
  const add = (text: string | null, category?: Category) => {
    if (text && !real.has(text.toLowerCase()) && !traps.some((t) => t.text === text)) traps.push({ text, category });
  };
  // Highlighted collocations first: that is what is being learned.
  const ordered = [...sentence.chunks].sort((a, b) => Number(Boolean(b.category)) - Number(Boolean(a.category)));
  for (const c of ordered) {
    add(swap(c.text, VERB_TRAPS), c.category);
    add(swap(c.text, PREP_TRAPS), c.category);
  }
  if (traps.length === 0) add(STOCK_TRAPS[Math.floor(random() * STOCK_TRAPS.length)]);
  const count = traps.length > 1 && random() < 0.5 ? 2 : 1;
  return traps.slice(0, count).map((t, i) => ({ id: `${sentence.chunks[0].id}-x${i}`, distractor: true, ...t }));
}

/** Shuffle, never handing the blocks back already in order. */
export function shuffled(chunks: Chunk[], random: () => number = Math.random): Chunk[] {
  const a = [...chunks];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a.every((c, i) => c.id === chunks[i]?.id)) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

/** Position by position; identical texts are interchangeable and distractors are always wrong. */
export function checkOrder(placed: Chunk[], expected: Chunk[]): boolean[] {
  return placed.map((c, i) => !c.distractor && c.text === expected[i]?.text);
}
