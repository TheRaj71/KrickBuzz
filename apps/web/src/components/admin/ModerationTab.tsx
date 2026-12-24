import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  MessageSquareOff,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  AdminUserDTO,
  ChatMessageDTO,
  ModerationAction,
  ModerationLogDTO,
  ModerationSource,
} from '@krikbuzz/shared';
import { api, ApiError, type ModerationLogsResponse } from '../../lib/api';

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
    cls: 'bg-amber-500/20 border-amber-400/40 text-amber-200',
  },
  jev: {
    label: 'Jev AI',
    cls: 'bg-sky-500/20 border-sky-400/40 text-sky-200',
  },
  gemini_fallback: {
    label: 'Gemini Fallback',
    cls: 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200',
  },
  admin: {
    label: 'Admin',
    cls: 'bg-rose-500/20 border-rose-400/40 text-rose-200',
  },
};

const ACTION_META: Record<ModerationAction, { label: string; cls: string }> = {
  blocked: { label: 'Blocked', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/35' },
  removed: { label: 'Removed', cls: 'bg-orange-500/20 text-orange-200 border-orange-400/35' },
  banned: { label: 'Banned', cls: 'bg-red-600/25 text-red-200 border-red-400/45' },
  unbanned: { label: 'Unbanned', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  promoted: { label: 'Promoted', cls: 'bg-amber-400/20 text-amber-200 border-amber-300/35' },
  demoted: { label: 'Demoted', cls: 'bg-slate-500/25 text-slate-200 border-slate-400/35' },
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
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [logsRes, bansRes] = await Promise.all([
        api.getModerationLogs(matchId, token, {
          limit: 100,
          source: sourceFilter,
          action: actionFilter,
        }),
        api.listBannedUsers(token),
      ]);
      setLogsData(logsRes);
      setBannedUsers(bansRes.users);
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

  const logs: ModerationLogDTO[] = logsData?.logs ?? [];

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs ${
            feedback.ok
              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-100'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Match Chat Moderation */}
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareOff className="h-4 w-4 text-sky-300" />
            <h3 className="font-display text-sm font-bold text-white">
              Live Chat Stream ({matchId})
            </h3>
          </div>
          <span className="glass-pill rounded-full px-2 py-0.5 text-[10px] text-slate-300 tabular-nums">
            {chatMessages.length} active
          </span>
        </div>

        {chatMessages.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 text-center">
            No active messages in this match cycle.
          </p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {[...chatMessages].reverse().map((msg) => {
              const isSelf = msg.userId === currentUserId;
              const isUserBanned = bannedUserIds.has(msg.userId);
              return (
                <div
                  key={msg.id}
                  className="flex items-start justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="font-semibold text-sky-200 truncate">{msg.userName}</span>
                      <span className="text-slate-400 tabular-nums">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isUserBanned && (
                        <span className="rounded-full bg-rose-500/20 border border-rose-400/35 px-1.5 py-0.5 text-[9px] font-semibold text-rose-200">
                          Banned
                        </span>
                      )}
                    </div>
                    <p className="text-slate-100 break-words mt-0.5">{msg.text}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isSelf &&
                      (isUserBanned ? (
                        <button
                          type="button"
                          disabled={busyKey === `unban:${msg.userId}`}
                          onClick={() => void handleUnban(msg.userId, msg.userName)}
                          className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-45"
                        >
                          Unban
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === `ban:${msg.userId}`}
                          onClick={() => void handleBan(msg.userId, msg.userName)}
                          className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer disabled:opacity-45"
                        >
                          Ban
                        </button>
                      ))}
                    <button
                      type="button"
                      disabled={busyKey === `del:${msg.id}`}
                      onClick={() => void handleRemoveMessage(msg.id)}
                      aria-label={`Remove message from ${msg.userName}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer disabled:opacity-45"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Per-Match Moderation Logs */}
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-300" />
            <h3 className="font-display text-sm font-bold text-white">
              Moderation Logs ({matchId})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/15 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary pills */}
        {logsData?.summary && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="glass-pill rounded-full px-2.5 py-0.5 text-slate-200 tabular-nums">
              Total: {logsData.summary.total}
            </span>
            <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-amber-200 tabular-nums">
              Local Filter: {logsData.summary.bySource.prefilter}
            </span>
            <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-sky-200 tabular-nums">
              Jev AI: {logsData.summary.bySource.jev}
            </span>
            <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-0.5 text-indigo-200 tabular-nums">
              Gemini Fallback: {logsData.summary.bySource.gemini_fallback}
            </span>
            <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-2.5 py-0.5 text-rose-200 tabular-nums">
              Admin: {logsData.summary.bySource.admin}
            </span>
          </div>
        )}

        {/* Filters */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <select
            aria-label="Filter logs by source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            className="rounded-2xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-slate-100 focus:border-emerald-400/60 focus:outline-none"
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
            className="rounded-2xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-slate-100 focus:border-emerald-400/60 focus:outline-none"
          >
            <option value="">All Actions</option>
            <option value="blocked">Blocked</option>
            <option value="removed">Removed</option>
            <option value="banned">Banned</option>
            <option value="unbanned">Unbanned</option>
            <option value="promoted">Promoted</option>
            <option value="demoted">Demoted</option>
          </select>
        </div>

        {loading && logs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading moderation logs…</div>
        ) : logs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            No moderation events recorded for this filter.
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {logs.map((log) => {
              const sourceInfo = SOURCE_META[log.source] ?? {
                label: log.source,
                cls: 'bg-white/10 border-white/20 text-slate-200',
              };
              const actionInfo = ACTION_META[log.action] ?? {
                label: log.action,
                cls: 'bg-white/10 border-white/20 text-slate-200',
              };
              const targetUserId = log.userId;
              const canModerateUser = Boolean(targetUserId && targetUserId !== currentUserId);
              const isUserBanned = targetUserId ? bannedUserIds.has(targetUserId) : false;
              const userLabel = log.userName || log.userEmail || 'Unknown user';

              return (
                <div
                  key={log.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${actionInfo.cls}`}
                      >
                        {actionInfo.label}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sourceInfo.cls}`}
                      >
                        {sourceInfo.label}
                      </span>
                      {typeof log.confidence === 'number' && (
                        <span className="glass-pill rounded-full px-2 py-0.5 text-[10px] text-slate-200 tabular-nums">
                          {Math.round(log.confidence * 100)}%
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] text-slate-400 tabular-nums">
                      Cycle {log.cycle} ·{' '}
                      {new Date(log.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] text-slate-300">
                        <span className="font-semibold text-white">{userLabel}</span>
                        {log.userEmail && log.userName && (
                          <span className="text-slate-400"> ({log.userEmail})</span>
                        )}
                      </p>
                      {log.messageText && (
                        <p className="rounded-xl bg-black/30 border border-white/10 px-2.5 py-1.5 text-slate-100 break-words">
                          “{log.messageText}”
                        </p>
                      )}
                      <p className="text-[11px] text-slate-300">{log.reason}</p>
                    </div>

                    {canModerateUser && targetUserId && (
                      <div className="shrink-0">
                        {isUserBanned ? (
                          <button
                            type="button"
                            disabled={busyKey === `unban:${targetUserId}`}
                            onClick={() => void handleUnban(targetUserId, userLabel)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-45"
                          >
                            <UserCheck className="h-3 w-3" />
                            Unban
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === `ban:${targetUserId}`}
                            onClick={() => void handleBan(targetUserId, userLabel)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer disabled:opacity-45"
                          >
                            <Ban className="h-3 w-3" />
                            Ban User
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Banned Users Panel */}
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 text-rose-300" />
            <h3 className="font-display text-sm font-bold text-white">Banned Users</h3>
          </div>
          <span className="glass-pill rounded-full px-2 py-0.5 text-[10px] text-rose-200 tabular-nums">
            {bannedUsers.length} banned
          </span>
        </div>

        {bannedUsers.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 text-center">No users are currently chat-banned.</p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {bannedUsers.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">
                    {u.name}{' '}
                    <span className="font-normal text-slate-300">({u.email})</span>
                  </p>
                  <p className="text-[11px] text-rose-200/90 truncate">
                    {u.chatBannedReason || 'Banned by moderator'}
                    {u.chatBannedAt
                      ? ` · ${new Date(u.chatBannedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyKey === `unban:${u.id}`}
                  onClick={() => void handleUnban(u.id, u.name)}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer disabled:opacity-45 shrink-0"
                >
                  <UserCheck className="h-3 w-3" />
                  Unban
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
