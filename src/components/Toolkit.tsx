import { useMemo, useRef, useState } from 'react';
import type { Toolkit as ToolkitData, ToolkitKind } from '../types';
import { downloadText } from '../lib/csv';
import type { CoreVerb } from '../lib/coreVerbs';
import { RULES, type GrammarItem } from '../lib/grammarKit';
import { checkFix, exportText, importText, itemsFor, sameSentence } from '../lib/toolkit';
import VerbQuiz from './VerbQuiz';

interface Props {
  toolkit: ToolkitData;
  onSave: (kind: ToolkitKind, items: object[]) => void;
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
      {tab === 'verbs' && <VerbQuiz verbs={verbs} />}
      {tab === 'grammar' && <GrammarTab items={grammar} />}
      {tab === 'core' && <CoreTab items={core} />}
    </div>
  );
}

function ImportExport({ kind, toolkit, onSave }: Props & { kind: ToolkitKind }) {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const own = toolkit[kind]?.items.length ?? 0;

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
      <p className="muted small-text">Export the list, edit it or add rows, then import the file. Rows with the same name are updated, new rows are added. Your changes sync with your account.</p>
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
              <button className="btn small danger" onClick={() => { onSave(kind, []); setConfirmReset(false); setMessage({ text: 'Back to the built-in list.' }); }}>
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

/** Runs `items` one at a time; `render` draws one and calls `answered` once with whether it was right. */
function Round<T>({ items, render }: { items: T[]; render: (item: T, answered: (right: boolean) => void) => React.ReactNode }) {
  const [seed, setSeed] = useState(0);
  const round = useMemo(() => shuffled(items).slice(0, 10), [items, seed]);
  const [i, setI] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);

  if (round.length === 0) return <p className="muted">No items for this drill yet. Import some above.</p>;
  if (i >= round.length) {
    return (
      <div className="card drill-card center-text">
        <div className="vq-score">
          {score}
          <span> / {round.length}</span>
        </div>
        <button className="btn primary big" onClick={() => { setSeed((n) => n + 1); setI(0); setScore(0); setResult(null); }}>
          Another round
        </button>
      </div>
    );
  }
  return (
    <div className="card drill-card">
      <div className="vq-count">
        {i + 1} / {round.length}
      </div>
      <div key={`${seed}-${i}`} className="drill-body">
        {render(round[i], (right) => {
          if (result !== null) return;
          setResult(right);
          if (right) setScore((n) => n + 1);
        })}
      </div>
      {result !== null && (
        <button className="btn primary big" onClick={() => { setI(i + 1); setResult(null); }}>
          {i + 1 < round.length ? 'Next' : 'See score'}
        </button>
      )}
    </div>
  );
}

function Choices({ options, answer, onAnswer }: { options: string[]; answer: string; onAnswer: (right: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="drill-options">
      {options.map((o) => (
        <button
          key={o}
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

function TypeToFix({ draft, model, note, onAnswer }: { draft: string; model: string; note: string; onAnswer: (right: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'typing' | 'unchanged' | 'compare' | 'done'>('typing');

  function check() {
    const r = checkFix(typed, draft, model);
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
      <div className="drill-label">Gõ lại câu này cho gọn và đúng</div>
      <p className="lab-before">{draft}</p>
      <textarea className="lab-input" rows={2} value={typed} onChange={(e) => { setTyped(e.target.value); if (state === 'unchanged') setState('typing'); }} placeholder="Type your corrected sentence…" aria-label="Your corrected sentence" spellCheck={false} disabled={state === 'done' || state === 'compare'} />
      {state === 'unchanged' && <p className="notice err">Câu của bạn vẫn giống câu gốc. Sửa rồi kiểm tra lại.</p>}
      {(state === 'typing' || state === 'unchanged') && (
        <div className="row">
          <button className="btn primary" onClick={check} disabled={typed.trim().length < 5}>
            Check
          </button>
          <button className="btn ghost" onClick={() => grade(false)}>
            Show answer
          </button>
        </div>
      )}
      {(state === 'compare' || state === 'done') && (
        <div className="game-notes">
          <p className="lab-model">
            <b>Câu mẫu:</b> {model}
          </p>
          {note && <p className="muted">{note}</p>}
          {state === 'done' && typed && sameSentence(typed, model) && <p className="drill-ok">Đúng y câu mẫu.</p>}
        </div>
      )}
      {state === 'compare' && (
        <div className="row">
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

/* ---------------- tab 2: grammar ---------------- */

function GrammarTab({ items }: { items: GrammarItem[] }) {
  const [view, setView] = useState<'learn' | 'choice' | 'fix'>('learn');
  const choices = useMemo(() => items.filter((x) => x.type === 'choice'), [items]);
  const fixes = useMemo(() => items.filter((x) => x.type === 'fix'), [items]);
  const connectors = items.filter((x) => x.type === 'connector');
  const groups = [...new Set(connectors.map((c) => c.group))];

  return (
    <>
      <div className="chips drill-modes">
        {([['learn', 'Rules & connectors'], ['choice', 'Quick check'], ['fix', 'Type to Fix (Gõ sửa câu)']] as const).map(([id, label]) => (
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
      {view === 'choice' && (
        <Round
          items={choices}
          render={(q, answered) => (
            <QuickCheck q={q} onAnswer={answered} />
          )}
        />
      )}
      {view === 'fix' && <Round items={fixes} render={(q, answered) => <TypeToFix draft={q.prompt} model={q.answer} note={q.explanation_vi} onAnswer={answered} />} />}
    </>
  );
}

function QuickCheck({ q, onAnswer }: { q: GrammarItem; onAnswer: (right: boolean) => void }) {
  const [done, setDone] = useState(false);
  const options = useMemo(() => shuffled(q.options.split('|').map((o) => o.trim()).filter(Boolean)), [q]);
  return (
    <>
      <div className="drill-label">{q.group}</div>
      <p className="drill-q">{q.prompt}</p>
      <Choices options={options} answer={q.answer} onAnswer={(right) => { setDone(true); onAnswer(right); }} />
      {done && q.explanation_vi && <p className="muted">{q.explanation_vi}</p>}
    </>
  );
}

/* ---------------- tab 3: core verbs ---------------- */

function CoreTab({ items }: { items: CoreVerb[] }) {
  const [view, setView] = useState<'list' | 'match' | 'blank' | 'fix'>('list');
  const blanks = useMemo(() => items.filter((v) => v.form && v.example.includes(v.form)), [items]);
  const fixes = useMemo(() => items.filter((v) => v.draft), [items]);
  const groups = [...new Set(items.map((v) => v.group))];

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
      {view === 'match' && <Round items={items} render={(v, answered) => <Match v={v} all={items} onAnswer={answered} />} />}
      {view === 'blank' && <Round items={blanks} render={(v, answered) => <Blank v={v} onAnswer={answered} />} />}
      {view === 'fix' && <Round items={fixes} render={(v, answered) => <TypeToFix draft={v.draft} model={v.example} note={`${v.pattern} · ${v.usage_tip_vi}`} onAnswer={answered} />} />}
    </>
  );
}

function Match({ v, all, onAnswer }: { v: CoreVerb; all: CoreVerb[]; onAnswer: (right: boolean) => void }) {
  const options = useMemo(() => {
    const others = shuffled(all.filter((o) => o.verb !== v.verb && o.meaning_vi !== v.meaning_vi)).slice(0, 3);
    return shuffled([v, ...others].map((o) => o.verb));
  }, [v, all]);
  return (
    <>
      <div className="drill-label">Động từ nào có nghĩa này?</div>
      <p className="drill-q">{v.meaning_vi}</p>
      <Choices options={options} answer={v.verb} onAnswer={onAnswer} />
    </>
  );
}

function Blank({ v, onAnswer }: { v: CoreVerb; onAnswer: (right: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  const [before, ...rest] = v.example.split(v.form);
  function finish(right: boolean) {
    setResult(right);
    onAnswer(right);
  }
  return (
    <>
      <div className="drill-label">
        {v.meaning_vi} · {v.pattern.replace(new RegExp(v.verb, 'i'), '…')}
      </div>
      <p className="drill-q">
        {before}
        <span className={`vq-gap ${result === null ? '' : result ? 'ok' : 'bad'}`}>{result === null ? '' : v.form}</span>
        {rest.join(v.form)}
      </p>
      {result === null ? (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) finish(typed.trim().toLowerCase() === v.form.toLowerCase());
          }}
        >
          <input className="drill-input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type the verb, in the right form" aria-label="Missing verb" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          <button className="btn primary" disabled={!typed.trim()}>
            Check
          </button>
          <button type="button" className="btn ghost" onClick={() => finish(false)}>
            Show answer
          </button>
        </form>
      ) : (
        <p className={result ? 'drill-ok' : 'muted'}>{result ? 'Đúng.' : `Đáp án: ${v.form}${typed ? ` (bạn gõ: ${typed})` : ''}`}</p>
      )}
    </>
  );
}
