import type { FastifyInstance } from 'fastify';
import type { NewsArticleDTO, NewsResponseDTO } from '@krikbuzz/shared';

const BBC_CRICKET_RSS = 'https://feeds.bbci.co.uk/sport/cricket/rss.xml';
const CACHE_TTL_MS = 10 * 60_000;

interface CacheState {
  articles: NewsArticleDTO[];
  updatedAt: number;
}

let cache: CacheState | null = null;

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i');
  const m = block.match(re);
  return m?.[1] ? decodeEntities(m[1]) : '';
}

function extractImageUrl(block: string): string | null {
  const m = block.match(/(?:media:thumbnail|media:content|enclosure)[^>]+url="([^"]+)"/i);
  const raw = m?.[1]?.trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  // Upgrade BBC standard 240px thumbnails to crisp 800px editorial photos
  return raw.replace(/\/ace\/standard\/240\//i, '/ace/standard/800/');
}

function inferCategory(title: string, summary: string): NewsArticleDTO['category'] {
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(women|wbbl|indw|rsaw|female|smriti|mandhana|harmanpreet|knight|healey)\b/.test(text)) {
    return 'Women';
  }
  if (/\b(ipl|bbl|big bash|psl|sa20|ilt20|hundred|franchise|auction|renegades|hurricanes|strikers|thunder)\b/.test(text)) {
    return 'Leagues';
  }
  if (/\b(india|ind |bcci|kohli|rohit|bumrah|iyer|tilak|samson|ishan|arshdeep|gambhir)\b/.test(text)) {
    return 'India';
  }
  if (/\b(t20i|t20\b|sri lanka|twenty20)\b/.test(text)) {
    return 'T20I';
  }
  if (/\b(test|ashes|ranji|red-ball|championship|innings|county)\b/.test(text)) {
    return 'Test';
  }
  return 'International';
}

function parseRssFeed(xml: string): NewsArticleDTO[] {
  const items = xml.match(/<item>([\s\S]*?)<\/item>/gi) ?? [];
  const results: NewsArticleDTO[] = [];

  for (let i = 0; i < items.length; i++) {
    const block = items[i] ?? '';
    const title = extractTag(block, 'title');
    const url = extractTag(block, 'link');
    const summary = extractTag(block, 'description');
    const pubDate = extractTag(block, 'pubDate');
    const imageUrl = extractImageUrl(block);

    if (!title || !url || !/^https?:\/\//i.test(url)) continue;

    const parsedDate = pubDate ? Date.parse(pubDate) : NaN;
    const publishedAt = Number.isFinite(parsedDate)
      ? new Date(parsedDate).toISOString()
      : new Date().toISOString();

    results.push({
      id: `bbc-${i}-${Buffer.from(url).toString('base64url').slice(0, 12)}`,
      title,
      summary: summary || title,
      url,
      imageUrl,
      source: 'BBC Sport Cricket',
      category: inferCategory(title, summary),
      publishedAt,
    });
  }

  return results.slice(0, 24);
}

const FALLBACK_ARTICLES: NewsArticleDTO[] = [
  {
    id: 'kb-ind-sl-series-preview',
    title: 'India lead Sri Lanka 1-0 as three-match T20I series heads to Cuttack',
    summary:
      'Shreyas Iyer leads a young Indian batting core into the 2nd T20I at Barabati Stadium before the series finale in Kolkata.',
    url: 'https://www.bbc.com/sport/cricket',
    imageUrl: null,
    source: 'Krikbuzz Desk',
    category: 'India',
    publishedAt: new Date().toISOString(),
  },
  {
    id: 'kb-bbl-season',
    title: 'Big Bash League 2026: Strikers chase down Thunder in tense finish',
    summary:
      'Adelaide Strikers sealed a four-wicket win with eight balls to spare while Melbourne Renegades prepare for Hobart Hurricanes.',
    url: 'https://www.bbc.com/sport/cricket',
    imageUrl: null,
    source: 'Krikbuzz Desk',
    category: 'Leagues',
    publishedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
  },
];

async function fetchLiveNews(): Promise<{ articles: NewsArticleDTO[]; source: NewsResponseDTO['source']; updatedAt: string }> {
  const now = Date.now();
  if (cache && now - cache.updatedAt < CACHE_TTL_MS) {
    return {
      articles: cache.articles,
      source: 'cached_rss',
      updatedAt: new Date(cache.updatedAt).toISOString(),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(BBC_CRICKET_RSS, {
      signal: controller.signal,
      headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+https://krikbuzz.local)' },
    });
    if (!res.ok) throw new Error(`RSS HTTP ${res.status}`);
    const xml = await res.text();
    const parsed = parseRssFeed(xml);
    if (parsed.length === 0) throw new Error('RSS returned zero items');

    cache = { articles: parsed, updatedAt: now };
    return {
      articles: parsed,
      source: 'live_rss',
      updatedAt: new Date(now).toISOString(),
    };
  } catch {
    if (cache && cache.articles.length > 0) {
      return {
        articles: cache.articles,
        source: 'cached_rss',
        updatedAt: new Date(cache.updatedAt).toISOString(),
      };
    }
    return {
      articles: FALLBACK_ARTICLES,
      source: 'fallback',
      updatedAt: new Date(now).toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function newsRoutes(app: FastifyInstance): Promise<void> {
  app.get<{
    Querystring: { category?: string; q?: string; refresh?: string };
  }>('/api/news', async (req) => {
    if (req.query.refresh === '1') {
      cache = null;
    }
    const { articles, source, updatedAt } = await fetchLiveNews();
    const cat = req.query.category?.trim();
    const q = req.query.q?.trim().toLowerCase();

    let filtered = articles;
    if (cat && cat !== 'All') {
      filtered = filtered.filter((a) => a.category.toLowerCase() === cat.toLowerCase());
    }
    if (q) {
      filtered = filtered.filter((a) =>
        `${a.title} ${a.summary} ${a.category}`.toLowerCase().includes(q),
      );
    }

    const body: NewsResponseDTO = {
      articles: filtered,
      source,
      updatedAt,
    };
    return body;
  });
}
