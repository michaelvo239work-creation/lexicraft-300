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
const STUDIO = {
  writing_prompt_vi: 'Viết về chi phí',
  source_facts: [
    { fact_vi: 'Công ty cắt chi phí', english_anchor_terms: ['curb costs', 'raise output'] },
    { fact_vi: 'Rủi ro', english_anchor_terms: ['assess risk'] },
  ],
  recommended_lines: 5,
  recommended_sentences: '4-5 sentences',
  vocabulary_chunks_to_use: [{ chunk: 'curb + [costs]', meaning_vi: 'giảm', slot_role: 'Động từ chính' }],
  sentence_by_sentence_ideas_vi: ['Câu 1: A -> B -> C.'],
  key_questions_to_ask_vi: ['b'],
};
const draft = ({ extra = '', terms = TERMS } = {}) => ({
  essay: { title: 'T', word_count: 0, target_cefr: 'C1', paragraphs: [0, 1, 2].map((i) => paragraph(i, i === 0 ? extra : '')) },
  source_summary: 's',
  vocabulary_bank: terms.map(vocab),
  grammar_structures: [{ pattern: 'p', example_from_essay: 'word', explanation: 'e', how_to_use: 'h' }],
});
const sized = (n, each) => ({ ...draft(), essay: { title: 'T', paragraphs: Array.from({ length: n }, (_, i) => paragraph(i, filler(each))) } });
const lesson = (builders = BUILDERS) => ({ sentence_builders: builders, writing_studio: STUDIO });

/**
 * Mock Gemini: essay requests get the given drafts in order, lesson requests (the second call) get the given
 * lessons in order. `sent` records essay requests, `lessonSent` the lesson ones.
 */
function gemini(...drafts) {
  return geminiWith(drafts, [lesson()]);
}
function geminiWith(drafts, lessons) {
  const sent = [];
  sent.lessonSent = [];
  vi.stubGlobal('fetch', async (_url, init) => {
    const body = JSON.parse(init.body);
    const isLesson = /practice material/.test(body.systemInstruction.parts[0].text);
    const log = isLesson ? sent.lessonSent : sent;
    log.push(body);
    const pool = isLesson ? lessons : drafts;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(pool[Math.min(log.length, pool.length) - 1]) }] } }] });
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
    expect(out.body.essay.writing_studio).toMatchObject({ writing_prompt_vi: 'Viết về chi phí', recommended_lines: 5 });
    expect(out.body.essay.writing_studio.vocabulary_chunks_to_use[0]).toEqual({ chunk: 'curb + [costs]', meaning_vi: 'giảm', slot_role: 'Động từ chính' });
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
  it('builds them from the finished essay in a second call', async () => {
    const sent = gemini(draft());
    await generate();
    expect(sent).toHaveLength(1);
    expect(sent.lessonSent).toHaveLength(1);
    expect(sent.lessonSent[0].contents[0].parts[0].text).toMatch(/ESSAY:[\s\S]*Firms now plan with care/);
    expect(sent[0].systemInstruction.parts[0].text).not.toMatch(/SENTENCE BUILDERS/);
  });

  it('drops builders whose chunks do not spell a sentence of the essay, and asks again when too few are left', async () => {
    const bad = [builder(['curb costs', 'and', 'raise output', 'and', 'assess risk.']), builder(['curb costs', 'and', 'cut output', 'and', 'assess risk.']), builder(['curb', 'costs.'])];
    const sent = geminiWith([draft()], [lesson(bad), lesson()]);
    const out = await generate();
    expect(sent.lessonSent).toHaveLength(2);
    expect(sent.lessonSent[1].contents[0].parts[0].text).toMatch(/NOTE: Give 4 to 6 sentence_builders/);
    expect(out.body.essay.sentence_builders).toHaveLength(3);
  });

  it('keeps only facts whose anchor terms are in the essay, and asks again when fewer than two are left', async () => {
    const invented = { ...STUDIO, source_facts: [{ fact_vi: 'a', english_anchor_terms: ['curb costs', '42% of voters'] }, { fact_vi: 'b', english_anchor_terms: ['made-up figure'] }] };
    const sent = geminiWith([draft()], [{ ...lesson(), writing_studio: invented }, lesson()]);
    const out = await generate();
    expect(sent.lessonSent).toHaveLength(2);
    expect(sent.lessonSent[1].contents[0].parts[0].text).toMatch(/NOTE: Give 2 or 3 source_facts/);
    expect(out.body.essay.writing_studio.source_facts).toEqual(STUDIO.source_facts);
  });

  it('still returns the essay when the practice material cannot be made', async () => {
    vi.stubGlobal('fetch', async (_url, init) => {
      const lessonCall = /practice material/.test(JSON.parse(init.body).systemInstruction.parts[0].text);
      return lessonCall ? new Response('{}', { status: 400 }) : Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(draft()) }] } }] });
    });
    const out = await generate();
    expect(out.status).toBe(200);
    expect(out.body.essay.paragraphs).toHaveLength(3);
    expect(out.body.essay.sentence_builders ?? []).toEqual([]);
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
    const out = await review({
      draft: 'Costs rise because firms hire more people and pay more for them each year, and prices follow.',
      context: { title: 'Costs', facts: STUDIO.source_facts, chunks: STUDIO.vocabulary_chunks_to_use },
    });
    expect(out.status).toBe(200);
    expect(out.body.feedback.overall_verdict).toMatchObject({ cefr_estimate: 'B2', clarity_score_10: 10 });
    expect(out.body.feedback.line_by_line_feedback[0].status).toBe('needs_tightening');
    expect(sent[0].systemInstruction.parts[0].text).toMatch(/Senior Editor/);
    const payload = sent[0].contents[0].parts[0].text;
    expect(payload).toMatch(/"english_anchor_terms":\["curb costs","raise output"\]/);
    expect(payload).toMatch(/"chunk":"curb \+ \[costs\]"/);
    expect(sent[0].systemInstruction.parts[0].text).toMatch(/Fact Accuracy/);
    expect(sent[0].generationConfig.responseSchema.properties.line_by_line_feedback.items.properties.principle_tag.enum).toContain('Fact Accuracy');
    expect(sent[0].generationConfig.responseSchema.required).toContain('polished_model_version');
  });

  it('refuses a draft that is too short or too long, and needs the AI key', async () => {
    expect((await review({ draft: 'Too short.' })).status).toBe(400);
    expect((await review({ draft: 'word '.repeat(900) })).status).toBe(400);
    expect((await post('/api/review', { draft: 'word '.repeat(30) })).status).toBe(503);
  });
});

describe('/api/translate', () => {
  const translate = (items) => post('/api/translate', { items }, { GEMINI_API_KEY: 'k' });

  it('returns Vietnamese notes by phrase, dropping incomplete or unknown rows', async () => {
    const sent = gemini({ items: [{ id: 1, meaning_vi: 'bù lại', usage_tip_vi: 'Đi với costs.' }, { id: 0, meaning_vi: '', usage_tip_vi: 'x' }, { id: 9, meaning_vi: 'a', usage_tip_vi: 'b' }] });
    const out = await translate([{ phrase: 'curb', meaning: 'limit' }, { phrase: 'offset', tip: 'with costs' }]);
    expect(out).toEqual({ status: 200, body: { items: [{ phrase: 'offset', meaning_vi: 'bù lại', usage_tip_vi: 'Đi với costs.' }] } });
    expect(sent).toHaveLength(1);
  });

  it('limits the batch size and needs phrases', async () => {
    expect((await translate([])).status).toBe(400);
    expect((await translate(Array(41).fill({ phrase: 'x' }))).status).toBe(400);
    expect((await translate([{ meaning: 'no phrase' }])).status).toBe(400);
  });
});

describe('/api/drill', () => {
  const drill = (body) => post('/api/drill', body, { GEMINI_API_KEY: 'k' });
  const model = (items) => {
    const sent = [];
    vi.stubGlobal('fetch', async (_url, init) => {
      sent.push(JSON.parse(init.body));
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }] });
    });
    return sent;
  };

  it('grounds the request in the verb list, focus, topic and seed, and maps type-to-fix items', async () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ draft: `A cut of fares ${i} was made by the city.`, tag: 'curb', hint_vi: 'chủ ngữ', model_fix: `The city cut fares ${i}.`, why_vi: 'chủ động' }));
    const sent = model(items);
    const out = await drill({ tab: 'core', mode: 'fix', focus: 'All verbs', topic: 'energy', seed: 's1', verbs: ['curb', 'bolster'], avoid: ['Old sentence.'] });
    expect(out.status).toBe(200);
    expect(out.body.items).toHaveLength(8);
    expect(out.body.items[0]).toEqual({ prompt: 'A cut of fares 0 was made by the city.', options: [], answer: 'The city cut fares 0.', tag: 'curb', hint_vi: 'chủ ngữ', why_vi: 'chủ động' });
    expect(sent).toHaveLength(1);
    const user = sent[0].contents[0].parts[0].text;
    for (const part of ['"topic":"energy"', '"seed":"s1"', '"verbs":["curb","bolster"]', '"focus":"All verbs"', 'Old sentence.']) expect(user).toContain(part);
    expect(sent[0].systemInstruction.parts[0].text).toMatch(/TYPE TO FIX/);
  });

  it('drops blanks without exactly one gap or whose answer is not an option', async () => {
    const good = (i) => ({ sentence: `The port ____ delays in year ${i}.`, tag: 'ease', options: ['eased', 'fueled', 'argued'], answer: 'Eased', hint_vi: 'giảm', explanation_vi: 'hợp nghĩa' });
    model([...Array.from({ length: 6 }, (_, i) => good(i)), { ...good(9), sentence: 'No gap here.' }, { ...good(10), answer: 'missing' }]);
    const out = await drill({ tab: 'grammar', mode: 'blank' });
    expect(out.body.items).toHaveLength(6);
    expect(out.body.items[0]).toMatchObject({ prompt: 'The port ___ delays in year 0.', answer: 'eased' });
  });

  it('tries once more when the batch is thin, and fails cleanly when nothing is usable', async () => {
    const sent = model([{ question: 'Which is right?', tag: 't', options: ['only one'], answer: 'only one', explanation_vi: '' }]);
    const out = await drill({ tab: 'grammar', mode: 'choice' });
    expect(sent).toHaveLength(2);
    expect(out.status).toBe(502);
  });

  it('refuses a mode the tab does not have', async () => {
    expect((await drill({ tab: 'verbs', mode: 'match' })).status).toBe(400);
    expect((await drill({ tab: '__proto__', mode: 'fix' })).status).toBe(400);
  });
});

describe('essay length', () => {
  it('keeps a long, deep essay without asking for a rewrite, and no prompt sets a 250-300 word quota', async () => {
    const sent = gemini(sized(5, 35));
    const out = await generate();
    expect(sent).toHaveLength(1);
    expect(out.body.essay.paragraphs).toHaveLength(5);
    const system = sent[0].systemInstruction.parts[0].text;
    expect(system).toMatch(/LENGTH FOLLOWS THE TOPIC/);
    expect(system).toMatch(/never cut a critical insight or step just to stay short/);
    expect(system).not.toMatch(/250 to 300|exactly 3 paragraphs|85 to 100|HARD REQUIREMENT/);
  });

  it('still asks again when the essay is too thin, or a paragraph is a wall of text', async () => {
    const thin = { ...draft(), essay: { title: 'T', paragraphs: ['Firms now plan. curb costs and raise output and assess risk. narrow the gap and rely on data and shift demand. boost hiring and weigh evidence and set targets.'] } };
    let sent = gemini(thin, draft());
    await generate();
    expect(sent).toHaveLength(2);
    expect(sent[1].contents[0].parts[0].text).toMatch(/too thin to cover the topic/);
    sent = gemini(sized(2, 100), draft());
    await generate();
    expect(sent[1].contents[0].parts[0].text).toMatch(/Split any paragraph over 120 words/);
  });

  it('wants more room when the learner asks to be taught something, and no scraps of paragraphs', async () => {
    let sent = gemini(draft(), sized(5, 35));
    await post('/api/generate', { mode: 'creative', user_prompt: 'How to answer a conflict question' }, { GEMINI_API_KEY: 'k' });
    expect(sent).toHaveLength(2);
    expect(sent[1].contents[0].parts[0].text).toMatch(/too thin to cover the topic/);
    const scraps = { ...sized(5, 35), essay: { title: 'T', paragraphs: [...sized(5, 35).essay.paragraphs, 'Short one.', 'Another short one.'] } };
    sent = gemini(scraps, sized(5, 35));
    await generate();
    expect(sent[1].contents[0].parts[0].text).toMatch(/Merge related ones and develop each into a paragraph of 3 to 5 sentences/);
  });
});

describe('/api/generate in creative mode (Custom Prompt Studio)', () => {
  const studio = (body) => post('/api/generate', { mode: 'creative', ...body }, { GEMINI_API_KEY: 'k' });

  it('teaches what the learner asked for, with their angle and track, and attaches the lesson', async () => {
    const sent = gemini(sized(5, 35));
    const out = await studio({ user_prompt: 'How to answer a stakeholder conflict question using STAR', steering_angle: 'Compare rookie vs. senior mindset', preset_category: 'office_excel' });
    expect(out.status).toBe(200);
    const system = sent[0].systemInstruction.parts[0].text;
    expect(system).toMatch(/mental model, a step-by-step workflow, or an interview approach/);
    expect(system).toMatch(/Never present an invented number as a fact/);
    expect(system).toMatch(/core_writing_verbs/);
    expect(system).toMatch(/the method in 3 to 5 steps/);
    expect(system).toMatch(/LENGTH FOLLOWS THE TOPIC/);
    expect(system).not.toMatch(/250 to 300|exactly 3 paragraphs/);
    const user = sent[0].contents[0].parts[0].text;
    expect(user).toMatch(/^REQUEST: How to answer a stakeholder conflict question using STAR\nSTEERING ANGLE: Compare rookie vs\. senior mindset\nCATEGORY: Office & Excel Mindset/);
    expect(out.body.essay.sentence_builders).toHaveLength(3);
    expect(out.body.essay.writing_studio.source_facts).toHaveLength(2);
  });

  it('gives interview requests a Situation -> Tension/Problem -> Action -> Result lesson, others the Actor -> Action -> Impact one', async () => {
    let sent = gemini(sized(5, 35));
    await studio({ preset_category: 'ba_interview' });
    expect(sent.lessonSent[0].systemInstruction.parts[0].text).toMatch(/Situation -> Tension\/Problem -> Action -> Result/);
    sent = gemini(sized(5, 35));
    await studio({ user_prompt: 'Tell me about a time you disagreed. Behavioral question tips' });
    expect(sent.lessonSent[0].systemInstruction.parts[0].text).toMatch(/Situation -> Tension\/Problem -> Action -> Result/);
    sent = gemini(sized(5, 35));
    await studio({ user_prompt: 'Why ports are automating', preset_category: 'coding' });
    expect(sent.lessonSent[0].systemInstruction.parts[0].text).not.toMatch(/Tension\/Problem/);
    expect(sent.lessonSent[0].systemInstruction.parts[0].text).toMatch(/Actor -> Action -> Impact/);
  });

  it('needs no request: a random deep-dive picks a framework, and the old topic field still works', async () => {
    let sent = gemini(sized(5, 35));
    expect((await studio({ preset_category: 'random' })).status).toBe(200);
    expect(sent[0].contents[0].parts[0].text).toMatch(/^REQUEST: Your choice: a surprising, practical framework or case study/);
    sent = gemini(sized(5, 35));
    await studio({ topic: 'Energy & Cities', preset_category: 'not-a-track' });
    expect(sent[0].contents[0].parts[0].text).toMatch(/^REQUEST: Energy & Cities\nSEED/);
  });
});
