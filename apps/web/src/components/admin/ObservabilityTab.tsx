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
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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
  const [history, setHistory] = useState<
    Array<{
      time: string;
      viewers: number;
      rssMb: number;
      heapMb: number;
      blockedLastHour: number;
      allowedLastHour: number;
      requests: number;
      wsFrames: number;
    }>
  >([]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminMetricsSummary(token);
      setSummary(res);
      const label = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const allowed = Math.max(
        0,
        res.chatStats.totalMessagesLastHour - res.chatStats.blockedLastHour,
      );
      setHistory((prev) => {
        const next = [
          ...prev,
          {
            time: label,
            viewers: Math.max(0, res.totalViewers),
            rssMb: res.memoryRssMb,
            heapMb: res.heapUsedMb,
            blockedLastHour: res.chatStats.blockedLastHour,
            allowedLastHour: allowed,
            requests: res.counters?.httpRequestsTotal ?? 0,
            wsFrames: res.counters?.wsMessagesSentTotal ?? 0,
          },
        ];
        return next.slice(-24);
      });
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
  const chatTotal1h = allowedCount + blockedCount;
  const allowedPct = chatTotal1h > 0 ? Math.round((allowedCount / chatTotal1h) * 100) : 100;
  const blockedPct = chatTotal1h > 0 ? 100 - allowedPct : 0;

  const autoHandledCount = summary
    ? summary.moderationCounts.prefilter +
      summary.moderationCounts.jev +
      summary.moderationCounts.gemini_fallback
    : 0;
  const autoHandledPct =
    totalModerationActions > 0
      ? Math.round((autoHandledCount / totalModerationActions) * 100)
      : 0;
  const adminPct =
    totalModerationActions > 0
      ? Math.round(((summary?.moderationCounts.admin ?? 0) / totalModerationActions) * 100)
      : 0;
  const jevAndFallbackTotal = summary
    ? summary.moderationCounts.jev + summary.moderationCounts.gemini_fallback
    : 0;
  const fallbackRatePct =
    jevAndFallbackTotal > 0
      ? Math.round(((summary?.moderationCounts.gemini_fallback ?? 0) / jevAndFallbackTotal) * 100)
      : 0;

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
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              <input
                type="search"
                value={rawFilter}
                onChange={(e) => setRawFilter(e.target.value)}
                placeholder="Filter metric..."
                className="flex-1 min-w-[120px] sm:w-36 sm:flex-none rounded-lg border border-white/[0.10] bg-[#161b22] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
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
                <span className="shrink-0 whitespace-nowrap rounded-full border border-white/[0.10] bg-[#161b22] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200 tabular-nums">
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
            <section className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-5">
              <div>
                <h3 className="text-[14px] font-semibold text-white">
                  Moderation Source Distribution
                </h3>
                <p className="text-xs text-zinc-400">
                  Cumulative actions across automated and admin tiers
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[196px_1fr] items-center gap-5">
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

              {/* Lower Insights: Chat Safety Ratio + Tier KPIs (fills card height cleanly) */}
              <div className="mt-auto space-y-4 border-t border-white/[0.06] pt-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-200">
                      Chat Safety Outcomes (Last 1h)
                    </span>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      {chatTotal1h.toLocaleString()} total ·{' '}
                      <span className="text-[#8ab4f8]">{allowedPct}% allowed</span>
                      {blockedCount > 0 && (
                        <>
                          {' · '}
                          <span className="text-[#fca5a5]">{blockedPct}% blocked</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#1c222b]">
                    {chatTotal1h > 0 ? (
                      <>
                        <div
                          className="h-full bg-[#4285f4] transition-[width] duration-300"
                          style={{ width: `${allowedPct}%` }}
                          title={`Allowed: ${allowedCount}`}
                        />
                        {blockedCount > 0 && (
                          <div
                            className="h-full bg-[#ef4444] transition-[width] duration-300"
                            style={{ width: `${blockedPct}%` }}
                            title={`Blocked: ${blockedCount}`}
                          />
                        )}
                      </>
                    ) : (
                      <div className="h-full w-full bg-[#1c222b]" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                    <span>Allowed: {allowedCount.toLocaleString()}</span>
                    <span>Blocked: {blockedCount.toLocaleString()}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                    <p className="text-[11px] text-zinc-400">Auto-Handled</p>
                    <p className="mt-1 text-lg font-bold text-[#8ab4f8] tabular-nums">
                      {autoHandledPct}%
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {autoHandledCount} actions
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                    <p className="text-[11px] text-zinc-400">Human Review</p>
                    <p className="mt-1 text-lg font-bold text-[#fca5a5] tabular-nums">
                      {adminPct}%
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {summary.moderationCounts.admin} admin
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                    <p className="text-[11px] text-zinc-400">G-Ai Fallback</p>
                    <p className="mt-1 text-lg font-bold text-[#d8b4fe] tabular-nums">
                      {fallbackRatePct}%
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {summary.moderationCounts.gemini_fallback} calls
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Grafana-Style Live Time-Series Telemetry Panels (15s rolling window) */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-white">
                    Memory RSS vs Heap Used
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Live process memory trend (MB · 15s polling)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-[#4285f4]" />
                    RSS
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
                    Heap
                  </span>
                </div>
              </div>

              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={
                      history.length > 0
                        ? history
                        : [
                            {
                              time: 'now',
                              viewers: summary.totalViewers,
                              rssMb: summary.memoryRssMb,
                              heapMb: summary.heapUsedMb,
                              blockedLastHour: blockedCount,
                              allowedLastHour: allowedCount,
                              requests: summary.counters?.httpRequestsTotal ?? 0,
                              wsFrames: summary.counters?.wsMessagesSentTotal ?? 0,
                            },
                          ]
                    }
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={TOOLTIP_ITEM_STYLE} />
                    <Line
                      type="monotone"
                      dataKey="rssMb"
                      name="Memory RSS (MB)"
                      stroke="#4285f4"
                      strokeWidth={2}
                      dot={history.length <= 2}
                      activeDot={{ r: 4, fill: '#4285f4', stroke: '#11141a', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="heapMb"
                      name="Heap Used (MB)"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={history.length <= 2}
                      activeDot={{ r: 4, fill: '#f59e0b', stroke: '#11141a', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-white">
                    Live Viewers &amp; Chat Activity
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Concurrent sockets and 1h blocked messages ({history.length} samples)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-[#4285f4]" />
                    Viewers
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
                    Blocked
                  </span>
                </div>
              </div>

              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={
                      history.length > 0
                        ? history
                        : [
                            {
                              time: 'now',
                              viewers: summary.totalViewers,
                              rssMb: summary.memoryRssMb,
                              heapMb: summary.heapUsedMb,
                              blockedLastHour: blockedCount,
                              allowedLastHour: allowedCount,
                              requests: summary.counters?.httpRequestsTotal ?? 0,
                              wsFrames: summary.counters?.wsMessagesSentTotal ?? 0,
                            },
                          ]
                    }
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={TOOLTIP_ITEM_STYLE}
                      cursor={{ fill: 'rgba(255,255,255,0.05)', stroke: 'none' }}
                    />
                    <Bar
                      dataKey="viewers"
                      name="Live Viewers"
                      fill="#4285f4"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="blockedLastHour"
                      name="Blocked (1h)"
                      fill="#ef4444"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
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
                  'shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold',
                  summary.mode === 'redis_cluster'
                    ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]'
                    : 'border-white/[0.14] bg-[#161b22] text-zinc-200',
                )}
              >
                {summary.mode === 'redis_cluster' ? 'Redis Cluster Mode' : 'Single Instance Eco'}
              </span>
            </div>

            {/* Mobile Key-Value Grid */}
            <div className="md:hidden grid grid-cols-2 gap-px bg-white/[0.06]">
              {[
                { label: 'Instance ID', value: summary.instanceId },
                { label: 'Node.js', value: summary.runtime?.nodeVersion ?? '—' },
                { label: 'Uptime', value: formatUptime(summary.uptimeSeconds) },
                {
                  label: 'Local WS',
                  value: String(summary.runtime?.wsConnectionsLocal ?? summary.totalViewers),
                },
                {
                  label: 'Heap Used',
                  value: `${summary.heapUsedMb} / ${summary.runtime?.heapTotalMb ?? '—'} MB`,
                },
                {
                  label: 'External Mem',
                  value: `${summary.runtime?.externalMb ?? '—'} MB`,
                },
                {
                  label: 'CPU (User/Sys)',
                  value: summary.runtime
                    ? `${summary.runtime.cpuUserSec}s / ${summary.runtime.cpuSystemSec}s`
                    : '—',
                },
                {
                  label: 'Loop Lag p99',
                  value:
                    summary.runtime?.eventLoopLagP99Ms !== null &&
                    summary.runtime?.eventLoopLagP99Ms !== undefined
                      ? `${summary.runtime.eventLoopLagP99Ms} ms`
                      : '—',
                },
              ].map((stat) => (
                <div key={stat.label} className="bg-[#11141a] p-3.5">
                  <p className="text-[11px] text-zinc-400">{stat.label}</p>
                  <p className="mt-1 truncate text-xs font-semibold text-white tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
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
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
