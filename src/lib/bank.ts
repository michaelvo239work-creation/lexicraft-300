import type { Category, SessionRecord } from '../types';

export interface BankPhrase {
  phrase: string;
  category: Category;
  meaning: string;
  usage_tip: string;
  titles: string[];
  date: string;
}

export interface BankGrammar {
  pattern: string;
  example: string;
  explanation: string;
  how_to_use: string;
  titles: string[];
  date: string;
}

/** Everything learned across all saved essays, one entry per phrase / pattern. */
export function buildBank(history: SessionRecord[]): { phrases: BankPhrase[]; grammar: BankGrammar[] } {
  const phrases = new Map<string, BankPhrase>();
  const grammar = new Map<string, BankGrammar>();
  // history is newest first, so the first sighting is the most recent definition
  for (const r of history) {
    const title = r.essay.title;
    const addTitle = (t: string[]) => {
      if (!t.includes(title)) t.push(title);
    };
    for (const p of r.essay.paragraphs) {
      for (const h of p.highlights) {
        const k = h.phrase.toLowerCase();
        const hit = phrases.get(k);
        if (hit) addTitle(hit.titles);
        else phrases.set(k, { ...h, titles: [title], date: r.date });
      }
    }
    for (const g of r.essay.grammar_structures) {
      const k = g.pattern.toLowerCase();
      const hit = grammar.get(k);
      if (hit) addTitle(hit.titles);
      else
        grammar.set(k, {
          pattern: g.pattern,
          example: g.example_from_essay,
          explanation: g.explanation,
          how_to_use: g.how_to_use,
          titles: [title],
          date: r.date,
        });
    }
  }
  return {
    phrases: [...phrases.values()].sort((a, b) => a.phrase.localeCompare(b.phrase)),
    grammar: [...grammar.values()].sort((a, b) => a.pattern.localeCompare(b.pattern)),
  };
}
