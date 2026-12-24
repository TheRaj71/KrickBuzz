export interface TeamRoster {
  name: string;
  batters: string[];
  bowlers: string[];
}

export const TEAM_ROSTERS: Record<string, TeamRoster> = {
  'India Legends': {
    name: 'India Legends',
    batters: [
      'R. Sharma',
      'S. Gill',
      'V. Kohli',
      'S. Yadav',
      'R. Pant',
      'H. Pandya',
      'R. Jadeja',
      'A. Patel',
      'J. Bumrah',
      'M. Shami',
      'A. Singh',
    ],
    bowlers: ['J. Bumrah', 'M. Shami', 'A. Singh', 'H. Pandya', 'R. Jadeja', 'A. Patel'],
  },
  'Australia Legends': {
    name: 'Australia Legends',
    batters: [
      'T. Head',
      'D. Warner',
      'M. Marsh',
      'G. Maxwell',
      'M. Stoinis',
      'T. David',
      'J. Inglis',
      'P. Cummins',
      'M. Starc',
      'A. Zampa',
      'J. Hazlewood',
    ],
    bowlers: ['P. Cummins', 'M. Starc', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell', 'M. Stoinis'],
  },
};

export function getRosterForTeam(teamName: string): TeamRoster {
  const existing = TEAM_ROSTERS[teamName];
  if (existing) return existing;

  const prefix = teamName
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? 'P')
    .join('')
    .slice(0, 3);

  return {
    name: teamName,
    batters: Array.from({ length: 11 }, (_, i) => `${prefix} Batter ${i + 1}`),
    bowlers: Array.from({ length: 6 }, (_, i) => `${prefix} Bowler ${i + 1}`),
  };
}

export interface MatchEngineState {
  battingOrder: string[];
  bowlingOrder: string[];
  striker: string;
  nonStriker: string;
  nextBatterIndex: number;
  bowler: string;
  lastBowler: string | null;
  bowlerIndex: number;
  isFreeHit: boolean;
  runs: number;
  wickets: number;
  legalBalls: number;
  inningsBreakUntil: number | null; // epoch ms when innings_break transitions to innings 2
  completedAt: number | null; // epoch ms when completed demo resets
}

export function createInitialMatchState(
  battingTeam: string,
  bowlingTeam: string,
): MatchEngineState {
  const batRoster = getRosterForTeam(battingTeam);
  const bowlRoster = getRosterForTeam(bowlingTeam);
  return {
    battingOrder: batRoster.batters,
    bowlingOrder: bowlRoster.bowlers,
    striker: batRoster.batters[0] ?? 'Batter 1',
    nonStriker: batRoster.batters[1] ?? 'Batter 2',
    nextBatterIndex: 2,
    bowler: bowlRoster.bowlers[0] ?? 'Bowler 1',
    lastBowler: null,
    bowlerIndex: 0,
    isFreeHit: false,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    inningsBreakUntil: null,
    completedAt: null,
  };
}
