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
import { api, ApiError } from '../../lib/api';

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

  // Debounced 250ms autocomplete search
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

      {/* Current Admins List */}
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-300" />
            <h3 className="font-display text-sm font-bold text-white">Current Admins</h3>
          </div>
          <span className="glass-pill rounded-full px-2 py-0.5 text-[10px] text-amber-200 tabular-nums">
            {admins.length} admins
          </span>
        </div>

        {loadingAdmins ? (
          <p className="text-xs text-slate-400 py-4 text-center">Loading admins…</p>
        ) : admins.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No admins found.</p>
        ) : (
          <div className="space-y-2">
            {admins.map((admin, idx) => {
              const isSelf = admin.id === currentUserId;
              const isPrimary = idx === 0;
              const disableDemote = isSelf || isPrimary || admins.length <= 1;
              return (
                <div
                  key={admin.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/20 bg-amber-500/[0.06] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-white truncate">{admin.name}</span>
                      <span className="rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200">
                        Admin
                      </span>
                      {isSelf && (
                        <span className="rounded-full border border-emerald-400/35 bg-emerald-500/20 px-2 py-0.5 text-[9px] font-semibold text-emerald-200">
                          You
                        </span>
                      )}
                      {isPrimary && (
                        <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[9px] font-semibold text-sky-200">
                          Primary
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 truncate mt-0.5">{admin.email}</p>
                  </div>

                  <button
                    type="button"
                    disabled={disableDemote || busyKey === `demote:${admin.id}`}
                    title={
                      isSelf
                        ? 'You cannot demote yourself'
                        : isPrimary
                          ? 'Primary admin cannot be demoted'
                          : admins.length <= 1
                            ? 'At least one admin is required'
                            : 'Demote to fan'
                    }
                    onClick={() => void handleDemote(admin)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/25 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                  >
                    <ShieldOff className="h-3 w-3" />
                    Demote
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* User Search & Promote */}
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-300" />
            <h3 className="font-display text-sm font-bold text-white">
              Search Users & Promote
            </h3>
          </div>
          {searching && <span className="text-[10px] text-slate-400">Searching…</span>}
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search registered users by name or email…"
            aria-label="Search registered users"
            className="w-full rounded-2xl border border-white/15 bg-black/35 pl-9 pr-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
          />
        </div>

        {searchResults.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            {searching ? 'Searching users…' : 'No matching users found.'}
          </p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {searchResults.map((u) => {
              const isSelf = u.id === currentUserId;
              const isAdmin = u.role === 'admin';
              const promoteDisabled = isAdmin || u.isChatBanned || busyKey === `promote:${u.id}`;
              return (
                <div
                  key={u.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-white truncate">{u.name}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            isAdmin
                              ? 'border-amber-300/40 bg-amber-400/20 text-amber-200'
                              : 'border-white/15 bg-white/10 text-slate-300'
                          }`}
                        >
                          {u.role}
                        </span>
                        {u.isChatBanned && (
                          <span className="rounded-full border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[9px] font-semibold text-rose-200">
                            Banned
                          </span>
                        )}
                        {u.blockedCount > 0 && (
                          <span className="rounded-full border border-orange-400/35 bg-orange-500/15 px-2 py-0.5 text-[9px] font-semibold text-orange-200 tabular-nums">
                            {u.blockedCount} blocked
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 truncate mt-0.5">{u.email}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isAdmin && (
                        <button
                          type="button"
                          disabled={promoteDisabled}
                          title={
                            u.isChatBanned
                              ? 'Unban user before promoting to admin'
                              : 'Promote user to admin'
                          }
                          onClick={() => void handlePromote(u)}
                          className="glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-45 ${
                            u.isChatBanned
                              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                              : 'border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                          }`}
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
                  </div>

                  {u.isChatBanned && !isAdmin && (
                    <p className="text-[10px] text-rose-200/85">
                      Promote disabled: unban user before promoting to admin.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
