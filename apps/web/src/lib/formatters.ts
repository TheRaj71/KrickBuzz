import type { FixtureState, MatchSummaryDTO, ScorecardDTO } from '@krikbuzz/shared';

export type TabKey =
  | 'info'
  | 'live'
  | 'scorecard'
  | 'squads'
  | 'overs'
  | 'graphs'
  | 'highlights'
  | 'predict'
  | 'chat'
  | 'news'
  | 'ask'
  | 'admin';

export function formatViewerCount(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (safe >= 10_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return safe.toLocaleString();
}

export function getBallChipTone(params: {
  isWicket: boolean;
  isSix: boolean;
  isBoundary: boolean;
  isExtra: boolean;
}): string {
  if (params.isWicket) {
    return 'bg-[#ef4444]/20 border-[#ef4444]/45 text-[#fca5a5]';
  }
  if (params.isSix) {
    return 'bg-[#f59e0b]/20 border-[#f59e0b]/45 text-[#fcd34d]';
  }
  if (params.isBoundary) {
    return 'bg-[#4285f4]/20 border-[#4285f4]/45 text-[#8ab4f8]';
  }
  if (params.isExtra) {
    return 'bg-[#3b82f6]/18 border-[#3b82f6]/40 text-[#93c5fd]';
  }
  return 'bg-white/[0.06] border-white/[0.10] text-zinc-300';
}

export function getFixtureState(match: MatchSummaryDTO | null | undefined, scorecard?: ScorecardDTO | null): FixtureState {
  if (match?.meta?.fixtureState) {
    // Allow live WS state transitions to override seeded fixture state for active matches
    if (match.meta.fixtureState === 'upcoming' && scorecard && scorecard.lastSeq > 0) {
      return scorecard.status;
    }
    if (match.meta.fixtureState === 'completed') return 'completed';
    if (scorecard?.status === 'completed') return 'completed';
    if (scorecard?.status === 'innings_break') return 'innings_break';
    return match.meta.fixtureState;
  }
  if (scorecard) {
    return scorecard.status;
  }
  return match?.status ?? 'live';
}

export function getMatchTeamDisplay(
  match: MatchSummaryDTO,
  scorecard?: ScorecardDTO | null,
): {
  teamA: string;
  teamB: string;
  teamAScore: string | null;
  teamBScore: string | null;
  teamAOvers: string | null;
  teamBOvers: string | null;
  statusLine: string;
  fixtureState: FixtureState;
} {
  const sc = scorecard ?? match.scorecard;
  const fixtureState = getFixtureState(match, sc);
  const meta = match.meta;

  let teamAScore = meta?.teamADisplayScore ?? null;
  let teamBScore = meta?.teamBDisplayScore ?? null;
  let teamAOvers = meta?.teamAOvers ?? null;
  let teamBOvers = meta?.teamBOvers ?? null;

  if (fixtureState === 'upcoming') {
    teamAScore = null;
    teamBScore = null;
    teamAOvers = null;
    teamBOvers = null;
  } else if (sc && sc.lastSeq > 0) {
    const teamAIsBatting = sc.battingTeam === match.teamA;
    if (sc.innings === 1) {
      if (teamAIsBatting) {
        teamAScore = `${sc.runs}-${sc.wickets}`;
        teamAOvers = `(${sc.overs})`;
      } else {
        teamBScore = `${sc.runs}-${sc.wickets}`;
        teamBOvers = `(${sc.overs})`;
      }
    } else if (sc.innings === 2) {
      if (teamAIsBatting) {
        teamAScore = `${sc.runs}-${sc.wickets}`;
        teamAOvers = `(${sc.overs})`;
        if (sc.innings1) {
          teamBScore = `${sc.innings1.runs}-${sc.innings1.wickets}`;
          teamBOvers = `(${sc.innings1.overs})`;
        }
      } else {
        teamBScore = `${sc.runs}-${sc.wickets}`;
        teamBOvers = `(${sc.overs})`;
        if (sc.innings1) {
          teamAScore = `${sc.innings1.runs}-${sc.innings1.wickets}`;
          teamAOvers = `(${sc.innings1.overs})`;
        }
      }
    }
  }

  let statusLine = meta?.resultText ?? '';
  if (!statusLine) {
    if (fixtureState === 'upcoming') {
      statusLine = meta?.startTimeIst ? `Starts ${meta.startTimeIst}` : 'Upcoming';
    } else if (fixtureState === 'completed') {
      statusLine = sc?.winnerText ?? 'Match completed';
    } else if (fixtureState === 'innings_break') {
      statusLine = `Innings break · Target ${(sc?.innings1?.runs ?? 0) + 1}`;
    } else if (sc?.runsNeeded !== null && sc?.ballsRemaining !== null) {
      statusLine = `${sc.battingTeam} need ${sc.runsNeeded} off ${sc.ballsRemaining}`;
    } else if (sc?.isPaused) {
      statusLine = 'Live showcase paused';
    } else {
      statusLine = `${sc?.battingTeam ?? match.teamA} batting · CRR ${(sc?.runRate ?? 0).toFixed(2)}`;
    }
  }

  return {
    teamA: match.teamA,
    teamB: match.teamB,
    teamAScore,
    teamBScore,
    teamAOvers,
    teamBOvers,
    statusLine,
    fixtureState,
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return `${(parts[0] ?? '').charAt(0)}${(parts[parts.length - 1] ?? '').charAt(0)}`.toUpperCase();
}

export function formatCountdown(targetIso: string | undefined, nowMs: number): {
  hours: string;
  minutes: string;
  seconds: string;
  label: string;
  isLiveSoon: boolean;
} | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) return null;
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return { hours: '00', minutes: '00', seconds: '00', label: 'Starting now', isLiveSoon: true };
  }
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return {
    hours: String(h).padStart(2, '0'),
    minutes: String(m).padStart(2, '0'),
    seconds: String(s).padStart(2, '0'),
    label:
      d > 0
        ? `${d}d ${String(h).padStart(2, '0')}h : ${String(m).padStart(2, '0')}m`
        : `${h}h : ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`,
    isLiveSoon: diffSec < 900,
  };
}
