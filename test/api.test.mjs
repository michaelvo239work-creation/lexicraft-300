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
const builder = (chunks, extra = {}) => ({
  target_sentence: chunks.join(' '),
  chunks,
  idea_flow_pattern: '[Actor] + [Action]',
  slot_guide_vi: 'ghi chú',
  diagnostic_contrast: { clunky_before_example: 'a', polished_after_example: 'b', fix_reason_vi: 'c' },
  sentence_combining: { kernel_sentences: ['One.', 'Two.'], combined_model: 'One and two.' },
  creation_exercise: { prompt_vi: 'viết', starter_cues: ['x', 'y'], model_answer: 'z' },
  ...extra,
});
const BUILDERS = [0, 1, 2].map((i) => builder(['curb costs', 'and', 'raise output', 'and', 'assess risk.'].map((c, k) => (i === 1 && k === 0 ? 'curb costs' : c))));
const STUDIO = { writing_prompt_vi: 'Viết về chi phí', recommended_lines: 6, recommended_sentences: '4-6 sentences', target_c1_lemmas: ['curb costs'], structure_hints_vi: ['a'], key_questions_to_ask_vi: ['b'] };
const draft = ({ extra = '', terms = TERMS, builders = BUILDERS } = {}) => ({
  essay: { title: 'T', word_count: 0, target_cefr: 'C1', paragraphs: [0, 1, 2].map((i) => paragraph(i, i === 0 ? extra : '')) },
  source_summary: 's',
  vocabulary_bank: terms.map(vocab),
  grammar_structures: [{ pattern: 'p', example_from_essay: 'word', explanation: 'e', how_to_use: 'h' }],
  sentence_builders: builders,
  writing_studio: STUDIO,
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
    expect(out.body.essay.sentence_builders).toHaveLength(3);
    expect(out.body.essay.sentence_builders[0]).toMatchObject({ end: '.', chunks: ['curb costs', 'and', 'raise output', 'and', 'assess risk'] });
    expect(out.body.essay.writing_studio).toMatchObject({ writing_prompt_vi: 'Viết về chi phí', target_c1_lemmas: ['curb costs'] });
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

describe('sentence builders', () => {
  it('drops builders whose chunks do not spell a sentence of the essay, and asks again when too few are left', async () => {
    const bad = [builder(['curb costs', 'and', 'raise output', 'and', 'assess risk.']), builder(['curb costs', 'and', 'cut output', 'and', 'assess risk.']), builder(['curb', 'costs.'])];
    const sent = gemini(draft({ builders: bad }), draft());
    const out = await generate();
    expect(sent).toHaveLength(2);
    expect(sent[1].contents[0].parts[0].text).toMatch(/sentence_builders/);
    expect(out.body.essay.sentence_builders).toHaveLength(3);
  });
});

const FEEDBACK = {
  overall_verdict: { cefr_estimate: 'B2+', clarity_score_10: 7, summary_vi: 'Khá tốt' },
  line_by_line_feedback: [{ original_segment: 'Costs rise.', status: 'needs_tightening', issue_vi: 'dài', principle_tag: 'Conciseness', suggested_revision: 'Costs climb.' }],
  vocabulary_check: { used_well: [{ term: 'curb', feedback_vi: 'đúng' }], missed_opportunities_vi: ['thử "offset"'] },
  polished_model_version: { text: 'Costs climb.', key_upgrades_vi: ['gọn hơn'] },
  next_micro_goal_vi: 'Chủ ngữ rõ',
};
const review = (body) => post('/api/review', body, { GEMINI_API_KEY: 'k' });

describe('/api/review', () => {
  it('sends the lesson and the draft to the editor prompt and returns repaired feedback', async () => {
    const sent = gemini({ ...FEEDBACK, overall_verdict: { ...FEEDBACK.overall_verdict, cefr_estimate: 'C3', clarity_score_10: 14 } });
    const out = await review({ draft: 'Costs rise because firms hire more people and pay more for them each year, and prices follow.', context: { title: 'Costs', lemmas: ['curb'] } });
    expect(out.status).toBe(200);
    expect(out.body.feedback.overall_verdict).toMatchObject({ cefr_estimate: 'B2', clarity_score_10: 10 });
    expect(out.body.feedback.line_by_line_feedback[0].status).toBe('needs_tightening');
    expect(sent[0].systemInstruction.parts[0].text).toMatch(/Senior Editor/);
    expect(sent[0].contents[0].parts[0].text).toMatch(/"target_c1_lemmas":\["curb"\]/);
    expect(sent[0].generationConfig.responseSchema.required).toContain('polished_model_version');
  });

  it('refuses a draft that is too short or too long, and needs the AI key', async () => {
    expect((await review({ draft: 'Too short.' })).status).toBe(400);
    expect((await review({ draft: 'word '.repeat(900) })).status).toBe(400);
    expect((await post('/api/review', { draft: 'word '.repeat(30) })).status).toBe(503);
  });
});
