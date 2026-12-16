import { describe, expect, it } from 'vitest';
import { drillTarget } from '../src/components/WritingStudio';
import { shortMeaning } from '../src/components/VerbStream';
import { coreDrills, drillsFor, grammarDrills, mergeDrills, readDrill, splitOptions, verbDrills, type DrillItem } from '../src/lib/drills';
import { mergeState } from '../shared/merge.mjs';
import { CORE_VERBS } from '../src/lib/coreVerbs';
import { parseCsv, toCsv } from '../src/lib/csv';
import { normalizeEssay } from '../src/lib/essay';
import { GRAMMAR_ITEMS } from '../src/lib/grammarKit';
import { isAbstractPattern, isVietnamese, patternsFor } from '../src/lib/patterns';
import { SAMPLE_ESSAY } from '../src/lib/sample';
import { applyVietnamese, emptyData, recordGenerated, saveToolkit } from '../src/lib/storage';
import { checkFix, exportText, importText, itemsFor } from '../src/lib/toolkit';
import { VERBS } from '../src/lib/verbs';
import type { Toolkit, WritingFeedback } from '../src/types';

const stored = (kind: keyof Toolkit, items: object[]): Toolkit => ({ [kind]: { items, updatedAt: '2026-12-16' } });

describe('built-in toolkit data', () => {
  it('has 35 core verbs, each usable in all three drills', () => {
    expect(new Set(CORE_VERBS.map((v) => v.verb)).size).toBe(35);
    for (const v of CORE_VERBS) {
      expect(v.example, v.verb).toContain(v.form);
      expect(v.draft && v.draft !== v.example, v.verb).toBeTruthy();
      expect(isVietnamese(v.meaning_vi) && isVietnamese(v.usage_tip_vi), v.verb).toBe(true);
    }
  });

  it('has 12 connectors, and every quiz answer is one of its options', () => {
    expect(GRAMMAR_ITEMS.filter((x) => x.type === 'connector')).toHaveLength(12);
    for (const q of GRAMMAR_ITEMS.filter((x) => x.type === 'choice')) expect(q.options.split(' | '), q.id).toContain(q.answer);
  });
});

describe('import and export', () => {
  it('reads CSV with quoted commas, quotes and line breaks', () => {
    const rows = [['a', 'b'], ['one, two', 'say "hi"'], ['line\nbreak', '']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  for (const kind of ['verbs', 'core', 'grammar'] as const) {
    for (const format of ['json', 'csv'] as const) {
      it(`${kind}: an unedited ${format} export imports as no change`, () => {
        const r = importText(kind, undefined, exportText(kind, undefined, format).text);
        expect(r).toMatchObject({ items: [], added: 0, changed: 0, problems: [] });
      });
    }
  }

  it('stores only edited and added rows, and shows them over the built-in list', () => {
    const file = JSON.stringify([
      { base: 'go', past: 'went', pp: 'gone', sPast: 'They ___ home.', sPP: 'They have ___ home.' },
      { base: 'abide', past: 'abode', pp: 'abode' },
      { base: 'broken row' },
    ]);
    const r = importText('verbs', undefined, file);
    expect(r).toMatchObject({ added: 1, changed: 1 });
    expect(r.problems).toEqual(['Row 3: needs base, past and pp']);
    expect(r.items.map((v) => v.base)).toEqual(['go', 'abide']);
    const all = itemsFor('verbs', stored('verbs', r.items));
    expect(all).toHaveLength(VERBS.length + 1);
    expect(all.find((v) => v.base === 'go')!.sPast).toBe('They ___ home.');
    expect(all.at(-1)!.sPast).toContain('___');
  });

  it('finds the blank for a custom core verb, and rejects a quiz row whose answer is not an option', () => {
    const core = importText('core', undefined, 'verb,meaning_vi,example\nbolster,củng cố,New grants bolstered rural clinics.');
    expect(core.items[0]).toMatchObject({ verb: 'bolster', form: 'bolstered', group: 'My verbs' });
    expect(() => importText('grammar', undefined, 'type,prompt,options,answer\nchoice,Pick,a | b,c')).toThrow(/answer must be one of the options/);
    expect(() => importText('core', undefined, '{"verb":')).toThrow(/not valid JSON/);
  });
});

describe('drills', () => {
  const ai = readDrill('core', { drill: 'fix', tag: 'curb', prompt: 'A curbing of traffic was done by the city.', answer: 'The city curbed traffic.', hint_vi: 'chủ ngữ', why_vi: 'chủ động, gọn' }) as DrillItem;
  const toolkit = stored('drills', mergeDrills(undefined, [ai]).items);

  it('builds usable exercises from every built-in list', () => {
    const all = [
      ...(['match', 'blank', 'fix'] as const).flatMap((m) => coreDrills(m, CORE_VERBS)),
      ...(['choice', 'blank', 'fix'] as const).flatMap((m) => grammarDrills(m, GRAMMAR_ITEMS)),
      ...(['blank', 'fix'] as const).flatMap((m) => verbDrills(m, VERBS)),
    ];
    expect(grammarDrills('blank', GRAMMAR_ITEMS).length).toBeGreaterThanOrEqual(10);
    for (const d of all) {
      expect(typeof readDrill(d.tab, { ...d }), `${d.tab} ${d.drill} ${d.prompt}`).toBe('object');
      if (d.drill === 'blank') expect(splitOptions(d.options), d.prompt).toContain(d.answer);
      if (d.drill === 'fix') expect(d.prompt).not.toBe(d.answer);
    }
  });

  it('saves generated exercises once, per tab', () => {
    expect(drillsFor('core', toolkit)).toEqual([ai]);
    expect(drillsFor('grammar', toolkit)).toEqual([]);
    expect(mergeDrills(toolkit, [ai]).added).toBe(0);
  });

  for (const format of ['json', 'csv'] as const) {
    it(`exports saved exercises with the list and imports them back (${format})`, () => {
      const file = exportText('core', toolkit, format).text;
      expect(importText('core', toolkit, file)).toMatchObject({ items: [], added: 0, changed: 0, problems: [], drills: null });
      const fresh = importText('core', undefined, file);
      expect(fresh).toMatchObject({ items: [], added: 1, changed: 0, problems: [] });
      expect(fresh.drills).toEqual([ai]);
    });
  }

  it('syncs the drills section', () => {
    expect(mergeState(emptyData(), { toolkit }).toolkit).toEqual(toolkit);
  });

  it('keeps one short meaning for the verb stream', () => {
    expect(shortMeaning('bù đắp, triệt tiêu')).toBe('bù đắp');
    expect(shortMeaning('cho thấy')).toBe('cho thấy');
  });
});

describe('toolkit sync', () => {
  it('keeps the newest copy of each section, and survives a client that sends none', () => {
    const a = { ...emptyData(), toolkit: { verbs: { items: [{ base: 'old' }], updatedAt: '2026-01-01' } } };
    const b = { ...emptyData(), toolkit: { verbs: { items: [{ base: 'new' }], updatedAt: '2026-02-01' }, core: { items: [], updatedAt: '2026-01-05' } } };
    expect(mergeState(a, b).toolkit).toEqual(b.toolkit);
    expect(mergeState(b, a).toolkit).toEqual(b.toolkit);
    expect(mergeState(b, { sources: [], history: [] }).toolkit).toEqual(b.toolkit);
    expect(saveToolkit(emptyData(), 'grammar', []).toolkit.grammar?.items).toEqual([]);
  });
});

describe('type to fix', () => {
  it('tells a match, an untouched draft and a different sentence apart', () => {
    expect(checkFix('the city cut bus fares', 'It was cut.', 'The city cut bus fares.')).toBe('exact');
    expect(checkFix('Rents rose, people left.', 'Rents rose, people left.', 'Rents rose, so people left.')).toBe('unchanged');
    expect(checkFix('Rents rose; people left.', 'Rents rose, people left.', 'Rents rose, so people left.')).toBe('different');
  });

  it('drills the first suggested fix, or the first sentence of the rewrite', () => {
    const f = {
      line_by_line_feedback: [
        { status: 'strong', suggested_revision: 'No.' },
        { status: 'needs_tightening', suggested_revision: 'The team analyzed prices.' },
      ],
      polished_model_version: { text: 'Cities grow. Rents rise.' },
    } as unknown as WritingFeedback;
    expect(drillTarget(f)).toBe('The team analyzed prices.');
    expect(drillTarget({ ...f, line_by_line_feedback: [] })).toBe('Cities grow.');
  });
});

describe('patterns and Vietnamese notes', () => {
  const essay = normalizeEssay(SAMPLE_ESSAY);

  it('recognises abstract syntax formulas but not verb patterns', () => {
    for (const p of ['[Subject] [verb] [object]', 'S + V + O', '[Noun phrase] + [participle]', '[Actor] + [Action verb] + [Target]', 'X is less about A than about B.', 'If we are willing to X, Y will ...']) expect(isAbstractPattern(p), p).toBe(true);
    for (const p of ['curb + [traffic]', 'reveal + [that + clause]', 'weigh + [A] + against + [B]']) expect(isAbstractPattern(p), p).toBe(false);
  });

  it('reads writing_patterns and usage_tip_vi from a generated essay', () => {
    const e = normalizeEssay({
      essay: { title: 'T', paragraphs: ['Cities curb traffic with fees.'] },
      vocabulary_bank: [{ term: 'curb traffic', pos: 'collocation', meaning_vi: 'hạn chế xe', usage_tip_vi: 'Không cần giới từ.' }],
      writing_patterns: [{ pattern: 'curb + [traffic]', meaning_vi: 'hạn chế', usage_tip_vi: 'Đi với thứ xấu.', example: 'Cities curb traffic with fees.' }],
    });
    expect(e.paragraphs[0].highlights[0].usage_tip).toBe('Không cần giới từ.');
    expect(patternsFor(e)).toEqual([{ pattern: 'curb + [traffic]', explanation: 'hạn chế', how_to_use: 'Đi với thứ xấu.', example_from_essay: 'Cities curb traffic with fees.' }]);
  });

  it('builds patterns from the vocabulary of an older essay instead of showing formulas', () => {
    const old = { ...essay, grammar_structures: [{ pattern: '[Subject] [verb]', example_from_essay: 'x', explanation: 'e', how_to_use: 'h' }] };
    const out = patternsFor(old);
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((g) => isAbstractPattern(g.pattern))).toBe(false);
  });

  it('writes Vietnamese notes into the saved essay and marks the record as changed', () => {
    const data = recordGenerated(emptyData(), essay, { kind: 'text', value: 'x' });
    const phrase = essay.paragraphs.flatMap((p) => p.highlights)[0].phrase;
    const next = applyVietnamese(data, new Map([[phrase.toLowerCase(), { meaning_vi: 'nghĩa mới', usage_tip_vi: 'cách dùng' }]]));
    expect(next.history[0].essay.paragraphs.flatMap((p) => p.highlights).find((h) => h.phrase === phrase)).toMatchObject({ meaning: 'nghĩa mới', usage_tip: 'cách dùng' });
  });
});
