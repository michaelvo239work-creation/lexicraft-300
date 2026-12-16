import type { Essay, SessionRecord } from '../types';
import { prepareEssay } from './essay';
import { toCsv } from './csv';

/** One vocabulary item in the import/export format. */
export interface VocabItem {
  term: string;
  lemma: string;
  pos: 'verb' | 'noun' | 'collocation' | 'transition';
  cefr_level: string;
  source_bank: string;
  meaning_vi: string;
  writing_tip: string;
  context_sentence: string;
  practice_example: string;
}

export function vocabularyOf(essay: Essay): VocabItem[] {
  const { tokens, highlights } = prepareEssay(essay);
  return highlights.map((h) => ({
    term: h.phrase,
    lemma: h.lemma || h.phrase.toLowerCase(),
    pos: h.category === 'verb' || h.category === 'noun' ? h.category : h.category === 'syntactic_frame' ? 'transition' : 'collocation',
    cefr_level: h.cefr_level ?? '',
    source_bank: h.source_bank ?? '',
    meaning_vi: h.meaning,
    writing_tip: h.usage_tip,
    context_sentence: tokens
      .filter((t) => t.sent === tokens[h.startTok].sent)
      .map((t) => t.text)
      .join(' '),
    practice_example: h.example ?? '',
  }));
}

export const toEssayJson = (essay: Essay) =>
  JSON.stringify(
    {
      essay: { title: essay.title, word_count: essay.word_count, target_cefr: 'C1', paragraphs: essay.paragraphs.map((p) => p.text) },
      vocabulary_bank: vocabularyOf(essay),
      core_writing_verbs: essay.grammar_structures.map((g) => ({ pattern: g.pattern, meaning_vi: g.explanation, usage_tip_vi: g.how_to_use, example: g.example_from_essay })),
      sentence_builders: (essay.sentence_builders ?? []).map(({ end, chunks, ...b }) => ({
        ...b,
        chunks: chunks.map((c, i) => (i === chunks.length - 1 ? c + end : c)),
      })),
      ...(essay.writing_studio ? { writing_studio: essay.writing_studio } : {}),
    },
    null,
    2,
  );

/** Every saved term once, newest essay first. */
export function allVocabulary(history: SessionRecord[]): (VocabItem & { essay: string })[] {
  const seen = new Map<string, VocabItem & { essay: string }>();
  for (const r of history) {
    for (const v of vocabularyOf(r.essay)) {
      const key = v.term.toLowerCase();
      if (!seen.has(key)) seen.set(key, { ...v, essay: r.essay.title });
    }
  }
  return [...seen.values()];
}

const COLUMNS = ['term', 'lemma', 'pos', 'cefr_level', 'source_bank', 'meaning_vi', 'writing_tip', 'context_sentence', 'practice_example', 'essay'] as const;

export const vocabularyCsv = (items: (VocabItem & { essay: string })[]) => toCsv([[...COLUMNS], ...items.map((v) => COLUMNS.map((c) => v[c]))]);

const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\t\r\n]+/g, ' ');

/** Tab-separated file for Anki's File > Import: front = term, back = meaning, tip and examples. */
export function vocabularyAnki(items: VocabItem[]): string {
  const cards = items.map((v) =>
    [
      html(v.term),
      [v.meaning_vi, v.writing_tip, v.context_sentence, v.practice_example].filter(Boolean).map(html).join('<br>'),
      ['lexicraft', v.pos, v.cefr_level].filter(Boolean).join(' '),
    ].join('\t'),
  );
  return ['#separator:tab', '#html:true', '#tags column:3', ...cards].join('\n');
}
