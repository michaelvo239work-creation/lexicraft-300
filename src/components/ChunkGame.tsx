import { useMemo, useState, type DragEvent } from 'react';
import type { Essay } from '../types';
import { buildSentences, checkOrder, distractorsFor, shuffled, type Chunk, type GameSentence } from '../lib/chunks';

interface Props {
  essay: Essay;
  onFinish: (firstTry: number, total: number, hard: boolean) => void;
}

const bankFor = (s: GameSentence | undefined, hard: boolean) => (s ? shuffled([...s.chunks, ...(hard ? distractorsFor(s) : [])]) : []);

/** Rebuild each sentence from shuffled blocks: tap (or drag) a block to place it, tap it again to take it back. */
export default function ChunkGame({ essay, onFinish }: Props) {
  const sentences = useMemo(() => buildSentences(essay), [essay]);
  const [hard, setHard] = useState(false);
  const [i, setI] = useState(0);
  const [bank, setBank] = useState<Chunk[]>(() => bankFor(sentences[0], false));
  const [placed, setPlaced] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const [solved, setSolved] = useState<'yes' | 'shown' | null>(null);
  const [missed, setMissed] = useState(false);
  const [firstTry, setFirstTry] = useState(0);
  const [done, setDone] = useState(false);

  const s = sentences[i];
  if (!s) return <p className="empty">This essay has no sentences long enough to play with.</p>;

  const byId = new Map(bank.map((c) => [c.id, c]));
  const answer = placed.map((id) => byId.get(id)!).filter(Boolean);

  function load(index: number, isHard: boolean) {
    setI(index);
    setBank(bankFor(sentences[index], isHard));
    setPlaced([]);
    setMarks(null);
    setSolved(null);
    setMissed(false);
  }

  function restart(isHard = hard) {
    setHard(isHard);
    setFirstTry(0);
    setDone(false);
    load(0, isHard);
  }

  /** Put `id` before `beforeId`, or at the end. */
  function place(id: string, beforeId?: string) {
    if (solved || !byId.has(id)) return;
    setMarks(null);
    setPlaced((p) => {
      const rest = p.filter((x) => x !== id);
      const at = beforeId ? rest.indexOf(beforeId) : -1;
      rest.splice(at < 0 ? rest.length : at, 0, id);
      return rest;
    });
  }

  function remove(id: string) {
    if (solved) return;
    setMarks(null);
    setPlaced((p) => p.filter((x) => x !== id));
  }

  function check() {
    const result = checkOrder(answer, s.chunks);
    setMarks(result);
    if (answer.length === s.chunks.length && result.every(Boolean)) {
      setSolved('yes');
      if (!missed) setFirstTry((n) => n + 1);
    } else {
      setMissed(true);
    }
  }

  function reveal() {
    const used = new Set<string>();
    setPlaced(
      s.chunks.map((want) => {
        const hit = bank.find((c) => !c.distractor && c.text === want.text && !used.has(c.id))!;
        used.add(hit.id);
        return hit.id;
      }),
    );
    setMarks(null);
    setSolved('shown');
    setMissed(true);
  }

  function next() {
    if (i + 1 < sentences.length) load(i + 1, hard);
    else {
      setDone(true);
      onFinish(firstTry, sentences.length, hard);
    }
  }

  const drag = (id: string) => ({
    draggable: !solved,
    onDragStart: (e: DragEvent) => e.dataTransfer.setData('text/plain', id),
  });
  const drop = (beforeId?: string) => ({
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      place(e.dataTransfer.getData('text/plain'), beforeId);
    },
  });

  if (done) {
    return (
      <div className="card game-card center-text">
        <div className="vq-score">
          {firstTry}
          <span> / {sentences.length}</span>
        </div>
        <p className="lead">sentences rebuilt on the first try{hard ? ' (hard mode)' : ''}. Saved to your history.</p>
        <div className="row center-row">
          <button className="btn primary big" onClick={() => restart()}>
            Play again
          </button>
          {!hard && (
            <button className="btn big" onClick={() => restart(true)}>
              Try hard mode
            </button>
          )}
        </div>
      </div>
    );
  }

  const inBank = bank.filter((c) => !placed.includes(c.id));

  return (
    <div className="card game-card">
      <div className="game-top">
        <span className="vq-count">
          Sentence {i + 1} / {sentences.length}
        </span>
        <div className="vq-progress">
          <div style={{ width: `${((i + (solved ? 1 : 0)) / sentences.length) * 100}%` }} />
        </div>
        <label className="check">
          <input type="checkbox" checked={hard} onChange={(e) => restart(e.target.checked)} /> Hard mode
        </label>
      </div>
      <p className="muted small-text">
        Rebuild the sentence. Tap or drag the blocks{hard ? '; some blocks are traps and do not belong' : ''}.
      </p>

      <div className={`answer-line ${solved ? 'solved' : ''}`} aria-label="Your sentence" {...drop()}>
        {answer.length === 0 && <span className="muted">Your sentence appears here</span>}
        {answer.map((c, k) => (
          <button
            key={c.id}
            className={`chunk ${c.category ? `hl-${c.category}` : ''} ${marks && !marks[k] ? 'wrong' : ''}`}
            onClick={() => remove(c.id)}
            {...drag(c.id)}
            {...drop(c.id)}
          >
            {c.text}
          </button>
        ))}
        {s.end && answer.length > 0 && <span className="chunk-end">{s.end}</span>}
      </div>

      <div className="chunk-bank" aria-label="Available blocks">
        {inBank.map((c) => (
          <button key={c.id} className={`chunk ${c.category ? `hl-${c.category}` : ''}`} onClick={() => place(c.id)} {...drag(c.id)} disabled={!!solved}>
            {c.text}
          </button>
        ))}
      </div>

      {marks && !solved && (
        <p className="notice err" role="alert">
          {marks.every(Boolean) ? 'Correct so far: some blocks are still missing.' : 'The red blocks are in the wrong place. Tap one to take it back.'}
        </p>
      )}

      {solved && (
        <div className="game-notes" aria-live="polite">
          <strong>{solved === 'yes' ? 'Correct.' : 'Here is the sentence.'}</strong>
          <p className="game-sentence">{s.text}</p>
          {s.highlights.map((h) => (
            <p key={h.id} className={`note hl-${h.category}`}>
              <b>{h.phrase}</b>: {h.meaning} <span className="muted">{h.usage_tip}</span>
            </p>
          ))}
          {s.grammar.map((g, k) => (
            <p key={k} className="note grammar">
              <b>{g.pattern}</b>: {g.explanation}
            </p>
          ))}
        </div>
      )}

      <div className="row game-actions">
        {solved ? (
          <button className="btn primary big" onClick={next} autoFocus>
            {i + 1 < sentences.length ? 'Next sentence' : 'Finish'}
          </button>
        ) : (
          <>
            <button className="btn primary big" onClick={check} disabled={answer.length < s.chunks.length}>
              Check
            </button>
            <button className="btn big" onClick={() => { setPlaced([]); setMarks(null); }} disabled={answer.length === 0}>
              Clear
            </button>
            <button className="btn big ghost" onClick={reveal}>
              Show answer
            </button>
          </>
        )}
      </div>
    </div>
  );
}
