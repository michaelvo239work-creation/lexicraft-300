/** URL -> clean article text. r.jina.ai first, then a direct fetch with a built-in HTML-to-text pass. */
import { HttpError } from './http.mjs';

const JINA_BASE = 'https://r.jina.ai/';
export const MAX_SOURCE_CHARS = 12_000;

export const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_HTML_CHARS = 2_000_000;

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...',
  lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', copy: '(c)', reg: '(r)', trade: '(tm)', laquo: '"', raquo: '"',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
      } catch {
        return ' ';
      }
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? ' ';
  });
}

/** Dependency-free HTML -> readable text (works in Node and in Workers). */
export function htmlToText(html) {
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const title = decodeEntities((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim());
  h = h.replace(/<(script|style|noscript|svg|template|iframe|form|nav|footer|aside|header|button|select)\b[\s\S]*?<\/\1>/gi, ' ');

  // Prefer the main article body when the page marks one up and it holds real text.
  const grab = (tag) => {
    let best = '';
    for (const m of h.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi'))) if (m[1].length > best.length) best = m[1];
    return best;
  };
  const textLen = (x) => x.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').length;
  let body = h.match(/<body\b[^>]*>([\s\S]*)/i)?.[1] ?? h;
  for (const tag of ['article', 'main']) {
    const c = grab(tag);
    if (textLen(c) > 800) {
      body = c;
      break;
    }
  }

  const text = decodeEntities(
    body
      .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|blockquote|section|tr|table|figure|figcaption|pre|dd|dt)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  );
  const lines = text
    .split('\n')
    .map((l) => l.replace(/[ \t\r\f\v ]+/g, ' ').trim())
    .filter((l) => l.split(' ').length >= 6); // drops menus, buttons, share links, tags
  return (title ? title + '\n\n' : '') + lines.join('\n\n');
}

export function assertPublicHttpUrl(raw) {
  let parsed;
  try {
    parsed = new URL(String(raw).trim());
  } catch {
    throw new HttpError(400, 'That does not look like a valid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Only http:// and https:// URLs are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
    host === '[::1]' || /^(127|10|0)\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new HttpError(400, 'Only public web pages can be fetched.');
  }
  return parsed;
}

async function fetchDirect(parsed) {
  const res = await fetch(parsed.href, {
    headers: {
      'user-agent': BROWSER_UA,
      accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
      'accept-language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new HttpError(502, `The site returned HTTP ${res.status}.`);
  const type = res.headers.get('content-type') || '';
  if (type && !/html|text\/plain|xml/i.test(type)) throw new HttpError(422, 'That link is not a web page or text document.');
  const raw = (await res.text()).slice(0, MAX_HTML_CHARS);
  return /html|xml/i.test(type) || /<html|<body|<p[ >]/i.test(raw.slice(0, 5000)) ? htmlToText(raw) : raw;
}

const BLOCK_PAGE = /access denied|captcha|just a moment|are you a robot|enable javascript and cookies|403 forbidden/i;

/** Readers often answer 200 with the site's own "you are blocked" page. */
export const looksBlocked = (text) =>
  /Target URL returned error [45]\d\d/i.test(text) || (text.length < 1500 && BLOCK_PAGE.test(text));

async function fetchViaJina(parsed, env) {
  const headers = { Accept: 'text/plain', 'X-Return-Format': 'text', 'User-Agent': BROWSER_UA };
  if (env.JINA_API_KEY) headers.Authorization = `Bearer ${env.JINA_API_KEY}`;
  const res = await fetch(JINA_BASE + encodeURIComponent(parsed.href), { headers, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new HttpError(502, `The reader service returned HTTP ${res.status}.`);
  return res.text();
}

export async function extractFromUrl(rawUrl, env = {}) {
  const parsed = assertPublicHttpUrl(rawUrl);
  parsed.hash = '';
  const clean = (t) => t.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();

  let reason = '';
  for (const read of [() => fetchViaJina(parsed, env), () => fetchDirect(parsed)]) {
    try {
      const text = clean(await read());
      if (looksBlocked(text)) reason = 'the site blocks automated readers';
      else if (text.length < 200) reason = 'there was not enough readable text';
      else return text.slice(0, MAX_SOURCE_CHARS);
    } catch (e) {
      reason = e?.name === 'TimeoutError' ? 'it timed out' : e.message;
    }
  }
  throw new HttpError(422, `Could not read that page (${reason.replace(/\.$/, '')}). Paywalled and bot-protected sites often do this: paste the article text instead.`);
}
