import { useCallback, useEffect, useRef, useState } from 'react';
import type { Essay, Mode, SessionRecord, SessionResult, Source } from './types';
import { loadHistory, recordCloze, recordCompletion, saveHistory } from './lib/storage';
import { deleteRecord, fetchRemoteHistory, mergeHistory, pushRecord } from './lib/cloud';
import NewSession from './components/NewSession';
import PracticeStudio from './components/PracticeStudio';
import History from './components/History';

type Tab = 'new' | 'practice' | 'history';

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

  useEffect(() => {
    saveHistory(history);
    const known = synced.current;
    if (!known) return;
    const ids = new Set(history.map((r) => r.id));
    for (const r of history) {
      const json = JSON.stringify(r);
      if (known.get(r.id) !== json) {
        known.set(r.id, json);
        void pushRecord(r);
      }
    }
    for (const id of [...known.keys()]) {
      if (!ids.has(id)) {
        known.delete(id);
        void deleteRecord(id);
      }
    }
  }, [history]);

  // Pull cloud history once on load and merge it with what this browser already has.
  useEffect(() => {
    let cancelled = false;
    void fetchRemoteHistory().then((remote) => {
      if (cancelled || !remote) return; // no cloud (local dev / offline): stay on localStorage
      synced.current = new Map(remote.map((r) => [r.id, JSON.stringify(r)]));
      setHistory((local) => mergeHistory(local, remote));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const start = useCallback((essay: Essay, source: Source, mode: Mode = 'shadow') => {
    setActive({ essay, source, mode, key: Date.now() });
    setTab('practice');
  }, []);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'new', label: 'New Session' },
    { id: 'practice', label: 'Practice Studio' },
    { id: 'history', label: 'History Archive' },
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
        <div className="stat-badge" title="Essays completed">
          <strong>{history.length}</strong> {history.length === 1 ? 'essay' : 'essays'} completed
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
              onClozeResult={(score, total) => setHistory((h) => recordCloze(h, active.essay, score, total))}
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
