import { Target, MessageSquare } from 'lucide-react';
import type { ChatMessageDTO, ScorecardDTO, UserDTO } from '@krikbuzz/shared';
import { InningsHighlights } from '@/components/InningsHighlights';
import { PredictRank } from '@/components/PredictRank';
import { FanChat } from '@/components/FanChat';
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
    <aside className="hidden xl:flex w-[320px] 2xl:w-[348px] shrink-0 flex-col gap-4">
      {/* Live AI Innings Summary Highlights */}
      {activeTab !== 'highlights' && scorecard?.innings2Summary && (
        <InningsHighlights innings={2} summary={scorecard.innings2Summary} compact />
      )}
      {activeTab !== 'highlights' && scorecard?.innings1Summary && (
        <InningsHighlights innings={1} summary={scorecard.innings1Summary} compact />
      )}

      {/* Persistent Live Prediction & Leaderboard */}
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
