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

const TERMS = ['curb costs', 'raise output', 'assess risk', 'narrow the gap', 'rely on data', 'shift demand', 'boost hiring', 'weigh evidence', 'set targets'];
const filler = (n) => Array(n).fill('word').join(' ');
const paragraph = (i, extra = '') => `Firms now plan with care. ${TERMS.slice(i * 3, i * 3 + 3).join(' and ')}. ${extra}${filler(75)}.`;
const vocab = (term, i) => ({ term, lemma: term, pos: i < 2 ? 'verb' : 'collocation', cefr_level: 'C1', source_bank: 'AWL', meaning_vi: 'nghĩa', writing_tip: 'tip', practice_example: 'ex' });
const draft = ({ extra = '', terms = TERMS } = {}) => ({
  essay: { title: 'T', word_count: 0, target_cefr: 'C1', paragraphs: [0, 1, 2].map((i) => paragraph(i, i === 0 ? extra : '')) },
  source_summary: 's',
  vocabulary_bank: terms.map(vocab),
  grammar_structures: [{ pattern: 'p', example_from_essay: 'word', explanation: 'e', how_to_use: 'h' }],
});

/** Mock Gemini, answering with the given drafts in order and recording each request. */
function gemini(...drafts) {
  const sent = [];
  vi.stubGlobal('fetch', async (_url, init) => {
    sent.push(JSON.parse(init.body));
    const next = drafts[Math.min(sent.length, drafts.length) - 1];
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(next) }] } }] });
  });
  return sent;
}
const generate = (text = 'x'.repeat(80)) => post('/api/generate', { text, sourceUrl: 'https://s.org/a' }, { GEMINI_API_KEY: 'k' });
const phrases = (essay) => essay.paragraphs.flatMap((p) => p.highlights.map((h) => h.phrase));

describe('/api/generate', () => {
  it('turns the vocabulary bank into highlights and stamps source and date', async () => {
    const sent = gemini(draft());
    const out = await generate();
    expect(out.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(phrases(out.body.essay)).toEqual(TERMS);
    expect(out.body.essay.paragraphs[0].highlights[0]).toMatchObject({ meaning: 'nghĩa', usage_tip: 'tip', lemma: 'curb costs', cefr_level: 'C1', source_bank: 'AWL', example: 'ex' });
    expect(out.body.essay).toMatchObject({ source_url: 'https://s.org/a', title: 'T' });
    expect(out.body.essay.grammar_structures).toHaveLength(1);
    expect(out.body.essay.created_at).toMatch(/^\d{4}-/);
    expect(sent[0].generationConfig.responseSchema.required).toContain('vocabulary_bank');
    expect(sent[0].systemInstruction.parts[0].text).toMatch(/3 to 4 concrete numbers/);
  });

  it('asks again when a draft uses banned words, and keeps the clean rewrite', async () => {
    const sent = gemini(draft({ extra: 'This is an unprecedented and robust shift. ' }), draft());
    const out = await generate();
    expect(sent).toHaveLength(2);
    expect(sent[1].contents[0].parts[0].text).toMatch(/banned words.*unprecedented, robust/);
    expect(JSON.stringify(out.body.essay.paragraphs)).not.toMatch(/unprecedented/);
  });

  it('returns the closest draft after three tries, with only exact-substring highlights', async () => {
    const sent = gemini(draft({ terms: ['firms now plan', 'curb costs.', 'tendo to report'] }));
    const out = await generate('AI in education');
    expect(sent).toHaveLength(3);
    expect(phrases(out.body.essay)).toEqual(['Firms now plan', 'curb costs']);
  });
});
