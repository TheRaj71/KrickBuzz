import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AdminUserDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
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
}

export function AdminsUsersTab({ matchId, token, currentUserId }: AdminsUsersTabProps) {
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
        text: err instanceof ApiError ? err.message : 'Failed to load admins.',
      });
    } finally {
      setLoadingAdmins(false);
    }
  }, [token]);

  const runSearch = useCallback(
    async (q: string) => {
      setSearching(true);
      try {
        const res = await api.searchUsers(token, q.trim(), 12);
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

  const handleToggleBan = async (user: AdminUserDTO) => {
    const action = user.isChatBanned ? 'unban' : 'ban';
    setBusyKey(`${action}:${user.id}`);
    setFeedback(null);
    try {
      if (user.isChatBanned) {
        await api.unbanUser(user.id, token, { reason: 'Unbanned via Admin Users panel', matchId });
        setFeedback({ ok: true, text: `Unbanned ${user.name}.` });
      } else {
        await api.banUser(user.id, token, { reason: 'Banned via Admin Users panel', matchId });
        setFeedback({ ok: true, text: `Banned ${user.name} from chat.` });
      }
      await runSearch(query);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : `Failed to ${action} user.`,
      });
    } finally {
      setBusyKey(null);
    }
  };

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

      {/* Current Admins Table */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#f59e0b]" />
            <h3 className="text-xs font-semibold text-white">Current Administrators</h3>
          </div>
          <span className="text-[11px] text-[#fcd34d] tabular-nums">{admins.length} admins</span>
        </div>

        {loadingAdmins ? (
          <p className="py-6 text-center text-xs text-zinc-500">Loading admins...</p>
        ) : admins.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">No admins found.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-white/[0.06] hover:bg-transparent">
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Name</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Email</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Badges</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admins.map((admin, idx) => {
                const isSelf = admin.id === currentUserId;
                const isPrimary = idx === 0;
                const disableDemote = isSelf || isPrimary || admins.length <= 1;
                return (
                  <TableRow key={admin.id} className="border-white/[0.06]">
                    <TableCell className="text-xs font-medium text-white">{admin.name}</TableCell>
                    <TableCell className="text-xs text-zinc-400">{admin.email}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded border border-[#f59e0b]/35 bg-[#f59e0b]/12 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#fcd34d]">
                          Admin
                        </span>
                        {isSelf && (
                          <span className="rounded border border-[#4285f4]/35 bg-[#4285f4]/12 px-1.5 py-0.5 text-[9px] font-semibold text-[#8ab4f8]">
                            You
                          </span>
                        )}
                        {isPrimary && (
                          <span className="rounded border border-[#3b82f6]/35 bg-[#3b82f6]/12 px-1.5 py-0.5 text-[9px] font-semibold text-[#93c5fd]">
                            Primary
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        disabled={disableDemote || busyKey === `demote:${admin.id}`}
                        onClick={() => void handleDemote(admin)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/12 px-2.5 py-1 text-[10px] font-semibold text-[#fca5a5] hover:bg-[#ef4444]/20 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <ShieldOff className="h-3 w-3" />
                        Demote
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Autocomplete User Search & Promote */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#161b22] px-4 py-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#4285f4]" />
            <h3 className="text-xs font-semibold text-white">Search Users & Promote</h3>
          </div>
          {searching && <span className="text-[10px] text-zinc-500">Searching...</span>}
        </div>

        <div className="p-4 border-b border-white/[0.06]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search registered users by name or email..."
              aria-label="Search registered users"
              className="w-full rounded-xl border border-white/[0.10] bg-[#161b22] py-2 pl-9 pr-3.5 text-xs text-white placeholder:text-zinc-500 focus:border-white/[0.25] focus:outline-none"
            />
          </div>
        </div>

        {searchResults.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500">
            {searching ? 'Searching users...' : 'No matching users found.'}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-white/[0.06] hover:bg-transparent">
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">User</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">Status</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">Blocked</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {searchResults.map((u) => {
                const isSelf = u.id === currentUserId;
                const isAdmin = u.role === 'admin';
                const promoteDisabled = isAdmin || u.isChatBanned || busyKey === `promote:${u.id}`;
                return (
                  <TableRow key={u.id} className="border-white/[0.06]">
                    <TableCell>
                      <p className="text-xs font-medium text-white">{u.name}</p>
                      <p className="text-[10px] text-zinc-500">{u.email}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={cn(
                            'rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase',
                            isAdmin
                              ? 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d]'
                              : 'border-white/[0.10] bg-[#161b22] text-zinc-300',
                          )}
                        >
                          {u.role}
                        </span>
                        {u.isChatBanned && (
                          <span className="rounded border border-[#ef4444]/35 bg-[#ef4444]/12 px-1.5 py-0.5 text-[9px] font-semibold text-[#fca5a5]">
                            Banned
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                      {u.blockedCount}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!isAdmin && (
                          <button
                            type="button"
                            disabled={promoteDisabled}
                            onClick={() => void handlePromote(u)}
                            title={u.isChatBanned ? 'Unban user before promoting' : 'Promote to admin'}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-semibold text-[#090b0f] hover:bg-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <UserPlus className="h-3 w-3" />
                            Promote
                          </button>
                        )}
                        {!isSelf && !isAdmin && (
                          <button
                            type="button"
                            disabled={busyKey === `ban:${u.id}` || busyKey === `unban:${u.id}`}
                            onClick={() => void handleToggleBan(u)}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold cursor-pointer disabled:opacity-45',
                              u.isChatBanned
                                ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/20'
                                : 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5] hover:bg-[#ef4444]/20',
                            )}
                          >
                            {u.isChatBanned ? (
                              <>
                                <UserCheck className="h-3 w-3" />
                                Unban
                              </>
                            ) : (
                              <>
                                <Ban className="h-3 w-3" />
                                Ban
                              </>
                            )}
                          </button>
                        )}
                      </div>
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
