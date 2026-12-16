import { useMemo, useRef, useState } from 'react';
import type { Toolkit as ToolkitData, ToolkitKind, ToolkitSection } from '../types';
import { generateDrills } from '../lib/api';
import { downloadText } from '../lib/csv';
import type { CoreVerb } from '../lib/coreVerbs';
import { coreDrills, drillsFor, grammarDrills, mergeDrills, splitOptions, verbDrills, type DrillItem, type DrillMode } from '../lib/drills';
import { RULES, type GrammarItem } from '../lib/grammarKit';
import { checkFix, exportText, importText, itemsFor, sameSentence } from '../lib/toolkit';
import type { Verb } from '../lib/verbs';
import VerbQuiz from './VerbQuiz';

interface Props {
  toolkit: ToolkitData;
  onSave: (kind: ToolkitSection, items: object[]) => void;
}

type Tab = ToolkitKind;

const TABS: { id: Tab; label: string }[] = [
  { id: 'verbs', label: 'Irregular Verbs' },
  { id: 'grammar', label: 'Minimum Grammar & 12 Connectors' },
  { id: 'core', label: 'Core Analytical Verbs' },
];

export default function Toolkit({ toolkit, onSave }: Props) {
  const [tab, setTab] = useState<Tab>('verbs');
  const verbs = useMemo(() => itemsFor('verbs', toolkit), [toolkit.verbs]);
  const grammar = useMemo(() => itemsFor('grammar', toolkit), [toolkit.grammar]);
  const core = useMemo(() => itemsFor('core', toolkit), [toolkit.core]);

  return (
    <div className="page toolkit">
      <div className="page-head">
        <h1 className="h1">Writing Toolkit</h1>
      </div>
      <div className="seg-toggle toolkit-tabs" role="tablist" aria-label="Toolkit section">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <ImportExport key={tab} kind={tab} toolkit={toolkit} onSave={onSave} />
      {tab === 'verbs' && <VerbsTab items={verbs} toolkit={toolkit} onSave={onSave} />}
      {tab === 'grammar' && <GrammarTab items={grammar} core={core} toolkit={toolkit} onSave={onSave} />}
      {tab === 'core' && <CoreTab items={core} toolkit={toolkit} onSave={onSave} />}
    </div>
  );
}

function ImportExport({ kind, toolkit, onSave }: Props & { kind: ToolkitKind }) {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const ai = drillsFor(kind, toolkit).length;
  const own = (toolkit[kind]?.items.length ?? 0) + ai;

  function save(format: 'json' | 'csv') {
    const f = exportText(kind, toolkit, format);
    downloadText(f.name, f.text, f.mime);
  }

  async function load(f: File | undefined) {
    if (!f) return;
    setMessage(null);
    try {
      if (f.size > 2_000_000) throw new Error('That file is larger than 2 MB.');
      const r = importText(kind, toolkit, await f.text());
      if (r.added || r.changed) onSave(kind, r.items);
      if (r.drills) onSave('drills', r.drills);
      const skipped = r.problems.length ? ` ${r.problems.length} skipped (${r.problems.slice(0, 2).join('; ')}).` : '';
      setMessage({ text: (r.added || r.changed ? `Imported: ${r.added} new, ${r.changed} updated.` : 'Nothing new in that file.') + skipped });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not read that file.', error: true });
    }
  }

  return (
    <details className="io-box">
      <summary>
        Import &amp; Export (JSON / CSV){own > 0 && <span className="tag">{own} of your own</span>}
      </summary>
      <p className="muted small-text">Export the list and your saved AI exercises, edit or add rows, then import the file. Rows with the same name are updated, new rows are added. Your changes sync with your account.</p>
      <div className="row io-actions">
        <button className="btn small" onClick={() => save('json')}>
          Export JSON
        </button>
        <button className="btn small" onClick={() => save('csv')}>
          Export CSV
        </button>
        <button className="btn small" onClick={() => file.current?.click()}>
          Import file
        </button>
        {own > 0 &&
          (confirmReset ? (
            <>
              <button className="btn small danger" onClick={() => { onSave(kind, []); if (ai) onSave('drills', (toolkit.drills?.items ?? []).filter((d) => (d as { tab?: string }).tab !== kind)); setConfirmReset(false); setMessage({ text: 'Back to the built-in list.' }); }}>
                Yes, remove my {own} rows
              </button>
              <button className="btn small ghost" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn small ghost" onClick={() => setConfirmReset(true)}>
              Reset to built-in
            </button>
          ))}
        <input
          ref={file}
          type="file"
          accept=".json,.csv,application/json,text/csv"
          hidden
          onChange={(e) => {
            void load(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {message && (
        <p className={`notice ${message.error ? 'err' : 'ok'}`} role="status">
          {message.text}
        </p>
      )}
    </details>
  );
}

/* ---------------- shared drill pieces ---------------- */

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const TOPICS = ['economy', 'supply chains', 'AI/tech', 'energy', 'public policy', 'labor'];
const ROUND = 10;

interface Run {
  id: number;
  items: DrillItem[];
}

interface DrillAreaProps extends Props {
  tab: ToolkitKind;
  mode: DrillMode;
  /** Exercises made from the lists on this device, without the AI. */
  builtIn: DrillItem[];
  /** What the AI can be asked to concentrate on; the first is the default. */
  focuses: string[];
  /** The learner's verb list to ground a batch in, for the chosen focus. */
  verbsFor: (focus: string) => string[];
}

/** One drill mode: the AI toolbar on top, the running session below. */
function DrillArea({ tab, mode, builtIn, focuses, verbsFor, toolkit, onSave }: DrillAreaProps) {
  const saved = drillsFor(tab, toolkit).filter((d) => d.drill === mode);
  const nextId = useRef(1);
  const [run, setRun] = useState<Run>(() => ({ id: 0, items: shuffled(builtIn).slice(0, ROUND) }));
  const [source, setSource] = useState<'builtin' | 'ai'>('builtin');
  const [focus, setFocus] = useState(focuses[0]);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState<'new' | 'more' | null>(null);
  const [error, setError] = useState('');
  // The toolkit can change while a request is in flight; save into the newest copy.
  const latest = useRef(toolkit);
  latest.current = toolkit;

  function start(from: 'builtin' | 'ai') {
    setSource(from);
    setRun({ id: nextId.current++, items: shuffled(from === 'ai' ? saved : builtIn).slice(0, ROUND) });
  }

  async function generate(how: 'new' | 'more') {
    setBusy(how);
    setError('');
    try {
      const fresh = await generateDrills({
        tab,
        mode,
        focus,
        topic: topic || shuffled(TOPICS)[0],
        seed: Math.random().toString(36).slice(2, 10),
        verbs: verbsFor(focus),
        avoid: shuffled([...saved, ...run.items]).slice(0, 12).map((d) => d.prompt),
      });
      const merged = mergeDrills(latest.current, fresh);
      if (merged.added) onSave('drills', merged.items);
      if (how === 'new') {
        setSource('ai');
        setRun({ id: nextId.current++, items: fresh });
      } else {
        setRun((r) => {
          const have = new Set(r.items.map((d) => d.id));
          return { ...r, items: [...r.items, ...fresh.filter((d) => !have.has(d.id))] };
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate exercises.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="ai-bar">
        <div className="chips">
          <button className={`chip ${source === 'builtin' ? 'on' : ''}`} onClick={() => start('builtin')} disabled={!!busy}>
            Có sẵn ({builtIn.length})
          </button>
          <button className={`chip ${source === 'ai' ? 'on' : ''}`} onClick={() => start('ai')} disabled={!!busy || saved.length === 0}>
            AI đã tạo ({saved.length})
          </button>
        </div>
        <label>
          <span>Focus</span>
          <select value={focus} onChange={(e) => setFocus(e.target.value)} disabled={!!busy}>
            {focuses.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Topic</span>
          <select value={topic} onChange={(e) => setTopic(e.target.value)} disabled={!!busy}>
            <option value="">Random</option>
            {TOPICS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <div className="ai-actions">
          <button className="btn primary" onClick={() => generate('new')} disabled={!!busy}>
            <span aria-hidden="true" className={busy === 'new' ? 'ai-spin' : ''}>↻</span> {busy === 'new' ? 'Đang tạo… (10–20 giây)' : 'Generate New AI Set ✨'}
          </button>
          <button className="btn" onClick={() => generate('more')} disabled={!!busy}>
            {busy === 'more' ? 'Đang thêm…' : '+ Thêm vào bộ này'}
          </button>
        </div>
      </div>
      {error && (
        <p className="notice err" role="alert">
          {error}
        </p>
      )}
      <Round key={run.id} items={run.items} onAgain={() => start(source === 'ai' && saved.length ? 'ai' : 'builtin')} />
    </>
  );
}

/** Runs the session's exercises in order. Items appended mid-session simply extend it. */
function Round({ items, onAgain }: { items: DrillItem[]; onAgain: () => void }) {
  const [i, setI] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);

  if (items.length === 0) return <p className="muted">Chưa có câu nào cho phần này. Bấm Generate New AI Set.</p>;
  if (i >= items.length) {
    return (
      <div className="card drill-card center-text">
        <div className="vq-score">
          {score}
          <span> / {items.length}</span>
        </div>
        <button className="btn primary big" onClick={onAgain}>
          Another round
        </button>
      </div>
    );
  }
  const answered = (right: boolean) => {
    if (result !== null) return;
    setResult(right);
    if (right) setScore((n) => n + 1);
  };
  return (
    <div className="card drill-card">
      <div className="vq-count">
        {i + 1} / {items.length}
      </div>
      <div key={i} className="drill-body">
        <Exercise q={items[i]} onAnswer={answered} />
      </div>
      {result !== null && (
        <button className="btn primary big" onClick={() => { setI(i + 1); setResult(null); }}>
          {i + 1 < items.length ? 'Next' : 'See score'}
        </button>
      )}
    </div>
  );
}

function Exercise({ q, onAnswer }: { q: DrillItem; onAnswer: (right: boolean) => void }) {
  if (q.drill === 'fix') return <TypeToFix q={q} onAnswer={onAnswer} />;
  if (q.drill === 'blank') return <Blank q={q} onAnswer={onAnswer} />;
  return <Pick q={q} onAnswer={onAnswer} />;
}

function Choices({ options, answer, onAnswer }: { options: string[]; answer: string; onAnswer: (right: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="drill-options">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className={`vq-option ${picked === null ? '' : o === answer ? 'ok' : o === picked ? 'bad' : 'dim'}`}
          disabled={picked !== null}
          onClick={() => {
            setPicked(o);
            onAnswer(o === answer);
          }}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Multiple choice: "Việt → Anh" and the grammar quick check. */
function Pick({ q, onAnswer }: { q: DrillItem; onAnswer: (right: boolean) => void }) {
  const [done, setDone] = useState(false);
  const options = useMemo(() => shuffled(splitOptions(q.options)), [q]);
  return (
    <>
      <div className="drill-label">{q.drill === 'match' ? 'Động từ tiếng Anh nào diễn đạt ý này?' : q.tag}</div>
      <p className="drill-q">{q.prompt}</p>
      <Choices options={options} answer={q.answer} onAnswer={(right) => { setDone(true); onAnswer(right); }} />
      {done && q.why_vi && <p className="muted">{q.why_vi}</p>}
    </>
  );
}

function Blank({ q, onAnswer }: { q: DrillItem; onAnswer: (right: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const options = useMemo(() => shuffled(splitOptions(q.options)), [q]);
  const [before, after] = q.prompt.split('___');
  const accepted = [q.answer, ...q.answer.split('/')].map((a) => a.trim().toLowerCase());
  function finish(right: boolean) {
    setResult(right);
    onAnswer(right);
  }
  return (
    <>
      <div className="drill-label">{[q.hint_vi, q.tag && q.tab !== 'grammar' && q.drill === 'blank' && q.tag.includes('…') ? q.tag : ''].filter(Boolean).join(' · ')}</div>
      <p className="drill-q">
        {before}
        <span className={`vq-gap ${result === null ? '' : result ? 'ok' : 'bad'}`}>{result === null ? '' : q.answer}</span>
        {after}
      </p>
      {result === null ? (
        <>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              if (typed.trim()) finish(accepted.includes(typed.trim().toLowerCase()));
            }}
          >
            <input className="drill-input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type the missing word(s)" aria-label="Missing words" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <button className="btn primary" disabled={!typed.trim()}>
              Check
            </button>
            {options.length > 1 && !showOptions && (
              <button type="button" className="btn" onClick={() => setShowOptions(true)}>
                Trắc nghiệm
              </button>
            )}
            <button type="button" className="btn ghost" onClick={() => finish(false)}>
              Show answer
            </button>
          </form>
          {showOptions && <Choices options={options} answer={q.answer} onAnswer={finish} />}
        </>
      ) : (
        <>
          <p className={result ? 'drill-ok' : 'muted'}>{result ? 'Đúng.' : `Đáp án: ${q.answer}${typed ? ` (bạn gõ: ${typed})` : ''}`}</p>
          {q.why_vi && <p className="muted">{q.why_vi}</p>}
        </>
      )}
    </>
  );
}

function TypeToFix({ q, onAnswer }: { q: DrillItem; onAnswer: (right: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const [hint, setHint] = useState(false);
  const [state, setState] = useState<'typing' | 'unchanged' | 'compare' | 'done'>('typing');

  function check() {
    const r = checkFix(typed, q.prompt, q.answer);
    if (r === 'exact') {
      setState('done');
      onAnswer(true);
    } else setState(r === 'unchanged' ? 'unchanged' : 'compare');
  }
  function grade(right: boolean) {
    setState('done');
    onAnswer(right);
  }

  return (
    <>
      <div className="drill-label">
        Gõ lại câu này cho gọn và đúng
        {q.tag && <span className="tag drill-tag">{q.tag}</span>}
      </div>
      <p className="lab-before">{q.prompt}</p>
      {hint && q.hint_vi && <p className="muted">Gợi ý: {q.hint_vi}</p>}
      <textarea className="lab-input" rows={2} value={typed} onChange={(e) => { setTyped(e.target.value); if (state === 'unchanged') setState('typing'); }} placeholder="Type your corrected sentence…" aria-label="Your corrected sentence" spellCheck={false} disabled={state === 'done' || state === 'compare'} />
      {state === 'unchanged' && <p className="notice err">Câu của bạn vẫn giống câu gốc. Sửa rồi kiểm tra lại.</p>}
      {(state === 'typing' || state === 'unchanged') && (
        <div className="row drill-actions">
          <button className="btn primary" onClick={check} disabled={typed.trim().length < 5}>
            Check
          </button>
          {q.hint_vi && !hint && (
            <button className="btn" onClick={() => setHint(true)}>
              Gợi ý
            </button>
          )}
          <button className="btn ghost" onClick={() => grade(false)}>
            Show answer
          </button>
        </div>
      )}
      {(state === 'compare' || state === 'done') && (
        <div className="game-notes">
          <p className="lab-model">
            <b>Câu mẫu:</b> {q.answer}
          </p>
          {q.why_vi && <p className="muted">{q.why_vi}</p>}
          {state === 'done' && typed && sameSentence(typed, q.answer) && <p className="drill-ok">Đúng y câu mẫu.</p>}
        </div>
      )}
      {state === 'compare' && (
        <div className="row drill-actions">
          <span className="muted small-text">Có nhiều cách sửa đúng. So với câu mẫu:</span>
          <button className="btn" onClick={() => grade(true)}>
            Câu của tôi ổn
          </button>
          <button className="btn" onClick={() => grade(false)}>
            Tôi sửa chưa đúng
          </button>
        </div>
      )}
    </>
  );
}

/* ---------------- tab 1: irregular verbs ---------------- */

const FORM_FOCUS = ['Mixed', 'Past simple', 'Past participle'];

function VerbsTab({ items, toolkit, onSave }: Props & { items: Verb[] }) {
  const [view, setView] = useState<'quiz' | 'blank' | 'fix'>('quiz');
  const blanks = useMemo(() => verbDrills('blank', items), [items]);
  const fixes = useMemo(() => verbDrills('fix', items), [items]);
  // A different sample of the list each time, so batches do not keep testing the same verbs.
  const verbsFor = () => shuffled(items).slice(0, 30).map((v) => `${v.base} (${v.past}, ${v.pp})`);

  return (
    <>
      <div className="chips drill-modes">
        {([['quiz', 'Tap quiz'], ['blank', 'Fill in the blank'], ['fix', 'Type to Fix (Gõ sửa câu)']] as const).map(([id, label]) => (
          <button key={id} className={`chip ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'quiz' && <VerbQuiz verbs={items} />}
      {view === 'blank' && <DrillArea key={`blank-${items.length}`} tab="verbs" mode="blank" builtIn={blanks} focuses={FORM_FOCUS} verbsFor={verbsFor} toolkit={toolkit} onSave={onSave} />}
      {view === 'fix' && <DrillArea key={`fix-${items.length}`} tab="verbs" mode="fix" builtIn={fixes} focuses={FORM_FOCUS} verbsFor={verbsFor} toolkit={toolkit} onSave={onSave} />}
    </>
  );
}

/* ---------------- tab 2: grammar ---------------- */

const RULE_NAMES = RULES.map((r) => r.name);

function GrammarTab({ items, core, toolkit, onSave }: Props & { items: GrammarItem[]; core: CoreVerb[] }) {
  const [view, setView] = useState<'learn' | 'choice' | 'blank' | 'fix'>('learn');
  const builtIn = useMemo(() => ({ choice: grammarDrills('choice', items), blank: grammarDrills('blank', items), fix: grammarDrills('fix', items) }), [items]);
  const connectors = items.filter((x) => x.type === 'connector');
  const groups = [...new Set(connectors.map((c) => c.group))];
  const connectorFocus = [`${connectors.length} Connectors`, ...groups];
  const verbsFor = (focus: string) => {
    const wanted = connectors.filter((c) => c.group === focus || !groups.includes(focus)).map((c) => c.prompt);
    return [...wanted, ...shuffled(core).slice(0, 25).map((v) => v.verb)];
  };

  return (
    <>
      <div className="chips drill-modes">
        {([['learn', 'Rules & connectors'], ['choice', 'Quick check'], ['blank', 'Fill in the blank'], ['fix', 'Type to Fix (Gõ sửa câu)']] as const).map(([id, label]) => (
          <button key={id} className={`chip ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'learn' && (
        <>
          <div className="rule-grid">
            {RULES.map((r, k) => (
              <section key={r.name} className="card rule-card">
                <h3>
                  {k + 1}. {r.name}
                </h3>
                <p>{r.rule_vi}</p>
                <p className="rule-bad">✕ {r.bad}</p>
                <p className="rule-good">✓ {r.good}</p>
              </section>
            ))}
          </div>
          <h2 className="study-h">{connectors.length} Essential Connectors</h2>
          <div className="connector-grid">
            {groups.map((g) => (
              <section key={g} className="card connector-card">
                <h3>{g}</h3>
                <ul>
                  {connectors
                    .filter((c) => c.group === g)
                    .map((c) => (
                      <li key={c.id}>
                        <strong>{c.prompt}</strong>
                        {c.meaning_vi && <span className="muted"> · {c.meaning_vi}</span>}
                        {c.example && <span className="connector-ex">{c.example}</span>}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
      {view !== 'learn' && (
        <DrillArea key={`${view}-${items.length}`} tab="grammar" mode={view} builtIn={builtIn[view]} focuses={view === 'blank' ? [...connectorFocus, 'All rules', ...RULE_NAMES] : ['All rules', ...RULE_NAMES, ...connectorFocus]} verbsFor={verbsFor} toolkit={toolkit} onSave={onSave} />
      )}
    </>
  );
}

/* ---------------- tab 3: core verbs ---------------- */

function CoreTab({ items, toolkit, onSave }: Props & { items: CoreVerb[] }) {
  const [view, setView] = useState<'list' | 'match' | 'blank' | 'fix'>('list');
  const builtIn = useMemo(() => ({ match: coreDrills('match', items), blank: coreDrills('blank', items), fix: coreDrills('fix', items) }), [items]);
  const groups = [...new Set(items.map((v) => v.group))];
  const verbsFor = (focus: string) => shuffled(items.filter((v) => v.group === focus || !groups.includes(focus))).slice(0, 60).map((v) => v.verb);

  return (
    <>
      <div className="chips drill-modes">
        {([['list', `All ${items.length} verbs`], ['match', 'Việt → Anh'], ['blank', 'Fill in the blank'], ['fix', 'Type to Fix (Gõ sửa câu)']] as const).map(([id, label]) => (
          <button key={id} className={`chip ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'list' &&
        groups.map((g) => (
          <section key={g} className="verb-group">
            <h3 className="side-h">{g}</h3>
            <ul className="ref-list verb-list">
              {items
                .filter((v) => v.group === g)
                .map((v) => (
                  <li key={v.verb}>
                    <span className="learned-phrase">
                      {v.verb} <span className="muted">· {v.meaning_vi}</span>
                    </span>
                    <code className="verb-pattern">{v.pattern}</code>
                    {v.usage_tip_vi && <span className="small-text">{v.usage_tip_vi}</span>}
                    <span className="ref-example">“{v.example}”</span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      {view !== 'list' && <DrillArea key={`${view}-${items.length}`} tab="core" mode={view} builtIn={builtIn[view]} focuses={['All verbs', ...groups]} verbsFor={verbsFor} toolkit={toolkit} onSave={onSave} />}
    </>
  );
}
