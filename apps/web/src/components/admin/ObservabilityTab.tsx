import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Cpu,
  ExternalLink,
  Eye,
  MessageSquare,
  RefreshCw,
  Server,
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
import { cn } from '@/lib/utils';

interface ObservabilityTabProps {
  token: string;
}

const GRAFANA_URL = ((import.meta.env.VITE_GRAFANA_URL as string | undefined) ?? '')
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-[#4285f4]" />
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              System Status &amp; Telemetry
            </h2>
            <p className="text-xs text-zinc-400">
              Auto-refreshes every 15 seconds from the active API cluster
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
              <p className="mt-1 text-xs text-[#fca5a5] tabular-nums">
                {allowedCount} allowed · {blockedCount} blocked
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
                Heap {summary.heapUsedMb} MB · Up {formatUptime(summary.uptimeSeconds)}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Horizontal Bar / Progress Meter List for Live Viewers */}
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

            {/* Donut / Pie Chart for Moderation Source Distribution */}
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
                        paddingAngle={totalModerationActions > 0 && nonZeroModerationData.length > 1 ? 2 : 0}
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#11141a] px-5 py-3.5 text-[13px] text-zinc-300">
            <span className="inline-flex items-center gap-2">
              <Server className="h-4 w-4 text-[#4285f4]" />
              Instance: <strong className="text-white">{summary.instanceId}</strong>
            </span>
            <span
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold',
                summary.mode === 'redis_cluster'
                  ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]'
                  : 'border-white/[0.14] bg-[#161b22] text-zinc-200',
              )}
            >
              {summary.mode === 'redis_cluster' ? 'Redis Cluster Mode' : 'Single Instance Eco'}
            </span>
          </div>
        </>
      ) : null}

      {GRAFANA_URL.length > 0 && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[13px] font-semibold text-white">External Grafana Dashboards</h3>
            <p className="text-xs text-zinc-400">Open full Prometheus metrics explorer</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`${GRAFANA_URL}/d/krikbuzz-live-overview`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Grafana
            </a>
            <a
              href={GRAFANA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#161b22] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#1c222b] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Home
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
