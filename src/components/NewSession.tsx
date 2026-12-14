import { useEffect, useRef, useState } from 'react';
import type { ConfiguredSource, Essay, Source } from '../types';
import { SAMPLE_ESSAY } from '../lib/sample';
import { normalizeEssay } from '../lib/essay';
import { extractFromUrl, fetchFeed, generateEssay, getApiStatus, type ApiStatus, type FeedItem } from '../lib/api';
import SourcesManager from './SourcesManager';

interface Props {
  sources: ConfiguredSource[];
  onSaveSource: (s: ConfiguredSource) => void;
  onDeleteSource: (id: string) => void;
  onReady: (essay: Essay, source: Source, topic?: string) => void;
}

type Stage = 'idle' | 'extracting' | 'crafting';
type InputMode = 'sources' | 'paste';

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

export default function NewSession({ sources, onSaveSource, onDeleteSource, onReady }: Props) {
  const [inputMode, setInputMode] = useState<InputMode>('sources');
  const [input, setInput] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [picked, setPicked] = useState('');
  const [feedState, setFeedState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [feedError, setFeedError] = useState('');
  const [managing, setManaging] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState('');
  const [api, setApi] = useState<ApiStatus | null | undefined>(undefined);
  const feedRequest = useRef(0);

  useEffect(() => {
    getApiStatus().then(setApi);
  }, []);

  const source = sources.find((s) => s.id === sourceId);
  const trimmed = input.trim();
  const pastedUrl = isUrl(trimmed);
  const busy = stage !== 'idle';
  const categories = [...new Set(sources.map((s) => s.category))].sort();
  const targetUrl = inputMode === 'paste' ? (pastedUrl ? trimmed : '') : source?.type === 'rss' ? picked : (source?.url ?? '');
  const ready = inputMode === 'paste' ? Boolean(trimmed) : Boolean(targetUrl);

  async function loadFeed(s: ConfiguredSource) {
    const request = ++feedRequest.current;
    setItems([]);
    setPicked('');
    setFeedError('');
    setFeedState('loading');
    try {
      const list = await fetchFeed(s.url);
      if (request !== feedRequest.current) return; // another source was chosen meanwhile
      setItems(list);
      setFeedState('idle');
    } catch (e) {
      if (request !== feedRequest.current) return;
      setFeedError(e instanceof Error ? e.message : 'Could not load the feed.');
      setFeedState('error');
    }
  }

  function chooseSource(id: string) {
    setSourceId(id);
    setError('');
    feedRequest.current++;
    setItems([]);
    setPicked('');
    setFeedState('idle');
    const s = sources.find((x) => x.id === id);
    if (s?.type === 'rss') void loadFeed(s);
  }

  async function generate() {
    setError('');
    if (inputMode === 'paste' && !pastedUrl && trimmed.length < 40) {
      setError('Paste a URL, or at least a few sentences of text (40+ characters).');
      return;
    }
    try {
      let text = trimmed;
      if (targetUrl) {
        setStage('extracting');
        text = await extractFromUrl(targetUrl);
      }
      setStage('crafting');
      const essay = await generateEssay(text, targetUrl);
      onReady(
        essay,
        targetUrl ? { kind: 'url', value: targetUrl } : { kind: 'text', value: trimmed.slice(0, 160) },
        inputMode === 'sources' ? source?.category : undefined,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setStage('idle');
    }
  }

  return (
    <div className="center">
      <div className="card new-card">
        <h1 className="h1">Build writing muscle memory</h1>
        <p className="lead">
          Pick a saved source or paste a link or text. LexiCraft rewrites it as a 300-word analytical essay, tags the phrases and
          grammar worth stealing, and trains you to use them.
        </p>

        <div className="seg-toggle" role="tablist" aria-label="Input type">
          <button role="tab" aria-selected={inputMode === 'sources'} className={inputMode === 'sources' ? 'on' : ''} onClick={() => setInputMode('sources')}>
            My sources
          </button>
          <button role="tab" aria-selected={inputMode === 'paste'} className={inputMode === 'paste' ? 'on' : ''} onClick={() => setInputMode('paste')}>
            Paste link or text
          </button>
        </div>

        {inputMode === 'sources' ? (
          <div className="source-picker">
            <label className="field-label" htmlFor="source">
              Source
            </label>
            <div className="row">
              <select id="source" value={source ? sourceId : ''} disabled={busy} onChange={(e) => chooseSource(e.target.value)}>
                <option value="">Choose a source…</option>
                {categories.map((c) => (
                  <optgroup key={c} label={c}>
                    {sources.filter((s) => s.category === c).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.type === 'rss' ? 'feed' : 'link'}){s.blocked ? ' - often blocked' : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button className="btn" onClick={() => setManaging((m) => !m)} aria-expanded={managing}>
                {managing ? 'Done' : 'Manage sources'}
              </button>
            </div>

            {source?.blocked && <p className="notice warn">This site usually refuses automated readers. If it fails, open the article and paste its text.</p>}
            {source && source.type === 'url' && <p className="muted small-text">Generate will read <a href={source.url} target="_blank" rel="noreferrer noopener">{source.url}</a></p>}
            {source && source.type === 'rss' && (
              <div className="feed">
                {feedState === 'loading' && <p className="muted small-text">Loading latest articles…</p>}
                {feedState === 'error' && (
                  <p className="notice err">
                    {feedError}{' '}
                    <button className="btn small" onClick={() => void loadFeed(source)}>
                      Retry
                    </button>
                  </p>
                )}
                {items.map((it) => (
                  <label key={it.link} className={`feed-item ${picked === it.link ? 'on' : ''}`}>
                    <input type="radio" name="article" checked={picked === it.link} disabled={busy} onChange={() => setPicked(it.link)} />
                    <span>{it.title}</span>
                  </label>
                ))}
              </div>
            )}

            {managing && <SourcesManager sources={sources} onSave={onSaveSource} onDelete={onDeleteSource} />}
          </div>
        ) : (
          <>
            <label className="field-label" htmlFor="src">
              Article URL or raw text
            </label>
            <textarea
              id="src"
              className="source-input"
              rows={8}
              value={input}
              disabled={busy}
              placeholder="https://example.com/an-interesting-article   — or paste paragraphs here"
              onChange={(e) => setInput(e.target.value)}
            />
            <div className="field-meta">
              {pastedUrl ? <span className="pill">URL detected: the article text will be fetched first</span> : <span>{trimmed ? `${trimmed.split(/\s+/).length} words pasted` : ' '}</span>}
            </div>
          </>
        )}

        <details className="source-note">
          <summary>Which sources work well?</summary>
          <p>Open-access sources that usually allow reading:</p>
          <ul>
            <li>World Bank Open Data Blog</li>
            <li>Our World in Data</li>
            <li>Pew Research Center</li>
            <li>OECD Blogs (sometimes shows a CAPTCHA)</li>
            <li>IMF Blogs (usually refuses automated readers)</li>
          </ul>
          <p>
            Paywalled or bot-protected sites such as NYT, WSJ or The Economist may block scraping. For those, copy the article text and use
            “Paste link or text”.
          </p>
        </details>

        {api === null && <p className="notice warn">The API is not reachable, so generation is unavailable. You can still load the sample essay.</p>}
        {api && !api.ai && (
          <p className="notice warn">
            No <code>GEMINI_API_KEY</code> found. Add it to <code>.env</code> (local) or as a Worker secret. The sample essay works without it.
          </p>
        )}
        {error && <p className="notice err" role="alert">{error}</p>}

        {busy && (
          <ol className="steps" aria-live="polite">
            {targetUrl && (
              <li className={stage === 'extracting' ? 'active' : 'done'}>
                <span className="step-dot" /> Extracting source text…
              </li>
            )}
            <li className={stage === 'crafting' ? 'active' : ''}>
              <span className="step-dot" /> Crafting essay, collocations &amp; grammar notes…
            </li>
            <div className="bar">
              <div className={`bar-fill ${stage}`} />
            </div>
          </ol>
        )}

        <div className="row">
          <button className="btn primary big" disabled={busy || !ready} onClick={generate}>
            {busy ? 'Working…' : 'Generate 300-Word Essay'}
          </button>
          <button className="btn big" disabled={busy} onClick={() => onReady(normalizeEssay(SAMPLE_ESSAY), { kind: 'sample', value: 'Built-in sample essay' })}>
            Load Sample Essay
          </button>
        </div>
      </div>
    </div>
  );
}
