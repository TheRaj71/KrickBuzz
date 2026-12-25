import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flag,
  MessageSquareOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  AdminUserDTO,
  ChatAppealDTO,
  ChatMessageDTO,
  ModerationAction,
  ModerationLogDTO,
  ModerationSource,
} from '@krikbuzz/shared';
import { api, ApiError, type ModerationLogsResponse } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface ModerationTabProps {
  matchId: string;
  token: string;
  currentUserId: string;
  chatMessages: ChatMessageDTO[];
  appeals: ChatAppealDTO[];
  bannedUsers: AdminUserDTO[];
  loadingSharedState: boolean;
  onRefreshModerationState: () => Promise<void>;
  onMessageDeleted: (messageId: string) => void;
}

type SourceFilter = 'all' | Exclude<ModerationSource, 'fallback'>;
type ActionFilter = 'all' | ModerationAction;

const SOURCE_META: Record<
  Exclude<ModerationSource, 'fallback'>,
  { label: string; cls: string }
> = {
  prefilter: {
    label: 'Local Filter',
    cls: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
  },
  jev: {
    label: 'J-Ai',
    cls: 'border-[#4285f4]/40 bg-[#4285f4]/14 text-[#8ab4f8]',
  },
  gemini_fallback: {
    label: 'G-Ai',
    cls: 'border-zinc-500/45 bg-zinc-700/35 text-zinc-100',
  },
  admin: {
    label: 'Admin',
    cls: 'border-[#ef4444]/40 bg-[#ef4444]/12 text-[#fca5a5]',
  },
};

const ACTION_META: Record<ModerationAction, { label: string; cls: string }> = {
  blocked: { label: 'Blocked', cls: 'border-[#ef4444]/40 bg-[#ef4444]/12 text-[#fca5a5]' },
  removed: { label: 'Removed', cls: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]' },
  banned: { label: 'Banned', cls: 'border-[#ef4444]/50 bg-[#ef4444]/20 text-[#fecaca]' },
  unbanned: { label: 'Unbanned', cls: 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]' },
  promoted: { label: 'Promoted', cls: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]' },
  demoted: { label: 'Demoted', cls: 'border-white/[0.15] bg-[#1c222b] text-zinc-200' },
};

function ConfidenceMeter({ confidence }: { confidence: number | null | undefined }) {
  if (typeof confidence !== 'number' || Number.isNaN(confidence)) {
    return <span className="text-xs text-zinc-500">N/A</span>;
  }
  const normalized = confidence > 1 ? confidence : confidence * 100;
  const pct = Math.max(0, Math.min(100, Math.round(normalized)));
  const isHigh = pct >= 80;
  const isMedium = pct >= 50 && pct < 80;
  const barColor = isHigh ? 'bg-[#ef4444]' : isMedium ? 'bg-[#f59e0b]' : 'bg-[#4285f4]';
  const textColor = isHigh
    ? 'text-[#fca5a5]'
    : isMedium
      ? 'text-[#fcd34d]'
      : 'text-[#8ab4f8]';

  return (
    <div className="w-[128px] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('text-xs font-bold tabular-nums', textColor)}>{pct}%</span>
        <span className="text-[11px] font-medium text-zinc-400">
          {isHigh ? 'High' : isMedium ? 'Medium' : 'Low'}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Moderation confidence ${pct}%`}
        className="h-2 w-full overflow-hidden rounded-full bg-[#1c222b]"
      >
        <div
          className={cn('h-full rounded-full transition-[width]', barColor)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ModerationTab({
  matchId,
  token,
  currentUserId,
  chatMessages,
  appeals,
  bannedUsers,
  loadingSharedState,
  onRefreshModerationState,
  onMessageDeleted,
}: ModerationTabProps) {
  const [logsData, setLogsData] = useState<ModerationLogsResponse | null>(null);
  const [expandedAppealId, setExpandedAppealId] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const logsRes = await api.getModerationLogs(matchId, token, {
        limit: 100,
        source: sourceFilter === 'all' ? '' : sourceFilter,
        action: actionFilter === 'all' ? '' : actionFilter,
      });
      setLogsData(logsRes);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to load moderation logs.',
      });
    } finally {
      setLoadingLogs(false);
    }
  }, [matchId, token, sourceFilter, actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const refreshAll = async () => {
    await Promise.all([loadLogs(), onRefreshModerationState()]);
  };

  const bannedUserIds = new Set(bannedUsers.map((u) => u.id));
  const openAppealsCount = appeals.filter((a) => a.status === 'open').length;

  const handleRemoveMessage = async (messageId: string) => {
    setBusyKey(`del:${messageId}`);
    setFeedback(null);
    try {
      await api.deleteAdminChatMessage(matchId, token, messageId, 'Removed by moderator');
      onMessageDeleted(messageId);
      setFeedback({ ok: true, text: 'Chat message removed.' });
      await refreshAll();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to remove message.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBan = async (userId: string, label: string) => {
    setBusyKey(`ban:${userId}`);
    setFeedback(null);
    try {
      await api.banUser(userId, token, {
        reason: 'Banned by match moderator',
        matchId,
      });
      setFeedback({ ok: true, text: `Banned ${label} from chat.` });
      await refreshAll();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to ban user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnban = async (userId: string, label: string) => {
    setBusyKey(`unban:${userId}`);
    setFeedback(null);
    try {
      const res = (await api.unbanUser(userId, token, {
        reason: 'Unbanned by match moderator',
        matchId,
      })) as { resolvedAppealsCount?: number };
      const resolvedCount =
        typeof res.resolvedAppealsCount === 'number' ? res.resolvedAppealsCount : 0;
      setFeedback({
        ok: true,
        text:
          resolvedCount > 0
            ? `Unbanned ${label} and auto-resolved ${resolvedCount} open appeal${resolvedCount === 1 ? '' : 's'}.`
            : `Unbanned ${label}.`,
      });
      await refreshAll();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to unban user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveAppeal = async (appealId: string, action: 'unblock' | 'dismiss') => {
    setBusyKey(`appeal:${appealId}`);
    setFeedback(null);
    try {
      await api.resolveAdminAppeal(token, appealId, action);
      setFeedback({
        ok: true,
        text:
          action === 'unblock'
            ? 'Appeal approved. User unblocked, strikes cleared, and banned list synced.'
            : 'Appeal dismissed.',
      });
      await refreshAll();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to update appeal.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const logs: ModerationLogDTO[] = logsData?.logs ?? [];
  const refreshing = loadingLogs || loadingSharedState;

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={cn(
            'rounded-xl border px-4 py-2.5 text-[13px] font-medium',
            feedback.ok
              ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
              : 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]',
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* Appeals Queue */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-3 border-b border-white/[0.06] bg-[#161b22] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Flag className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-white">Appeals Queue</h2>
              <p className="text-xs text-zinc-400">
                Review fan appeals and triggered AI moderation incidents
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={cn(
                'whitespace-nowrap shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
                openAppealsCount > 0
                  ? 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]'
                  : 'border-white/[0.12] bg-[#11141a] text-zinc-300',
              )}
            >
              {openAppealsCount} open
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={() => void refreshAll()}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        {appeals.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-zinc-400">
            No fan appeals or raised issues yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="min-w-[180px]">Fan</TableHead>
                <TableHead className="w-[100px]">Status</TableHead>
                <TableHead className="w-[90px]">Strikes</TableHead>
                <TableHead className="min-w-[260px]">Appeal Reason</TableHead>
                <TableHead className="w-[130px]">Submitted</TableHead>
                <TableHead className="text-right min-w-[280px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appeals.map((appeal) => {
                const isOpen = expandedAppealId === appeal.id;
                return (
                  <Fragment key={appeal.id}>
                    <TableRow className="align-top">
                      <TableCell>
                        <p className="text-[13px] font-semibold text-white">{appeal.userName}</p>
                        <p className="text-xs text-zinc-400">{appeal.userEmail}</p>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize',
                            appeal.status === 'open'
                              ? 'border-[#f59e0b]/40 bg-[#f59e0b]/14 text-[#fcd34d]'
                              : appeal.status === 'resolved'
                                ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]'
                                : 'border-white/[0.14] bg-[#1c222b] text-zinc-300',
                          )}
                        >
                          {appeal.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex rounded-md border border-[#ef4444]/35 bg-[#ef4444]/12 px-2 py-0.5 text-xs font-semibold text-[#fca5a5] tabular-nums">
                          {appeal.strikeCount}
                        </span>
                      </TableCell>
                      <TableCell>
                        <p className="text-[13px] text-zinc-100 leading-relaxed whitespace-normal break-words">
                          {appeal.reason}
                        </p>
                        {appeal.adminNote && (
                          <p className="mt-1 text-xs text-zinc-400">
                            Note: {appeal.adminNote}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-zinc-400 whitespace-nowrap tabular-nums">
                        {new Date(appeal.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        {new Date(appeal.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setExpandedAppealId(isOpen ? null : appeal.id)}
                          >
                            {isOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            Incidents ({appeal.incidents.length})
                          </Button>
                          {appeal.status === 'open' && (
                            <>
                              <Button
                                type="button"
                                variant="accent"
                                size="sm"
                                disabled={busyKey === `appeal:${appeal.id}`}
                                onClick={() => void handleResolveAppeal(appeal.id, 'unblock')}
                              >
                                Unblock &amp; Resolve
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busyKey === `appeal:${appeal.id}`}
                                onClick={() => void handleResolveAppeal(appeal.id, 'dismiss')}
                                className="border-[#ef4444]/35 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                              >
                                Dismiss
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>

                    {isOpen && (
                      <TableRow className="bg-[#0d1117] hover:bg-[#0d1117]">
                        <TableCell colSpan={6} className="p-4">
                          <div className="rounded-xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
                            <div className="border-b border-white/[0.06] bg-[#161b22] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                              Triggered Moderation Incidents ({appeal.incidents.length})
                            </div>
                            {appeal.incidents.length === 0 ? (
                              <p className="px-4 py-5 text-xs text-zinc-400">
                                No prior moderation triggers recorded for this user.
                              </p>
                            ) : (
                              <Table>
                                <TableHeader>
                                  <TableRow className="hover:bg-transparent">
                                    <TableHead className="w-[120px]">Source</TableHead>
                                    <TableHead className="w-[100px]">Action</TableHead>
                                    <TableHead className="w-[160px]">Confidence</TableHead>
                                    <TableHead>Message &amp; Reason</TableHead>
                                    <TableHead className="text-right w-[150px]">Time</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {appeal.incidents.map((inc) => {
                                    const sm = SOURCE_META[inc.source] ?? SOURCE_META.admin;
                                    const am = ACTION_META[inc.action] ?? {
                                      label: inc.action,
                                      cls: 'border-white/[0.15] bg-[#1c222b] text-zinc-200',
                                    };
                                    return (
                                      <TableRow key={inc.id} className="align-top">
                                        <TableCell>
                                          <span
                                            className={cn(
                                              'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                                              sm.cls,
                                            )}
                                          >
                                            {sm.label}
                                          </span>
                                        </TableCell>
                                        <TableCell>
                                          <span
                                            className={cn(
                                              'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                                              am.cls,
                                            )}
                                          >
                                            {am.label}
                                          </span>
                                        </TableCell>
                                        <TableCell>
                                          <ConfidenceMeter confidence={inc.confidence} />
                                        </TableCell>
                                        <TableCell>
                                          {inc.messageText && (
                                            <p className="text-[13px] font-medium text-white whitespace-normal break-words mb-1">
                                              &ldquo;{inc.messageText}&rdquo;
                                            </p>
                                          )}
                                          <p className="text-xs text-zinc-300 leading-relaxed whitespace-normal break-words">
                                            {inc.reason}
                                          </p>
                                        </TableCell>
                                        <TableCell className="text-right text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                                          {new Date(inc.createdAt).toLocaleString()}
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>

      {/* AI Moderation Logs */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-3 border-b border-white/[0.06] bg-[#161b22] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#4285f4]" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-white">AI Moderation Logs</h2>
              <p className="text-xs text-zinc-400">
                Audit trail with model source, confidence meter, and full reason text
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="flex-1 min-w-[130px] sm:w-[150px] sm:flex-none">
              <Select
                value={sourceFilter}
                onValueChange={(v) => setSourceFilter(v as SourceFilter)}
              >
                <SelectTrigger aria-label="Filter logs by source">
                  <SelectValue placeholder="All Sources" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="prefilter">Local Filter</SelectItem>
                  <SelectItem value="jev">J-Ai</SelectItem>
                  <SelectItem value="gemini_fallback">G-Ai</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 min-w-[130px] sm:w-[150px] sm:flex-none">
              <Select
                value={actionFilter}
                onValueChange={(v) => setActionFilter(v as ActionFilter)}
              >
                <SelectTrigger aria-label="Filter logs by action">
                  <SelectValue placeholder="All Actions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Actions</SelectItem>
                  <SelectItem value="blocked">Blocked</SelectItem>
                  <SelectItem value="removed">Removed</SelectItem>
                  <SelectItem value="banned">Banned</SelectItem>
                  <SelectItem value="unbanned">Unbanned</SelectItem>
                  <SelectItem value="promoted">Promoted</SelectItem>
                  <SelectItem value="demoted">Demoted</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {logsData?.summary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] border-b border-white/[0.06] bg-[#0e1218]">
            <div className="px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Total Events
              </p>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">
                {logsData.summary.total}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Local Filter
              </p>
              <p className="mt-1 text-lg font-bold text-[#fcd34d] tabular-nums">
                {logsData.summary.bySource.prefilter}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                J-Ai
              </p>
              <p className="mt-1 text-lg font-bold text-[#8ab4f8] tabular-nums">
                {logsData.summary.bySource.jev}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                G-Ai
              </p>
              <p className="mt-1 text-lg font-bold text-zinc-100 tabular-nums">
                {logsData.summary.bySource.gemini_fallback}
              </p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Admin
              </p>
              <p className="mt-1 text-lg font-bold text-[#fca5a5] tabular-nums">
                {logsData.summary.bySource.admin}
              </p>
            </div>
          </div>
        )}

        {loadingLogs && logs.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-zinc-400">
            Loading moderation logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-zinc-400">
            No moderation events match the selected filters.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[105px]">Action</TableHead>
                <TableHead className="w-[120px]">Source</TableHead>
                <TableHead className="w-[160px]">Confidence</TableHead>
                <TableHead className="min-w-[300px]">User, Message &amp; Reason</TableHead>
                <TableHead className="text-right w-[120px]">Manage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => {
                const sourceInfo = SOURCE_META[log.source] ?? {
                  label: log.source,
                  cls: 'border-white/[0.14] bg-[#1c222b] text-zinc-200',
                };
                const actionInfo = ACTION_META[log.action] ?? {
                  label: log.action,
                  cls: 'border-white/[0.14] bg-[#1c222b] text-zinc-200',
                };
                const targetUserId = log.userId;
                const canModerate = Boolean(targetUserId && targetUserId !== currentUserId);
                const isBanned = targetUserId ? bannedUserIds.has(targetUserId) : false;
                const userLabel = log.userName || log.userEmail || 'Unknown';

                return (
                  <TableRow key={log.id} className="align-top">
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                          actionInfo.cls,
                        )}
                      >
                        {actionInfo.label}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                          sourceInfo.cls,
                        )}
                      >
                        {sourceInfo.label}
                      </span>
                    </TableCell>
                    <TableCell>
                      <ConfidenceMeter confidence={log.confidence} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold text-white">{userLabel}</span>
                        <span className="text-xs text-zinc-400 tabular-nums">
                          {new Date(log.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {log.messageText && (
                        <p className="mt-1 text-[13px] font-medium text-zinc-100 whitespace-normal break-words">
                          &ldquo;{log.messageText}&rdquo;
                        </p>
                      )}
                      <p className="mt-1 text-xs text-zinc-300 leading-relaxed whitespace-normal break-words">
                        {log.reason}
                      </p>
                    </TableCell>
                    <TableCell className="text-right">
                      {canModerate && targetUserId ? (
                        isBanned ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyKey === `unban:${targetUserId}`}
                            onClick={() => void handleUnban(targetUserId, userLabel)}
                            className="border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22 hover:text-white"
                          >
                            Unban
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyKey === `ban:${targetUserId}`}
                            onClick={() => void handleBan(targetUserId, userLabel)}
                            className="border-[#ef4444]/40 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                          >
                            Ban
                          </Button>
                        )
                      ) : (
                        <span className="text-xs text-zinc-500">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Live Chat Review */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 border-b border-white/[0.06] bg-[#161b22] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <MessageSquareOff className="mt-0.5 h-4 w-4 shrink-0 text-[#4285f4]" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-white">Live Chat Review</h2>
              <p className="text-xs text-zinc-400">
                Inspect active messages in {matchId} and remove or restrict offenders
              </p>
            </div>
          </div>
          <span className="shrink-0 whitespace-nowrap text-xs font-medium text-zinc-300 tabular-nums">
            {chatMessages.length} active
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.06]">
          {chatMessages.length === 0 ? (
            <p className="px-5 py-10 text-center text-[13px] text-zinc-400">
              No active messages in this match cycle.
            </p>
          ) : (
            [...chatMessages].reverse().map((msg) => {
              const isSelf = msg.userId === currentUserId;
              const isUserBanned = bannedUserIds.has(msg.userId);
              return (
                <div
                  key={msg.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-white">
                        {msg.userName}
                      </span>
                      <span className="text-xs text-zinc-400 tabular-nums">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isUserBanned && (
                        <span className="rounded-md border border-[#ef4444]/40 bg-[#ef4444]/12 px-2 py-0.5 text-[11px] font-semibold text-[#fca5a5]">
                          Banned
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-zinc-200 leading-relaxed break-words">
                      {msg.text}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isSelf &&
                      (isUserBanned ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyKey === `unban:${msg.userId}`}
                          onClick={() => void handleUnban(msg.userId, msg.userName)}
                          className="border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22 hover:text-white"
                        >
                          Unban
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyKey === `ban:${msg.userId}`}
                          onClick={() => void handleBan(msg.userId, msg.userName)}
                          className="border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d] hover:bg-[#f59e0b]/22 hover:text-white"
                        >
                          Ban
                        </Button>
                      ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={busyKey === `del:${msg.id}`}
                      onClick={() => void handleRemoveMessage(msg.id)}
                      aria-label={`Remove message from ${msg.userName}`}
                      className="h-8 w-8 border-[#ef4444]/35 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
