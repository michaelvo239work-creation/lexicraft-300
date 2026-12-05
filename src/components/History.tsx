import { useMemo, useState } from 'react';
import type { Category, Mode, SessionRecord } from '../types';
import { CATEGORY_META } from '../types';
import { downloadText, toCsv } from '../lib/csv';

interface Props {
  sessions: SessionRecord[];
  onPractice: (rec: SessionRecord, mode: Mode) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}

type View = 'essays' | 'bank';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

function sourceLabel(rec: SessionRecord) {
  const { kind, value } = rec.source;
  if (kind === 'url') {
    let host = value;
    try {
      host = new URL(value).hostname.replace(/^www\./, '');
    } catch {
      /* keep raw */
    }
    return (
      <a href={value} target="_blank" rel="noreferrer noopener">
        {host}
      </a>
    );
  }
  if (kind === 'sample') return <span className="muted">Sample essay</span>;
  return <span className="muted snippet">“{value.slice(0, 70)}{value.length > 70 ? '…' : ''}”</span>;
}

export default function History({ sessions, onPractice, onDelete, onNew }: Props) {
  const [view, setView] = useState<View>('essays');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const bank = useMemo(() => {
    const map = new Map<
      string,
      { phrase: string; category: Category; meaning: string; usage_tip: string; essays: Set<string>; titles: string[]; date: string }
    >();
    // sessions are newest-first, so the first sighting is the most recent definition
    for (const s of sessions) {
      for (const p of s.essay.paragraphs) {
        for (const h of p.highlights) {
          const key = h.phrase.toLowerCase();
          const e = map.get(key);
          if (e) {
            e.essays.add(s.id);
            if (!e.titles.includes(s.essay.title)) e.titles.push(s.essay.title);
          } else {
            map.set(key, { ...h, essays: new Set([s.id]), titles: [s.essay.title], date: s.date });
          }
        }
      }
    }
    return [...map.values()].sort((a, b) => a.phrase.localeCompare(b.phrase));
  }, [sessions]);

  const filtered = bank.filter((b) => {
    if (cat !== 'all' && b.category !== cat) return false;
    const n = q.trim().toLowerCase();
    return !n || [b.phrase, b.meaning, b.usage_tip, ...b.titles].some((t) => t.toLowerCase().includes(n));
  });

  function exportCsv() {
    const rows: (string | number)[][] = [['Phrase', 'Category', 'Meaning', 'Usage tip', 'Essay', 'Date saved']];
    for (const b of filtered) {
      rows.push([b.phrase, CATEGORY_META[b.category].label, b.meaning, b.usage_tip, b.titles.join(' | '), fmtDate(b.date)]);
    }
    downloadText(`lexicraft-collocations-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  }

  if (sessions.length === 0) {
    return (
      <div className="center">
        <div className="card empty-card">
          <h1 className="h1">Your archive is empty</h1>
          <p className="lead">Every essay you generate is saved here automatically, along with all its phrases.</p>
          <button className="btn primary big" onClick={onNew}>
            Start a session
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">History Archive</h1>
        <div className="seg-toggle">
          <button className={view === 'essays' ? 'on' : ''} onClick={() => setView('essays')}>
            Saved essays ({sessions.length})
          </button>
          <button className={view === 'bank' ? 'on' : ''} onClick={() => setView('bank')}>
            Collocation bank ({bank.length})
          </button>
        </div>
      </div>

      {view === 'essays' ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Essay</th>
                <th>Source</th>
                <th className="num">WPM</th>
                <th className="num">Accuracy</th>
                <th className="num">Runs</th>
                <th>Cloze</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="nowrap">{fmtDate(s.date)}</td>
                  <td>
                    <div className="t-title">{s.essay.title}</div>
                    <div className="muted small-text">{s.essay.word_count} words · {s.essay.paragraphs.reduce((n, p) => n + p.highlights.length, 0)} phrases</div>
                  </td>
                  <td className="src-cell">{sourceLabel(s)}</td>
                  <td className="num">
                    {s.attempts === 0 ? <span className="muted small-text">not yet</span> : s.wpm}
                    {s.bestWpm > s.wpm && <span className="muted small-text"> (best {s.bestWpm})</span>}
                  </td>
                  <td className="num">
                    {s.attempts === 0 ? <span className="muted small-text">not yet</span> : `${s.accuracy}%`}
                    {s.bestAccuracy > s.accuracy && <span className="muted small-text"> (best {s.bestAccuracy}%)</span>}
                  </td>
                  <td className="num">{s.attempts}</td>
                  <td>{s.cloze ? `${s.cloze.score}/${s.cloze.total}` : <span className="muted">-</span>}</td>
                  <td className="actions">
                    <button className="btn small" onClick={() => onPractice(s, 'shadow')}>
                      Practise again
                    </button>
                    <button className="btn small" onClick={() => onPractice(s, 'cloze')}>
                      Cloze quiz
                    </button>
                    {confirmId === s.id ? (
                      <>
                        <button className="btn small danger" onClick={() => { onDelete(s.id); setConfirmId(null); }}>
                          Confirm delete
                        </button>
                        <button className="btn small ghost" onClick={() => setConfirmId(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button className="btn small ghost" onClick={() => setConfirmId(s.id)} aria-label={`Delete ${s.essay.title}`}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="bank-tools">
            <input
              className="search"
              type="search"
              placeholder="Search phrases, meanings, essays…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search collocation bank"
            />
            <div className="chips">
              {(['all', 'idiom', 'collocation', 'syntactic_frame'] as const).map((c) => (
                <button key={c} className={`chip ${c !== 'all' ? `hl-${c}` : ''} ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
                  {c === 'all' ? 'All' : CATEGORY_META[c].label}
                </button>
              ))}
            </div>
            <button className="btn" onClick={exportCsv} disabled={filtered.length === 0}>
              Export CSV ({filtered.length})
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Phrase</th>
                  <th>Category</th>
                  <th>Meaning</th>
                  <th>Usage tip</th>
                  <th>Essay</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.phrase.toLowerCase()}>
                    <td className={`bank-phrase hl-${b.category}`}>
                      <span className="hl">{b.phrase}</span>
                    </td>
                    <td className="nowrap">{CATEGORY_META[b.category].label}</td>
                    <td>{b.meaning}</td>
                    <td className="muted">{b.usage_tip}</td>
                    <td className="small-text">{b.titles[0]}{b.titles.length > 1 ? ` +${b.titles.length - 1}` : ''}</td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted center-text">
                      No phrases match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
