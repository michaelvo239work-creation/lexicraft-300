import { useEffect } from 'react';
import type { Essay, SessionResult, Source } from '../types';
import { CATEGORY_META } from '../types';
import type { PHighlight } from '../lib/essay';

interface Props {
  essay: Essay;
  source: Source;
  result: SessionResult;
  highlights: PHighlight[];
  onClose: () => void;
  onAgain: () => void;
  onCloze: () => void;
  onHistory: () => void;
  onNew: () => void;
}

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export default function CompletionModal({ essay, result, highlights, onClose, onAgain, onCloze, onHistory, onNew }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Session complete" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="check-badge" aria-hidden>
            ✓
          </div>
          <div>
            <h2>Essay typed. Nicely done.</h2>
            <p className="muted">
              {essay.title} · saved to your History Archive
            </p>
          </div>
        </div>

        <div className="modal-stats">
          <div>
            <strong>{result.wpm}</strong>
            <span>WPM</span>
          </div>
          <div>
            <strong>{result.accuracy}%</strong>
            <span>accuracy</span>
          </div>
          <div>
            <strong>{fmt(result.durationSec)}</strong>
            <span>time</span>
          </div>
          {result.mode === 'ghost' && (
            <div>
              <strong>{result.peeks}</strong>
              <span>peeks</span>
            </div>
          )}
        </div>

        <h3 className="side-h">Phrases you practised ({highlights.length})</h3>
        <ul className="learned">
          {highlights.map((h) => (
            <li key={h.id} className={`hl-${h.category}`}>
              <span className="learned-phrase">{h.phrase}</span>
              <span className="learned-cat">{CATEGORY_META[h.category].label}</span>
              <span className="learned-meaning">{h.meaning}</span>
            </li>
          ))}
          {highlights.length === 0 && <li className="muted">No highlighted phrases in this essay.</li>}
        </ul>

        <div className="modal-actions">
          <button className="btn primary" onClick={onCloze}>
            Take the cloze quiz
          </button>
          <button className="btn" onClick={onAgain}>
            Practise again
          </button>
          <button className="btn" onClick={onHistory}>
            History
          </button>
          <button className="btn" onClick={onNew}>
            New essay
          </button>
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
