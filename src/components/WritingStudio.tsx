import { useMemo, useState } from 'react';
import type { Essay, WritingAttempt, WritingFeedback } from '../types';
import { reviewWriting, targetLemmas } from '../lib/api';
import { essayId } from '../lib/storage';

interface Props {
  essay: Essay;
  saved?: WritingAttempt;
  onSubmitted: (attempt: WritingAttempt) => void;
}

const MIN_WORDS = 15;
const DEFAULT_HINTS = [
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

/** Write a paragraph of your own after typing and chunking, then get an editor's feedback on it. */
export default function WritingStudio({ essay, saved, onSubmitted }: Props) {
  const brief = essay.writing_studio;
  const lemmas = useMemo(() => (brief?.target_c1_lemmas.length ? brief.target_c1_lemmas : targetLemmas(essay)), [brief, essay]);
  const [draft, setDraft] = useState(() => {
    try {
      return localStorage.getItem(draftKey(essay)) ?? saved?.draft ?? '';
    } catch {
      return saved?.draft ?? '';
    }
  });
  const [feedback, setFeedback] = useState<WritingFeedback | null>(saved?.feedback ?? null);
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

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const fb = await reviewWriting(draft.trim(), essay);
      setFeedback(fb);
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
      <p className="muted small-text">Mục tiêu: {brief?.recommended_lines ?? 6} dòng · {brief?.recommended_sentences ?? '4-6 sentences (about 80-120 words)'}</p>

      {lemmas.length > 0 && (
        <div className="write-lemmas" aria-label="Target vocabulary">
          <span className="muted small-text">Từ nên dùng:</span>
          {lemmas.map((l) => (
            <span key={l} className={`tag ${usesLemma(draft, l) ? 'done' : ''}`}>
              {usesLemma(draft, l) ? '✓ ' : ''}
              {l}
            </span>
          ))}
        </div>
      )}

      <details className="write-hints">
        <summary>Gợi ý cấu trúc &amp; câu hỏi tự kiểm tra</summary>
        <ul>
          {(brief?.structure_hints_vi.length ? brief.structure_hints_vi : DEFAULT_HINTS).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <ul>
          {(brief?.key_questions_to_ask_vi.length ? brief.key_questions_to_ask_vi : DEFAULT_QUESTIONS).map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      </details>

      <textarea
        className="write-box"
        rows={9}
        value={draft}
        onChange={(e) => edit(e.target.value)}
        placeholder="Write your paragraph here…"
        aria-label="Your draft"
        spellCheck
        disabled={busy}
      />
      <div className="row write-actions">
        <span className="muted small-text">
          {words} words · {sentencesOf(draft)} sentences · {lines} lines
        </span>
        <button className="btn primary big" onClick={submit} disabled={busy || words < MIN_WORDS}>
          {busy ? 'Reading your draft…' : feedback ? 'Submit again' : 'Submit'}
        </button>
      </div>
      {words < MIN_WORDS && <p className="muted small-text">Write at least {MIN_WORDS} words to submit.</p>}
      {error && (
        <p className="notice err" role="alert">
          {error}
        </p>
      )}

      {feedback && <FeedbackView feedback={feedback} onUse={edit} />}
    </div>
  );
}

const STATUS_LABEL = { strong: 'Strong', needs_tightening: 'Tighten', grammar_or_punctuation_fix: 'Fix' } as const;

function FeedbackView({ feedback: f, onUse }: { feedback: WritingFeedback; onUse: (text: string) => void }) {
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
          <h3 className="side-h">Từ vựng C1</h3>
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
          <button className="btn small" onClick={() => onUse(f.polished_model_version.text)}>
            Use as my new draft
          </button>
        </>
      )}

      {f.next_micro_goal_vi && (
        <p className="fb-goal">
          <b>Mục tiêu lần sau:</b> {f.next_micro_goal_vi}
        </p>
      )}
    </div>
  );
}
