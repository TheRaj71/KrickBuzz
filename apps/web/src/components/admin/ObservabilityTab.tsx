import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Check,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  Gauge,
  Globe,
  Loader2,
  MessageSquare,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { AdminMetricsSummaryDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { AnimatedNumber } from '@/components/cricket/AnimatedScoreValue';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface ObservabilityTabProps {
  token: string;
}

const ENV_GRAFANA_URL = ((import.meta.env.VITE_GRAFANA_URL as string | undefined) ?? '')
  .trim()
  .replace(/\/+$/, '');

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '')
  .trim()
  .replace(/\/+$/, '');

const TOOLTIP_STYLE = {
  backgroundColor: '#161b22',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '10px',
  color: '#f4f4f5',
  fontSize: '12px',
};

const TOOLTIP_ITEM_STYLE = {
  color: '#f4f4f5',
};

function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export function ObservabilityTab({ token }: ObservabilityTabProps) {
  const [summary, setSummary] = useState<AdminMetricsSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedMetrics, setCopiedMetrics] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);
  const [rawLoading, setRawLoading] = useState(false);
  const [rawText, setRawText] = useState('');
  const [rawFilter, setRawFilter] = useState('');
  const [rawError, setRawError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminMetricsSummary(token);
      setSummary(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load system telemetry.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadSummary();
    const timer = window.setInterval(() => {
      void loadSummary();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [loadSummary]);

  const grafanaBase = (summary?.grafanaUrl || ENV_GRAFANA_URL || '').replace(/\/+$/, '');
  const grafanaOrigin = (() => {
    if (!grafanaBase) return '';
    try {
      return new URL(grafanaBase).origin;
    } catch {
      return grafanaBase;
    }
  })();
  const isGrafanaCloud = grafanaOrigin.includes('.grafana.net');
  const grafanaDashboardUrl = grafanaBase
    ? grafanaBase.includes('/d/') || grafanaBase.includes('/public-dashboards/')
      ? grafanaBase
      : `${grafanaBase}/dashboards`
    : '';
  const prometheusExploreUrl = grafanaOrigin
    ? isGrafanaCloud
      ? `${grafanaOrigin}/explore?schemaVersion=1&panes=${encodeURIComponent(
          JSON.stringify({
            p1: {
              datasource: 'grafanacloud-prom',
              queries: [{ refId: 'A', expr: 'krikbuzz_live_viewers' }],
              range: { from: 'now-1h', to: 'now' },
            },
          }),
        )}`
      : `${grafanaOrigin}/explore`
    : '';
  const metricsEndpointUrl = API_BASE ? `${API_BASE}/metrics` : `${window.location.origin}/metrics`;

  const handleOpenRawMetrics = async () => {
    setRawOpen(true);
    setRawLoading(true);
    setRawError(null);
    try {
      const res = await api.getAdminMetricsRaw(token);
      setRawText(res.text);
    } catch (err) {
      setRawError(err instanceof ApiError ? err.message : 'Failed to load raw metrics.');
    } finally {
      setRawLoading(false);
    }
  };

  const handleCopyRawMetrics = () => {
    if (!rawText) return;
    void navigator.clipboard?.writeText(rawText).then(() => {
      setCopiedMetrics(true);
      window.setTimeout(() => setCopiedMetrics(false), 1800);
    });
  };

  const handleDownloadRawMetrics = () => {
    if (!rawText) return;
    const blob = new Blob([rawText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `krikbuzz-metrics-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRawLines = rawText
    ? rawText
        .split('\n')
        .filter((line) => !rawFilter.trim() || line.toLowerCase().includes(rawFilter.trim().toLowerCase()))
        .join('\n')
    : '';

  const viewersList = summary
    ? Object.entries(summary.viewersByMatch)
        .map(([match, viewers]) => ({ match, viewers: Math.max(0, viewers) }))
        .sort((a, b) => b.viewers - a.viewers || a.match.localeCompare(b.match))
    : [];

  const maxMatchViewers = viewersList.reduce((max, item) => Math.max(max, item.viewers), 0);

  const moderationSourceData = summary
    ? [
        { name: 'Local Filter', count: summary.moderationCounts.prefilter, color: '#f59e0b' },
        { name: 'J-Ai', count: summary.moderationCounts.jev, color: '#4285f4' },
        { name: 'G-Ai', count: summary.moderationCounts.gemini_fallback, color: '#a855f7' },
        { name: 'Admin', count: summary.moderationCounts.admin, color: '#ef4444' },
      ]
    : [];

  const totalModerationActions = moderationSourceData.reduce((sum, d) => sum + d.count, 0);
  const nonZeroModerationData = moderationSourceData.filter((d) => d.count > 0);
  const donutChartData =
    totalModerationActions > 0
      ? nonZeroModerationData
      : [{ name: 'No actions', count: 1, color: '#1c222b' }];

  const allowedCount = summary
    ? Math.max(0, summary.chatStats.totalMessagesLastHour - summary.chatStats.blockedLastHour)
    : 0;
  const blockedCount = summary?.chatStats.blockedLastHour ?? 0;

  const heapPct =
    summary?.runtime && summary.runtime.heapTotalMb > 0
      ? Math.min(100, Math.round((summary.heapUsedMb / summary.runtime.heapTotalMb) * 100))
      : null;

  return (
    <div className="space-y-5">
      {/* Header + 1-Click Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-[#4285f4]" />
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              System Status &amp; Telemetry
            </h2>
            <p className="text-xs text-zinc-400">
              Live cluster counters, runtime health, and 1-click Grafana &amp; Prometheus access
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadSummary()}
          disabled={loading}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* Apple-Minimal Observability Action Bar */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#161b22] text-zinc-200">
            <Gauge className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold text-white">Observability Stack</h3>
            <p className="text-xs text-zinc-400 truncate">
              {grafanaBase
                ? grafanaBase
                : 'Configure GRAFANA_URL on backend or VITE_GRAFANA_URL on frontend.'}
            </p>
          </div>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0b0e13] p-1">
          {grafanaDashboardUrl && (
            <a
              href={grafanaDashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c222b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#252d39] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5 text-zinc-300" />
              Grafana
            </a>
          )}
          {prometheusExploreUrl && (
            <a
              href={prometheusExploreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors"
            >
              <Database className="h-3.5 w-3.5 text-zinc-400" />
              Prometheus
            </a>
          )}
          <button
            type="button"
            onClick={() => void handleOpenRawMetrics()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5 text-zinc-400" />
            Raw Metrics
          </button>
        </div>
      </section>

      {/* Authenticated Raw Prometheus Metrics Drawer */}
      {rawOpen && (
        <section className="rounded-2xl border border-white/[0.12] bg-[#0d1016] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Authenticated Prometheus Snapshot</p>
              <p className="truncate text-[11px] text-zinc-500">
                Fetched via admin JWT · {metricsEndpointUrl} requires METRICS_TOKEN if opened directly
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="search"
                value={rawFilter}
                onChange={(e) => setRawFilter(e.target.value)}
                placeholder="Filter metric..."
                className="w-36 rounded-lg border border-white/[0.10] bg-[#161b22] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyRawMetrics}
                disabled={!rawText}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#161b22] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#1c222b] disabled:opacity-40 cursor-pointer"
              >
                {copiedMetrics ? <Check className="h-3.5 w-3.5 text-[#8ab4f8]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedMetrics ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadRawMetrics}
                disabled={!rawText}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#161b22] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#1c222b] disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Save
              </button>
              <button
                type="button"
                onClick={() => setRawOpen(false)}
                aria-label="Close raw metrics"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="p-3">
            {rawLoading ? (
              <div className="flex h-40 items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading Prometheus metrics...
              </div>
            ) : rawError ? (
              <p className="p-4 text-xs text-[#fca5a5]">{rawError}</p>
            ) : (
              <pre
                data-lenis-prevent
                className="max-h-72 overflow-auto scrollbar-thin rounded-xl border border-white/[0.06] bg-[#090b0f] p-3 font-mono text-[11px] leading-relaxed text-zinc-300"
              >
                {filteredRawLines || '# No metrics matched your filter'}
              </pre>
            )}
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/12 px-4 py-2.5 text-[13px] text-[#fca5a5]"
        >
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse"
            />
          ))}
        </div>
      ) : summary ? (
        <>
          {/* Primary Audience & Safety KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <Eye className="h-3.5 w-3.5 text-[#4285f4]" />
                Total Viewers
              </div>
              <p className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.totalViewers} />
              </p>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                Across {viewersList.length} {viewersList.length === 1 ? 'match room' : 'match rooms'}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <MessageSquare className="h-3.5 w-3.5 text-[#4285f4]" />
                Chat (Last 1h)
              </div>
              <p className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.chatStats.totalMessagesLastHour} />
              </p>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                <span className="text-[#8ab4f8]">{allowedCount} allowed</span>
                {' · '}
                <span className="text-[#fca5a5]">{blockedCount} blocked</span>
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <Ban className="h-3.5 w-3.5 text-[#ef4444]" />
                Banned Users
              </div>
              <p className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.bannedUsersCount} />
              </p>
              <p className="mt-1 text-xs text-zinc-400">Active chat restrictions</p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <Cpu className="h-3.5 w-3.5 text-[#f59e0b]" />
                Memory RSS
              </div>
              <p className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.memoryRssMb} suffix=" MB" />
              </p>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                Heap {summary.heapUsedMb} MB{heapPct !== null ? ` (${heapPct}%)` : ''} · Up {formatUptime(summary.uptimeSeconds)}
              </p>
            </div>
          </div>

          {/* Cluster Counters Row (Since Instance Boot) */}
          {summary.counters && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Globe className="h-3.5 w-3.5 text-[#4285f4]" />
                  HTTP Requests
                </div>
                <p className="mt-2 text-xl font-bold text-white tabular-nums">
                  {summary.counters.httpRequestsTotal.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">Served since boot</p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Radio className="h-3.5 w-3.5 text-[#4285f4]" />
                  WS Frames Sent
                </div>
                <p className="mt-2 text-xl font-bold text-white tabular-nums">
                  {summary.counters.wsMessagesSentTotal.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">Realtime broadcasts</p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Activity className="h-3.5 w-3.5 text-[#f59e0b]" />
                  Balls Bowled
                </div>
                <p className="mt-2 text-xl font-bold text-white tabular-nums">
                  {summary.counters.ballsBowledTotal.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">Committed deliveries</p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#a855f7]" />
                  J-Ai Fallbacks
                </div>
                <p className="mt-2 text-xl font-bold text-white tabular-nums">
                  {summary.counters.jevFallbackTotal.toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">Handled by G-Ai</p>
              </div>
            </div>
          )}

          {/* Viewers & Moderation Breakdown */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Ranked Horizontal Meter List for Live Viewers */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-white">Live Viewers by Match</h3>
                  <p className="text-xs text-zinc-400">
                    Concurrent WebSocket audience per room
                  </p>
                </div>
                <span className="rounded-full border border-white/[0.10] bg-[#161b22] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200 tabular-nums">
                  {viewersList.length} {viewersList.length === 1 ? 'room' : 'rooms'}
                </span>
              </div>

              {viewersList.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-xl border border-white/[0.06] bg-[#161b22] text-xs text-zinc-400">
                  No active match rooms reported yet.
                </div>
              ) : (
                <div className="space-y-3.5 pt-1">
                  {viewersList.map((item) => {
                    const relativePct =
                      maxMatchViewers > 0
                        ? Math.max(item.viewers > 0 ? 4 : 0, (item.viewers / maxMatchViewers) * 100)
                        : 0;
                    const sharePct =
                      summary.totalViewers > 0
                        ? Math.round((item.viewers / summary.totalViewers) * 100)
                        : 0;

                    return (
                      <div key={item.match} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-[13px] font-medium text-zinc-100">
                            {item.match}
                          </span>
                          <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                            <span className="font-semibold text-white">
                              {item.viewers.toLocaleString()}
                            </span>
                            <span className="w-9 text-right text-[11px] text-zinc-400">
                              {sharePct}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1c222b]">
                          <div
                            className="h-full rounded-full bg-[#4285f4] transition-[width] duration-300"
                            style={{ width: `${relativePct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Donut Chart for Moderation Source Distribution */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold text-white">
                  Moderation Source Distribution
                </h3>
                <p className="text-xs text-zinc-400">
                  Cumulative actions across automated and admin tiers
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] items-center gap-5">
                <div className="relative mx-auto h-[196px] w-[196px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutChartData}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={86}
                        paddingAngle={
                          totalModerationActions > 0 && nonZeroModerationData.length > 1 ? 2 : 0
                        }
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {donutChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      {totalModerationActions > 0 && (
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          itemStyle={TOOLTIP_ITEM_STYLE}
                          formatter={(value) => {
                            const num = Number(value ?? 0);
                            const pct =
                              totalModerationActions > 0
                                ? Math.round((num / totalModerationActions) * 100)
                                : 0;
                            return [`${num.toLocaleString()} (${pct}%)`, 'Actions'];
                          }}
                        />
                      )}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold text-white tabular-nums leading-none">
                      {totalModerationActions.toLocaleString()}
                    </span>
                    <span className="mt-1 text-[11px] font-medium text-zinc-400">
                      {totalModerationActions === 1 ? 'Total action' : 'Total actions'}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {moderationSourceData.map((item) => {
                    const pct =
                      totalModerationActions > 0
                        ? Math.round((item.count / totalModerationActions) * 100)
                        : 0;

                    return (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#161b22] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate text-xs font-medium text-zinc-200">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                          <span className="font-semibold text-white">
                            {item.count.toLocaleString()}
                          </span>
                          <span className="w-9 text-right text-[11px] text-zinc-400">
                            {pct}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Detailed Node.js Runtime Health Table */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#4285f4]" />
                <h3 className="text-[14px] font-semibold text-white">
                  Runtime &amp; Cluster Diagnostics
                </h3>
              </div>
              <span
                className={cn(
                  'rounded-full border px-3 py-1 text-[11px] font-semibold',
                  summary.mode === 'redis_cluster'
                    ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]'
                    : 'border-white/[0.14] bg-[#161b22] text-zinc-200',
                )}
              >
                {summary.mode === 'redis_cluster' ? 'Redis Cluster Mode' : 'Single Instance Eco'}
              </span>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="border-white/[0.06] hover:bg-transparent">
                  <TableHead className="text-[11px] uppercase tracking-wider text-zinc-500">Metric</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-zinc-500">Value</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-zinc-500">Metric</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-zinc-500">Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="border-white/[0.06]">
                  <TableCell className="text-xs text-zinc-400">Instance ID</TableCell>
                  <TableCell className="text-xs font-semibold text-white">{summary.instanceId}</TableCell>
                  <TableCell className="text-xs text-zinc-400">Node.js Version</TableCell>
                  <TableCell className="text-xs font-semibold text-white tabular-nums">
                    {summary.runtime?.nodeVersion ?? '—'}
                  </TableCell>
                </TableRow>
                <TableRow className="border-white/[0.06]">
                  <TableCell className="text-xs text-zinc-400">Process Uptime</TableCell>
                  <TableCell className="text-xs font-semibold text-white tabular-nums">
                    {formatUptime(summary.uptimeSeconds)}
                  </TableCell>
                  <TableCell className="text-xs text-zinc-400">Local WS Sockets</TableCell>
                  <TableCell className="text-xs font-semibold text-white tabular-nums">
                    {summary.runtime?.wsConnectionsLocal ?? summary.totalViewers}
                  </TableCell>
                </TableRow>
                <TableRow className="border-white/[0.06]">
                  <TableCell className="text-xs text-zinc-400">Heap Used / Total</TableCell>
                  <TableCell className="text-xs font-semibold text-white tabular-nums">
                    {summary.heapUsedMb} MB / {summary.runtime?.heapTotalMb ?? '—'} MB
                  </TableCell>
                  <TableCell className="text-xs text-zinc-400">External Memory</TableCell>
                  <TableCell className="text-xs font-semibold text-white tabular-nums">
                    {summary.runtime?.externalMb ?? '—'} MB
                  </TableCell>
                </TableRow>
                <TableRow className="border-white/[0.06]">
                  <TableCell className="text-xs text-zinc-400">CPU Time (User / Sys)</TableCell>
                  <TableCell className="text-xs font-semibold text-white tabular-nums">
                    {summary.runtime
                      ? `${summary.runtime.cpuUserSec}s / ${summary.runtime.cpuSystemSec}s`
                      : '—'}
                  </TableCell>
                  <TableCell className="text-xs text-zinc-400">Event Loop Lag (p99)</TableCell>
                  <TableCell className="text-xs font-semibold text-[#8ab4f8] tabular-nums">
                    {summary.runtime?.eventLoopLagP99Ms !== null &&
                    summary.runtime?.eventLoopLagP99Ms !== undefined
                      ? `${summary.runtime.eventLoopLagP99Ms} ms`
                      : '—'}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </section>
        </>
      ) : null}
    </div>
  );
}
