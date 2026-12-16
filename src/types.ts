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

/** One essay sentence turned into four exercises: rebuild, diagnose, combine, create. */
export interface SentenceBuilder {
  target_sentence: string;
  chunks: string[];
  /** Sentence-final punctuation, shown after the answer line. */
  end: string;
  idea_flow_pattern: string;
  slot_guide_vi: string;
  diagnostic_contrast: { clunky_before_example: string; polished_after_example: string; fix_reason_vi: string };
  sentence_combining: { kernel_sentences: string[]; combined_model: string };
  creation_exercise: { prompt_vi: string; starter_cues: string[]; model_answer: string };
}

export interface SourceFact {
  fact_vi: string;
  english_anchor_terms: string[];
}

export interface VocabChunk {
  chunk: string;
  meaning_vi: string;
  slot_role: string;
}

export interface WritingStudioBrief {
  writing_prompt_vi: string;
  /** Facts from the essay the learner writes from, so nothing has to be invented. */
  source_facts: SourceFact[];
  recommended_lines: number;
  recommended_sentences: string;
  vocabulary_chunks_to_use: VocabChunk[];
  /** One Actor -> Action -> Impact cue per sentence. */
  sentence_by_sentence_ideas_vi: string[];
  key_questions_to_ask_vi: string[];
  /** Only on essays made before facts and chunks existed. */
  target_c1_lemmas: string[];
  structure_hints_vi: string[];
}

/** The editor's feedback on a learner's draft (see server/review.mjs). */
export interface WritingFeedback {
  overall_verdict: { cefr_estimate: string; clarity_score_10: number; summary_vi: string };
  line_by_line_feedback: {
    original_segment: string;
    status: 'strong' | 'needs_tightening' | 'grammar_or_punctuation_fix';
    issue_vi: string;
    principle_tag: string;
    suggested_revision: string;
  }[];
  vocabulary_check: { used_well: { term: string; feedback_vi: string }[]; missed_opportunities_vi: string[] };
  polished_model_version: { text: string; key_upgrades_vi: string[] };
  next_micro_goal_vi: string;
}

export interface WritingAttempt {
  draft: string;
  feedback: WritingFeedback;
  at: string;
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
  /** Absent on essays generated before the sentence lab and writing studio existed. */
  sentence_builders?: SentenceBuilder[];
  writing_studio?: WritingStudioBrief;
}

export interface Source {
  kind: 'url' | 'text' | 'sample' | 'ai';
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
  /** The latest piece the learner wrote for this essay, with the editor's feedback. */
  writing?: WritingAttempt;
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

export type ToolkitKind = 'verbs' | 'grammar' | 'core';

/** The learner's own rows for each Writing Toolkit list; a section is replaced as a whole when it syncs. */
export type ToolkitSection = ToolkitKind | 'drills';
export type Toolkit = Partial<Record<ToolkitSection, { items: object[]; updatedAt: string }>>;

export interface Tombstones {
  sources: Record<string, string>;
  history: Record<string, string>;
}

/** Everything that syncs between devices. */
export interface AppData {
  sources: ConfiguredSource[];
  history: SessionRecord[];
  deleted: Tombstones;
  toolkit: Toolkit;
}
