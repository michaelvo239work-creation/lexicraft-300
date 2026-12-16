import { useMemo, useState } from 'react';
import type { Essay, SentenceBuilder } from '../types';
import { checkOrder, shuffled, type Chunk } from '../lib/chunks';
import { isAbstractPattern } from '../lib/patterns';

/** Four exercises per essay sentence: rebuild it, see a before/after fix, combine short facts, write a new one. */
export default function SentenceLab({ essay }: { essay: Essay }) {
  const builders = essay.sentence_builders ?? [];
  const [i, setI] = useState(0);
  const [done, setDone] = useState<Set<number>>(new Set());

  if (builders.length === 0) {
    return (
      <div className="card">
        <h2 className="h2">No sentence exercises for this essay</h2>
        <p className="muted">
          Essays made before this feature have none. Open History Archive and choose “Rewrite in clear English” to get a new version with all four exercises.
        </p>
      </div>
    );
  }

  return (
    <div className="card lab">
      <div className="lab-nav" role="tablist" aria-label="Sentence">
        {builders.map((_, k) => (
          <button key={k} role="tab" aria-selected={i === k} className={`chip ${i === k ? 'on' : ''}`} onClick={() => setI(k)}>
            {done.has(k) ? '✓ ' : ''}Sentence {k + 1}
          </button>
        ))}
      </div>
      <BuilderCard
        key={i}
        builder={builders[i]}
        last={i === builders.length - 1}
        onSolved={() => setDone((d) => new Set(d).add(i))}
        onNext={() => setI((n) => Math.min(n + 1, builders.length - 1))}
      />
    </div>
  );
}

function BuilderCard({ builder: b, last, onSolved, onNext }: { builder: SentenceBuilder; last: boolean; onSolved: () => void; onNext: () => void }) {
  const chunks: Chunk[] = useMemo(() => b.chunks.map((text, k) => ({ id: `b${k}`, text })), [b]);
  const [bank] = useState(() => shuffled(chunks));
  const [placed, setPlaced] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const [solved, setSolved] = useState<'yes' | 'shown' | null>(null);

  const byId = new Map(bank.map((c) => [c.id, c]));
  const answer = placed.map((id) => byId.get(id)!).filter(Boolean);

  function check() {
    const r = checkOrder(answer, chunks);
    setMarks(r);
    if (answer.length === chunks.length && r.every(Boolean)) {
      setSolved('yes');
      onSolved();
    }
  }

  function reveal() {
    setPlaced(chunks.map((c) => c.id));
    setMarks(null);
    setSolved('shown');
    onSolved();
  }

  return (
    <div className="lab-body">
      <section className="lab-step">
        <h3 className="side-h">1 · Rebuild the sentence</h3>
        <div className={`answer-line ${solved ? 'solved' : ''}`} aria-label="Your sentence">
          {answer.length === 0 && <span className="muted">Tap the blocks in order</span>}
          {answer.map((c, k) => (
            <button
              key={c.id}
              className={`chunk ${marks && !marks[k] ? 'wrong' : ''}`}
              disabled={!!solved}
              onClick={() => {
                setMarks(null);
                setPlaced((p) => p.filter((x) => x !== c.id));
              }}
            >
              {c.text}
            </button>
          ))}
          {b.end && answer.length > 0 && <span className="chunk-end">{b.end}</span>}
        </div>
        <div className="chunk-bank" aria-label="Available blocks">
          {bank
            .filter((c) => !placed.includes(c.id))
            .map((c) => (
              <button
                key={c.id}
                className="chunk"
                disabled={!!solved}
                onClick={() => {
                  setMarks(null);
                  setPlaced((p) => [...p, c.id]);
                }}
              >
                {c.text}
              </button>
            ))}
        </div>
        {marks && !solved && (
          <p className="notice err" role="alert">
            {marks.every(Boolean) ? 'Correct so far: some blocks are still missing.' : 'The red blocks are in the wrong place. Tap one to take it back.'}
          </p>
        )}
        {!solved && (
          <div className="row">
            <button className="btn primary" onClick={check} disabled={answer.length < chunks.length}>
              Check
            </button>
            <button className="btn" onClick={() => { setPlaced([]); setMarks(null); }} disabled={answer.length === 0}>
              Clear
            </button>
            <button className="btn ghost" onClick={reveal}>
              Show answer
            </button>
          </div>
        )}
        {solved && (
          <div className="game-notes" aria-live="polite">
            <strong>{solved === 'yes' ? 'Correct.' : 'Here is the sentence.'}</strong>
            <p className="game-sentence">{b.target_sentence}</p>
            {b.idea_flow_pattern && !isAbstractPattern(b.idea_flow_pattern) && <p className="lab-pattern">{b.idea_flow_pattern}</p>}
            {b.slot_guide_vi && <p className="muted">{b.slot_guide_vi}</p>}
          </div>
        )}
      </section>

      {solved && (
        <>
          <Diagnose b={b} />
          <Combine b={b} />
          <Create b={b} />
          <div className="row">
            {!last && (
              <button className="btn primary big" onClick={onNext}>
                Next sentence
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** A textarea the learner tries first, then a button that shows the model answer. */
function TryThenShow({ label, placeholder, model, children }: { label: string; placeholder: string; model: string; children?: React.ReactNode }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  return (
    <>
      {children}
      <textarea className="lab-input" rows={2} value={text} placeholder={placeholder} aria-label={label} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      {shown ? (
        <p className="lab-model">
          <b>Model:</b> {model}
        </p>
      ) : (
        <button className="btn small" onClick={() => setShown(true)} disabled={!model}>
          Show model
        </button>
      )}
    </>
  );
}

function Diagnose({ b }: { b: SentenceBuilder }) {
  const d = b.diagnostic_contrast;
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  if (!d.clunky_before_example) return null;
  return (
    <section className="lab-step">
      <h3 className="side-h">2 · Fix the clunky version</h3>
      <p className="lab-before">{d.clunky_before_example}</p>
      <textarea className="lab-input" rows={2} value={text} placeholder="Rewrite it in fewer, stronger words…" aria-label="Your tighter version" onChange={(e) => setText(e.target.value)} spellCheck={false} />
      {shown ? (
        <div className="game-notes">
          <p className="lab-model">
            <b>After:</b> {d.polished_after_example}
          </p>
          {d.fix_reason_vi && <p className="muted">{d.fix_reason_vi}</p>}
        </div>
      ) : (
        <button className="btn small" onClick={() => setShown(true)}>
          Show the fix and why
        </button>
      )}
    </section>
  );
}

function Combine({ b }: { b: SentenceBuilder }) {
  const c = b.sentence_combining;
  if (c.kernel_sentences.length === 0) return null;
  return (
    <section className="lab-step">
      <h3 className="side-h">3 · Combine into one sentence</h3>
      <TryThenShow label="Your combined sentence" placeholder="Join the facts into one crisp sentence…" model={c.combined_model}>
        <ul className="lab-kernels">
          {c.kernel_sentences.map((k, n) => (
            <li key={n}>{k}</li>
          ))}
        </ul>
      </TryThenShow>
    </section>
  );
}

function Create({ b }: { b: SentenceBuilder }) {
  const c = b.creation_exercise;
  if (!c.prompt_vi) return null;
  return (
    <section className="lab-step">
      <h3 className="side-h">4 · Write your own sentence</h3>
      <TryThenShow label="Your own sentence" placeholder="Same flow, new situation…" model={c.model_answer}>
        <p>{c.prompt_vi}</p>
        {c.starter_cues.length > 0 && (
          <p className="row">
            {c.starter_cues.map((cue) => (
              <span key={cue} className="tag">
                {cue}
              </span>
            ))}
          </p>
        )}
      </TryThenShow>
    </section>
  );
}
