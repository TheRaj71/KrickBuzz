import { useState } from 'react';
import { Activity, ShieldAlert, ShieldCheck, Sliders, Users } from 'lucide-react';
import type { ChatMessageDTO, ScorecardDTO } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';
import { MatchControlsTab } from './admin/MatchControlsTab';
import { ModerationTab } from './admin/ModerationTab';
import { AdminsUsersTab } from './admin/AdminsUsersTab';
import { ObservabilityTab } from './admin/ObservabilityTab';

type AdminSubTab = 'match' | 'moderation' | 'admins' | 'observability';

interface AdminPanelProps {
  matchId: string;
  token: string;
  currentUserId: string;
  scorecard: ScorecardDTO | null;
  chatMessages: ChatMessageDTO[];
  onMessageDeleted: (messageId: string) => void;
  onMatchCreated: (newMatchId: string) => void;
}

const SUB_TABS: Array<{ key: AdminSubTab; label: string; icon: typeof Sliders }> = [
  { key: 'match', label: 'Match Deck', icon: Sliders },
  { key: 'moderation', label: 'Moderation', icon: ShieldAlert },
  { key: 'admins', label: 'Admins & Users', icon: Users },
  { key: 'observability', label: 'Observability', icon: Activity },
];

export function AdminPanel({
  matchId,
  token,
  currentUserId,
  scorecard,
  chatMessages,
  onMessageDeleted,
  onMatchCreated,
}: AdminPanelProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('match');

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#f59e0b]/30 bg-[#f59e0b]/12 text-[#f59e0b]">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Admin Command Centre
              </h2>
              <p className="text-[11px] text-zinc-500">
                Match simulation, AI moderation audit, role access, and runtime telemetry
              </p>
            </div>
          </div>

          <span className="rounded-full border border-white/[0.10] bg-[#161b22] px-3 py-1 text-[11px] font-medium text-zinc-300 tabular-nums">
            Match: <strong className="text-white">{matchId}</strong>
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Admin dashboard sections"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl border border-white/[0.06] bg-[#161b22] p-1"
        >
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.key)}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-white text-[#090b0f]'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'match' && (
        <MatchControlsTab
          matchId={matchId}
          token={token}
          scorecard={scorecard}
          onMatchCreated={onMatchCreated}
        />
      )}

      {subTab === 'moderation' && (
        <ModerationTab
          matchId={matchId}
          token={token}
          currentUserId={currentUserId}
          chatMessages={chatMessages}
          onMessageDeleted={onMessageDeleted}
        />
      )}

      {subTab === 'admins' && (
        <AdminsUsersTab
          matchId={matchId}
          token={token}
          currentUserId={currentUserId}
        />
      )}

      {subTab === 'observability' && <ObservabilityTab token={token} />}
    </div>
  );
}
