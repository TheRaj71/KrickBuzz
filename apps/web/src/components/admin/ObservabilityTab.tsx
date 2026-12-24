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
  ShieldAlert,
} from 'lucide-react';
import type { AdminMetricsSummaryDTO } from '@krikbuzz/shared';
import { api, ApiError } from '../../lib/api';

interface ObservabilityTabProps {
  token: string;
}

const GRAFANA_URL = ((import.meta.env.VITE_GRAFANA_URL as string | undefined) ?? '')
  .trim()
  .replace(/\/+$/, '');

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

  const matchEntries = summary ? Object.entries(summary.viewersByMatch) : [];

  return (
    <div className="space-y-4">
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-300" />
            <h3 className="font-display text-sm font-bold text-white">Live Telemetry</h3>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/15 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
          >
            {error}
          </div>
        )}

        {loading && !summary ? (
          <div className="grid grid-cols-2 gap-2.5 animate-pulse">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-white/10" />
            ))}
          </div>
        ) : summary ? (
          <>
            {/* Top KPI Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                  <Eye className="h-3.5 w-3.5 text-rose-400" />
                  Total Viewers
                </div>
                <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                  {summary.totalViewers.toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  Across {matchEntries.length} match{matchEntries.length === 1 ? '' : 'es'}
                </p>
              </div>

              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                  <MessageSquare className="h-3.5 w-3.5 text-emerald-300" />
                  Chat (Last 1h)
                </div>
                <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                  {summary.chatStats.totalMessagesLastHour.toLocaleString()}
                </p>
                <p className="text-[10px] text-rose-200 tabular-nums">
                  {summary.chatStats.blockedLastHour.toLocaleString()} blocked
                </p>
              </div>

              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                  <Ban className="h-3.5 w-3.5 text-rose-300" />
                  Banned Users
                </div>
                <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                  {summary.bannedUsersCount.toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-400">Active chat bans</p>
              </div>

              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-sky-300" />
                  Process Health
                </div>
                <p className="mt-1 font-display text-lg font-bold text-white tabular-nums">
                  {summary.memoryRssMb} MB <span className="text-xs font-normal text-slate-400">RSS</span>
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  Heap {summary.heapUsedMb} MB · Up {formatUptime(summary.uptimeSeconds)}
                </p>
              </div>
            </div>

            {/* Viewers by Match */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Viewers by Match
              </p>
              {matchEntries.length === 0 ? (
                <p className="text-xs text-slate-400">No matches active.</p>
              ) : (
                <div className="space-y-1.5">
                  {matchEntries.map(([id, count]) => (
                    <div
                      key={id}
                      className="flex items-center justify-between text-xs rounded-xl bg-black/25 px-3 py-1.5"
                    >
                      <span className="font-medium text-slate-200 truncate">{id}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-300 tabular-nums">
                        <Eye className="h-3 w-3 text-rose-400" />
                        {count.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Moderation Counts by Tier */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                Moderation Actions by Tier (All Time)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-2">
                  <p className="text-[10px] text-amber-200">Local Filter</p>
                  <p className="font-display text-base font-bold text-white tabular-nums">
                    {summary.moderationCounts.prefilter.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-2.5 py-2">
                  <p className="text-[10px] text-sky-200">Jev AI</p>
                  <p className="font-display text-base font-bold text-white tabular-nums">
                    {summary.moderationCounts.jev.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-2">
                  <p className="text-[10px] text-indigo-200">Gemini Fallback</p>
                  <p className="font-display text-base font-bold text-white tabular-nums">
                    {summary.moderationCounts.gemini_fallback.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-2.5 py-2">
                  <p className="text-[10px] text-rose-200">Admin</p>
                  <p className="font-display text-base font-bold text-white tabular-nums">
                    {summary.moderationCounts.admin.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Instance Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-emerald-300" />
                Instance: <strong className="text-white">{summary.instanceId}</strong>
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                  summary.mode === 'redis_cluster'
                    ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                    : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {summary.mode === 'redis_cluster' ? 'Redis Cluster Mode' : 'Single Instance Eco'}
              </span>
            </div>
          </>
        ) : null}
      </section>

      {/* External Grafana / Prometheus links — shown ONLY when VITE_GRAFANA_URL is configured */}
      {GRAFANA_URL.length > 0 && (
        <section className="glass rounded-3xl p-4 space-y-2.5">
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
            External Dashboards
          </h4>
          <div className="flex flex-wrap gap-2">
            <a
              href={`${GRAFANA_URL}/d/krikbuzz-live-overview`}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-btn inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Grafana Dashboard
            </a>
            <a
              href={GRAFANA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-pill inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-white/15"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Grafana Home
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
