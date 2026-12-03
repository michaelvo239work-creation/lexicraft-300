import { useEffect, useState } from 'react';
import type { Essay, Source } from '../types';
import { SAMPLE_ESSAY } from '../lib/sample';
import { normalizeEssay } from '../lib/essay';
import { extractFromUrl, generateEssay, getApiStatus } from '../lib/api';

interface Props {
  onReady: (essay: Essay, source: Source) => void;
}

type Stage = 'idle' | 'extracting' | 'crafting';

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

export default function NewSession({ onReady }: Props) {
  const [input, setInput] = useState('');
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState('');
  const [api, setApi] = useState<{ ai: boolean; model: string } | null | undefined>(undefined);

  useEffect(() => {
    getApiStatus().then(setApi);
  }, []);

  const trimmed = input.trim();
  const url = isUrl(trimmed);
  const busy = stage !== 'idle';

  async function generate() {
    setError('');
    if (trimmed.length < 40 && !url) {
      setError('Paste a URL, or at least a few sentences of text (40+ characters).');
      return;
    }
    try {
      let text = trimmed;
      if (url) {
        setStage('extracting');
        text = await extractFromUrl(trimmed);
      }
      setStage('crafting');
      const essay = await generateEssay(text);
      onReady(essay, url ? { kind: 'url', value: trimmed } : { kind: 'text', value: trimmed.slice(0, 160) });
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
          Paste an article link or some text. LexiCraft rewrites it as a 300-word micro-essay, tags the phrases worth stealing, and
          trains you to type them until they feel natural.
        </p>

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
          {url ? <span className="pill">URL detected: the article text will be fetched first</span> : <span>{trimmed ? `${trimmed.split(/\s+/).length} words pasted` : ' '}</span>}
        </div>

        {api === null && (
          <p className="notice warn">The local API is not reachable, so generation is unavailable. You can still load the sample essay.</p>
        )}
        {api && !api.ai && (
          <p className="notice warn">
            No <code>GEMINI_API_KEY</code> found. Copy <code>.env.example</code> to <code>.env</code>, add your key and restart <code>npm run dev</code>. The sample essay works without it.
          </p>
        )}
        {error && <p className="notice err" role="alert">{error}</p>}

        {busy && (
          <ol className="steps" aria-live="polite">
            {url && (
              <li className={stage === 'extracting' ? 'active' : 'done'}>
                <span className="step-dot" /> Extracting source text…
              </li>
            )}
            <li className={stage === 'crafting' ? 'active' : ''}>
              <span className="step-dot" /> Crafting 300-word essay &amp; tagging collocations…
            </li>
            <div className="bar">
              <div className={`bar-fill ${stage}`} />
            </div>
          </ol>
        )}

        <div className="row">
          <button className="btn primary big" disabled={busy || !trimmed} onClick={generate}>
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
