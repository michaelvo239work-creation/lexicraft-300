import { useMemo, useState } from 'react';
import type { Essay } from '../types';
import { CATEGORY_META } from '../types';
import { prepareEssay } from '../lib/essay';

interface Props {
  essay: Essay;
  onResult: (score: number, total: number) => void;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[.,;:!?"]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Fill-in-the-blanks review: every highlighted phrase is hidden. */
export default function ClozeQuiz({ essay, onResult }: Props) {
  const prepared = useMemo(() => prepareEssay(essay), [essay]);
  const { paras, highlights } = prepared;
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [hints, setHints] = useState(true);

  const isRight = (id: number) => norm(answers[id] ?? '') === norm(highlights[id].phrase);
  const score = highlights.filter((h) => isRight(h.id)).length;

  const check = () => {
    setChecked(true);
    onResult(score, highlights.length);
  };
  const reset = () => {
    setAnswers({});
    setChecked(false);
    setRevealed(false);
  };

  if (highlights.length === 0) {
    return <p className="empty">This essay has no highlighted phrases to quiz on.</p>;
  }

  return (
    <div className="cloze">
      <div className="cloze-main pane">
        <h2 className="essay-title">{essay.title}</h2>
        {essay.paragraphs.map((_, pi) => {
          const emitted = new Set<number>();
          return (
            <p key={pi} className="essay-p">
              {paras[pi].segs.map((s, si) => {
                if (s.hl < 0) return <span key={si}>{s.text}</span>;
                if (emitted.has(s.hl)) return null;
                emitted.add(s.hl);
                const h = highlights[s.hl];
                const state = checked || revealed ? (isRight(h.id) ? 'right' : 'wrong') : '';
                const hintText = hints
                  ? h.phrase
                      .split(' ')
                      .map((w) => w[0] + '_'.repeat(Math.max(0, w.length - 1)))
                      .join(' ')
                  : '';
                return (
                  <span key={si} className={`blank hl-${h.category} ${state}`}>
                    <span className="blank-n">{h.id + 1}</span>
                    <input
                      value={revealed ? h.phrase : (answers[h.id] ?? '')}
                      readOnly={revealed}
                      placeholder={hintText}
                      style={{ width: `${Math.max(8, h.phrase.length + 1)}ch` }}
                      onChange={(e) => {
                        setChecked(false);
                        setAnswers((a) => ({ ...a, [h.id]: e.target.value }));
                      }}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-label={`Blank ${h.id + 1}`}
                    />
                    {checked && !revealed && !isRight(h.id) && <span className="blank-ans">{h.phrase}</span>}
                  </span>
                );
              })}
            </p>
          );
        })}
      </div>

      <aside className="cloze-side pane">
        <div className="cloze-actions">
          <button className="btn primary" onClick={check} disabled={revealed}>
            Check answers
          </button>
          <button className="btn" onClick={() => setRevealed(true)}>
            Reveal all
          </button>
          <button className="btn ghost" onClick={reset}>
            Reset
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={hints} onChange={(e) => setHints(e.target.checked)} /> Show first-letter hints
        </label>
        {checked && (
          <div className="score">
            Score <strong>{score}</strong> / {highlights.length}
          </div>
        )}
        <h3 className="side-h">Clues</h3>
        <ol className="clues">
          {highlights.map((h) => (
            <li key={h.id} className={`clue hl-${h.category}`}>
              <span className="clue-n">{h.id + 1}</span>
              <div>
                <div className="clue-cat">{CATEGORY_META[h.category].label}</div>
                <div>{h.meaning}</div>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
