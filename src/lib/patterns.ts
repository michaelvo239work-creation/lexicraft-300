import type { Essay, GrammarStructure } from '../types';
import { prepareEssay } from './essay';

/** Old essays came with formulas like "[Subject] [verb] [object]"; they are no longer shown. */
export const isAbstractPattern = (pattern: string) =>
  // X / Y / Z placeholders, e.g. "If we are willing to X, Y will ..."
  /(^|[\s[+,])[XYZ]($|[\s\]+,.])/.test(pattern) ||
  /\bsubject\b|\[\s*(verb|actor|s|v)\b|\bS\s*\+\s*V\b|main clause|noun phrase|participle|independent clause|dependent clause|adverbial|gerund|infinitive/i.test(pattern);

const VIETNAMESE = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
/** Short Vietnamese notes nearly always carry at least one accented letter. */
export const isVietnamese = (text: string) => VIETNAMESE.test(text.normalize('NFC'));

/**
 * "Core writing verbs & patterns" for one essay: the patterns it was generated with, and for older essays
 * the verbs and collocations from its own vocabulary, each with the sentence that uses it.
 */
export function patternsFor(essay: Essay): GrammarStructure[] {
  const own = essay.grammar_structures.filter((g) => !isAbstractPattern(g.pattern));
  if (own.length && own.every((g) => isVietnamese(g.explanation))) return own;
  const { tokens, highlights } = prepareEssay(essay);
  const derived = highlights
    .filter((h) => h.category === 'verb' || h.category === 'collocation')
    .slice(0, 6)
    .map((h) => ({
      pattern: h.category === 'verb' ? `${(h.lemma || h.phrase).toLowerCase()} + [object]` : h.lemma || h.phrase,
      explanation: h.meaning,
      how_to_use: h.usage_tip,
      example_from_essay: tokens
        .filter((t) => t.sent === tokens[h.startTok].sent)
        .map((t) => t.text)
        .join(' '),
    }));
  return derived.length ? derived : own;
}
