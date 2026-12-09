import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VERBS } from '../lib/verbs';
import {
  buildQuestions, filledSentence, formOf, loadStats, mergeStats, pickVerbs, pullStats, pushStats, recordAnswer, saveStats,
  sentenceFor, show, type Focus, type Kind, type Question, type VerbStats,
} from '../lib/verbQuiz';

type Screen = 'setup' | 'quiz' | 'result';

const FOCUS: { id: Focus; label: string; hint: string }[] = [
  { id: 'mixed', label: 'Mixed', hint: 'Past simple and past participle' },
  { id: 'past', label: 'Past simple', hint: 'went, saw, took' },
  { id: 'pp', label: 'Past participle', hint: 'gone, seen, taken' },
  { id: 'weak', label: 'My weak verbs', hint: 'Verbs you got wrong before' },
];

export default function VerbQuiz() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [listView, setListView] = useState(false);
  const [kind, setKind] = useState<Kind>('sentence');
  const [focus, setFocus] = useState<Focus>('mixed');
  const [count, setCount] = useState(10);
  const [stats, setStats] = useState<VerbStats>(() => loadStats());
  const [qs, setQs] = useState<Question[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [missed, setMissed] = useState<Question[]>([]);
  const [score, setScore] = useState(0);
  const [search, setSearch] = useState('');
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const pushTimer = useRef<number | undefined>(undefined);
  const advanceTimer = useRef<number | undefined>(undefined);

  // Merge progress from the cloud once (silently does nothing when there is no cloud).
  useEffect(() => {
    let cancelled = false;
    void pullStats().then((remote) => {
      if (cancelled || !remote) return;
      setStats((local) => {
        const merged = mergeStats(local, remote);
        saveStats(merged);
        return merged;
      });
    });
    return () => {
      cancelled = true;
      window.clearTimeout(advanceTimer.current);
    };
  }, []);

  const schedulePush = useCallback(() => {
    window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => void pushStats(statsRef.current), 1500);
  }, []);
  useEffect(() => () => {
    if (pushTimer.current !== undefined) void pushStats(statsRef.current); // flush on leaving the tab
    window.clearTimeout(pushTimer.current);
  }, []);

  const weakCount = useMemo(() => VERBS.filter((v) => (stats[v.base]?.w ?? 0) > 0).length, [stats]);
  const practised = Object.keys(stats).length;

  function start(verbs = pickVerbs(count, stats, focus), f: Focus = focus) {
    window.clearTimeout(advanceTimer.current);
    setQs(buildQuestions(verbs, kind, f));
    setI(0);
    setPicked(null);
    setMissed([]);
    setScore(0);
    setScreen('quiz');
  }

  const q = qs[i];

  function choose(idx: number) {
    if (!q || picked !== null) return;
    setPicked(idx);
    const right = idx === q.answer;
    setStats((s) => {
      const next = recordAnswer(s, q.verb.base, right);
      saveStats(next);
      return next;
    });
    schedulePush();
    if (right) {
      setScore((n) => n + 1);
      advanceTimer.current = window.setTimeout(next, 750);
    } else {
      setMissed((m) => [...m, q]);
    }
  }

  function next() {
    window.clearTimeout(advanceTimer.current);
    setPicked(null);
    if (i + 1 >= qs.length) setScreen('result');
    else setI(i + 1);
  }

  // Keyboard on desktop: 1-4 to answer, Enter / Space for the next question.
  useEffect(() => {
    if (screen !== 'quiz') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '4') choose(Number(e.key) - 1);
      else if ((e.key === 'Enter' || e.key === ' ') && picked !== null) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ------------------------------ setup ------------------------------ */
  if (screen === 'setup') {
    const rows = VERBS.filter((v) => {
      const n = search.trim().toLowerCase();
      return !n || [v.base, v.past, v.pp].some((f) => f.toLowerCase().includes(n));
    });
    return (
      <div className="page verbs">
        <div className="page-head">
          <h1 className="h1">Irregular verbs</h1>
          <div className="seg-toggle">
            <button className={!listView ? 'on' : ''} onClick={() => setListView(false)}>Quiz</button>
            <button className={listView ? 'on' : ''} onClick={() => setListView(true)}>All {VERBS.length} verbs</button>
          </div>
        </div>

        {!listView ? (
          <div className="card vq-setup">
            <p className="lead">
              Tap the right form, no typing. {practised > 0 ? `${practised} verbs practised, ${weakCount} need work.` : 'Verbs from the Cambridge English list.'}
            </p>

            <div className="vq-group" role="radiogroup" aria-label="Question style">
              <div className="vq-label">Question style</div>
              <div className="vq-choices two">
                <button className={`vq-choice ${kind === 'sentence' ? 'on' : ''}`} onClick={() => setKind('sentence')}>
                  <strong>In a sentence</strong>
                  <span>Fill the gap, like in writing</span>
                </button>
                <button className={`vq-choice ${kind === 'forms' ? 'on' : ''}`} onClick={() => setKind('forms')}>
                  <strong>Just the forms</strong>
                  <span>go → went → gone</span>
                </button>
              </div>
            </div>

            <div className="vq-group" role="radiogroup" aria-label="Focus">
              <div className="vq-label">Focus</div>
              <div className="vq-choices two">
                {FOCUS.map((f) => (
                  <button key={f.id} className={`vq-choice ${focus === f.id ? 'on' : ''}`} onClick={() => setFocus(f.id)} disabled={f.id === 'weak' && weakCount === 0}>
                    <strong>{f.label}</strong>
                    <span>{f.id === 'weak' && weakCount === 0 ? 'Answer some questions first' : f.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="vq-group" role="radiogroup" aria-label="Number of questions">
              <div className="vq-label">Questions</div>
              <div className="vq-choices four">
                {[10, 20, 30, 50].map((n) => (
                  <button key={n} className={`vq-choice center ${count === n ? 'on' : ''}`} onClick={() => setCount(n)}>
                    <strong>{n}</strong>
                  </button>
                ))}
              </div>
            </div>

            <button className="btn primary big vq-start" onClick={() => start()}>
              Start quiz
            </button>
          </div>
        ) : (
          <>
            <input className="search" type="search" placeholder="Search a verb…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search verbs" />
            <div className="table-wrap vq-list">
              <table className="table">
                <thead>
                  <tr>
                    <th>Infinitive</th>
                    <th>Past simple</th>
                    <th>Past participle</th>
                    <th className="num">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((v) => {
                    const s = stats[v.base];
                    return (
                      <tr key={v.base} className={s && s.w > s.c ? 'vq-weak' : ''}>
                        <td><strong>{v.base}</strong></td>
                        <td>{show(v.past)}</td>
                        <td>{show(v.pp)}</td>
                        <td className="num">{s ? `${s.c}/${s.c + s.w}` : <span className="muted">-</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="muted small-text">Source: Cambridge English irregular verbs list. Red rows are verbs you get wrong more often than right.</p>
          </>
        )}
      </div>
    );
  }

  /* ------------------------------ result ------------------------------ */
  if (screen === 'result') {
    const pct = Math.round((score / qs.length) * 100);
    return (
      <div className="page verbs">
        <div className="card vq-result">
          <div className="vq-score">{score}<span> / {qs.length}</span></div>
          <p className="lead">{pct === 100 ? 'Perfect round.' : pct >= 80 ? 'Strong. Review the few below.' : pct >= 50 ? 'Getting there. Go again on the ones you missed.' : 'These need more repetition. Retry the missed ones.'}</p>

          <div className="vq-actions">
            {missed.length > 0 && (
              <button className="btn primary big" onClick={() => start(missed.map((m) => m.verb), focus)}>
                Retry the {missed.length} missed
              </button>
            )}
            <button className={`btn big ${missed.length === 0 ? 'primary' : ''}`} onClick={() => start()}>
              New quiz
            </button>
            <button className="btn big ghost" onClick={() => setScreen('setup')}>
              Change settings
            </button>
          </div>

          {missed.length > 0 && (
            <ul className="vq-missed">
              {missed.map((m) => (
                <li key={m.verb.base + m.tense}>
                  <div className="vq-forms">
                    <strong>{m.verb.base}</strong> → {show(m.verb.past)} → {show(m.verb.pp)}
                  </div>
                  <div className="muted small-text">{filledSentence(m)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  /* ------------------------------ quiz ------------------------------ */
  const right = picked !== null && picked === q.answer;
  const label = q.tense === 'past' ? 'past simple' : 'past participle';
  return (
    <div className="page verbs">
      <div className="vq-top">
        <button className="btn small ghost" onClick={() => setScreen('setup')}>Quit</button>
        <div className="vq-progress" role="progressbar" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={i + 1}>
          <div style={{ width: `${((i + (picked !== null ? 1 : 0)) / qs.length) * 100}%` }} />
        </div>
        <div className="vq-count">{i + 1} / {qs.length}</div>
      </div>

      <div className="card vq-card">
        <div className="vq-tense">{label}</div>
        {q.kind === 'sentence' ? (
          <>
            <p className="vq-sentence">
              {sentenceFor(q).split('___').map((part, k, arr) => (
                <span key={k}>
                  {part}
                  {k < arr.length - 1 && <span className={`vq-gap ${picked === null ? '' : right ? 'ok' : 'bad'}`}>{picked === null ? '' : show(formOf(q.verb, q.tense))}</span>}
                </span>
              ))}
            </p>
            <div className="vq-verb">({q.verb.base})</div>
          </>
        ) : (
          <p className="vq-sentence forms">
            <span className="vq-base">{q.verb.base}</span>
            <span className="vq-arrow">→</span>
            <span className={`vq-gap ${picked === null ? '' : right ? 'ok' : 'bad'}`}>{picked === null ? '' : show(formOf(q.verb, q.tense))}</span>
          </p>
        )}

        <div className="vq-options">
          {q.options.map((o, idx) => {
            const state = picked === null ? '' : idx === q.answer ? 'ok' : idx === picked ? 'bad' : 'dim';
            return (
              <button key={idx} className={`vq-option ${state}`} onClick={() => choose(idx)} disabled={picked !== null}>
                <span className="vq-key">{idx + 1}</span>
                {o}
              </button>
            );
          })}
        </div>

        {picked !== null && !right && (
          <div className="vq-feedback">
            <div className="vq-forms"><strong>{q.verb.base}</strong> → {show(q.verb.past)} → {show(q.verb.pp)}</div>
            {q.verb.base === 'read' && <div className="muted small-text">Same spelling in all three forms; the past forms sound like "red".</div>}
            <button className="btn primary big" onClick={next} autoFocus>
              {i + 1 >= qs.length ? 'See results' : 'Next'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
