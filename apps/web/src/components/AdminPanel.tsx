import { useState } from 'react';
import { Activity, ShieldAlert, ShieldCheck, Sliders, Users } from 'lucide-react';
import type { ChatMessageDTO, ScorecardDTO } from '@krikbuzz/shared';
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
  { key: 'match', label: 'Match', icon: Sliders },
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
    <div className="space-y-3">
      <div className="glass rounded-3xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-300" />
            <h2 className="font-display text-sm font-bold text-white">Admin Command Centre</h2>
          </div>
          <span className="glass-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
            {matchId}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Admin dashboard sections"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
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
                className={`flex items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-[11px] font-semibold transition cursor-pointer border ${
                  active
                    ? 'bg-emerald-400/20 border-emerald-300/45 text-emerald-100'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/10'
                }`}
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
