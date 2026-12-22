import { useEffect, useRef, useState } from 'react';
import type { ConfiguredSource, Essay, Source } from '../types';
import { SAMPLE_ESSAY } from '../lib/sample';
import { normalizeEssay } from '../lib/essay';
import { isVocabFormat } from '../../shared/essaySchema.mjs';
import { extractFromUrl, fetchFeed, generateEssay, generateOriginalEssay, getApiStatus, type ApiStatus, type FeedItem } from '../lib/api';
import { PRESETS, nextPrompt } from '../lib/presets';
import SourcesManager from './SourcesManager';

interface Props {
  sources: ConfiguredSource[];
  onSaveSource: (s: ConfiguredSource) => void;
  onDeleteSource: (id: string) => void;
  onReady: (essay: Essay, source: Source, topic?: string) => void;
}

type Stage = 'idle' | 'extracting' | 'crafting';
type InputMode = 'sources' | 'paste' | 'ai';


const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

const ALL = 'all';
const LAST_SOURCE = 'lexicraft300.lastSource';
const STALE_AFTER = 10 * 60_000;
type Headline = FeedItem & { from: string; category: string };

const lastSource = () => {
  try {
    return localStorage.getItem(LAST_SOURCE) || ALL;
  } catch {
    return ALL;
  }
};

const shortDate = (d: string) => {
  const t = new Date(d);
  return d && !Number.isNaN(t.getTime()) ? t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
};

/** A pasted essay + vocabulary_bank JSON is imported as it is, without calling the AI. */
function importedEssay(text: string): Essay | null {
  const body = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  if (!body.startsWith('{')) return null;
  try {
    const raw = JSON.parse(body);
    return isVocabFormat(raw) ? normalizeEssay(raw) : null;
  } catch {
    return null;
  }
}

export default function NewSession({ sources, onSaveSource, onDeleteSource, onReady }: Props) {
  const [inputMode, setInputMode] = useState<InputMode>('sources');
  const [input, setInput] = useState('');
  const [prompt, setPrompt] = useState('');
  const [angle, setAngle] = useState('');
  const [preset, setPreset] = useState('');
  // What the box held before a preset replaced it, so a tap never costs the learner their own text.
  const [replaced, setReplaced] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState(lastSource);
  const [items, setItems] = useState<Headline[]>([]);
  const [fetchedAt, setFetchedAt] = useState(0);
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
  const isAll = sourceId === ALL || !source;
  const feeds = isAll ? sources.filter((s) => s.type === 'rss') : source.type === 'rss' ? [source] : [];
  const feedKey = feeds.map((s) => `${s.id} ${s.url}`).join('\n');
  const trimmed = input.trim();
  const imported = inputMode === 'paste' ? importedEssay(trimmed) : null;
  const pastedUrl = isUrl(trimmed);
  const busy = stage !== 'idle';
  const categories = [...new Set(sources.map((s) => s.category))].sort();
  const usesFeed = isAll || source.type === 'rss';
  const chosen = items.find((i) => i.link === picked);
  const targetUrl = inputMode === 'paste' ? (pastedUrl ? trimmed : '') : usesFeed ? (chosen?.link ?? '') : source.url;
  const ready = inputMode === 'ai' || (inputMode === 'paste' ? Boolean(trimmed) : Boolean(targetUrl));

  /** Always asks the sites again, so the list is as fresh as their feeds. */
  async function loadHeadlines() {
    const request = ++feedRequest.current;
    setFeedError('');
    if (feeds.length === 0) {
      setItems([]);
      setFeedState('idle');
      return;
    }
    setFeedState('loading');
    const results = await Promise.allSettled(feeds.map((f) => fetchFeed(f.url)));
    if (request !== feedRequest.current) return; // another source was chosen meanwhile
    const lists = results.map((r, n) => (r.status === 'fulfilled' ? r.value.map((i) => ({ ...i, from: feeds[n].name, category: feeds[n].category })) : []));
    // Newest of every feed first, then the second newest, and so on.
    const merged: Headline[] = [];
    const perFeed = feeds.length > 1 ? 4 : 8;
    for (let rank = 0; rank < perFeed; rank++) for (const list of lists) if (list[rank]) merged.push(list[rank]);
    setItems(merged);
    setFetchedAt(Date.now());
    const failed = results.flatMap((r, n) => (r.status === 'rejected' ? [`${feeds[n].name}: ${r.reason instanceof Error ? r.reason.message : 'could not load'}`] : []));
    setFeedError(failed.join(' '));
    setFeedState(failed.length ? 'error' : 'idle');
  }

  // Fresh headlines on every visit, and when the source or its link changes.
  useEffect(() => {
    void loadHeadlines();
  }, [sourceId, feedKey]);

  // Coming back to a tab that has been open for a while refreshes too.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === 'visible' && fetchedAt && Date.now() - fetchedAt > STALE_AFTER) void loadHeadlines();
    };
    document.addEventListener('visibilitychange', wake);
    return () => document.removeEventListener('visibilitychange', wake);
  }, [fetchedAt, feedKey]);

  function chooseSource(id: string) {
    setSourceId(id);
    setError('');
    setItems([]);
    setPicked('');
    try {
      localStorage.setItem(LAST_SOURCE, id);
    } catch {
      /* ignore */
    }
  }

  async function generate() {
    setError('');
    if (inputMode === 'ai') {
      const track = PRESETS.find((p) => p.id === preset);
      const request = prompt.trim();
      try {
        setStage('crafting');
        const essay = await generateOriginalEssay({ prompt: request, angle: angle.trim(), preset });
        onReady(essay, { kind: 'ai', value: (request || track?.label || 'Random Deep-Dive').slice(0, 160) }, track?.label);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong.');
      } finally {
        setStage('idle');
      }
      return;
    }
    if (imported) {
      onReady(imported, { kind: 'text', value: 'Imported essay' });
      return;
    }
    if (inputMode === 'paste' && !pastedUrl && trimmed.length < 10) {
      setError('Paste a link, an article, or type a topic (10+ characters).');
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
        inputMode === 'sources' ? (chosen?.category ?? source?.category) : undefined,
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
          Pick a saved source, paste a link or text, or tell the AI what you want to learn. LexiCraft turns it into a clear essay,
          picks vocabulary with Vietnamese meanings, and trains you to use it.
        </p>
        <p className="length-note">
          Flexible length (as deep as the topic needs) · <span lang="vi">Độ dài linh hoạt theo độ sâu kiến thức</span>
        </p>

        <div className="seg-toggle" role="tablist" aria-label="Input type">
          <button role="tab" aria-selected={inputMode === 'sources'} className={inputMode === 'sources' ? 'on' : ''} onClick={() => setInputMode('sources')}>
            My sources
          </button>
          <button role="tab" aria-selected={inputMode === 'paste'} className={inputMode === 'paste' ? 'on' : ''} onClick={() => setInputMode('paste')}>
            Paste link or text
          </button>
          <button role="tab" aria-selected={inputMode === 'ai'} className={inputMode === 'ai' ? 'on' : ''} onClick={() => setInputMode('ai')}>
            AI Creativity
          </button>
        </div>

        {inputMode === 'ai' ? (
          <div className="prompt-studio">
            <p className="ai-note">
              AI viết một bài dạy bạn đúng điều bạn muốn học: mô hình tư duy, quy trình từng bước hoặc cách trả lời phỏng vấn, kèm từ vựng, Sentence
              Lab và Writing Studio. Độ dài linh hoạt theo độ sâu kiến thức. Số liệu do AI viết, hãy tra lại trước khi trích dẫn.
            </p>
            <div className="field-label" id="preset-label">
              Start from a track
            </div>
            <div className="chips preset-row" role="group" aria-labelledby="preset-label">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`chip ${preset === p.id ? 'on' : ''}`}
                  aria-pressed={preset === p.id}
                  disabled={busy}
                  onClick={() => {
                    if (prompt.trim()) setReplaced(prompt);
                    setPreset(p.id);
                    setPrompt(nextPrompt(p, prompt));
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {replaced !== null && (
              <button type="button" className="link-btn" onClick={() => { setPrompt(replaced); setReplaced(null); }}>
                Hoàn tác: quay lại nội dung bạn đã gõ
              </button>
            )}
            <label className="field-label" htmlFor="prompt">
              Topic / Custom Prompt
            </label>
            <textarea
              id="prompt"
              className="prompt-box"
              rows={5}
              value={prompt}
              maxLength={1500}
              disabled={busy}
              placeholder="Describe what you want to learn and write about (e.g., 'How to answer a difficult stakeholder conflict behavioral question in a Business Analyst interview using STAR', or 'Step-by-step mindset for solving an Excel problem when you forget the formula')..."
              onChange={(e) => { setPrompt(e.target.value); setReplaced(null); }}
            />
            <label className="field-label" htmlFor="angle">
              Steering / Angle (optional)
            </label>
            <input
              id="angle"
              className="topic-input"
              value={angle}
              maxLength={400}
              disabled={busy}
              placeholder="Optional: How should the essay frame this? (e.g., 'Focus on root-cause thinking', 'Include 1 realistic workplace scenario', 'Write as an action guide', 'Compare rookie vs. senior mindset')"
              onChange={(e) => setAngle(e.target.value)}
            />
          </div>
        ) : inputMode === 'sources' ? (
          <div className="source-picker">
            <label className="field-label" htmlFor="source">
              Source
            </label>
            <div className="row">
              <select id="source" value={isAll ? ALL : sourceId} disabled={busy} onChange={(e) => chooseSource(e.target.value)}>
                <option value={ALL}>Latest from all my feeds</option>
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

            {!isAll && source.blocked && <p className="notice warn">This site usually refuses automated readers. If it fails, open the article and paste its text.</p>}
            {!usesFeed && <p className="muted small-text">Generate will read <a href={source.url} target="_blank" rel="noreferrer noopener">{source.url}</a></p>}
            {usesFeed && (
              <div className="feed">
                <div className="feed-head">
                  <span className="muted small-text">
                    {feedState === 'loading' ? 'Loading latest articles…' : fetchedAt ? `Checked at ${new Date(fetchedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : ''}
                  </span>
                  <button className="btn small ghost" disabled={busy || feedState === 'loading'} onClick={() => void loadHeadlines()}>
                    Refresh
                  </button>
                </div>
                {feedState === 'error' && <p className="notice err">{feedError}</p>}
                {feeds.length === 0 && <p className="muted small-text">No RSS feeds saved yet. Add one under Manage sources.</p>}
                {items.map((it) => (
                  <label key={it.link} className={`feed-item ${picked === it.link ? 'on' : ''}`}>
                    <input type="radio" name="article" checked={picked === it.link} disabled={busy} onChange={() => setPicked(it.link)} />
                    <span>
                      {it.title}
                      <small>{[isAll ? it.from : '', shortDate(it.date)].filter(Boolean).join(' · ')}</small>
                    </span>
                  </label>
                ))}
              </div>
            )}

            {managing && <SourcesManager sources={sources} onSave={onSaveSource} onDelete={onDeleteSource} />}
          </div>
        ) : (
          <>
            <label className="field-label" htmlFor="src">
              Article link, raw text, topic, or exported essay JSON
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

        {inputMode !== 'ai' && <details className="source-note">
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
        </details>}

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
            {busy ? 'Working…' : inputMode === 'ai' ? 'Generate Custom Essay & Lesson' : imported ? 'Load imported essay' : 'Generate Essay'}
          </button>
          <button className="btn big" disabled={busy} onClick={() => onReady(normalizeEssay(SAMPLE_ESSAY), { kind: 'sample', value: 'Built-in sample essay' })}>
            Load Sample Essay
          </button>
        </div>
      </div>
    </div>
  );
}
