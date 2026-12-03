import { useEffect, useMemo, useState } from 'react';
import type { Essay, Mode, SessionResult, Source } from '../types';
import { CATEGORY_META } from '../types';
import { prepareEssay } from '../lib/essay';
import { applyInput, isComplete, parseTyped } from '../lib/typing';
import EssayView from './EssayView';
import TypingBox from './TypingBox';
import ClozeQuiz from './ClozeQuiz';
import CompletionModal from './CompletionModal';

interface Props {
  essay: Essay;
  source: Source;
  initialMode: Mode;
  onComplete: (result: SessionResult) => void;
  onClozeResult: (score: number, total: number) => void;
  onHistory: () => void;
  onNew: () => void;
}

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'shadow', label: 'Shadow', hint: 'Copy word-by-word with the essay in view' },
  { id: 'ghost', label: 'Ghost', hint: 'The sentence you are typing blurs: recall it' },
  { id: 'cloze', label: 'Cloze quiz', hint: 'Fill in the hidden collocations' },
];

export default function PracticeStudio({ essay, source, initialMode, onComplete, onClozeResult, onHistory, onNew }: Props) {
  const prepared = useMemo(() => prepareEssay(essay), [essay]);
  const { tokens, highlights } = prepared;
  const N = tokens.length;

  const [mode, setMode] = useState<Mode>(initialMode);
  const [typed, setTyped] = useState('');
  const [keys, setKeys] = useState(0);
  const [errs, setErrs] = useState(0);
  const [flash, setFlash] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [peekSent, setPeekSent] = useState<number | null>(null);
  const [peeks, setPeeks] = useState(0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const { committed, partial } = parseTyped(typed);
  const finished = endedAt !== null;
  const cursor = finished ? N : Math.min(committed, N);

  useEffect(() => {
    if (startedAt === null || finished) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [startedAt, finished]);

  const elapsedMs = startedAt === null ? 0 : (endedAt ?? now) - startedAt;
  const wpm = startedAt === null ? 0 : Math.round(cursor / Math.max(elapsedMs / 60000, 1 / 60));
  const accuracy = keys === 0 ? 100 : Math.max(0, Math.round(((keys - errs) / keys) * 100));

  /* Ghost mode: blur the active sentence once its first letter is typed. */
  const activeSent = cursor < N ? tokens[cursor].sent : -1;
  const sentenceStarted =
    partial.length > 0 || (cursor > 0 && cursor < N && tokens[cursor - 1].sent === activeSent);
  const blurSent = mode === 'ghost' && !finished && sentenceStarted && peekSent !== activeSent ? activeSent : -1;

  const current = finished ? undefined : highlights.find((h) => cursor >= h.startTok && cursor <= h.endTok);
  const remaining = highlights.filter((h) => h.startTok > cursor).length;

  function handleChange(value: string) {
    if (finished) return;
    const r = applyInput(typed, value, tokens);
    if (r.typed === typed && r.keys === 0) return;

    let began = startedAt;
    if (began === null && r.keys > 0) {
      began = Date.now();
      setStartedAt(began);
      setNow(began);
    }
    const totalKeys = keys + r.keys;
    const totalErrs = errs + r.errors;
    setTyped(r.typed);
    setKeys(totalKeys);
    setErrs(totalErrs);
    if (r.blocked) setFlash((f) => f + 1);

    if (isComplete(r.typed, tokens)) {
      const end = Date.now();
      const start = began ?? end;
      const res: SessionResult = {
        wpm: Math.round(N / Math.max((end - start) / 60000, 1 / 60)),
        accuracy: totalKeys === 0 ? 100 : Math.max(0, Math.round(((totalKeys - totalErrs) / totalKeys) * 100)),
        mode,
        durationSec: Math.max(1, Math.round((end - start) / 1000)),
        peeks,
      };
      setEndedAt(end);
      setResult(res);
      setModalOpen(true);
      onComplete(res);
    }
  }

  function restart() {
    setTyped('');
    setKeys(0);
    setErrs(0);
    setStartedAt(null);
    setEndedAt(null);
    setPeekSent(null);
    setPeeks(0);
    setResult(null);
    setModalOpen(false);
  }

  function switchMode(m: Mode) {
    setMode(m);
    setPeekSent(null);
  }

  const pct = N === 0 ? 0 : Math.round((cursor / N) * 100);

  return (
    <div className="studio">
      <div className="studio-head">
        <div>
          <h1 className="studio-title">{essay.title}</h1>
          {essay.source_summary && <p className="studio-sub">{essay.source_summary}</p>}
        </div>
        <div className="studio-controls">
          <div className="seg-toggle" role="tablist" aria-label="Practice mode">
            {MODES.map((m) => (
              <button
                key={m.id}
                role="tab"
                aria-selected={mode === m.id}
                className={mode === m.id ? 'on' : ''}
                title={m.hint}
                onClick={() => switchMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
          {mode !== 'cloze' && (
            <button className="btn ghost" onClick={restart}>
              Restart
            </button>
          )}
        </div>
      </div>

      <div className="legend">
        {(Object.keys(CATEGORY_META) as (keyof typeof CATEGORY_META)[]).map((c) => (
          <span key={c} className={`legend-item hl-${c}`}>
            <span className="swatch" /> {CATEGORY_META[c].blurb}
          </span>
        ))}
        <span className="legend-note">Hover or click a highlighted phrase for its meaning.</span>
      </div>

      {mode === 'cloze' ? (
        <ClozeQuiz essay={essay} onResult={onClozeResult} />
      ) : (
        <>
          <div className="split">
            <section className="pane essay-pane" aria-label="Annotated essay">
              <div className="pane-label">
                Model essay {mode === 'ghost' && <span className="tag">Ghost mode</span>}
              </div>
              <EssayView prepared={prepared} cursor={cursor} blurSent={blurSent} trackCursor={mode === 'shadow'} />
            </section>

            <section className="pane type-pane" aria-label="Typing area">
              <div className="pane-label">
                Your typing
                {mode === 'ghost' && (
                  <button className="btn small" disabled={blurSent < 0} onClick={() => { setPeekSent(activeSent); setPeeks((p) => p + 1); }}>
                    Peek{peeks > 0 ? ` (${peeks})` : ''}
                  </button>
                )}
              </div>

              {mode === 'shadow' && (
                <div className={`meaning-bar ${current ? `hl-${current.category} on` : ''}`} aria-live="polite">
                  {current ? (
                    <>
                      <span className="mb-cat">{CATEGORY_META[current.category].label}</span>
                      <strong className="mb-phrase">{current.phrase}</strong>
                      <span className="mb-meaning">{current.meaning}</span>
                    </>
                  ) : (
                    <span className="mb-idle">
                      {finished
                        ? 'Essay complete.'
                        : remaining > 0
                          ? `Meaning appears when you reach a highlighted phrase (${remaining} to go).`
                          : 'No more highlighted phrases: finish strong.'}
                    </span>
                  )}
                </div>
              )}

              <TypingBox typed={typed} tokens={tokens} disabled={finished} flash={flash} onChange={handleChange} />
              <p className="type-hint">
                Press <kbd>Space</kbd> after each word. A wrong word won't advance until fixed; Backspace works across words.
              </p>
            </section>
          </div>

          <footer className="metrics" aria-label="Live metrics">
            <div className="metric">
              <span className="m-val">
                {cursor} / {N}
              </span>
              <span className="m-lab">words</span>
            </div>
            <div className="metric">
              <span className="m-val">{accuracy}%</span>
              <span className="m-lab">accuracy</span>
            </div>
            <div className="metric">
              <span className="m-val">{wpm}</span>
              <span className="m-lab">WPM</span>
            </div>
            <div className="progress" aria-hidden>
              <div className="progress-bar" style={{ width: `${pct}%` }} />
            </div>
            {finished && (
              <button className="btn primary small" onClick={() => setModalOpen(true)}>
                Results
              </button>
            )}
          </footer>
        </>
      )}

      {modalOpen && result && (
        <CompletionModal
          essay={essay}
          source={source}
          result={result}
          highlights={highlights}
          onClose={() => setModalOpen(false)}
          onAgain={restart}
          onCloze={() => {
            setModalOpen(false);
            switchMode('cloze');
          }}
          onHistory={onHistory}
          onNew={onNew}
        />
      )}
    </div>
  );
}
