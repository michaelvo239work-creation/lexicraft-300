export type Category = 'verb' | 'noun' | 'collocation' | 'idiom' | 'syntactic_frame';

export interface Highlight {
  phrase: string;
  category: Category;
  meaning: string;
  usage_tip: string;
  /** Vocabulary-bank details; absent on essays saved before they existed. */
  lemma?: string;
  cefr_level?: string;
  source_bank?: string;
  example?: string;
}

export interface GrammarStructure {
  pattern: string;
  example_from_essay: string;
  explanation: string;
  how_to_use: string;
}

export interface EssayParagraph {
  index: number;
  text: string;
  highlights: Highlight[];
}

export interface Essay {
  title: string;
  source_summary: string;
  word_count: number;
  source_url: string;
  created_at: string;
  paragraphs: EssayParagraph[];
  /** Empty for essays generated before grammar notes existed. */
  grammar_structures: GrammarStructure[];
}

export interface Source {
  kind: 'url' | 'text' | 'sample';
  value: string;
}

/** A saved link or feed the learner generates essays from. */
export interface ConfiguredSource {
  id: string;
  name: string;
  url: string;
  type: 'url' | 'rss';
  category: string;
  updatedAt: string;
  /** Known to refuse automated readers. */
  blocked?: boolean;
}

export interface GameStats {
  /** Most sentences solved on the first try in one run. */
  best: number;
  total: number;
  plays: number;
  hardDone: boolean;
  completedAt: string;
}

export type Mode = 'shadow' | 'ghost' | 'cloze';

export interface SessionResult {
  wpm: number;
  accuracy: number;
  mode: Mode;
  durationSec: number;
  peeks: number;
}

export interface SessionRecord {
  /** Stable hash of the essay text: re-practising the same essay updates this record. */
  id: string;
  date: string;
  essay: Essay;
  source: Source;
  wpm: number;
  accuracy: number;
  bestWpm: number;
  bestAccuracy: number;
  attempts: number;
  mode: Mode;
  durationSec: number;
  peeks: number;
  cloze?: { score: number; total: number };
  game?: GameStats;
  /** Category of the configured source it came from. */
  topic?: string;
  /** Last modification (any change, including a cloze score); used to merge devices. Falls back to `date`. */
  updatedAt?: string;
}

export const CATEGORY_META: Record<Category, { label: string; blurb: string }> = {
  verb: { label: 'Verb', blurb: 'Verbs' },
  noun: { label: 'Noun', blurb: 'Nouns' },
  collocation: { label: 'Collocation', blurb: 'Collocations' },
  idiom: { label: 'Idiom', blurb: 'Idioms & phrasal verbs' },
  syntactic_frame: { label: 'Transition', blurb: 'Transitions & sentence frames' },
};

export interface Tombstones {
  sources: Record<string, string>;
  history: Record<string, string>;
}

/** Everything that syncs between devices. */
export interface AppData {
  sources: ConfiguredSource[];
  history: SessionRecord[];
  deleted: Tombstones;
}
