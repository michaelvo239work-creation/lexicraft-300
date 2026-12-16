/**
 * Writing Toolkit data: built-in lists plus the learner's own edits and additions.
 * Only rows that differ from the built-in list are stored (and synced), keyed per section.
 */
import type { Toolkit, ToolkitKind } from '../types';
import { parseCsv, toCsv } from './csv';
import { CORE_VERBS, type CoreVerb } from './coreVerbs';
import { GRAMMAR_ITEMS, type GrammarItem } from './grammarKit';
import { VERBS, type Verb } from './verbs';
import { drillsFor, mergeDrills, readDrill, DRILL_COLUMNS } from './drills';

type Row = Record<string, string>;

interface Spec<T> {
  label: string;
  builtIn: T[];
  columns: (keyof T & string)[];
  key: keyof T & string;
  /** Turn an imported row into a full item, or explain what is wrong with it. */
  read: (row: Row) => T | string;
}

const verbSpec: Spec<Verb> = {
  label: 'irregular-verbs',
  builtIn: VERBS,
  columns: ['base', 'past', 'pp', 'sPast', 'sPP'],
  key: 'base',
  read(r) {
    if (!r.base || !r.past || !r.pp) return 'needs base, past and pp';
    const sentence = (given: string, fallback: string) => (given && given.includes('___') ? given : fallback);
    return { base: r.base, past: r.past, pp: r.pp, sPast: sentence(r.sPast, `Yesterday they ___. (${r.base})`), sPP: sentence(r.sPP, `They have already ___. (${r.base})`) };
  },
};

const coreSpec: Spec<CoreVerb> = {
  label: 'core-verbs',
  builtIn: CORE_VERBS,
  columns: ['verb', 'group', 'meaning_vi', 'usage_tip_vi', 'pattern', 'example', 'form', 'draft'],
  key: 'verb',
  read(r) {
    if (!r.verb || !r.meaning_vi || !r.example) return 'needs verb, meaning_vi and example';
    const stem = r.verb.toLowerCase().slice(0, Math.max(3, r.verb.length - 2));
    const form = r.form && r.example.includes(r.form) ? r.form : (r.example.match(/[\p{L}'-]+/gu) ?? []).find((w) => w.toLowerCase().startsWith(stem)) ?? '';
    return { verb: r.verb, group: r.group || 'My verbs', meaning_vi: r.meaning_vi, usage_tip_vi: r.usage_tip_vi ?? '', pattern: r.pattern || `${r.verb} + [object]`, example: r.example, form, draft: r.draft ?? '' };
  },
};

const grammarSpec: Spec<GrammarItem> = {
  label: 'writing-grammar',
  builtIn: GRAMMAR_ITEMS,
  columns: ['id', 'type', 'group', 'prompt', 'options', 'answer', 'meaning_vi', 'explanation_vi', 'example'],
  key: 'id',
  read(r) {
    const type = r.type as GrammarItem['type'];
    if (!['connector', 'choice', 'fix'].includes(type)) return 'type must be connector, choice or fix';
    if (!r.prompt) return 'needs prompt';
    if (type === 'fix' && !r.answer) return 'a fix row needs answer';
    if (type === 'choice') {
      const options = (r.options ?? '').split('|').map((o) => o.trim()).filter(Boolean);
      if (options.length < 2) return 'a choice row needs at least two options separated by |';
      if (!options.includes((r.answer ?? '').trim())) return 'answer must be one of the options';
    }
    let h = 5381;
    for (const ch of type + r.prompt) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
    return { id: r.id || `u-${(h >>> 0).toString(36)}`, type, group: r.group || (type === 'connector' ? 'My connectors' : 'My exercises'), prompt: r.prompt, options: r.options ?? '', answer: (r.answer ?? '').trim(), meaning_vi: r.meaning_vi ?? '', explanation_vi: r.explanation_vi ?? '', example: r.example ?? '' };
  },
};

const SPECS = { verbs: verbSpec, core: coreSpec, grammar: grammarSpec };
type ItemOf = { verbs: Verb; core: CoreVerb; grammar: GrammarItem };
const specOf = <K extends ToolkitKind>(kind: K) => SPECS[kind] as unknown as Spec<ItemOf[K]>;

const MAX_ROWS = 1000;

function readRows<K extends ToolkitKind>(kind: K, rows: unknown[]): { items: ItemOf[K][]; problems: string[] } {
  const spec = specOf(kind);
  const items: ItemOf[K][] = [];
  const problems: string[] = [];
  rows.slice(0, MAX_ROWS).forEach((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return void problems.push(`Row ${i + 1}: not an object`);
    const row: Row = {};
    for (const c of spec.columns) row[c] = String((raw as Record<string, unknown>)[c] ?? '').trim();
    const item = spec.read(row);
    if (typeof item === 'string') problems.push(`Row ${i + 1}: ${item}`);
    else items.push(item);
  });
  return { items, problems };
}

/** The list the learner sees: built-in rows, with their edits applied and their own rows at the end. */
export function itemsFor<K extends ToolkitKind>(kind: K, toolkit: Toolkit | undefined): ItemOf[K][] {
  const spec = specOf(kind);
  const own = new Map<string, ItemOf[K]>();
  for (const item of readRows(kind, toolkit?.[kind]?.items ?? []).items) own.set(String(item[spec.key]), item);
  const out = spec.builtIn.map((b) => {
    const k = String(b[spec.key]);
    const edited = own.get(k);
    own.delete(k);
    return edited ?? b;
  });
  return [...out, ...own.values()];
}

export function exportText(kind: ToolkitKind, toolkit: Toolkit | undefined, format: 'json' | 'csv'): { name: string; text: string; mime: string } {
  const spec = specOf(kind);
  // Saved AI exercises travel in the same file; their rows are the ones with a `drill` column filled in.
  const drills = drillsFor(kind, toolkit).map(({ tab: _tab, ...d }) => d);
  const items = [...itemsFor(kind, toolkit), ...drills] as unknown as Row[];
  const columns = [...new Set([...(spec.columns as string[]), ...(drills.length ? DRILL_COLUMNS : [])])];
  return format === 'json'
    ? { name: `lexicraft-${spec.label}.json`, text: JSON.stringify(items, null, 2), mime: 'application/json;charset=utf-8' }
    : { name: `lexicraft-${spec.label}.csv`, text: toCsv([columns, ...items.map((it) => columns.map((c) => it[c] ?? ''))]), mime: 'text/csv;charset=utf-8' };
}

/**
 * Read a JSON or CSV file into the section. Rows with a known key replace that row, new keys are added.
 * Returns the rows to store (only those that differ from the built-in list) and what happened.
 */
export function importText<K extends ToolkitKind>(kind: K, toolkit: Toolkit | undefined, text: string) {
  const spec = specOf(kind);
  const src = text.replace(/^﻿/, '').trim();
  let rows: unknown[];
  if (/^[[{]/.test(src)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(src);
    } catch {
      throw new Error('That file is not valid JSON.');
    }
    if (!Array.isArray(parsed)) throw new Error('The JSON must be a list of items, like the exported file.');
    rows = parsed;
  } else {
    const [head, ...body] = parseCsv(src);
    if (!head || !body.length) throw new Error('That file has no rows.');
    const cols = head.map((h) => h.trim());
    rows = body.map((cells) => Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ''])));
  }
  if (rows.length > MAX_ROWS) throw new Error(`That file has ${rows.length} rows; the limit is ${MAX_ROWS}.`);
  const isDrill = (r: unknown) => !!r && typeof r === 'object' && !!String((r as Row).drill ?? '').trim();
  const drillRows = rows.filter(isDrill).map((r) => readDrill(kind, r as Row));
  const fresh = drillRows.flatMap((d) => (typeof d === 'string' ? [] : [d]));
  const { items, problems } = readRows(kind, rows.filter((r) => !isDrill(r)));
  problems.push(...drillRows.flatMap((d) => (typeof d === 'string' ? [`AI exercise: ${d}`] : [])));
  if (!items.length && !fresh.length) throw new Error(problems[0] ? `Nothing could be imported. ${problems[0]}.` : 'That file has no rows.');
  const drills = mergeDrills(toolkit, fresh);

  const same = (a: ItemOf[K] | undefined, b: ItemOf[K]) => !!a && spec.columns.every((c) => a[c as keyof ItemOf[K]] === b[c as keyof ItemOf[K]]);
  const before = new Map(itemsFor(kind, toolkit).map((it) => [String(it[spec.key]), it]));
  const next = new Map(before);
  let added = 0;
  let changed = 0;
  for (const it of items) {
    const k = String(it[spec.key]);
    if (!next.has(k)) added++;
    else if (!same(next.get(k), it)) changed++;
    next.set(k, it);
  }
  const builtIn = new Map(spec.builtIn.map((b) => [String(b[spec.key]), b]));
  return { items: [...next.values()].filter((it) => !same(builtIn.get(String(it[spec.key])), it)), added: added + drills.added, changed, problems, drills: drills.added ? drills.items : null };
}

/* ---------------- type-to-fix checking ---------------- */

const flat = (s: string) =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim().replace(/[.!?]+$/, '');

export const sameSentence = (a: string, b: string) => flat(a) === flat(b);

/** exact: matches the model. unchanged: still the draft. different: the learner compares it with the model. */
export function checkFix(typed: string, draft: string, model: string): 'exact' | 'unchanged' | 'different' {
  if (sameSentence(typed, model)) return 'exact';
  if (sameSentence(typed, draft)) return 'unchanged';
  return 'different';
}
