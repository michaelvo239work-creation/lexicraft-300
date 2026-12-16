import { useState } from 'react';
import type { Mode, SessionRecord } from '../types';
import { isCompleted } from '../lib/storage';
import type { Task } from './Workspace';

interface Props {
  sessions: SessionRecord[];
  onOpen: (rec: SessionRecord, task: Task, mode: Mode) => void;
  onDelete: (id: string) => void;
  onRewrite: (rec: SessionRecord) => Promise<void>;
  onNew: () => void;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

function host(rec: SessionRecord): string {
  if (rec.source.kind === 'sample') return 'Sample essay';
  if (rec.source.kind === 'text') return 'Pasted text';
  if (rec.source.kind === 'ai') return 'AI Creativity';
  try {
    return new URL(rec.source.value).hostname.replace(/^www\./, '');
  } catch {
    return rec.source.value;
  }
}

export default function History({ sessions, onOpen, onDelete, onRewrite, onNew }: Props) {
  const [rewriting, setRewriting] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState('all');
  const [days, setDays] = useState(0);
  const [site, setSite] = useState('all');
  const [done, setDone] = useState<'all' | 'done' | 'todo'>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (sessions.length === 0) {
    return (
      <div className="center">
        <div className="card empty-card">
          <h1 className="h1">Your archive is empty</h1>
          <p className="lead">Every essay you generate is saved here automatically, with its phrases and grammar notes.</p>
          <p className="muted">Practised on another device? Log in here with the same account.</p>
          <button className="btn primary big" onClick={onNew}>
            Start a session
          </button>
        </div>
      </div>
    );
  }

  async function rewrite(rec: SessionRecord) {
    setRewriting(rec.id);
    setFailed(null);
    try {
      await onRewrite(rec);
    } catch (e) {
      setFailed({ id: rec.id, message: e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      setRewriting(null);
    }
  }

  const topics = [...new Set(sessions.map((s) => s.topic).filter(Boolean))] as string[];
  const sites = [...new Set(sessions.map(host))].sort();
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const needle = q.trim().toLowerCase();
  const shown = sessions.filter(
    (s) =>
      (topic === 'all' || s.topic === topic) &&
      (site === 'all' || host(s) === site) &&
      (done === 'all' || isCompleted(s) === (done === 'done')) &&
      new Date(s.date).getTime() >= since &&
      (!needle || [s.essay.title, s.essay.source_summary, s.source.value, s.topic ?? ''].some((t) => t.toLowerCase().includes(needle))),
  );

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="h1">History Archive</h1>
        <span className="muted">
          {shown.length} of {sessions.length} essays
        </span>
      </div>

      <div className="filters">
        <input className="search" type="search" placeholder="Search title, topic or link…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search history" />
        <select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Filter by topic">
          <option value="all">All topics</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Filter by date">
          <option value={0}>Any date</option>
          <option value={1}>Last 24 hours</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
        <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Filter by source">
          <option value="all">All sources</option>
          {sites.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <select value={done} onChange={(e) => setDone(e.target.value as typeof done)} aria-label="Filter by completion">
          <option value="all">Any status</option>
          <option value="done">Completed</option>
          <option value="todo">Not completed</option>
        </select>
      </div>

      <ul className="essay-cards">
        {shown.map((s) => (
          <li key={s.id} className="card essay-card">
            <div>
              <div className="t-title">{s.essay.title}</div>
              <div className="muted small-text">
                {fmtDate(s.date)} ·{' '}
                {s.source.kind === 'url' ? (
                  <a href={s.source.value} target="_blank" rel="noreferrer noopener">
                    {host(s)}
                  </a>
                ) : (
                  host(s)
                )}
                {s.topic ? ` · ${s.topic}` : ''} · {s.essay.word_count} words
              </div>
              <div className="stat-chips">
                <span className={`tag ${isCompleted(s) ? 'done' : ''}`}>{isCompleted(s) ? 'Completed' : 'Not completed'}</span>
                {s.attempts > 0 && (
                  <span className="tag">
                    Typing: best {s.bestWpm} WPM, {s.bestAccuracy}% ({s.attempts}×)
                  </span>
                )}
                {s.game && (
                  <span className="tag">
                    Chunk game: {s.game.best}/{s.game.total}
                    {s.game.hardDone ? ' · hard' : ''}
                  </span>
                )}
                {s.cloze && (
                  <span className="tag">
                    Cloze: {s.cloze.score}/{s.cloze.total}
                  </span>
                )}
              </div>
            </div>
            <div className="card-actions">
              <button className="btn small primary" onClick={() => onOpen(s, 'typing', 'shadow')}>
                Practice Typing
              </button>
              <button className="btn small" onClick={() => onOpen(s, 'typing', 'ghost')}>
                Ghost mode
              </button>
              <button className="btn small" onClick={() => onOpen(s, 'chunk', 'shadow')}>
                Play Chunk Game
              </button>
              <button className="btn small" onClick={() => onOpen(s, 'review', 'shadow')}>
                Review Vocab &amp; Grammar
              </button>
              <button className="btn small" disabled={rewriting !== null} title="Make a new, plainer version with a vocabulary bank. The original stays." onClick={() => void rewrite(s)}>
                {rewriting === s.id ? 'Rewriting…' : 'Rewrite in clear English'}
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
            </div>
            {failed?.id === s.id && <p className="notice err">{failed.message}</p>}
          </li>
        ))}
        {shown.length === 0 && <li className="muted">No essays match these filters.</li>}
      </ul>
    </div>
  );
}
