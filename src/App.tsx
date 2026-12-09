import { useCallback, useEffect, useRef, useState } from 'react';
import type { Essay, Mode, SessionRecord, SessionResult, Source } from './types';
import { loadHistory, recordCloze, recordCompletion, recordGenerated, saveHistory } from './lib/storage';
import { getApiStatus } from './lib/api';
import { deleteRecord, fetchRemoteHistory, mergeHistory, pushRecord } from './lib/cloud';
import NewSession from './components/NewSession';
import PracticeStudio from './components/PracticeStudio';
import History from './components/History';
import VerbQuiz from './components/VerbQuiz';

type Tab = 'new' | 'practice' | 'history' | 'verbs';

interface Active {
  essay: Essay;
  source: Source;
  mode: Mode;
  key: number;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('new');
  const [history, setHistory] = useState<SessionRecord[]>(() => loadHistory());
  const [active, setActive] = useState<Active | null>(null);

  // id -> JSON last known to be in the cloud (null until the first pull finishes, so we never push early).
  const synced = useRef<Map<string, string> | null>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const retryTimer = useRef<number | undefined>(undefined);
  const [cloud, setCloud] = useState<'off' | 'syncing' | 'synced' | 'error'>('off');

  // Pushes whatever differs from the cloud copy. Runs one at a time so older writes can't land after newer ones.
  const flush = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const known = synced.current;
      if (!known) return;
      const list = historyRef.current;
      const ids = new Set(list.map((r) => r.id));
      const jobs: Promise<boolean>[] = [];
      for (const r of list) {
        const json = JSON.stringify(r);
        if (known.get(r.id) !== json) {
          jobs.push(pushRecord(r).then((ok) => { if (ok) known.set(r.id, json); return ok; }));
        }
      }
      for (const id of [...known.keys()]) {
        if (!ids.has(id)) jobs.push(deleteRecord(id).then((ok) => { if (ok) known.delete(id); return ok; }));
      }
      if (jobs.length === 0) return;
      setCloud('syncing');
      const ok = (await Promise.all(jobs)).every(Boolean);
      setCloud(ok ? 'synced' : 'error');
      window.clearTimeout(retryTimer.current);
      if (!ok) retryTimer.current = window.setTimeout(flush, 10_000); // keep trying until it sticks
    });
  }, []);

  useEffect(() => {
    saveHistory(history);
    flush();
  }, [history, flush]);

  // Pull cloud history once on load (retrying while offline) and merge it with this browser's copy.
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const pull = async () => {
      const status = await getApiStatus();
      if (cancelled) return;
      if (status && !status.cloud) return; // no database (local dev): stay on localStorage
      const remote = status ? await fetchRemoteHistory() : null;
      if (cancelled) return;
      if (!remote) {
        setCloud('error');
        timer = window.setTimeout(pull, 15_000);
        return;
      }
      synced.current = new Map(remote.map((r) => [r.id, JSON.stringify(r)]));
      setCloud('synced');
      setHistory((local) => mergeHistory(local, remote));
    };
    void pull();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const start = useCallback((essay: Essay, source: Source, mode: Mode = 'shadow') => {
    if (source.kind !== 'sample') setHistory((h) => recordGenerated(h, essay, source));
    setActive({ essay, source, mode, key: Date.now() });
    setTab('practice');
  }, []);

  const practised = history.filter((r) => r.attempts > 0).length;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'new', label: 'New Session' },
    { id: 'practice', label: 'Practice Studio' },
    { id: 'history', label: 'History Archive' },
    { id: 'verbs', label: 'Irregular Verbs' },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">L</span>
          <span className="brand-name">LexiCraft <em>300</em></span>
        </div>
        <nav className="tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          {cloud !== 'off' && (
            <div className={`cloud-badge ${cloud}`} title="Your history is stored in Cloudflare D1 (tied to this browser's sync key)">
              {cloud === 'synced' ? 'Saved to cloud' : cloud === 'syncing' ? 'Saving…' : 'Cloud offline, retrying'}
            </div>
          )}
          <div className="stat-badge" title="Essays you have finished typing">
            <strong>{practised}</strong> {practised === 1 ? 'essay' : 'essays'} completed
          </div>
        </div>
      </header>

      <main className="main">
        {tab === 'new' && <NewSession onReady={(essay, source) => start(essay, source)} />}

        {tab === 'practice' &&
          (active ? (
            <PracticeStudio
              key={active.key}
              essay={active.essay}
              source={active.source}
              initialMode={active.mode}
              onComplete={(res: SessionResult) => setHistory((h) => recordCompletion(h, active.essay, active.source, res))}
              onClozeResult={(score, total) => setHistory((h) => recordCloze(h, active.essay, active.source, score, total))}
              onHistory={() => setTab('history')}
              onNew={() => setTab('new')}
            />
          ) : (
            <div className="center">
              <div className="card empty-card">
                <h1 className="h1">Nothing to practise yet</h1>
                <p className="lead">Generate an essay from an article, or load the built-in sample to try the typing studio right away.</p>
                <button className="btn primary big" onClick={() => setTab('new')}>
                  Go to New Session
                </button>
              </div>
            </div>
          ))}

        {tab === 'verbs' && <VerbQuiz />}

        {tab === 'history' && (
          <History
            sessions={history}
            onNew={() => setTab('new')}
            onPractice={(rec, mode) => start(rec.essay, rec.source, mode)}
            onDelete={(id) => setHistory((h) => h.filter((r) => r.id !== id))}
          />
        )}
      </main>
    </div>
  );
}
