import type { Category, Essay, GrammarStructure, Highlight } from '../types';
import { cleanBuilders, cleanStudio, fromVocabFormat, isVocabFormat } from '../../shared/essaySchema.mjs';

/* ------------------------------------------------------------------ */
/* Text normalisation                                                  */
/* ------------------------------------------------------------------ */

/**
 * Typing-friendly text: straight quotes, unspaced American em dashes (typed as "-"), single spaces.
 * Applied to BOTH paragraph text and highlight phrases so substring matches survive.
 */
export function normText(s: string): string {
  return s
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/\s+–\s+/g, '—')
    .replace(/–/g, '-')
    .replace(/\s*—\s*/g, '—')
    .replace(/ /g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export const countWords = (s: string): number => (s.match(/\S+/g) ?? []).length;

export function normCategory(c: unknown): Category {
  const s = String(c ?? '').toLowerCase().trim();
  if (s === 'verb' || s === 'noun') return s;
  if (s.includes('idiom') || s.includes('phrasal')) return 'idiom';
  if (s.includes('syntactic') || s.includes('frame') || s.includes('transition')) return 'syntactic_frame';
  return 'collocation';
}

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);

/** First whole-word occurrence of `phrase` in `text` that does not overlap `used`. */
function findOccurrence(text: string, phrase: string, used: [number, number][], ci: boolean): number {
  const hay = ci ? text.toLowerCase() : text;
  const needle = ci ? phrase.toLowerCase() : phrase;
  if (!needle) return -1;
  let from = 0;
  for (;;) {
    const i = hay.indexOf(needle, from);
    if (i < 0) return -1;
    const j = i + needle.length;
    const okBefore = i === 0 || !isWordChar(text[i - 1]) || !isWordChar(needle[0]);
    const okAfter = j >= text.length || !isWordChar(text[j]) || !isWordChar(needle[needle.length - 1]);
    const overlaps = used.some(([a, b]) => i < b && j > a);
    if (okBefore && okAfter && !overlaps) return i;
    from = i + 1;
  }
}

function locate(text: string, phrase: string, used: [number, number][]): { start: number; phrase: string } | null {
  const candidates = [phrase, phrase.replace(/[.,;:!?]+$/, '')];
  for (const cand of candidates) {
    for (const ci of [false, true]) {
      const i = findOccurrence(text, cand, used, ci);
      if (i >= 0) return { start: i, phrase: text.slice(i, i + cand.length) };
    }
  }
  return null;
}

function normGrammar(raw: unknown): GrammarStructure[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Record<string, unknown>[])
    .map((g) => ({
      pattern: String(g?.pattern ?? '').trim(),
      example_from_essay: normText(String(g?.example_from_essay ?? '')),
      explanation: String(g?.explanation ?? '').trim(),
      how_to_use: String(g?.how_to_use ?? '').trim(),
    }))
    .filter((g) => g.pattern && g.explanation)
    .slice(0, 6);
}

function details(h: Record<string, unknown>): Partial<Highlight> {
  const out: Partial<Highlight> = {};
  for (const k of ['lemma', 'cefr_level', 'source_bank', 'example'] as const) {
    const v = String(h?.[k] ?? '').trim();
    if (v) out[k] = v;
  }
  return out;
}

/** Validate + repair AI (or stored) essay JSON. Drops highlights that cannot be located. */
export function normalizeEssay(raw: unknown): Essay {
  const r = (isVocabFormat(raw) ? fromVocabFormat(raw) : raw) as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.paragraphs) || r.paragraphs.length === 0) {
    throw new Error('Essay JSON has no paragraphs.');
  }
  const paragraphs = (r.paragraphs as Record<string, unknown>[])
    .map((p, i) => {
      const text = normText(String(p?.text ?? ''));
      const used: [number, number][] = [];
      const highlights: Highlight[] = [];
      const rawHl = Array.isArray(p?.highlights) ? (p.highlights as Record<string, unknown>[]) : [];
      for (const h of rawHl) {
        const phrase = normText(String(h?.phrase ?? ''));
        if (!phrase) continue;
        const hit = locate(text, phrase, used);
        if (!hit) continue;
        used.push([hit.start, hit.start + hit.phrase.length]);
        highlights.push({
          phrase: hit.phrase,
          category: normCategory(h?.category),
          meaning: String(h?.meaning ?? '').trim(),
          usage_tip: String(h?.usage_tip ?? '').trim(),
          ...details(h),
        });
      }
      return { index: i, text, highlights };
    })
    .filter((p) => p.text.length > 0);
  if (paragraphs.length === 0) throw new Error('Essay JSON has only empty paragraphs.');
  return {
    title: String(r.title ?? 'Untitled essay').trim() || 'Untitled essay',
    source_summary: String(r.source_summary ?? '').trim(),
    word_count: paragraphs.reduce((n, p) => n + countWords(p.text), 0),
    source_url: String(r.source_url ?? '').trim(),
    created_at: String(r.created_at ?? ''),
    paragraphs,
    grammar_structures: normGrammar(r.grammar_structures),
    sentence_builders: cleanBuilders(r.sentence_builders, paragraphs.map((p) => p.text).join(' ')) as Essay['sentence_builders'],
    writing_studio: cleanStudio(r.writing_studio, paragraphs.map((p) => p.text).join(' ')) as Essay['writing_studio'],
  };
}

/* ------------------------------------------------------------------ */
/* Prepared essay: tokens, sentences, render segments                  */
/* ------------------------------------------------------------------ */

export interface Token {
  text: string;
  para: number;
  /** Global sentence id (unique across the essay). */
  sent: number;
  paraStart: boolean;
}

/** A run of characters sharing the same word, highlight and sentence. */
export interface Seg {
  text: string;
  /** Global token index, or -1 for whitespace. */
  tok: number;
  /** Index into `highlights`, or -1. */
  hl: number;
  sent: number;
}

export interface PHighlight extends Highlight {
  id: number;
  para: number;
  startTok: number;
  endTok: number;
}

export interface PreparedEssay {
  essay: Essay;
  tokens: Token[];
  paras: { segs: Seg[] }[];
  highlights: PHighlight[];
  sentHasHl: boolean[];
}

const ABBREVIATIONS = new Set(['e.g.', 'i.e.', 'mr.', 'mrs.', 'ms.', 'dr.', 'vs.', 'u.s.', 'no.']);
const endsSentence = (w: string) =>
  /[.!?]["')\]]*$/.test(w) && !ABBREVIATIONS.has(w.toLowerCase().replace(/^["'(\[]+/, ''));

export function prepareEssay(essay: Essay): PreparedEssay {
  const tokens: Token[] = [];
  const highlights: PHighlight[] = [];
  const paras: { segs: Seg[] }[] = [];
  let sent = 0;
  let sentOpen = false;

  essay.paragraphs.forEach((p, pi) => {
    const text = p.text;
    if (sentOpen) {
      sent++;
      sentOpen = false;
    }
    const tokOf = new Int32Array(text.length).fill(-1);
    const hlOf = new Int32Array(text.length).fill(-1);

    const re = /\S+/g;
    let m: RegExpExecArray | null;
    let first = true;
    while ((m = re.exec(text))) {
      const idx = tokens.length;
      tokens.push({ text: m[0], para: pi, sent, paraStart: first });
      first = false;
      sentOpen = true;
      for (let k = m.index; k < m.index + m[0].length; k++) tokOf[k] = idx;
      if (endsSentence(m[0])) {
        sent++;
        sentOpen = false;
      }
    }

    const used: [number, number][] = [];
    for (const h of p.highlights) {
      const hit = locate(text, h.phrase, used);
      if (!hit) continue;
      const end = hit.start + hit.phrase.length;
      used.push([hit.start, end]);
      const id = highlights.length;
      highlights.push({ ...h, phrase: hit.phrase, id, para: pi, startTok: tokOf[hit.start], endTok: tokOf[end - 1] });
      for (let k = hit.start; k < end; k++) hlOf[k] = id;
    }

    const segs: Seg[] = [];
    let cur: Seg | null = null;
    let curKey = '';
    let lastSent = tokOf[0] >= 0 ? tokens[tokOf[0]].sent : sent;
    for (let k = 0; k < text.length; k++) {
      const t = tokOf[k];
      if (t >= 0) lastSent = tokens[t].sent;
      const key = `${t}|${hlOf[k]}|${lastSent}`;
      if (cur && key === curKey) {
        cur.text += text[k];
      } else {
        cur = { text: text[k], tok: t, hl: hlOf[k], sent: lastSent };
        segs.push(cur);
        curKey = key;
      }
    }
    paras.push({ segs });
  });

  const sentHasHl: boolean[] = new Array(sent + 2).fill(false);
  for (const h of highlights) {
    for (let t = h.startTok; t <= h.endTok; t++) sentHasHl[tokens[t].sent] = true;
  }
  return { essay, tokens, paras, highlights, sentHasHl };
}
