import { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Newspaper,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { NewsArticleDTO, NewsCategory } from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const CATEGORIES: NewsCategory[] = [
  'All',
  'India',
  'T20I',
  'Leagues',
  'Women',
  'Test',
  'International',
];

function formatRelativeTime(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 60_000) return 'Just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function ArticleImage({
  src,
  alt,
  className,
}: {
  src: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-[#161b22] text-zinc-600',
          className,
        )}
      >
        <Newspaper className="h-8 w-8" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('object-cover bg-[#161b22]', className)}
    />
  );
}

export function NewsTab() {
  const [articles, setArticles] = useState<NewsArticleDTO[]>([]);
  const [source, setSource] = useState<'live_rss' | 'cached_rss' | 'fallback' | null>(null);
  const [category, setCategory] = useState<NewsCategory>('All');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNews = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await api.getNews({ refresh: forceRefresh });
      setArticles(res.articles);
      setSource(res.source);
    } catch {
      setError('Unable to load live cricket headlines right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadNews(false);
  }, [loadNews]);

  const filtered = articles.filter((a) => {
    if (category !== 'All' && a.category !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${a.title} ${a.summary} ${a.category}`.toLowerCase().includes(q);
  });

  const lead = filtered[0] ?? null;
  const rest = filtered.slice(1);

  return (
    <section className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#3b82f6]/30 bg-[#3b82f6]/12 text-[#60a5fa]">
              <Newspaper className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Cricket News Live
              </h2>
              <p className="text-[11px] text-zinc-400">
                {source === 'live_rss'
                  ? 'Updated live from BBC Sport Cricket'
                  : source === 'cached_rss'
                    ? 'Live headlines (cached)'
                    : 'Curated cricket headlines'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadNews(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-[#161b22] px-3 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-[#1c222b] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            Refresh
          </button>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  category === cat
                    ? 'bg-white text-[#090b0f] border-white'
                    : 'bg-[#161b22] text-zinc-400 border-white/[0.08] hover:text-zinc-100',
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative sm:w-52 shrink-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search headlines..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#161b22] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#4285f4]/50 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 px-4 py-3 text-xs text-[#fca5a5]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="h-56 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse md:col-span-2" />
          <div className="h-44 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
          <div className="h-44 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-zinc-200">No stories matched</p>
          <p className="text-xs text-zinc-500">
            Try switching categories or clearing your search query.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Featured Lead Story */}
          {lead && (
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group grid overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141a] hover:border-white/[0.16] transition-colors md:grid-cols-[1.2fr_1fr]"
            >
              <div className="relative aspect-[16/10] md:aspect-auto md:min-h-[240px] overflow-hidden bg-[#161b22]">
                <ArticleImage
                  src={lead.imageUrl}
                  alt={lead.title}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </div>
              <div className="flex flex-col justify-between p-4 sm:p-5 space-y-3">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                    <span className="rounded-md border border-[#4285f4]/35 bg-[#4285f4]/12 px-2 py-0.5 text-[#8ab4f8]">
                      {lead.category}
                    </span>
                    <span className="text-zinc-500 tabular-nums">
                      {formatRelativeTime(lead.publishedAt)}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold leading-snug tracking-tight text-white group-hover:text-[#8ab4f8] transition-colors">
                    {lead.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-zinc-400 line-clamp-3">
                    {lead.summary}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
                  <span className="text-zinc-500">{lead.source}</span>
                  <span className="inline-flex items-center gap-1 font-medium text-zinc-200 group-hover:text-white">
                    Read story
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
              </div>
            </a>
          )}

          {/* Grid of Headlines */}
          {rest.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {rest.map((article) => (
                <a
                  key={article.id}
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141a] hover:border-white/[0.16] transition-colors"
                >
                  <div className="aspect-[16/9] w-full overflow-hidden bg-[#161b22]">
                    <ArticleImage
                      src={article.imageUrl}
                      alt={article.title}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                        <span className="rounded border border-white/[0.10] bg-[#1c222b] px-1.5 py-0.5 text-zinc-300">
                          {article.category}
                        </span>
                        <span className="text-zinc-500 tabular-nums">
                          {formatRelativeTime(article.publishedAt)}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-[13px] font-semibold leading-snug text-zinc-100 group-hover:text-white line-clamp-2">
                        {article.title}
                      </h3>
                      <p className="text-[11px] leading-relaxed text-zinc-500 line-clamp-2">
                        {article.summary}
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] text-zinc-500">
                      <span>{article.source}</span>
                      <ExternalLink className="h-3 w-3 text-zinc-400 group-hover:text-white" />
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
