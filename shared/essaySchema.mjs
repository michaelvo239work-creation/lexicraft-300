/**
 * The "essay + vocabulary_bank" JSON format. The model writes it, the app imports and exports it.
 *
 * { essay: { title, word_count, target_cefr, paragraphs: [string] },
 *   vocabulary_bank: [{ term, lemma, pos, cefr_level, source_bank, meaning_vi, writing_tip,
 *                       context_sentence, practice_example }] }
 */
const str = (v) => String(v ?? '').trim();

/** Punctuation clean-up shared with the browser, so quote or dash style never breaks a match. */
export const plain = (s) =>
  String(s ?? '')
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\s+\u2013\s+/g, '\u2014')
    .replace(/\u2013/g, '-')
    .replace(/\s*\u2014\s*/g, '\u2014')
    .replace(/\s+/g, ' ')
    .trim();

export const isVocabFormat = (raw) => Boolean(raw && typeof raw === 'object' && Array.isArray(raw.essay?.paragraphs));

/** Convert to the app's essay shape: each term becomes a highlight on the first paragraph that contains it. */
export function fromVocabFormat(raw) {
  const paragraphs = raw.essay.paragraphs.map((p) => ({ text: plain(typeof p === 'string' ? p : p?.text), highlights: [] }));
  for (const v of Array.isArray(raw.vocabulary_bank) ? raw.vocabulary_bank : []) {
    const term = plain(v?.term).replace(/[.,;:!?]+$/, '');
    if (!term) continue;
    const needle = term.toLowerCase();
    const home = paragraphs.find((p) => p.text.includes(term)) ?? paragraphs.find((p) => p.text.toLowerCase().includes(needle));
    home?.highlights.push({
      phrase: term,
      category: str(v.pos),
      meaning: str(v.meaning_vi),
      usage_tip: str(v.writing_tip),
      lemma: str(v.lemma),
      cefr_level: str(v.cefr_level),
      source_bank: str(v.source_bank),
      example: str(v.practice_example),
    });
  }
  return {
    title: str(raw.essay.title),
    source_summary: str(raw.source_summary),
    source_url: str(raw.source_url),
    created_at: str(raw.created_at),
    paragraphs,
    grammar_structures: raw.grammar_structures,
  };
}
