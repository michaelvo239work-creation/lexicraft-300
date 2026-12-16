import { useMemo, useRef, useState } from 'react';
import type { Essay, VocabChunk, WritingAttempt, WritingFeedback } from '../types';
import { reviewWriting, targetLemmas } from '../lib/api';
import { essayId } from '../lib/storage';
import { sameSentence } from '../lib/toolkit';

interface Props {
  essay: Essay;
  saved?: WritingAttempt;
  onSubmitted: (attempt: WritingAttempt) => void;
}

const MIN_WORDS = 15;
/** The self-check appears once there is a draft worth checking. */
const SELF_CHECK_WORDS = 25;
const DEFAULT_IDEAS = [
  'Dòng 1–2 (Mở & Chốt ý): nêu luận điểm chính bằng câu ngắn, có chủ thể rõ.',
  'Dòng 3–4 (Phân tích & Bằng chứng): đưa số liệu hoặc nguyên nhân cụ thể, dùng động từ mạnh thay vì danh từ hóa.',
  'Dòng 5–6 (Hệ quả / Kết): chốt tác động thực tế hoặc bước tiếp theo, tránh câu hô hào sáo rỗng.',
];
const DEFAULT_QUESTIONS = [
  'Ai đang thực sự tạo ra sự thay đổi trong câu này, và tôi đã đặt họ làm chủ ngữ chưa?',
  'Có cụm nào biến động từ thành danh từ dài dòng (make a decision, conduct an analysis) không?',
  'Có câu nào quá dài hoặc nối bằng dấu phẩy sai (comma splice) cần tách ra không?',
];

const draftKey = (essay: Essay) => `lexicraft300.draft.${essayId(essay)}`;
const wordsOf = (s: string) => (s.match(/\S+/g) ?? []).length;
const sentencesOf = (s: string) => (s.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? []).filter((x) => x.trim()).length;

/** Whether a target lemma shows up in the draft (a shared stem is enough, so "curbs" counts for "curb"). */
export function usesLemma(draft: string, lemma: string): boolean {
  const d = draft.toLowerCase();
  const l = lemma.toLowerCase().trim();
  if (!l) return false;
  if (d.includes(l)) return true;
  return l.split(/\s+/).every((w) => d.includes(w.length > 5 ? w.slice(0, w.length - 2) : w));
}

/** The word to type for a chunk: "alter + [priorities / rules]" -> "alter". */
export const chunkCore = (chunk: string) => chunk.split(/[+[(]/)[0].trim().toLowerCase() || chunk.toLowerCase();

/** Write a paragraph of your own after typing and chunking, then get an editor's feedback on it. */
export default function WritingStudio({ essay, saved, onSubmitted }: Props) {
  const brief = essay.writing_studio;
  const facts = brief?.source_facts ?? [];
  const chunks: VocabChunk[] = useMemo(
    () =>
      brief?.vocabulary_chunks_to_use.length
        ? brief.vocabulary_chunks_to_use
        : (brief?.target_c1_lemmas.length ? brief.target_c1_lemmas : targetLemmas(essay)).map((chunk) => ({ chunk, meaning_vi: '', slot_role: '' })),
    [brief, essay],
  );
  const ideas = brief?.sentence_by_sentence_ideas_vi.length ? brief.sentence_by_sentence_ideas_vi : brief?.structure_hints_vi.length ? brief.structure_hints_vi : DEFAULT_IDEAS;
  const questions = brief?.key_questions_to_ask_vi.length ? brief.key_questions_to_ask_vi : DEFAULT_QUESTIONS;

  const box = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(() => {
    try {
      return localStorage.getItem(draftKey(essay)) ?? saved?.draft ?? '';
    } catch {
      return saved?.draft ?? '';
    }
  });
  const [feedback, setFeedback] = useState<WritingFeedback | null>(saved?.feedback ?? null);
  // A new review asks for the 1-sentence drill first; feedback reopened from history does not.
  const [drillDone, setDrillDone] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const words = wordsOf(draft);
  const lines = draft.split(/\n/).filter((l) => l.trim()).length;

  function edit(value: string) {
    setDraft(value);
    try {
      localStorage.setItem(draftKey(essay), value);
    } catch {
      /* storage full: the draft stays in memory */
    }
  }

  /** Put an anchor term from the facts where the cursor is. */
  function insert(term: string) {
    const el = box.current;
    if (!el || busy) return;
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? start;
    const before = draft.slice(0, start);
    const after = draft.slice(end);
    const text = (before && !/\s$/.test(before) ? ' ' : '') + term + (after && !/^[\s.,;:!?]/.test(after) ? ' ' : '');
    edit(before + text + after);
    const at = before.length + text.length;
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(at, at);
    }, 0);
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const fb = await reviewWriting(draft.trim(), essay);
      setFeedback(fb);
      setDrillDone(!drillTarget(fb));
      onSubmitted({ draft: draft.trim(), feedback: fb, at: new Date().toISOString() });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not get feedback.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card studio-write">
      <h2 className="h2">Writing Studio</h2>
      <p className="write-prompt">{brief?.writing_prompt_vi || `Viết một đoạn phân tích ngắn về chủ đề “${essay.title}” bằng lời của bạn, dựa trên những gì bạn vừa gõ và ghép.`}</p>
      <p className="muted small-text">Mục tiêu: {brief?.recommended_lines ?? 5} dòng · {brief?.recommended_sentences ?? '4-5 sentences (about 80-110 words)'}</p>

      {facts.length > 0 && (
        <section className="facts-card" aria-label="Source facts and data">
          <h3 className="side-h">Source Facts &amp; Data</h3>
          <ul>
            {facts.map((f, k) => (
              <li key={k}>
                <span>{f.fact_vi}</span>
                <span className="anchor-row">
                  {f.english_anchor_terms.map((t) => (
                    <button key={t} className="anchor" title="Click to put this at your cursor" onClick={() => insert(t)} disabled={busy}>
                      {t}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="ideas-card" aria-label="Sentence by sentence ideas">
        <h3 className="side-h">Ý cho từng câu</h3>
        <ol>
          {ideas.map((idea) => (
            <li key={idea}>{idea}</li>
          ))}
        </ol>
      </section>

      {chunks.length > 0 && (
        <div className="chunk-chips" aria-label="C1 chunks to use">
          {chunks.map((c) => {
            const used = usesLemma(draft, chunkCore(c.chunk));
            return (
              <span key={c.chunk} className={`vchip ${used ? 'used' : ''}`} title={c.meaning_vi || undefined}>
                <span className="vchip-main">
                  {used ? '✓ ' : ''}
                  {c.chunk}
                  {c.slot_role && <em className="role">{c.slot_role}</em>}
                </span>
                {c.meaning_vi && <small>{c.meaning_vi}</small>}
              </span>
            );
          })}
        </div>
      )}

      <textarea
        ref={box}
        className="write-box"
        rows={9}
        value={draft}
        onChange={(e) => edit(e.target.value)}
        placeholder="Write your paragraph here…"
        aria-label="Your draft"
        spellCheck
        disabled={busy}
      />

      {words >= SELF_CHECK_WORDS && (
        <details className="selfcheck" open>
          <summary>Pre-Submit Self-Check</summary>
          <ul>
            {questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="row write-actions">
        <span className="muted small-text">
          {words} words · {sentencesOf(draft)} sentences · {lines} lines
        </span>
        <button className="btn primary big" onClick={submit} disabled={busy || words < MIN_WORDS || !drillDone}>
          {busy ? 'Reading your draft…' : feedback ? 'Submit again' : 'Submit'}
        </button>
      </div>
      {words < MIN_WORDS && <p className="muted small-text">Write at least {MIN_WORDS} words to submit.</p>}
      {!drillDone && <p className="muted small-text">Làm xong 1-Sentence Drill bên dưới (hoặc bấm Bỏ qua) để nộp lại.</p>}
      {error && (
        <p className="notice err" role="alert">
          {error}
        </p>
      )}

      {feedback && <FeedbackView key={JSON.stringify(feedback.overall_verdict) + feedback.polished_model_version.text} feedback={feedback} onUse={edit} drillDone={drillDone} onDrillDone={() => setDrillDone(true)} />}
    </div>
  );
}

const STATUS_LABEL = { strong: 'Strong', needs_tightening: 'Tighten', grammar_or_punctuation_fix: 'Fix' } as const;

/** The sentence to retype: the first suggested fix, else the first sentence of the model rewrite. */
export function drillTarget(f: WritingFeedback): string {
  const fixLine = f.line_by_line_feedback.find((l) => l.status !== 'strong' && l.suggested_revision);
  return fixLine?.suggested_revision || f.polished_model_version.text.match(/[^.!?]+[.!?]+(?=\s|$)/)?.[0].trim() || '';
}

function Drill({ target, onDone }: { target: string; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [own, setOwn] = useState('');
  const [finished, setFinished] = useState(false);
  const copied = sameSentence(typed, target);
  const ownOk = wordsOf(own) >= 4 && !sameSentence(own, target);
  const noPaste = { onPaste: (e: React.SyntheticEvent) => e.preventDefault(), onDrop: (e: React.SyntheticEvent) => e.preventDefault() };

  return (
    <section className="drill-box" aria-label="1-sentence drill">
      <h3>1-Sentence Drill (Gõ lại để nhớ)</h3>
      <p className="drill-target">{target}</p>
      <label className="drill-label" htmlFor="drill-copy">
        1. Gõ lại câu trên bằng tay {copied && '✓'}
      </label>
      <textarea id="drill-copy" className="lab-input" rows={2} value={typed} onChange={(e) => setTyped(e.target.value)} disabled={copied || finished} spellCheck={false} autoCapitalize="off" autoCorrect="off" {...noPaste} />
      {copied && (
        <>
          <label className="drill-label" htmlFor="drill-own">
            2. Viết 1 câu ngắn của riêng bạn theo cùng kiểu {finished && '✓'}
          </label>
          <textarea id="drill-own" className="lab-input" rows={2} value={own} onChange={(e) => setOwn(e.target.value)} disabled={finished} spellCheck {...noPaste} />
        </>
      )}
      {finished ? (
        <p className="drill-ok">Xong. Bạn có thể sửa bài và nộp lại.</p>
      ) : (
        <div className="row">
          {copied && (
            <button className="btn primary" disabled={!ownOk} onClick={() => { setFinished(true); onDone(); }}>
              Hoàn thành
            </button>
          )}
          <button className="btn ghost small" onClick={onDone}>
            Bỏ qua
          </button>
        </div>
      )}
    </section>
  );
}

interface FeedbackProps {
  feedback: WritingFeedback;
  onUse: (text: string) => void;
  drillDone: boolean;
  onDrillDone: () => void;
}

function FeedbackView({ feedback: f, onUse, drillDone, onDrillDone }: FeedbackProps) {
  const target = drillTarget(f);
  const v = f.overall_verdict;
  return (
    <div className="feedback" aria-live="polite">
      <div className="fb-verdict">
        <div className="fb-score">
          {v.clarity_score_10}
          <span>/10</span>
        </div>
        <div>
          <strong>Level: {v.cefr_estimate}</strong>
          <p>{v.summary_vi}</p>
        </div>
      </div>

      {f.line_by_line_feedback.length > 0 && (
        <>
          <h3 className="side-h">Từng câu</h3>
          <ul className="fb-lines">
            {f.line_by_line_feedback.map((l, k) => (
              <li key={k} className={`fb-${l.status}`}>
                <div className="fb-head">
                  <span className="tag">{STATUS_LABEL[l.status]}</span>
                  {l.principle_tag && <span className="muted small-text">{l.principle_tag}</span>}
                </div>
                <p className="fb-orig">{l.original_segment}</p>
                {l.issue_vi && <p>{l.issue_vi}</p>}
                {l.status !== 'strong' && l.suggested_revision && (
                  <p className="fb-fix">
                    <b>→</b> {l.suggested_revision}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {(f.vocabulary_check.used_well.length > 0 || f.vocabulary_check.missed_opportunities_vi.length > 0) && (
        <>
          <h3 className="side-h">Cụm C1</h3>
          <ul className="fb-vocab">
            {f.vocabulary_check.used_well.map((u) => (
              <li key={u.term}>
                <b>{u.term}</b>: {u.feedback_vi}
              </li>
            ))}
            {f.vocabulary_check.missed_opportunities_vi.map((m) => (
              <li key={m} className="muted">
                {m}
              </li>
            ))}
          </ul>
        </>
      )}

      {f.polished_model_version.text && (
        <>
          <h3 className="side-h">Bản đã gọt</h3>
          <p className="fb-model">{f.polished_model_version.text}</p>
          {f.polished_model_version.key_upgrades_vi.length > 0 && (
            <ul>
              {f.polished_model_version.key_upgrades_vi.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          )}
          <button className="btn small" onClick={() => onUse(f.polished_model_version.text)} disabled={!drillDone}>
            Use as my new draft
          </button>
        </>
      )}

      {target && <Drill target={target} onDone={onDrillDone} />}

      {f.next_micro_goal_vi && (
        <p className="fb-goal">
          <b>Mục tiêu lần sau:</b> {f.next_micro_goal_vi}
        </p>
      )}
    </div>
  );
}
