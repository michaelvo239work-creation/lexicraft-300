import { describe, expect, it } from 'vitest';
import { SAMPLE_ESSAY } from '../src/lib/sample';
import { normalizeEssay } from '../src/lib/essay';
import { MAX_BLOCKS, MIN_BLOCKS, buildSentences, checkOrder, distractorsFor, shuffled } from '../src/lib/chunks';
import { cleanData, deleteEssay, deleteSource, emptyData, isCompleted, recordCloze, recordCompletion, recordGame, recordGenerated, recordWriting } from '../src/lib/storage';
import { buildBank } from '../src/lib/bank';
import { allVocabulary, toEssayJson, vocabularyAnki, vocabularyCsv, vocabularyOf } from '../src/lib/vocabExport';
import { applyInput } from '../src/lib/typing';
import { chunkCore, usesLemma } from '../src/components/WritingStudio';
import { targetLemmas } from '../src/lib/api';

const essay = normalizeEssay(SAMPLE_ESSAY);
const source = { kind: 'sample' as const, value: 'x' };

/** Deterministic random so failures reproduce. */
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('chunk game', () => {
  const sentences = buildSentences(essay);

  it('rebuilds every sentence exactly from its blocks', () => {
    expect(sentences.length).toBeGreaterThan(10);
    for (const s of sentences) expect(s.chunks.map((c) => c.text).join(' ') + s.end).toBe(s.text);
  });

  it('keeps each highlighted phrase whole', () => {
    for (const s of sentences) {
      for (const h of s.highlights) expect(s.chunks.some((c) => c.category && c.text.includes(h.phrase))).toBe(true);
    }
  });

  it(`uses ${MIN_BLOCKS}-${MAX_BLOCKS} blocks wherever the sentence is long enough`, () => {
    for (const s of sentences) {
      expect(s.chunks.length).toBeLessThanOrEqual(MAX_BLOCKS);
      if (s.text.split(' ').length >= 10) expect(s.chunks.length).toBeGreaterThanOrEqual(MIN_BLOCKS);
    }
  });

  it('adds 1-2 distractors that are not real blocks and never count as correct', () => {
    for (const [i, s] of sentences.entries()) {
      const traps = distractorsFor(s, rng(i + 1));
      expect(traps.length).toBeGreaterThanOrEqual(1);
      expect(traps.length).toBeLessThanOrEqual(2);
      for (const t of traps) expect(s.chunks.map((c) => c.text)).not.toContain(t.text);
      expect(checkOrder([traps[0]], s.chunks)).toEqual([false]);
    }
  });

  it('never deals the blocks already in order, and marks misplaced ones', () => {
    for (let seed = 1; seed < 200; seed++) {
      const s = sentences[seed % sentences.length];
      const dealt = shuffled(s.chunks, rng(seed));
      expect(dealt.map((c) => c.id)).not.toEqual(s.chunks.map((c) => c.id));
    }
    const [a, b, ...rest] = sentences[0].chunks;
    expect(checkOrder([b, a, ...rest], sentences[0].chunks).slice(0, 2)).toEqual([false, false]);
    expect(checkOrder(sentences[0].chunks, sentences[0].chunks).every(Boolean)).toBe(true);
  });

  it('attaches the grammar note to its sentence', () => {
    expect(sentences.flatMap((s) => s.grammar)).toHaveLength(essay.grammar_structures.length);
  });
});

describe('saved data', () => {
  it('saves on generation, then records typing, cloze and game results', () => {
    let data = recordGenerated(emptyData(), essay, source, 'Tech');
    expect(data.history[0]).toMatchObject({ attempts: 0, topic: 'Tech' });
    expect(isCompleted(data.history[0])).toBe(false);
    data = recordGame(data, essay, source, 7, 12, false);
    data = recordGame(data, essay, source, 5, 12, true);
    data = recordCompletion(data, essay, source, { wpm: 40, accuracy: 96, mode: 'ghost', durationSec: 60, peeks: 1 });
    data = recordCloze(data, essay, source, 3, 17);
    expect(data.history).toHaveLength(1);
    expect(data.history[0]).toMatchObject({ attempts: 1, bestWpm: 40, topic: 'Tech', game: { best: 7, plays: 2, hardDone: true }, cloze: { score: 3 } });
  });

  it('leaves tombstones for deleted essays and sources', () => {
    let data = recordGenerated(emptyData(), essay, source);
    data = deleteEssay(data, data.history[0].id);
    data = deleteSource(data, 'default-imf');
    expect(data.history).toEqual([]);
    expect(Object.keys(data.deleted.history)).toHaveLength(1);
    expect(data.sources.map((s) => s.id)).not.toContain('default-imf');
  });

  it('upgrades essays saved by the previous version', () => {
    const old = { title: 'Old', paragraphs: [{ paragraph_index: 0, text: 'A short old essay.', highlights: [] }] };
    const data = cleanData({ history: [{ id: 'e1', essay: old } as never] });
    expect(data.history[0].essay).toMatchObject({ grammar_structures: [], source_url: '' });
    expect(data.history[0].essay.paragraphs[0].index).toBe(0);
  });

  it('adds grammar notes to the same essay saved without them', () => {
    const before = recordGenerated(emptyData(), { ...essay, grammar_structures: [] }, source);
    const after = recordGame(before, essay, source, 1, 2, false);
    expect(after.history[0].essay.grammar_structures).toHaveLength(5);
  });

  it('builds one bank across essays', () => {
    const data = recordGenerated(emptyData(), essay, source);
    const bank = buildBank([...data.history, ...data.history]);
    expect(bank.phrases).toHaveLength(essay.paragraphs.flatMap((p) => p.highlights).length);
    expect(bank.grammar).toHaveLength(5);
  });
});

describe('vocabulary bank format', () => {
  const source = { kind: 'sample' as const, value: 'x' };

  it('imports its own export: same text, terms and details', () => {
    const imported = normalizeEssay({
      essay: { title: 'Plain', word_count: 0, target_cefr: 'C1', paragraphs: ['Cities curb traffic with fees\u2014and riders benefit. It works.'] },
      vocabulary_bank: [{ term: 'curb traffic', lemma: 'curb', pos: 'verb', cefr_level: 'C1', source_bank: 'AWL', meaning_vi: 'hạn chế xe cộ', writing_tip: 'curb + noun', practice_example: 'The bank curbed lending.' }],
    });
    expect(imported.paragraphs[0].highlights[0]).toMatchObject({ category: 'verb', meaning: 'hạn chế xe cộ', example: 'The bank curbed lending.' });
    const [item] = vocabularyOf(imported);
    expect(item).toMatchObject({ term: 'curb traffic', pos: 'verb', context_sentence: 'Cities curb traffic with fees\u2014and riders benefit.' });
    expect(normalizeEssay(JSON.parse(toEssayJson(imported))).paragraphs).toEqual(imported.paragraphs);
  });

  it('exports every saved term once, as CSV columns and Anki cards', () => {
    const data = recordGenerated(emptyData(), normalizeEssay(SAMPLE_ESSAY), source);
    const items = allVocabulary([...data.history, ...data.history]);
    expect(items).toHaveLength(19);
    expect(vocabularyCsv(items).split('\r\n')[0]).toBe('term,lemma,pos,cefr_level,source_bank,meaning_vi,writing_tip,context_sentence,practice_example,essay');
    const anki = vocabularyAnki(items).split('\n');
    expect(anki.slice(0, 3)).toEqual(['#separator:tab', '#html:true', '#tags column:3']);
    expect(anki.slice(3)).toHaveLength(19);
    for (const card of anki.slice(3)) expect(card.split('\t')).toHaveLength(3);
  });

  it('lets "-" or "--" type an em dash', () => {
    const tokens = [{ text: 'fees\u2014and', paraStart: true }];
    for (const keys of ['fees-and', 'fees--and', 'fees\u2014and']) {
      let typed = '';
      let errors = 0;
      for (const ch of keys) {
        const r = applyInput(typed, typed + ch, tokens);
        typed = r.typed;
        errors += r.errors;
      }
      expect([typed, errors]).toEqual(['fees\u2014and', 0]);
    }
  });
});

describe('sentence builders and writing studio', () => {
  const first = essay.paragraphs[0].text.split(/(?<=[.!?])\s+/)[0];
  const words = first.replace(/[.!?]+$/, '').split(' ');
  const end = first.match(/[.!?]+$/)?.[0] ?? '';
  const mid = Math.ceil(words.length / 2);
  const builder = (chunks: string[]) => ({ target_sentence: first, chunks, idea_flow_pattern: 'p', slot_guide_vi: 'g' });
  const raw = (b: unknown[]) => ({
    ...SAMPLE_ESSAY,
    sentence_builders: b,
    writing_studio: {
      writing_prompt_vi: 'Viết',
      source_facts: [
        { fact_vi: 'thật', english_anchor_terms: [first.split(' ').slice(0, 3).join(' '), 'not in the essay'] },
        { fact_vi: 'bịa', english_anchor_terms: ['42% of voters'] },
      ],
      recommended_lines: 6,
      recommended_sentences: '4-6',
      vocabulary_chunks_to_use: [{ chunk: 'curb + [costs]', meaning_vi: 'giảm', slot_role: 'Cụm hành động' }, { chunk: '', meaning_vi: 'x' }],
      sentence_by_sentence_ideas_vi: ['i'],
      key_questions_to_ask_vi: ['q'],
    },
  });

  it('keeps builders whose chunks spell a sentence of the essay and splits off the final punctuation', () => {
    const two = [words.slice(0, mid).join(' '), words.slice(mid).join(' ') + end];
    const one = normalizeEssay(raw([builder([words.slice(0, 2).join(' '), words.slice(2, 4).join(' '), words.slice(4).join(' ') + end])]));
    expect(one.sentence_builders).toHaveLength(1);
    expect(one.sentence_builders![0].end).toBe(end);
    expect(one.sentence_builders![0].chunks.join(' ') + end).toBe(first);
    expect(normalizeEssay(raw([builder(two)])).sentence_builders).toEqual([]); // too few chunks
    expect(normalizeEssay(raw([builder([...words.slice(0, 3), 'extra', ...words.slice(3)])])).sentence_builders).toEqual([]);
    // Facts keep only anchor terms found in the essay; a fact with none is dropped; empty chunks go.
    expect(one.writing_studio).toMatchObject({ recommended_lines: 6, source_facts: [{ fact_vi: 'thật', english_anchor_terms: [words.slice(0, 3).join(' ')] }] });
    expect(one.writing_studio!.vocabulary_chunks_to_use).toHaveLength(1);
  });

  it('exports builders with their punctuation, and the export loads back unchanged', () => {
    const e = normalizeEssay(raw([builder([words.slice(0, 2).join(' '), words.slice(2, 4).join(' '), words.slice(4).join(' ') + end])]));
    const json = JSON.parse(toEssayJson(e));
    expect(json.sentence_builders[0].chunks.at(-1).endsWith(end)).toBe(true);
    const back = normalizeEssay(json);
    expect(back.sentence_builders).toEqual(e.sentence_builders);
    expect(back.writing_studio).toEqual(e.writing_studio);
  });

  it('spots target lemmas in a draft, including endings, and falls back to the essay vocabulary', () => {
    expect(usesLemma('Firms curbed costs last year.', 'curb costs')).toBe(true);
    expect(usesLemma('Firms cut costs.', 'curb costs')).toBe(false);
    expect(chunkCore('alter + [priorities / rules]')).toBe('alter');
    expect(chunkCore('reveal + [that + clause]')).toBe('reveal');
    expect(chunkCore('weigh the cost of')).toBe('weigh the cost of');
    expect(usesLemma('The vote revealed a split.', chunkCore('reveal + [that + clause]'))).toBe(true);
    expect(targetLemmas(essay).length).toBeGreaterThan(0);
  });

  it('saves the latest draft and feedback on the essay record', () => {
    const attempt = { draft: 'My text.', at: 'now', feedback: { overall_verdict: { cefr_estimate: 'C1', clarity_score_10: 8, summary_vi: 's' }, line_by_line_feedback: [], vocabulary_check: { used_well: [], missed_opportunities_vi: [] }, polished_model_version: { text: 't', key_upgrades_vi: [] }, next_micro_goal_vi: 'n' } };
    const d = recordWriting(emptyData(), essay, source, attempt);
    expect(d.history).toHaveLength(1);
    expect(d.history[0].writing).toEqual(attempt);
  });
});
