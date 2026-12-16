import { useCallback, useState } from 'react';
import type { Essay, Mode, SessionRecord, SessionResult, Source } from './types';
import { deleteEssay, deleteSource, isCompleted, recordCloze, recordCompletion, recordGame, recordGenerated, recordWriting, saveSource, saveToolkit, applyVietnamese, essayId } from './lib/storage';
import { useSync } from './lib/useSync';
import { generateEssay } from './lib/api';
import NewSession from './components/NewSession';
import Workspace, { type Task } from './components/Workspace';
import History from './components/History';
import Bank from './components/Bank';
import Toolkit from './components/Toolkit';
import AccountMenu from './components/AccountMenu';
import VerbStream from './components/VerbStream';

type Tab = 'new' | 'practice' | 'history' | 'bank' | 'toolkit';

interface Active {
  essay: Essay;
  source: Source;
  task: Task;
  mode: Mode;
  key: number;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'new', label: 'New Session' },
  { id: 'practice', label: 'Practice Studio' },
  { id: 'history', label: 'History Archive' },
  { id: 'bank', label: 'Vocabulary & Verb Bank' },
  { id: 'toolkit', label: 'Writing Toolkit' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('new');
  const [active, setActive] = useState<Active | null>(null);
  const { data, change, status, syncKey, account, changeKey, signIn, signOut } = useSync();
  const { history, sources } = data;
  const completed = history.filter(isCompleted).length;

  const open = useCallback((essay: Essay, source: Source, task: Task = 'typing', mode: Mode = 'shadow') => {
    setActive({ essay, source, task, mode, key: Date.now() });
    setTab('practice');
  }, []);

  function generated(essay: Essay, source: Source, topic?: string) {
    // The built-in sample is only saved once it has been practised.
    if (source.kind !== 'sample') change((d) => recordGenerated(d, essay, source, topic));
    open(essay, source);
  }

  /** A plainer version of a saved essay; the original is kept. */
  async function rewrite(rec: SessionRecord) {
    const link = rec.essay.source_url || (rec.source.kind === 'url' ? rec.source.value : '');
    const essay = await generateEssay(rec.essay.paragraphs.map((p) => p.text).join('\n\n'), link);
    generated(essay, rec.source.kind === 'sample' ? { kind: 'text', value: rec.essay.title } : rec.source, rec.topic);
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">L</span>
          <span className="brand-name">LexiCraft <em>300</em></span>
        </div>
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <AccountMenu status={status} syncKey={syncKey} account={account} onUseKey={changeKey} onSignIn={signIn} onSignOut={signOut} />
          <div className="stat-badge" title="Essays typed or rebuilt">
            <strong>{completed}</strong> completed
          </div>
        </div>
      </header>

      <VerbStream toolkit={data.toolkit} />

      <main className="main">
        {tab === 'new' && (
          <NewSession
            sources={sources}
            onSaveSource={(s) => change((d) => saveSource(d, s))}
            onDeleteSource={(id) => change((d) => deleteSource(d, id))}
            onReady={generated}
          />
        )}

        {tab === 'practice' &&
          (active ? (
            <Workspace
              key={active.key}
              essay={active.essay}
              source={active.source}
              initialTask={active.task}
              initialMode={active.mode}
              onComplete={(res: SessionResult) => change((d) => recordCompletion(d, active.essay, active.source, res))}
              onCloze={(score, total) => change((d) => recordCloze(d, active.essay, active.source, score, total))}
              onGame={(firstTry, total, hard) => change((d) => recordGame(d, active.essay, active.source, firstTry, total, hard))}
              saved={history.find((r) => r.id === essayId(active.essay))?.writing}
              onWriting={(w) => change((d) => recordWriting(d, active.essay, active.source, w))}
              onHistory={() => setTab('history')}
              onNew={() => setTab('new')}
            />
          ) : (
            <div className="center">
              <div className="card empty-card">
                <h1 className="h1">Nothing to practise yet</h1>
                <p className="lead">Generate an essay from an article, or load the built-in sample to try the studio right away.</p>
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
            onOpen={(rec: SessionRecord, task, mode) => open(rec.essay, rec.source, task, mode)}
            onDelete={(id) => change((d) => deleteEssay(d, id))}
            onRewrite={rewrite}
          />
        )}

        {tab === 'bank' && <Bank sessions={history} toolkit={data.toolkit} onVietnamese={(found) => change((d) => applyVietnamese(d, found))} />}

        {tab === 'toolkit' && <Toolkit key={syncKey} toolkit={data.toolkit} onSave={(kind, items) => change((d) => saveToolkit(d, kind, items))} />}
      </main>
    </div>
  );
}
