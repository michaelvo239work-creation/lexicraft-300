import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleApi } from '../server/core.mjs';
import { parseFeed, parseListing } from '../server/feed.mjs';

afterEach(() => vi.unstubAllGlobals());

const post = (path, body, env = {}) =>
  handleApi(new Request(`http://x${path}`, { method: 'POST', body: JSON.stringify(body) }), env).then(async (r) => ({ status: r.status, body: await r.json() }));

describe('feeds', () => {
  it('reads Atom and RSS, at most 8 items', () => {
    const atom = `<feed><entry><title>One &amp; two</title><link href="/a"/><updated>2026-01-01</updated></entry></feed>`;
    expect(parseFeed(atom, 'https://s.org/atom.xml')).toEqual([{ title: 'One & two', link: 'https://s.org/a', date: '2026-01-01' }]);
    const rss = `<rss>${'<item><title><![CDATA[T]]></title><link>https://s.org/x</link></item>'.repeat(12)}</rss>`;
    expect(parseFeed(rss, 'https://s.org/feed')).toHaveLength(8);
  });

  it('falls back to headline links on a blog index page', () => {
    const html = `<a href="/en/blog/how-growth-changed-last-year">How growth changed last year</a><a href="/en/blog/x">Read more</a><a href="/about-us-and-our-team">About us and our team</a>`;
    expect(parseListing(html, 'https://s.org/en/blog').map((i) => i.link)).toEqual(['https://s.org/en/blog/how-growth-changed-last-year']);
  });
});

describe('/api/extract', () => {
  it('asks r.jina.ai with the encoded URL, then falls back to a direct fetch when blocked', async () => {
    const seen = [];
    vi.stubGlobal('fetch', async (url) => {
      seen.push(String(url));
      if (String(url).startsWith('https://r.jina.ai/')) return new Response('Access Denied', { status: 200 });
      return new Response(`<html><body><p>${'plain readable words in a paragraph here. '.repeat(20)}</p></body></html>`, { headers: { 'content-type': 'text/html' } });
    });
    const out = await post('/api/extract', { url: 'https://s.org/a b#frag' });
    expect(out.status).toBe(200);
    expect(seen).toEqual(['https://r.jina.ai/https%3A%2F%2Fs.org%2Fa%2520b', 'https://s.org/a%20b']);
  });

  it('explains what to do when a site blocks both readers, and refuses private hosts', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 403 }));
    const out = await post('/api/extract', { url: 'https://s.org/x' });
    expect(out.status).toBe(422);
    expect(out.body.error).toMatch(/paste the article text/);
    expect((await post('/api/extract', { url: 'http://127.0.0.1/x' })).status).toBe(400);
  });
});

describe('/api/generate', () => {
  it('stamps source and date and returns grammar structures', async () => {
    const essay = {
      title: 'T',
      paragraphs: [0, 1, 2].map((index) => ({ index, text: 'word '.repeat(100).trim(), highlights: [] })),
      grammar_structures: [{ pattern: 'p', example_from_essay: 'word', explanation: 'e', how_to_use: 'h' }],
    };
    let sent;
    vi.stubGlobal('fetch', async (_url, init) => {
      sent = JSON.parse(init.body);
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(essay) }] } }] });
    });
    const out = await post('/api/generate', { text: 'x'.repeat(80), sourceUrl: 'https://s.org/a' }, { GEMINI_API_KEY: 'k' });
    expect(out.status).toBe(200);
    expect(out.body.essay).toMatchObject({ source_url: 'https://s.org/a', grammar_structures: essay.grammar_structures });
    expect(out.body.essay.created_at).toMatch(/^\d{4}-/);
    expect(sent.generationConfig.responseSchema.required).toContain('grammar_structures');
    expect(sent.systemInstruction.parts[0].text).toMatch(/3 to 4 concrete numbers/);
  });

  it('returns only highlights that are exact substrings, fixing case and dropping misspellings', async () => {
    const text = `Over time, small habits don\u2019t fade. ${'word '.repeat(95)}`;
    const h = (phrase) => ({ phrase, category: 'idiom', meaning: 'm', usage_tip: 'u' });
    const essay = {
      title: 'T',
      paragraphs: [0, 1, 2].map((index) => ({ index, text, highlights: [h('over time'), h("don't fade."), h('tendo to report')] })),
      grammar_structures: [],
    };
    vi.stubGlobal('fetch', async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(essay) }] } }] }));
    const out = await post('/api/generate', { text: 'x'.repeat(80) }, { GEMINI_API_KEY: 'k' });
    const [p] = out.body.essay.paragraphs;
    expect(p.highlights.map((x) => x.phrase)).toEqual(['Over time', "don't fade"]);
    for (const x of p.highlights) expect(p.text).toContain(x.phrase);
  });
});
