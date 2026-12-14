/**
 * Starter source list, used by both the Worker (new sync key) and the browser (offline / first run).
 * `updatedAt` is the epoch so any edit or delete by the user always wins over these defaults.
 */
const EPOCH = '1970-01-01T00:00:00.000Z';

const src = (id, name, url, type, category, extra = {}) => ({ id, name, url, type, category, updatedAt: EPOCH, ...extra });

export const DEFAULT_SOURCES = [
  src('default-worldbank', 'World Bank Open Data Blog', 'https://blogs.worldbank.org/en/opendata', 'rss', 'Data Journalism'),
  src('default-imf', 'IMF Blogs', 'https://www.imf.org/en/blogs', 'url', 'Economy', { blocked: true }),
  src('default-owid', 'Our World in Data', 'https://ourworldindata.org/atom.xml', 'rss', 'Data Journalism'),
  src('default-oecd', 'OECD Blogs', 'https://www.oecd.org/en/blogs.html', 'url', 'Strategy'),
  src('default-pew', 'Pew Research Center', 'https://www.pewresearch.org/feed/', 'rss', 'Tech'),
];
