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
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminMetricsSummaryDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { AnimatedNumber } from '@/components/cricket/AnimatedScoreValue';
import { cn } from '@/lib/utils';

interface ObservabilityTabProps {
  token: string;
}

const GRAFANA_URL = ((import.meta.env.VITE_GRAFANA_URL as string | undefined) ?? '')
  .trim()
  .replace(/\/+$/, '');

const TOOLTIP_STYLE = {
  backgroundColor: '#161b22',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '12px',
  color: '#f4f4f5',
  fontSize: '12px',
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
      setError(err instanceof ApiError ? err.message : 'Failed to load telemetry.');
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

  const viewersChartData = summary
    ? Object.entries(summary.viewersByMatch).map(([match, viewers]) => ({
        match: match.length > 14 ? `${match.slice(0, 12)}..` : match,
        viewers,
      }))
    : [];

  const moderationChartData = summary
    ? [
        { tier: 'Local Filter', count: summary.moderationCounts.prefilter, color: '#f59e0b' },
        { tier: 'Jev AI', count: summary.moderationCounts.jev, color: '#3b82f6' },
        { tier: 'Gemini', count: summary.moderationCounts.gemini_fallback, color: '#94a3b8' },
        { tier: 'Admin', count: summary.moderationCounts.admin, color: '#ef4444' },
      ]
    : [];

  const chatVolumeData = summary
    ? [
        {
          label: 'Allowed',
          value: Math.max(
            0,
            summary.chatStats.totalMessagesLastHour - summary.chatStats.blockedLastHour,
          ),
          color: '#4285f4',
        },
        {
          label: 'Blocked',
          value: summary.chatStats.blockedLastHour,
          color: '#ef4444',
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#4285f4]" />
          <h3 className="text-sm font-semibold text-white">Runtime Telemetry</h3>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-[#161b22] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:bg-[#1c222b] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/12 px-3.5 py-2 text-xs text-[#fca5a5]"
        >
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse"
            />
          ))}
        </div>
      ) : summary ? (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                <Eye className="h-3.5 w-3.5 text-[#4285f4]" />
                Total Viewers
              </div>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.totalViewers} />
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                Across {viewersChartData.length} matches
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                <MessageSquare className="h-3.5 w-3.5 text-[#3b82f6]" />
                Chat (1h)
              </div>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.chatStats.totalMessagesLastHour} />
              </p>
              <p className="mt-0.5 text-[11px] text-[#fca5a5] tabular-nums">
                {summary.chatStats.blockedLastHour} blocked
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                <Ban className="h-3.5 w-3.5 text-[#ef4444]" />
                Banned Users
              </div>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.bannedUsersCount} />
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">Active chat restrictions</p>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                <Cpu className="h-3.5 w-3.5 text-[#f59e0b]" />
                Memory RSS
              </div>
              <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                <AnimatedNumber value={summary.memoryRssMb} suffix=" MB" />
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                Heap {summary.heapUsedMb} MB · Up {formatUptime(summary.uptimeSeconds)}
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Live Viewers by Match */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-white">Live Viewers by Match</h4>
                <p className="text-[11px] text-zinc-500">Concurrent WebSocket audience</p>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={viewersChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="match" stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <Bar dataKey="viewers" name="Viewers" fill="#4285f4" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Moderation Breakdown */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-white">Moderation by Tier</h4>
                <p className="text-[11px] text-zinc-500">All-time actions across pipeline stages</p>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={moderationChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="tier" stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <Bar dataKey="count" name="Actions" radius={[4, 4, 0, 0]}>
                      {moderationChartData.map((entry) => (
                        <Cell key={entry.tier} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Chat Allowed vs Blocked Ratio */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3 lg:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-white">Chat Throughput (Last Hour)</h4>
                  <p className="text-[11px] text-zinc-500">Allowed broadcast vs blocked messages</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-zinc-400 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#4285f4]" />
                    Allowed: {chatVolumeData[0]?.value ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
                    Blocked: {chatVolumeData[1]?.value ?? 0}
                  </span>
                </div>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chatVolumeData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 16, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                    <XAxis type="number" stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="label" stroke="#a1a1aa" fontSize={11} tickLine={false} axisLine={false} width={60} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <Bar dataKey="value" name="Messages" radius={[0, 4, 4, 0]} barSize={24}>
                      {chatVolumeData.map((entry) => (
                        <Cell key={entry.label} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Instance Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#11141a] px-4 py-3 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-2">
              <Server className="h-3.5 w-3.5 text-[#4285f4]" />
              Instance: <strong className="text-white">{summary.instanceId}</strong>
            </span>
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                summary.mode === 'redis_cluster'
                  ? 'border-[#3b82f6]/35 bg-[#3b82f6]/12 text-[#93c5fd]'
                  : 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]',
              )}
            >
              {summary.mode === 'redis_cluster' ? 'Redis Cluster Mode' : 'Single Instance Eco'}
            </span>
          </div>
        </>
      ) : null}

      {GRAFANA_URL.length > 0 && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              External Dashboards
            </h4>
            <p className="text-[11px] text-zinc-500">Full Prometheus / Grafana metrics explorer</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`${GRAFANA_URL}/d/krikbuzz-live-overview`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Grafana
            </a>
            <a
              href={GRAFANA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.10] bg-[#161b22] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#1c222b] transition-colors"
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
