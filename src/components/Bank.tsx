import { useMemo, useState } from 'react';
import type { Category, SessionRecord, Toolkit } from '../types';
import { translateNotes } from '../lib/api';
import { isAbstractPattern, isVietnamese } from '../lib/patterns';
import { itemsFor } from '../lib/toolkit';
import { CATEGORY_META } from '../types';
import { buildBank } from '../lib/bank';
import { downloadText, toCsv } from '../lib/csv';
import { allVocabulary, vocabularyAnki, vocabularyCsv } from '../lib/vocabExport';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

interface Props {
  sessions: SessionRecord[];
  toolkit: Toolkit;
  onVietnamese: (found: Map<string, { meaning_vi: string; usage_tip_vi: string }>) => void;
}

export default function Bank({ sessions, toolkit, onVietnamese }: Props) {
  const [view, setView] = useState<'phrases' | 'grammar'>('phrases');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all' | 'core'>('all');
  const bank = useMemo(() => {
    const all = buildBank(sessions);
    return { phrases: all.phrases, grammar: all.grammar.filter((g) => !isAbstractPattern(g.pattern)) };
  }, [sessions]);
  const core = useMemo(() => itemsFor('core', toolkit), [toolkit.core]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  /** Items saved before notes were written in Vietnamese. */
  const missing = useMemo(
    () => [
      ...bank.phrases.filter((b) => !isVietnamese(b.meaning) || !isVietnamese(b.usage_tip)).map((b) => ({ phrase: b.phrase, meaning: b.meaning, tip: b.usage_tip })),
      ...bank.grammar.filter((g) => !isVietnamese(g.explanation) || !isVietnamese(g.how_to_use)).map((g) => ({ phrase: g.pattern, meaning: g.explanation, tip: g.how_to_use })),
    ],
    [bank],
  );

  async function addVietnamese() {
    setError('');
    const todo = missing;
    try {
      for (let at = 0; at < todo.length; at += 40) {
        setBusy(`Đang thêm… ${at} / ${todo.length}`);
        const found = await translateNotes(todo.slice(at, at + 40));
        onVietnamese(new Map(found.map((f) => [f.phrase.toLowerCase(), { meaning_vi: f.meaning_vi, usage_tip_vi: f.usage_tip_vi }])));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the notes.');
    } finally {
      setBusy('');
    }
  }

  const needle = q.trim().toLowerCase();
  const match = (values: string[]) => !needle || values.some((t) => t.toLowerCase().includes(needle));
  const phrases = bank.phrases.filter((b) => (cat === 'all' || b.category === cat) && match([b.phrase, b.meaning, b.usage_tip, ...b.titles]));
  const grammar = bank.grammar.filter((g) => match([g.pattern, g.example, g.explanation, g.how_to_use, ...g.titles]));
  const showCore = view === 'phrases' && cat === 'core';
  const verbs = core.filter((v) => match([v.verb, v.group, v.meaning_vi, v.usage_tip_vi, v.pattern, v.example]));
  const coreItems = () =>
    verbs.map((v) => ({ term: v.verb, lemma: v.verb, pos: 'verb' as const, cefr_level: 'C1', source_bank: 'Core Writing Verbs', meaning_vi: v.meaning_vi, writing_tip: `${v.pattern}. ${v.usage_tip_vi}`, context_sentence: v.example, practice_example: '', essay: v.group }));
  const coreSet = useMemo(() => new Set(core.map((v) => v.verb.toLowerCase())), [core]);
  const isCore = (phrase: string) => phrase.toLowerCase().split(/\s+/).some((w) => coreSet.has(w) || coreSet.has(w.replace(/(ed|d|es|s)$/, '')));

  const today = () => new Date().toISOString().slice(0, 10);
  const shownTerms = () => {
    const wanted = new Set(phrases.map((b) => b.phrase.toLowerCase()));
    return allVocabulary(sessions).filter((v) => wanted.has(v.term.toLowerCase()));
  };

  function exportCsv() {
    if (showCore) return downloadText(`lexicraft-core-verbs-${today()}.csv`, vocabularyCsv(coreItems()));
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
            Patterns ({bank.grammar.length})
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
            <button className={`chip ${cat === 'core' ? 'on' : ''}`} onClick={() => setCat('core')}>
              Core Writing Verbs ({core.length})
            </button>
          </div>
        )}
        <button className="btn" onClick={exportCsv} disabled={(showCore ? verbs : view === 'phrases' ? phrases : grammar).length === 0}>
          Export CSV ({(showCore ? verbs : view === 'phrases' ? phrases : grammar).length})
        </button>
        {view === 'phrases' && (
          <button className="btn" onClick={() => downloadText(`lexicraft-anki-${today()}.txt`, vocabularyAnki(showCore ? coreItems() : shownTerms()), 'text/plain;charset=utf-8')} disabled={(showCore ? verbs : phrases).length === 0}>
            Export to Anki
          </button>
        )}
      </div>

      {!showCore && missing.length > 0 && (
        <div className="vi-banner">
          <span>{missing.length} mục từ bài cũ chưa có nghĩa hoặc cách dùng bằng tiếng Việt.</span>
          <button className="btn small primary" onClick={addVietnamese} disabled={!!busy}>
            {busy || 'Thêm tiếng Việt'}
          </button>
        </div>
      )}
      {error && (
        <p className="notice err" role="alert">
          {error}
        </p>
      )}

      {showCore ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Verb &amp; pattern</th>
                <th>Function</th>
                <th>Nghĩa</th>
                <th>Cách dùng</th>
                <th>Example</th>
              </tr>
            </thead>
            <tbody>
              {verbs.map((v) => (
                <tr key={v.verb}>
                  <td>
                    <strong>{v.verb}</strong>
                    <code className="verb-pattern">{v.pattern}</code>
                  </td>
                  <td className="small-text">{v.group}</td>
                  <td>{v.meaning_vi}</td>
                  <td className="small-text">{v.usage_tip_vi}</td>
                  <td className="small-text">{v.example}</td>
                </tr>
              ))}
              {verbs.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">No verbs match.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : view === 'phrases' ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Phrase</th>
                <th>Category</th>
                <th>Nghĩa</th>
                <th>Cách dùng</th>
                <th>Essay</th>
              </tr>
            </thead>
            <tbody>
              {phrases.map((b) => (
                <tr key={b.phrase} className={`bank-phrase hl-${b.category}`}>
                  <td>
                    <span className="hl">{b.phrase}</span>
                    {isCore(b.phrase) && <span className="tag core-tag">Core Writing Verb</span>}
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
          {grammar.length === 0 && <li className="muted">No patterns yet, or none match.</li>}
        </ul>
      )}
    </div>
  );
}
