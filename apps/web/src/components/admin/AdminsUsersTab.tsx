import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Search,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AdminUserDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface AdminsUsersTabProps {
  matchId: string;
  token: string;
  currentUserId: string;
  bannedUsers: AdminUserDTO[];
  loadingBanned: boolean;
  onRefreshModerationState: () => Promise<void>;
}

export function AdminsUsersTab({
  matchId,
  token,
  currentUserId,
  bannedUsers,
  loadingBanned,
  onRefreshModerationState,
}: AdminsUsersTabProps) {
  const [admins, setAdmins] = useState<AdminUserDTO[]>([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AdminUserDTO[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    try {
      const res = await api.listAdmins(token);
      setAdmins(res.admins);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to load administrators.',
      });
    } finally {
      setLoadingAdmins(false);
    }
  }, [token]);

  const runSearch = useCallback(
    async (q: string) => {
      setSearching(true);
      try {
        const res = await api.searchUsers(token, q.trim(), 15);
        setSearchResults(res.users);
      } catch (err) {
        setFeedback({
          ok: false,
          text: err instanceof ApiError ? err.message : 'User search failed.',
        });
      } finally {
        setSearching(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const handlePromote = async (user: AdminUserDTO) => {
    setBusyKey(`promote:${user.id}`);
    setFeedback(null);
    try {
      await api.promoteAdmin(token, user.id);
      setFeedback({ ok: true, text: `Promoted ${user.name} to Admin.` });
      await Promise.all([loadAdmins(), runSearch(query)]);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to promote user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDemote = async (admin: AdminUserDTO) => {
    setBusyKey(`demote:${admin.id}`);
    setFeedback(null);
    try {
      await api.demoteAdmin(token, admin.id);
      setFeedback({ ok: true, text: `Demoted ${admin.name} to Fan.` });
      await Promise.all([loadAdmins(), runSearch(query)]);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to demote admin.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnban = async (user: AdminUserDTO) => {
    setBusyKey(`unban:${user.id}`);
    setFeedback(null);
    try {
      const res = (await api.unbanUser(user.id, token, {
        reason: 'Unbanned via Users & Admins console',
        matchId,
      })) as { resolvedAppealsCount?: number };
      const resolvedCount =
        typeof res.resolvedAppealsCount === 'number' ? res.resolvedAppealsCount : 0;
      setFeedback({
        ok: true,
        text:
          resolvedCount > 0
            ? `Unbanned ${user.name} and auto-resolved ${resolvedCount} open appeal${resolvedCount === 1 ? '' : 's'}.`
            : `Unbanned ${user.name}.`,
      });
      await Promise.all([onRefreshModerationState(), runSearch(query)]);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to unban user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBan = async (user: AdminUserDTO) => {
    setBusyKey(`ban:${user.id}`);
    setFeedback(null);
    try {
      await api.banUser(user.id, token, {
        reason: 'Banned via Users & Admins console',
        matchId,
      });
      setFeedback({ ok: true, text: `Banned ${user.name} from chat.` });
      await Promise.all([onRefreshModerationState(), runSearch(query)]);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to ban user.',
      });
    } finally {
      setBusyKey(null);
    }
  };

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

      {/* Banned Users Table */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 border-b border-white/[0.06] bg-[#161b22] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Ban className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-white">Banned Users</h2>
              <p className="text-xs text-zinc-400">
                One-click unban restores chat access and syncs open appeals automatically
              </p>
            </div>
          </div>
          <span
            className={cn(
              'shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
              bannedUsers.length > 0
                ? 'border-[#ef4444]/40 bg-[#ef4444]/12 text-[#fca5a5]'
                : 'border-white/[0.12] bg-[#11141a] text-zinc-300',
            )}
          >
            {bannedUsers.length} banned
          </span>
        </div>

        {loadingBanned && bannedUsers.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-zinc-400">Loading banned users...</p>
        ) : bannedUsers.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-zinc-400">
            No users are currently chat-banned.
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-white/[0.06]">
              {bannedUsers.map((u) => (
                <div key={u.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-white">{u.name}</p>
                      <p className="truncate text-xs text-zinc-400">{u.email}</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyKey === `unban:${u.id}`}
                      onClick={() => void handleUnban(u)}
                      className="shrink-0 border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22 hover:text-white"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Unban
                    </Button>
                  </div>
                  <p className="text-[12.5px] text-zinc-200 break-words">
                    {u.chatBannedReason || 'Banned by moderator'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 tabular-nums">
                    <span>{u.blockedCount} blocked</span>
                    <span>{u.chatBannedAt ? new Date(u.chatBannedAt).toLocaleString() : '—'}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[200px]">User</TableHead>
                    <TableHead className="min-w-[240px]">Ban Reason</TableHead>
                    <TableHead className="w-[100px] text-right">Blocked</TableHead>
                    <TableHead className="w-[150px]">Banned At</TableHead>
                    <TableHead className="text-right w-[130px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bannedUsers.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="text-[13px] font-semibold text-white">{u.name}</p>
                        <p className="text-xs text-zinc-400">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-[13px] text-zinc-200 whitespace-normal break-words">
                          {u.chatBannedReason || 'Banned by moderator'}
                        </p>
                      </TableCell>
                      <TableCell className="text-right text-[13px] font-medium text-zinc-200 tabular-nums">
                        {u.blockedCount}
                      </TableCell>
                      <TableCell className="text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                        {u.chatBannedAt ? new Date(u.chatBannedAt).toLocaleString() : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyKey === `unban:${u.id}`}
                          onClick={() => void handleUnban(u)}
                          className="border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22 hover:text-white"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Unban
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>

      {/* Current Administrators */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 border-b border-white/[0.06] bg-[#161b22] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-white">Current Administrators</h2>
              <p className="text-xs text-zinc-400">
                Accounts with access to Match Deck, Moderation, and Roles
              </p>
            </div>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-[#f59e0b]/35 bg-[#f59e0b]/12 px-2.5 py-1 text-xs font-semibold text-[#fcd34d] tabular-nums">
            {admins.length} {admins.length === 1 ? 'admin' : 'admins'}
          </span>
        </div>

        {loadingAdmins ? (
          <p className="py-8 text-center text-[13px] text-zinc-400">Loading administrators...</p>
        ) : admins.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-zinc-400">No administrators found.</p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-white/[0.06]">
              {admins.map((admin, idx) => {
                const isSelf = admin.id === currentUserId;
                const isPrimary = idx === 0;
                const disableDemote = isSelf || isPrimary || admins.length <= 1;
                return (
                  <div key={admin.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-white">
                          {admin.name}
                        </p>
                        <p className="truncate text-xs text-zinc-400">{admin.email}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disableDemote || busyKey === `demote:${admin.id}`}
                        onClick={() => void handleDemote(admin)}
                        className="shrink-0 border-[#ef4444]/35 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Demote
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="whitespace-nowrap rounded-md border border-[#f59e0b]/40 bg-[#f59e0b]/12 px-2 py-0.5 text-[11px] font-semibold uppercase text-[#fcd34d]">
                        Admin
                      </span>
                      {isSelf && (
                        <span className="whitespace-nowrap rounded-md border border-[#4285f4]/40 bg-[#4285f4]/12 px-2 py-0.5 text-[11px] font-semibold text-[#8ab4f8]">
                          You
                        </span>
                      )}
                      {isPrimary && (
                        <span className="whitespace-nowrap rounded-md border border-white/[0.15] bg-[#1c222b] px-2 py-0.5 text-[11px] font-semibold text-zinc-200">
                          Primary
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[180px]">Name</TableHead>
                    <TableHead className="min-w-[220px]">Email</TableHead>
                    <TableHead className="min-w-[180px]">Role &amp; Badges</TableHead>
                    <TableHead className="text-right w-[130px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {admins.map((admin, idx) => {
                    const isSelf = admin.id === currentUserId;
                    const isPrimary = idx === 0;
                    const disableDemote = isSelf || isPrimary || admins.length <= 1;
                    return (
                      <TableRow key={admin.id}>
                        <TableCell className="text-[13px] font-semibold text-white">
                          {admin.name}
                        </TableCell>
                        <TableCell className="text-[13px] text-zinc-300">{admin.email}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="whitespace-nowrap rounded-md border border-[#f59e0b]/40 bg-[#f59e0b]/12 px-2 py-0.5 text-[11px] font-semibold uppercase text-[#fcd34d]">
                              Admin
                            </span>
                            {isSelf && (
                              <span className="whitespace-nowrap rounded-md border border-[#4285f4]/40 bg-[#4285f4]/12 px-2 py-0.5 text-[11px] font-semibold text-[#8ab4f8]">
                                You
                              </span>
                            )}
                            {isPrimary && (
                              <span className="whitespace-nowrap rounded-md border border-white/[0.15] bg-[#1c222b] px-2 py-0.5 text-[11px] font-semibold text-zinc-200">
                                Primary
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={disableDemote || busyKey === `demote:${admin.id}`}
                            onClick={() => void handleDemote(admin)}
                            className="border-[#ef4444]/35 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                          >
                            <ShieldOff className="h-3.5 w-3.5" />
                            Demote
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>

      {/* Search Users & Promote */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 border-b border-white/[0.06] bg-[#161b22] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#4285f4]" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-white">Search Users &amp; Promote</h2>
              <p className="text-xs text-zinc-400">
                Look up any registered account to promote to admin or manage chat access
              </p>
            </div>
          </div>
          {searching && <span className="shrink-0 text-xs text-zinc-400">Searching...</span>}
        </div>

        <div className="p-4 border-b border-white/[0.06]">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users by name or email..."
              aria-label="Search registered users"
              className="pl-10"
            />
          </div>
        </div>

        {searchResults.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-zinc-400">
            {searching ? 'Searching users...' : 'No matching users found.'}
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-white/[0.06]">
              {searchResults.map((u) => {
                const isSelf = u.id === currentUserId;
                const isAdmin = u.role === 'admin';
                const promoteDisabled =
                  isAdmin || u.isChatBanned || busyKey === `promote:${u.id}`;
                return (
                  <div key={u.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-white">{u.name}</p>
                        <p className="truncate text-xs text-zinc-400">{u.email}</p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase',
                          isAdmin
                            ? 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]'
                            : 'border-white/[0.12] bg-[#161b22] text-zinc-200',
                        )}
                      >
                        {u.role}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                        <span>{u.blockedCount} blocked</span>
                        {u.isChatBanned && (
                          <span className="whitespace-nowrap rounded-md border border-[#ef4444]/40 bg-[#ef4444]/12 px-2 py-0.5 text-[11px] font-semibold text-[#fca5a5]">
                            Banned
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isAdmin && (
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            disabled={promoteDisabled}
                            onClick={() => void handlePromote(u)}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Promote
                          </Button>
                        )}
                        {!isSelf && !isAdmin && (
                          u.isChatBanned ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyKey === `unban:${u.id}`}
                              onClick={() => void handleUnban(u)}
                              className="border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22 hover:text-white"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              Unban
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyKey === `ban:${u.id}`}
                              onClick={() => void handleBan(u)}
                              className="border-[#ef4444]/35 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Ban
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[220px]">User</TableHead>
                    <TableHead className="min-w-[160px]">Status</TableHead>
                    <TableHead className="text-right w-[100px]">Blocked</TableHead>
                    <TableHead className="text-right min-w-[220px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {searchResults.map((u) => {
                    const isSelf = u.id === currentUserId;
                    const isAdmin = u.role === 'admin';
                    const promoteDisabled =
                      isAdmin || u.isChatBanned || busyKey === `promote:${u.id}`;
                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <p className="text-[13px] font-semibold text-white">{u.name}</p>
                          <p className="text-xs text-zinc-400">{u.email}</p>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                'whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase',
                                isAdmin
                                  ? 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]'
                                  : 'border-white/[0.12] bg-[#161b22] text-zinc-200',
                              )}
                            >
                              {u.role}
                            </span>
                            {u.isChatBanned && (
                              <span className="whitespace-nowrap rounded-md border border-[#ef4444]/40 bg-[#ef4444]/12 px-2 py-0.5 text-[11px] font-semibold text-[#fca5a5]">
                                Banned
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-[13px] text-zinc-200 tabular-nums">
                          {u.blockedCount}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!isAdmin && (
                              <Button
                                type="button"
                                variant="default"
                                size="sm"
                                disabled={promoteDisabled}
                                onClick={() => void handlePromote(u)}
                                title={
                                  u.isChatBanned ? 'Unban user before promoting' : 'Promote to admin'
                                }
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                Promote
                              </Button>
                            )}
                            {!isSelf && !isAdmin && (
                              u.isChatBanned ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={busyKey === `unban:${u.id}`}
                                  onClick={() => void handleUnban(u)}
                                  className="border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22 hover:text-white"
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Unban
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={busyKey === `ban:${u.id}`}
                                  onClick={() => void handleBan(u)}
                                  className="border-[#ef4444]/35 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Ban
                                </Button>
                              )
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
