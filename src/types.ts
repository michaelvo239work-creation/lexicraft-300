export type Category = 'collocation' | 'idiom' | 'syntactic_frame';

export interface Highlight {
  phrase: string;
  category: Category;
  meaning: string;
  usage_tip: string;
}

export interface EssayParagraph {
  paragraph_index: number;
  text: string;
  highlights: Highlight[];
}

export interface Essay {
  title: string;
  source_summary: string;
  word_count: number;
  paragraphs: EssayParagraph[];
}

export interface Source {
  kind: 'url' | 'text' | 'sample';
  value: string;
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
  /** Last modification (any change, including a cloze score); used to merge devices. Falls back to `date`. */
  updatedAt?: string;
}

export const CATEGORY_META: Record<Category, { label: string; blurb: string }> = {
  idiom: { label: 'Idiom / Phrasal verb', blurb: 'Idioms & phrasal verbs' },
  collocation: { label: 'Collocation', blurb: 'Academic / business collocations' },
  syntactic_frame: { label: 'Syntactic frame', blurb: 'Transitional & syntactic frames' },
};
