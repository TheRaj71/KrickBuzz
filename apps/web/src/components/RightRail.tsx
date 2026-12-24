import { Target, MessageSquare } from 'lucide-react';
import { MatchMindIcon } from '@/components/BrandIcons';
import type { ChatMessageDTO, ScorecardDTO, UserDTO } from '@krikbuzz/shared';
import { InningsHighlights } from '@/components/InningsHighlights';
import { PredictRank } from '@/components/PredictRank';
import { FanChat } from '@/components/FanChat';
import { DesktopParallaxCard } from '@/components/cricket/EventOverlay';
import type { TabKey } from '@/lib/formatters';

interface RightRailProps {
  matchId: string;
  activeTab: TabKey;
  scorecard: ScorecardDTO | null;
  chatMessages: ChatMessageDTO[];
  chatCooldownSec?: number;
  user: UserDTO | null;
  token: string | null;
  lastScoredTick: number;
  onMessageSent: (msg: ChatMessageDTO) => void;
  onMessageDeleted: (messageId: string) => void;
  onBanDetected: (reason?: string) => void;
  onRequireAuth: () => void;
  onNavigateTab: (tab: TabKey) => void;
}

export function RightRail({
  matchId,
  activeTab,
  scorecard,
  chatMessages,
  chatCooldownSec,
  user,
  token,
  lastScoredTick,
  onMessageSent,
  onMessageDeleted,
  onBanDetected,
  onRequireAuth,
  onNavigateTab,
}: RightRailProps) {
  return (
    <aside className="hidden xl:flex w-[348px] shrink-0 flex-col gap-4">
      {/* Quick AI Summary card when available */}
      {(scorecard?.innings2Summary || scorecard?.innings1Summary) && activeTab !== 'highlights' && (
        <DesktopParallaxCard>
          <InningsHighlights
            innings={scorecard.innings2Summary ? 2 : 1}
            summary={(scorecard.innings2Summary ?? scorecard.innings1Summary)!}
            compact
          />
        </DesktopParallaxCard>
      )}

      {/* Quick Ask Match Trigger */}
      {activeTab !== 'ask' && (
        <DesktopParallaxCard>
          <button
            type="button"
            onClick={() => onNavigateTab('ask')}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 text-left hover:border-white/[0.16] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#4285f4]/30 bg-[#4285f4]/12 text-[#4285f4]">
                <MatchMindIcon size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Ask Match AI</p>
                <p className="truncate text-[11px] text-zinc-400">
                  Instant stats from live ball log
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-white/[0.10] bg-[#161b22] px-2.5 py-1 text-[10px] font-semibold text-zinc-200">
              Open
            </span>
          </button>
        </DesktopParallaxCard>
      )}

      {/* Show compact Predict or Chat depending on active main tab */}
      {activeTab !== 'predict' ? (
        <PredictRank
          matchId={matchId}
          scorecard={scorecard}
          user={user}
          token={token}
          lastScoredTick={lastScoredTick}
          onRequireAuth={onRequireAuth}
          compact
        />
      ) : (
        <button
          type="button"
          onClick={() => onNavigateTab('chat')}
          className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 text-left hover:border-white/[0.16] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-4 w-4 text-[#4285f4]" />
            <span className="text-xs font-semibold text-white">Open Fan Chat</span>
          </div>
          <span className="text-[11px] text-zinc-400 tabular-nums">
            {chatMessages.length} msgs
          </span>
        </button>
      )}

      {activeTab !== 'chat' ? (
        <FanChat
          matchId={matchId}
          messages={chatMessages}
          user={user}
          token={token}
          cooldownSeconds={chatCooldownSec}
          onMessageSent={onMessageSent}
          onMessageDeleted={onMessageDeleted}
          onBanDetected={onBanDetected}
          onRequireAuth={onRequireAuth}
          compact
        />
      ) : (
        <button
          type="button"
          onClick={() => onNavigateTab('predict')}
          className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 text-left hover:border-white/[0.16] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Target className="h-4 w-4 text-[#f59e0b]" />
            <span className="text-xs font-semibold text-white">Open Over Predictions</span>
          </div>
          <span className="text-[11px] text-zinc-400">Leaderboard</span>
        </button>
      )}
    </aside>
  );
}
