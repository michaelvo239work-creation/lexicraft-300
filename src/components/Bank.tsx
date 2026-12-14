import { useMemo, useState } from 'react';
import type { Category, SessionRecord } from '../types';
import { CATEGORY_META } from '../types';
import { buildBank } from '../lib/bank';
import { downloadText, toCsv } from '../lib/csv';
import { allVocabulary, vocabularyAnki, vocabularyCsv } from '../lib/vocabExport';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export default function Bank({ sessions }: { sessions: SessionRecord[] }) {
  const [view, setView] = useState<'phrases' | 'grammar'>('phrases');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const bank = useMemo(() => buildBank(sessions), [sessions]);

  const needle = q.trim().toLowerCase();
  const match = (values: string[]) => !needle || values.some((t) => t.toLowerCase().includes(needle));
  const phrases = bank.phrases.filter((b) => (cat === 'all' || b.category === cat) && match([b.phrase, b.meaning, b.usage_tip, ...b.titles]));
  const grammar = bank.grammar.filter((g) => match([g.pattern, g.example, g.explanation, g.how_to_use, ...g.titles]));

  const today = () => new Date().toISOString().slice(0, 10);
  const shownTerms = () => {
    const wanted = new Set(phrases.map((b) => b.phrase.toLowerCase()));
    return allVocabulary(sessions).filter((v) => wanted.has(v.term.toLowerCase()));
  };

  function exportCsv() {
    if (view === 'phrases') return downloadText(`lexicraft-vocabulary-${today()}.csv`, vocabularyCsv(shownTerms()));
    const rows: string[][] = [['pattern', 'explanation', 'how_to_use', 'example', 'essays', 'date_saved']];
    for (const g of grammar) rows.push([g.pattern, g.explanation, g.how_to_use, g.example, g.titles.join(' | '), fmtDate(g.date)]);
    downloadText(`lexicraft-grammar-${today()}.csv`, toCsv(rows));
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">Collocation &amp; Grammar Bank</h1>
        <div className="seg-toggle">
          <button className={view === 'phrases' ? 'on' : ''} onClick={() => setView('phrases')}>
            Phrases ({bank.phrases.length})
          </button>
          <button className={view === 'grammar' ? 'on' : ''} onClick={() => setView('grammar')}>
            Grammar ({bank.grammar.length})
          </button>
        </div>
      </div>

      <div className="bank-tools">
        <input className="search" type="search" placeholder="Search phrases, patterns, essays…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bank" />
        {view === 'phrases' && (
          <div className="chips">
            {(['all', 'verb', 'noun', 'collocation', 'idiom', 'syntactic_frame'] as const).filter((c) => c === 'all' || bank.phrases.some((b) => b.category === c)).map((c) => (
              <button key={c} className={`chip ${c !== 'all' ? `hl-${c}` : ''} ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
                {c === 'all' ? 'All' : CATEGORY_META[c].label}
              </button>
            ))}
          </div>
        )}
        <button className="btn" onClick={exportCsv} disabled={(view === 'phrases' ? phrases : grammar).length === 0}>
          Export CSV ({(view === 'phrases' ? phrases : grammar).length})
        </button>
        {view === 'phrases' && (
          <button className="btn" onClick={() => downloadText(`lexicraft-anki-${today()}.txt`, vocabularyAnki(shownTerms()), 'text/plain;charset=utf-8')} disabled={phrases.length === 0}>
            Export to Anki
          </button>
        )}
      </div>

      {view === 'phrases' ? (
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
              {phrases.map((b) => (
                <tr key={b.phrase} className={`bank-phrase hl-${b.category}`}>
                  <td>
                    <span className="hl">{b.phrase}</span>
                  </td>
                  <td className="nowrap small-text">{CATEGORY_META[b.category].label}</td>
                  <td>{b.meaning}</td>
                  <td className="muted small-text">{b.usage_tip}</td>
                  <td className="small-text">{b.titles.join(', ')}</td>
                </tr>
              ))}
              {phrases.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">No phrases yet, or none match.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="ref-list bank-grammar">
          {grammar.map((g) => (
            <li key={g.pattern} className="grammar">
              <span className="learned-phrase">{g.pattern}</span>
              <span className="ref-example">“{g.example}”</span>
              <span>{g.explanation}</span>
              <span className="muted small-text">{g.how_to_use}</span>
              <span className="muted small-text">From: {g.titles.join(', ')}</span>
            </li>
          ))}
          {grammar.length === 0 && <li className="muted">No grammar structures yet, or none match.</li>}
        </ul>
      )}
    </div>
  );
}
