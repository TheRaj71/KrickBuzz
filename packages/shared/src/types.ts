export type Role = 'fan' | 'admin';

export type MatchStatus = 'live' | 'innings_break' | 'completed';

export type MatchCategory = 'international' | 'league' | 'domestic' | 'women';

export type MatchFormat = 'T20I' | 'T20' | 'ODI' | 'TEST';

export type FixtureState = 'live' | 'upcoming' | 'completed' | 'innings_break';

export interface SquadPlayerDTO {
  name: string;
  role: 'Batter' | 'Bowler' | 'All-rounder' | 'WK-Batter';
  isCaptain?: boolean;
  isKeeper?: boolean;
  battingStyle?: string;
  bowlingStyle?: string;
}

export interface TeamSquadDTO {
  team: string;
  code: string;
  players: SquadPlayerDTO[];
  supportStaff: Array<{ name: string; role: string }>;
}

export interface HeadToHeadDTO {
  played: number;
  teamAWins: number;
  teamBWins: number;
  noResult: number;
  teamARecentForm: ('W' | 'L' | 'N')[];
  teamBRecentForm: ('W' | 'L' | 'N')[];
  avgFirstInnings: number;
  highestTotal: string;
  venueAvgScore: number;
}

export interface MatchInfoDTO {
  matchId: string;
  format: MatchFormat;
  category: MatchCategory;
  fixtureState: FixtureState;
  series: string;
  matchNumber: string;
  venue: string;
  city: string;
  country: string;
  dateLabel: string;
  startTimeLocal: string;
  startTimeGmt: string;
  startTimeIst: string;
  startsAtIso?: string;
  toss?: string;
  umpires: string[];
  thirdUmpire?: string;
  referee?: string;
  pitchReport: string;
  weather: {
    condition: string;
    tempC: number;
    humidityPct: number;
    windKph: number;
  };
  teamASquad: TeamSquadDTO;
  teamBSquad: TeamSquadDTO;
  headToHead: HeadToHeadDTO;
  previewSummary?: string;
  resultText?: string;
  playerOfMatch?: string;
  teamACode: string;
  teamBCode: string;
  teamADisplayScore?: string;
  teamBDisplayScore?: string;
  teamAOvers?: string;
  teamBOvers?: string;
}

export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye';

export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped';

export type PredictionBucket = '0-5' | '6-10' | '11+';

export type CustomOutcome =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '6'
  | 'wicket'
  | 'wide'
  | 'no_ball';

export type ModerationSource = 'prefilter' | 'jev' | 'gemini_fallback' | 'admin' | 'fallback';

export type ModerationAction = 'blocked' | 'removed' | 'banned' | 'unbanned' | 'promoted' | 'demoted';

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: Role;
  avatarUrl?: string | null;
  isChatBanned?: boolean;
  chatBannedReason?: string | null;
  createdAt: string;
}

export interface AdminUserDTO extends UserDTO {
  isChatBanned: boolean;
  chatBannedAt: string | null;
  chatBannedReason: string | null;
  blockedCount: number;
}

export interface ModerationLogDTO {
  id: string;
  matchId: string | null;
  cycle: number;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  messageId: string | null;
  messageText: string | null;
  action: ModerationAction;
  source: Exclude<ModerationSource, 'fallback'>;
  reason: string;
  confidence: number | null;
  actorId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminMetricsSummaryDTO {
  instanceId: string;
  mode: 'single_instance_eco' | 'redis_cluster';
  uptimeSeconds: number;
  memoryRssMb: number;
  heapUsedMb: number;
  totalViewers: number;
  viewersByMatch: Record<string, number>;
  moderationCounts: {
    prefilter: number;
    jev: number;
    gemini_fallback: number;
    admin: number;
  };
  bannedUsersCount: number;
  chatStats: {
    totalMessagesLastHour: number;
    blockedLastHour: number;
  };
  grafanaUrl?: string | null;
  runtime?: {
    nodeVersion: string;
    heapTotalMb: number;
    externalMb: number;
    wsConnectionsLocal: number;
    cpuUserSec: number;
    cpuSystemSec: number;
    eventLoopLagP99Ms: number | null;
  };
  counters?: {
    ballsBowledTotal: number;
    httpRequestsTotal: number;
    wsMessagesSentTotal: number;
    jevFallbackTotal: number;
  };
}

export interface AdminAiReportDTO {
  mode: 'report' | 'qa';
  headline: string;
  answer: string;
  bullets: string[];
  riskFlags: string[];
  source: 'gemini' | 'snapshot';
  generatedAt: string;
  matchId: string | null;
}

export interface AuthResponse {
  token: string;
  user: UserDTO;
}

export interface OAuthProvidersDTO {
  google: boolean;
  github: boolean;
}

export interface InningsSummary {
  headline: string;
  highlights: [string, string, string];
  generatedAt: string;
  source: 'gemini' | 'fallback';
}

export interface BallDTO {
  seq: number;
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  over: number; // 1-indexed over number (1..oversLimit)
  ballInOver: number; // 0..6 legal balls in current over
  overLabel: string; // e.g., '0.1', '0.6', '1.1 wd'
  isLegal: boolean;
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType | null;
  totalRuns: number;
  isWicket: boolean;
  wicketKind: WicketKind | null;
  dismissedBatter: string | null;
  striker: string;
  nonStriker: string;
  bowler: string;
  commentary: string | null;
  createdAt: string;
}

export interface ScorecardDTO {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string; // e.g., '4.2'
  runRate: number;
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  oversLimit: number;
  currentOver: number; // 1-indexed over currently in progress (or next if between overs)
  nextPredictableOver: number | null; // lowest over not yet started in current innings
  striker: string | null;
  nonStriker: string | null;
  bowler: string | null;
  isFreeHit: boolean;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  lastSeq: number;
  cycle: number;
  status: MatchStatus;
  winnerText: string | null;
  isPaused: boolean;
  innings1: {
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
  } | null;
  innings1Summary: InningsSummary | null;
  innings2Summary: InningsSummary | null;
  viewerCount?: number;
  recentOverBalls: Array<{
    seq: number;
    label: string;
    isWicket: boolean;
    isBoundary: boolean;
    isSix: boolean;
    isExtra: boolean;
  }>;
}

export interface MatchSummaryDTO {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  oversLimit: number;
  status: MatchStatus;
  cycle: number;
  lastSeq: number;
  currentInnings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  isPaused: boolean;
  viewerCount: number;
  scorecard: ScorecardDTO;
  meta?: MatchInfoDTO;
  createdAt: string;
}

export interface PredictionDTO {
  id: string;
  matchId: string;
  cycle: number;
  userId: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  pointsAwarded: number | null;
  createdAt: string;
}

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  adjacentHits: number;
  predictionsCount: number;
}

export interface ChatMessageDTO {
  id: string;
  matchId: string;
  cycle: number;
  userId: string;
  userName: string;
  userAvatarUrl?: string | null;
  text: string;
  createdAt: string;
}

export interface ChatConfigDTO {
  matchId: string;
  cooldownSeconds: number;
}

export interface ChatAppealDTO {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userEmail: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  strikeCount: number;
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  incidents: ModerationLogDTO[];
}

export interface BatterStatsDTO {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string; // 'not out' | 'b Bowler' | etc.
  isOut: boolean;
}

export interface BowlerStatsDTO {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface FallOfWicketDTO {
  wicketNumber: number;
  score: number;
  overLabel: string;
  batter: string;
  kind: WicketKind;
  bowler: string;
}

export interface InningsFactSheetDTO {
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  batters: BatterStatsDTO[];
  bowlers: BowlerStatsDTO[];
  topScorer: BatterStatsDTO | null;
  bestBowler: BowlerStatsDTO | null;
  highestOver: { over: number; runs: number } | null;
  fallOfWickets: FallOfWicketDTO[];
}

export interface MatchFactSheetDTO {
  matchId: string;
  title: string;
  teamA: string;
  teamB: string;
  oversLimit: number;
  status: MatchStatus;
  cycle: number;
  lastSeq: number;
  currentInnings: 1 | 2;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  winnerText: string | null;
  innings: InningsFactSheetDTO[];
  overallTopScorer: (BatterStatsDTO & { innings: 1 | 2; team: string }) | null;
  overallBestBowler: (BowlerStatsDTO & { innings: 1 | 2; team: string }) | null;
  totalSixes: number;
  totalFours: number;
  last12Balls: Array<{
    seq: number;
    innings: 1 | 2;
    overLabel: string;
    summary: string;
  }>;
  innings1Summary: InningsSummary | null;
  innings2Summary: InningsSummary | null;
}

export type WsServerMessage =
  | {
      type: 'ball';
      matchId: string;
      seq: number;
      cycle: number;
      ball: BallDTO;
      scorecard: ScorecardDTO;
    }
  | {
      type: 'commentary';
      matchId: string;
      cycle: number;
      seq: number;
      commentary: string;
    }
  | {
      type: 'chat';
      matchId: string;
      cycle: number;
      message: ChatMessageDTO;
    }
  | {
      type: 'prediction_scored';
      matchId: string;
      cycle: number;
      innings: 1 | 2;
      over: number;
      actualRuns: number;
      actualBucket: PredictionBucket;
    }
  | {
      type: 'innings_summary';
      matchId: string;
      cycle: number;
      innings: 1 | 2;
      summary: InningsSummary;
    }
  | {
      type: 'match_reset';
      matchId: string;
      cycle: number;
      seq: 0;
      scorecard: ScorecardDTO;
    }
  | {
      type: 'match_state';
      matchId: string;
      cycle: number;
      scorecard: ScorecardDTO;
    }
  | {
      type: 'match_started';
      matchId: string;
      title: string;
      cycle: number;
      scorecard: ScorecardDTO;
    }
  | {
      type: 'viewer_count';
      matchId: string;
      viewerCount: number;
    }
  | {
      type: 'chat_deleted';
      matchId: string;
      cycle: number;
      messageId: string;
    }
  | {
      type: 'user_ban_updated';
      matchId: string;
      userId: string;
      isChatBanned: boolean;
    }
  | {
      type: 'chat_config';
      matchId: string;
      cooldownSeconds: number;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    };

export type NewsCategory = 'All' | 'India' | 'T20I' | 'Leagues' | 'Women' | 'Test' | 'International';

export interface NewsArticleDTO {
  id: string;
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  source: string;
  category: Exclude<NewsCategory, 'All'>;
  publishedAt: string;
}

export interface NewsResponseDTO {
  articles: NewsArticleDTO[];
  source: 'live_rss' | 'cached_rss' | 'fallback';
  updatedAt: string;
}

export type WsClientMessage = {
  type: 'chat';
  text: string;
  token?: string;
};
