/**
 * The "essay + vocabulary_bank" JSON format. The model writes it, the app imports and exports it.
 *
 * { essay: { title, word_count, target_cefr, paragraphs: [string] },
 *   vocabulary_bank: [{ term, lemma, pos, cefr_level, source_bank, meaning_vi, usage_tip_vi (or the older writing_tip),
 *                       context_sentence, practice_example }],
 *   core_writing_verbs: [{ pattern, meaning_vi, usage_tip_vi, example }]   (or the older writing_patterns / grammar_structures)
 * }
 */
const str = (v) => String(v ?? '').trim();
const strs = (v, max = 12) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, max) : []);
const letters = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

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

/**
 * Sentence builders: kept only when the target sentence really is in the essay and its chunks, in order,
 * spell exactly that sentence. The last chunk loses its final punctuation, which is stored as `end`.
 */
export function cleanBuilders(raw, essayText) {
  const hay = letters(essayText);
  const out = [];
  for (const b of Array.isArray(raw) ? raw : []) {
    const target = plain(b?.target_sentence);
    const chunks = strs(b?.chunks, 8).map(plain);
    if (!target || chunks.length < 3 || chunks.length > 7) continue;
    if (letters(chunks.join(' ')) !== letters(target) || !hay.includes(letters(target))) continue;
    // A second pass over already-cleaned builders has no punctuation left on the chunk: keep the stored `end`.
    const onChunk = chunks[chunks.length - 1].match(/[.!?]+["')\]]*$/)?.[0] ?? '';
    if (onChunk) chunks[chunks.length - 1] = chunks[chunks.length - 1].slice(0, -onChunk.length);
    const end = onChunk || (/^[.!?]+["')\]]*$/.test(str(b?.end)) ? str(b.end) : '');
    if (chunks.some((c) => !c)) continue;
    const dc = b?.diagnostic_contrast ?? {};
    const sc = b?.sentence_combining ?? {};
    const ce = b?.creation_exercise ?? {};
    out.push({
      target_sentence: target,
      chunks,
      end,
      idea_flow_pattern: str(b?.idea_flow_pattern),
      slot_guide_vi: str(b?.slot_guide_vi),
      diagnostic_contrast: { clunky_before_example: str(dc.clunky_before_example), polished_after_example: str(dc.polished_after_example), fix_reason_vi: str(dc.fix_reason_vi) },
      sentence_combining: { kernel_sentences: strs(sc.kernel_sentences, 5), combined_model: str(sc.combined_model) },
      creation_exercise: { prompt_vi: str(ce.prompt_vi), starter_cues: strs(ce.starter_cues, 5), model_answer: str(ce.model_answer) },
    });
  }
  return out.slice(0, 6);
}

const SLOT_ROLES = ['Động từ chính', 'Động từ dẫn dữ liệu', 'Cụm hành động', 'Chủ thể'];

/**
 * The writing-studio brief, or undefined when the model gave none. Given the essay text, anchor terms that are not
 * in it are dropped, and so are facts left with none: a fact the learner cannot trace back to the essay is not shown.
 * Older essays carry target_c1_lemmas and structure_hints_vi instead of facts and chunks; they are kept.
 */
export function cleanStudio(raw, essayText) {
  if (!raw || typeof raw !== 'object') return undefined;
  const prompt = str(raw.writing_prompt_vi);
  if (!prompt) return undefined;
  const hay = essayText == null ? null : letters(essayText);
  const facts = (Array.isArray(raw.source_facts) ? raw.source_facts : [])
    .map((f) => ({
      fact_vi: str(f?.fact_vi),
      english_anchor_terms: strs(f?.english_anchor_terms, 4).map(plain).filter((t) => hay == null || hay.includes(letters(t))),
    }))
    .filter((f) => f.fact_vi && f.english_anchor_terms.length)
    .slice(0, 3);
  const chunks = (Array.isArray(raw.vocabulary_chunks_to_use) ? raw.vocabulary_chunks_to_use : [])
    .map((c) => ({ chunk: str(c?.chunk), meaning_vi: str(c?.meaning_vi), slot_role: SLOT_ROLES.includes(c?.slot_role) ? c.slot_role : '' }))
    .filter((c) => c.chunk)
    .slice(0, 8);
  return {
    writing_prompt_vi: prompt,
    source_facts: facts,
    recommended_lines: Math.min(12, Math.max(3, Math.round(Number(raw.recommended_lines)) || 5)),
    recommended_sentences: str(raw.recommended_sentences) || '4-5 sentences (about 80-110 words)',
    vocabulary_chunks_to_use: chunks,
    sentence_by_sentence_ideas_vi: strs(raw.sentence_by_sentence_ideas_vi, 6),
    key_questions_to_ask_vi: strs(raw.key_questions_to_ask_vi, 6),
    target_c1_lemmas: strs(raw.target_c1_lemmas, 8),
    structure_hints_vi: strs(raw.structure_hints_vi, 6),
  };
}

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
      usage_tip: str(v.usage_tip_vi) || str(v.writing_tip),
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
    grammar_structures: Array.isArray(raw.core_writing_verbs ?? raw.writing_patterns)
      ? (raw.core_writing_verbs ?? raw.writing_patterns).map((w) => ({ pattern: str(w?.pattern), example_from_essay: plain(w?.example), explanation: str(w?.meaning_vi), how_to_use: str(w?.usage_tip_vi) }))
      : raw.grammar_structures,
    sentence_builders: cleanBuilders(raw.sentence_builders, paragraphs.map((p) => p.text).join(' ')),
    writing_studio: cleanStudio(raw.writing_studio, paragraphs.map((p) => p.text).join(' ')),
  };
}
