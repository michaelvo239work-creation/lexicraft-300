/** RSS / Atom (or a plain blog index page) -> latest article titles. */
import { HttpError } from './http.mjs';
import { BROWSER_UA, assertPublicHttpUrl, decodeEntities } from './extract.mjs';

export const MAX_FEED_ITEMS = 8;

const text = (s) =>
  decodeEntities(
    String(s ?? '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

const tag = (block, name) => block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'))?.[1] ?? '';

function absolute(href, base) {
  try {
    const u = new URL(decodeEntities(href.trim()), base);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

export function parseFeed(xml, base) {
  const out = [];
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  for (const block of blocks) {
    const atom =
      block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)?.[1] ??
      block.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1];
    const link = absolute(atom ?? text(tag(block, 'link')), base);
    const title = text(tag(block, 'title'));
    if (!link || !title) continue;
    const date = text(tag(block, 'pubDate') || tag(block, 'updated') || tag(block, 'published') || tag(block, 'dc:date'));
    out.push({ title: title.slice(0, 200), link, date });
    if (out.length >= MAX_FEED_ITEMS) break;
  }
  return out;
}

/** Fallback for blog index pages without a feed: headline links that live under the page's own path. */
export function parseListing(html, base) {
  const root = new URL(base);
  const prefix = root.pathname.replace(/(\.html?)?\/?$/, '/');
  const out = [];
  const seen = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#?]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const link = absolute(m[1], base);
    if (!link || seen.has(link)) continue;
    const u = new URL(link);
    if (u.hostname !== root.hostname || !u.pathname.startsWith(prefix) || u.pathname.length <= prefix.length) continue;
    const title = text(m[2]);
    if (title.split(' ').length < 4) continue; // "Read more", category chips, images
    seen.add(link);
    out.push({ title: title.slice(0, 200), link, date: '' });
    if (out.length >= MAX_FEED_ITEMS) break;
  }
  return out;
}

export async function fetchFeed(rawUrl) {
  const parsed = assertPublicHttpUrl(rawUrl);
  let res;
  try {
    res = await fetch(parsed.href, {
      headers: { 'user-agent': BROWSER_UA, accept: 'application/rss+xml,application/atom+xml,application/xml,text/html;q=0.8' },
      signal: AbortSignal.timeout(20_000),
      cf: { cacheTtl: 0 }, // always ask the site again: news changes daily
    });
  } catch (e) {
    throw new HttpError(502, `Could not reach that feed (${e?.name === 'TimeoutError' ? 'timed out' : 'network error'}).`);
  }
  if (!res.ok) throw new HttpError(502, `The site returned HTTP ${res.status}. It may block automated readers: paste the article text instead.`);
  const body = (await res.text()).slice(0, 3_000_000);
  const items = parseFeed(body, parsed.href);
  const found = items.length ? items : parseListing(body, parsed.href);
  if (!found.length) throw new HttpError(422, 'No articles found there. Check the feed URL, or add it as a "Direct URL" source.');
  return found;
}
