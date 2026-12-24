import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Flag,
  MessageSquareOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserCheck,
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
  onMessageDeleted: (messageId: string) => void;
}

type SourceFilter = '' | Exclude<ModerationSource, 'fallback'>;
type ActionFilter = '' | ModerationAction;

const SOURCE_META: Record<
  Exclude<ModerationSource, 'fallback'>,
  { label: string; cls: string }
> = {
  prefilter: {
    label: 'Local Filter',
    cls: 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d]',
  },
  jev: {
    label: 'J-Ai',
    cls: 'border-[#3b82f6]/35 bg-[#3b82f6]/12 text-[#93c5fd]',
  },
  gemini_fallback: {
    label: 'G-Ai',
    cls: 'border-zinc-500/40 bg-zinc-700/30 text-zinc-200',
  },
  admin: {
    label: 'Admin',
    cls: 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]',
  },
};

const ACTION_META: Record<ModerationAction, { label: string; cls: string }> = {
  blocked: { label: 'Blocked', cls: 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]' },
  removed: { label: 'Removed', cls: 'border-[#f97316]/35 bg-[#f97316]/12 text-[#fdba74]' },
  banned: { label: 'Banned', cls: 'border-[#ef4444]/45 bg-[#ef4444]/18 text-[#fecaca]' },
  unbanned: { label: 'Unbanned', cls: 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]' },
  promoted: { label: 'Promoted', cls: 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d]' },
  demoted: { label: 'Demoted', cls: 'border-white/[0.12] bg-[#1c222b] text-zinc-300' },
};

export function ModerationTab({
  matchId,
  token,
  currentUserId,
  chatMessages,
  onMessageDeleted,
}: ModerationTabProps) {
  const [logsData, setLogsData] = useState<ModerationLogsResponse | null>(null);
  const [bannedUsers, setBannedUsers] = useState<AdminUserDTO[]>([]);
  const [appeals, setAppeals] = useState<ChatAppealDTO[]>([]);
  const [cooldownSec, setCooldownSec] = useState<number>(15);
  const [cooldownInput, setCooldownInput] = useState<string>('15');
  const [expandedAppealId, setExpandedAppealId] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [logsRes, bansRes, appealsRes, cfgRes] = await Promise.all([
        api.getModerationLogs(matchId, token, {
          limit: 100,
          source: sourceFilter,
          action: actionFilter,
        }),
        api.listBannedUsers(token),
        api.listAdminAppeals(token),
        api.getChatConfig(matchId),
      ]);
      setLogsData(logsRes);
      setBannedUsers(bansRes.users);
      setAppeals(appealsRes.appeals);
      setCooldownSec(cfgRes.cooldownSeconds);
      setCooldownInput(String(cfgRes.cooldownSeconds));
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to load moderation data.',
      });
    } finally {
      setLoading(false);
    }
  }, [matchId, token, sourceFilter, actionFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const bannedUserIds = new Set(bannedUsers.map((u) => u.id));

  const handleRemoveMessage = async (messageId: string) => {
    setBusyKey(`del:${messageId}`);
    setFeedback(null);
    try {
      await api.deleteAdminChatMessage(matchId, token, messageId, 'Removed by moderator');
      onMessageDeleted(messageId);
      setFeedback({ ok: true, text: 'Chat message removed.' });
      await loadData();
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
      await loadData();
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
      await api.unbanUser(userId, token, {
        reason: 'Unbanned by match moderator',
        matchId,
      });
      setFeedback({ ok: true, text: `Unbanned ${label}.` });
      await loadData();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to unban user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetCooldown = async (nextSec: number) => {
    setBusyKey('cooldown');
    setFeedback(null);
    try {
      const res = await api.setAdminChatCooldown(matchId, token, nextSec);
      setCooldownSec(res.cooldownSeconds);
      setCooldownInput(String(res.cooldownSeconds));
      setFeedback({
        ok: true,
        text:
          res.cooldownSeconds === 0
            ? 'Slow mode disabled for this match.'
            : `Live chat cooldown updated to ${res.cooldownSeconds}s.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to update cooldown.',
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
            ? 'Appeal approved — user unblocked and strikes cleared.'
            : 'Appeal dismissed.',
      });
      await loadData();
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

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs',
            feedback.ok
              ? 'border-[#4285f4]/30 bg-[#4285f4]/10 text-[#8ab4f8]'
              : 'border-[#ef4444]/30 bg-[#ef4444]/10 text-[#fca5a5]',
          )}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Chat Slow-Mode Cooldown Control */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#4285f4]" />
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-200">
                Chat Slow-Mode Cooldown
              </h3>
              <p className="text-[11px] text-zinc-500">
                Applies live to fans in this match (current: <strong className="text-zinc-200 tabular-nums">{cooldownSec}s</strong>)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[0, 5, 10, 15, 30, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={busyKey === 'cooldown'}
                onClick={() => void handleSetCooldown(sec)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-50',
                  cooldownSec === sec
                    ? 'bg-[#4285f4] border-[#4285f4] text-[#ffffff]'
                    : 'bg-[#161b22] border-white/[0.10] text-zinc-300 hover:bg-[#1c222b]',
                )}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            ))}
            <div className="flex items-center gap-1 ml-1">
              <input
                type="number"
                min={0}
                max={120}
                value={cooldownInput}
                onChange={(e) => setCooldownInput(e.target.value)}
                aria-label="Custom cooldown seconds"
                className="w-14 rounded-lg border border-white/[0.10] bg-[#161b22] px-2 py-1 text-[11px] text-white tabular-nums focus:outline-none"
              />
              <button
                type="button"
                disabled={busyKey === 'cooldown'}
                onClick={() => void handleSetCooldown(Number(cooldownInput) || 0)}
                className="rounded-lg border border-white/[0.12] bg-[#1c222b] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/[0.14] cursor-pointer"
              >
                Set
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Appeals / Issues Raised by Muted or Banned Fans */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Flag className="h-3.5 w-3.5 text-[#f59e0b]" />
            <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-200">
              Appeals &amp; Incident Reviews
            </h3>
          </div>
          <span className="text-[10px] text-zinc-400 tabular-nums">
            {appeals.filter((a) => a.status === 'open').length} open
          </span>
        </div>

        {appeals.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-zinc-500">
            No fan appeals or raised issues yet.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {appeals.map((appeal) => {
              const isOpen = expandedAppealId === appeal.id;
              return (
                <div key={appeal.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-white">
                          {appeal.userName}
                        </span>
                        <span className="text-[11px] text-zinc-500">{appeal.userEmail}</span>
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                            appeal.status === 'open'
                              ? 'border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fcd34d]'
                              : appeal.status === 'resolved'
                                ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
                                : 'border-white/[0.12] bg-[#1c222b] text-zinc-400',
                          )}
                        >
                          {appeal.status}
                        </span>
                        <span className="rounded border border-[#ef4444]/30 bg-[#ef4444]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#fca5a5] tabular-nums">
                          {appeal.strikeCount} strikes
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        &ldquo;{appeal.reason}&rdquo;
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedAppealId(isOpen ? null : appeal.id)}
                        className="rounded-lg border border-white/[0.10] bg-[#161b22] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-[#1c222b] cursor-pointer"
                      >
                        {isOpen ? 'Hide Log' : `Incidents (${appeal.incidents.length})`}
                      </button>
                      {appeal.status === 'open' && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `appeal:${appeal.id}`}
                            onClick={() => void handleResolveAppeal(appeal.id, 'unblock')}
                            className="rounded-lg bg-[#4285f4] px-2.5 py-1 text-[11px] font-semibold text-[#ffffff] hover:bg-[#669df6] disabled:opacity-50 cursor-pointer"
                          >
                            Unblock &amp; Resolve
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `appeal:${appeal.id}`}
                            onClick={() => void handleResolveAppeal(appeal.id, 'dismiss')}
                            className="rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/12 px-2.5 py-1 text-[11px] font-medium text-[#fca5a5] hover:bg-[#ef4444]/20 disabled:opacity-50 cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="rounded-xl border border-white/[0.08] bg-[#0d1117] overflow-hidden">
                      <div className="border-b border-white/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Full Triggered Incident Log
                      </div>
                      {appeal.incidents.length === 0 ? (
                        <p className="px-3 py-3 text-[11px] text-zinc-500">
                          No prior moderation triggers recorded for this user.
                        </p>
                      ) : (
                        <ul className="divide-y divide-white/[0.05]">
                          {appeal.incidents.map((inc) => {
                            const sm = SOURCE_META[inc.source] ?? SOURCE_META.admin;
                            return (
                              <li key={inc.id} className="px-3 py-2 text-[11px] flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className={cn('rounded-full border px-1.5 py-0.5 text-[9px] font-semibold', sm.cls)}>
                                      {sm.label}
                                    </span>
                                    <span className="text-zinc-400 font-medium capitalize">{inc.action}</span>
                                    {typeof inc.confidence === 'number' && (
                                      <span className="text-zinc-500 tabular-nums">
                                        {Math.round(inc.confidence * 100)}%
                                      </span>
                                    )}
                                  </div>
                                  {inc.messageText && (
                                    <p className="text-zinc-200 break-words">
                                      &ldquo;{inc.messageText}&rdquo;
                                    </p>
                                  )}
                                  <p className="text-[10px] text-zinc-500">{inc.reason}</p>
                                </div>
                                <span className="text-[10px] text-zinc-600 tabular-nums shrink-0">
                                  {new Date(inc.createdAt).toLocaleString()}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Top Row: Live Chat Stream + Banned Users */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <MessageSquareOff className="h-4 w-4 text-[#3b82f6]" />
              <h3 className="text-xs font-semibold text-white">Live Chat Stream</h3>
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {chatMessages.length} active
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
            {chatMessages.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-zinc-500">
                No active messages in this match cycle.
              </p>
            ) : (
              [...chatMessages].reverse().map((msg) => {
                const isSelf = msg.userId === currentUserId;
                const isUserBanned = bannedUserIds.has(msg.userId);
                return (
                  <div
                    key={msg.id}
                    className="flex items-start justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="truncate font-semibold text-zinc-200">{msg.userName}</span>
                        <span className="text-zinc-500 tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isUserBanned && (
                          <span className="rounded border border-[#ef4444]/35 bg-[#ef4444]/12 px-1 py-0.5 text-[9px] font-semibold text-[#fca5a5]">
                            Banned
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 break-words text-zinc-300">{msg.text}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {!isSelf &&
                        (isUserBanned ? (
                          <button
                            type="button"
                            disabled={busyKey === `unban:${msg.userId}`}
                            onClick={() => void handleUnban(msg.userId, msg.userName)}
                            className="rounded-lg border border-[#4285f4]/35 bg-[#4285f4]/12 px-2 py-1 text-[10px] font-semibold text-[#8ab4f8] hover:bg-[#4285f4]/20 cursor-pointer disabled:opacity-45"
                          >
                            Unban
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === `ban:${msg.userId}`}
                            onClick={() => void handleBan(msg.userId, msg.userName)}
                            className="rounded-lg border border-[#f59e0b]/35 bg-[#f59e0b]/12 px-2 py-1 text-[10px] font-semibold text-[#fcd34d] hover:bg-[#f59e0b]/20 cursor-pointer disabled:opacity-45"
                          >
                            Ban
                          </button>
                        ))}
                      <button
                        type="button"
                        disabled={busyKey === `del:${msg.id}`}
                        onClick={() => void handleRemoveMessage(msg.id)}
                        aria-label={`Remove message from ${msg.userName}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/12 text-[#fca5a5] hover:bg-[#ef4444]/20 cursor-pointer disabled:opacity-45"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-[#ef4444]" />
              <h3 className="text-xs font-semibold text-white">Banned Users</h3>
            </div>
            <span className="text-[11px] text-[#fca5a5] tabular-nums">
              {bannedUsers.length} banned
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
            {bannedUsers.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-zinc-500">
                No users are currently chat-banned.
              </p>
            ) : (
              bannedUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-100">
                      {u.name} <span className="font-normal text-zinc-500">({u.email})</span>
                    </p>
                    <p className="truncate text-[10px] text-[#fca5a5]/85 mt-0.5">
                      {u.chatBannedReason || 'Banned by moderator'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `unban:${u.id}`}
                    onClick={() => void handleUnban(u.id, u.name)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#4285f4]/35 bg-[#4285f4]/12 px-2.5 py-1 text-[10px] font-semibold text-[#8ab4f8] hover:bg-[#4285f4]/20 cursor-pointer disabled:opacity-45"
                  >
                    <UserCheck className="h-3 w-3" />
                    Unban
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Audit Log Table */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#161b22] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#f59e0b]" />
            <h3 className="text-xs font-semibold text-white">Moderation Audit Log</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter logs by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="rounded-lg border border-white/[0.10] bg-[#11141a] px-2.5 py-1 text-[11px] text-zinc-200 focus:outline-none"
            >
              <option value="">All Sources</option>
              <option value="prefilter">Local Filter</option>
              <option value="jev">Jev AI</option>
              <option value="gemini_fallback">Gemini Fallback</option>
              <option value="admin">Admin</option>
            </select>

            <select
              aria-label="Filter logs by action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as ActionFilter)}
              className="rounded-lg border border-white/[0.10] bg-[#11141a] px-2.5 py-1 text-[11px] text-zinc-200 focus:outline-none"
            >
              <option value="">All Actions</option>
              <option value="blocked">Blocked</option>
              <option value="removed">Removed</option>
              <option value="banned">Banned</option>
              <option value="unbanned">Unbanned</option>
              <option value="promoted">Promoted</option>
              <option value="demoted">Demoted</option>
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#11141a] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-[#1c222b] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
              Refresh
            </button>
          </div>
        </div>

        {logsData?.summary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] border-b border-white/[0.06] text-xs">
            <div className="px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Total</p>
              <p className="text-sm font-bold text-white tabular-nums">{logsData.summary.total}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Local Filter</p>
              <p className="text-sm font-bold text-[#fcd34d] tabular-nums">{logsData.summary.bySource.prefilter}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Jev AI</p>
              <p className="text-sm font-bold text-[#93c5fd] tabular-nums">{logsData.summary.bySource.jev}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Gemini</p>
              <p className="text-sm font-bold text-zinc-200 tabular-nums">{logsData.summary.bySource.gemini_fallback}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Admin</p>
              <p className="text-sm font-bold text-[#fca5a5] tabular-nums">{logsData.summary.bySource.admin}</p>
            </div>
          </div>
        )}

        {loading && logs.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">Loading moderation logs...</div>
        ) : logs.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            No moderation events match this filter.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-white/[0.06] hover:bg-transparent">
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Action</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Source</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Confidence</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">User & Details</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">Manage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => {
                const sourceInfo = SOURCE_META[log.source] ?? {
                  label: log.source,
                  cls: 'border-white/[0.12] bg-[#1c222b] text-zinc-300',
                };
                const actionInfo = ACTION_META[log.action] ?? {
                  label: log.action,
                  cls: 'border-white/[0.12] bg-[#1c222b] text-zinc-300',
                };
                const targetUserId = log.userId;
                const canModerate = Boolean(targetUserId && targetUserId !== currentUserId);
                const isBanned = targetUserId ? bannedUserIds.has(targetUserId) : false;
                const userLabel = log.userName || log.userEmail || 'Unknown';
                const pct = typeof log.confidence === 'number' ? Math.round(log.confidence * 100) : null;

                return (
                  <TableRow key={log.id} className="border-white/[0.06]">
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                          actionInfo.cls,
                        )}
                      >
                        {actionInfo.label}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                          sourceInfo.cls,
                        )}
                      >
                        {sourceInfo.label}
                      </span>
                    </TableCell>
                    <TableCell className="w-28">
                      {pct !== null ? (
                        <div className="space-y-1">
                          <span className="text-[11px] font-medium text-zinc-200 tabular-nums">
                            {pct}%
                          </span>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1c222b]">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                pct >= 85 ? 'bg-[#ef4444]' : pct >= 60 ? 'bg-[#f59e0b]' : 'bg-[#3b82f6]',
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-zinc-600">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <p className="text-xs font-medium text-zinc-100">
                        {userLabel}
                        <span className="ml-2 text-[10px] font-normal text-zinc-500 tabular-nums">
                          {new Date(log.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </p>
                      {log.messageText && (
                        <p className="mt-0.5 text-[11px] text-zinc-300 truncate">
                          "{log.messageText}"
                        </p>
                      )}
                      <p className="mt-0.5 text-[10px] text-zinc-500">{log.reason}</p>
                    </TableCell>
                    <TableCell className="text-right">
                      {canModerate && targetUserId ? (
                        isBanned ? (
                          <button
                            type="button"
                            disabled={busyKey === `unban:${targetUserId}`}
                            onClick={() => void handleUnban(targetUserId, userLabel)}
                            className="rounded-lg border border-[#4285f4]/35 bg-[#4285f4]/12 px-2.5 py-1 text-[10px] font-semibold text-[#8ab4f8] hover:bg-[#4285f4]/20 cursor-pointer disabled:opacity-45"
                          >
                            Unban
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === `ban:${targetUserId}`}
                            onClick={() => void handleBan(targetUserId, userLabel)}
                            className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/12 px-2.5 py-1 text-[10px] font-semibold text-[#fca5a5] hover:bg-[#ef4444]/20 cursor-pointer disabled:opacity-45"
                          >
                            Ban
                          </button>
                        )
                      ) : (
                        <span className="text-[10px] text-zinc-600">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
