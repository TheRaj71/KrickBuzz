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
  India: {
    name: 'India',
    batters: [
      'A. Sharma',
      'I. Kishan',
      'S. Iyer',
      'T. Varma',
      'N. Dhir',
      'S. Dube',
      'A. Patel',
      'S. Ahmed',
      'A. Singh',
      'V. Chakaravarthy',
      'P. Yadav',
    ],
    bowlers: ['A. Singh', 'P. Yadav', 'S. Dube', 'A. Patel', 'V. Chakaravarthy', 'S. Ahmed'],
  },
  'Sri Lanka': {
    name: 'Sri Lanka',
    batters: [
      'P. Nissanka',
      'K. Mendis',
      'L. Udara',
      'K. Mendis Jr',
      'D. Shanaka',
      'C. Wickramasinghe',
      'S. Jayawardena',
      'M. Theekshana',
      'N. Thushara',
      'B. Fernando',
      'V. Viyaskanth',
    ],
    bowlers: [
      'N. Thushara',
      'B. Fernando',
      'C. Wickramasinghe',
      'M. Theekshana',
      'V. Viyaskanth',
      'D. Shanaka',
    ],
  },
  'India Women': {
    name: 'India Women',
    batters: [
      'S. Mandhana',
      'S. Verma',
      'J. Rodrigues',
      'H. Kaur',
      'R. Ghosh',
      'D. Sharma',
      'A. Kaur',
      'S. Rana',
      'R. Yadav',
      'A. Reddy',
      'R. Singh Thakur',
    ],
    bowlers: [
      'R. Singh Thakur',
      'A. Reddy',
      'D. Sharma',
      'R. Yadav',
      'S. Rana',
      'A. Kaur',
    ],
  },
  'South Africa Women': {
    name: 'South Africa Women',
    batters: [
      'L. Wolvaardt',
      'T. Brits',
      'A. Bosch',
      'S. Luus',
      'M. Kapp',
      'C. Tryon',
      'N. de Klerk',
      'S. Jafta',
      'N. Mlaba',
      'A. Khaka',
      'M. Klaas',
    ],
    bowlers: [
      'M. Kapp',
      'A. Khaka',
      'M. Klaas',
      'N. Mlaba',
      'N. de Klerk',
      'C. Tryon',
    ],
  },
  'Melbourne Renegades': {
    name: 'Melbourne Renegades',
    batters: [
      'J. Fraser-McGurk',
      'J. Brown',
      'J. Bethell',
      'T. Seifert',
      'J. Wells',
      'W. Sutherland',
      'L. Evans',
      'T. Rogers',
      'A. Zampa',
      'K. Richardson',
      'G. Sandhu',
    ],
    bowlers: [
      'T. Rogers',
      'K. Richardson',
      'W. Sutherland',
      'G. Sandhu',
      'A. Zampa',
      'J. Bethell',
    ],
  },
  'Hobart Hurricanes': {
    name: 'Hobart Hurricanes',
    batters: [
      'M. Owen',
      'C. Jewell',
      'S. Hope',
      'B. McDermott',
      'T. David',
      'M. Wade',
      'C. Jordan',
      'N. Ellis',
      'R. Meredith',
      'W. Salamkheil',
      'B. Stanlake',
    ],
    bowlers: [
      'R. Meredith',
      'N. Ellis',
      'C. Jordan',
      'B. Stanlake',
      'W. Salamkheil',
      'M. Owen',
    ],
  },
  'Sydney Thunder': {
    name: 'Sydney Thunder',
    batters: [
      'D. Warner',
      'C. Bancroft',
      'O. Davies',
      'S. Billings',
      'S. Rutherford',
      'C. Green',
      'D. Sams',
      'T. Sangha',
      'L. Ferguson',
      'W. Agar',
      'T. Andrews',
    ],
    bowlers: [
      'L. Ferguson',
      'D. Sams',
      'W. Agar',
      'C. Green',
      'T. Sangha',
      'T. Andrews',
    ],
  },
  'Adelaide Strikers': {
    name: 'Adelaide Strikers',
    batters: [
      'M. Short',
      'D. Short',
      'C. Lynn',
      'O. Pope',
      'A. Ross',
      'J. Overton',
      'L. Pope',
      'H. Thornton',
      'B. Doggett',
      'C. Boyce',
      'F. O\'Neill',
    ],
    bowlers: [
      'B. Doggett',
      'H. Thornton',
      'J. Overton',
      'F. O\'Neill',
      'C. Boyce',
      'L. Pope',
    ],
  },
  Mumbai: {
    name: 'Mumbai',
    batters: [
      'A. Mhatre',
      'P. Shaw',
      'A. Rahane',
      'S. Iyer',
      'S. Lad',
      'S. Mulani',
      'T. Kotian',
      'S. Thakur',
      'H. Tamore',
      'M. Avasthi',
      'R. Dias',
    ],
    bowlers: [
      'S. Thakur',
      'M. Avasthi',
      'R. Dias',
      'T. Kotian',
      'S. Mulani',
      'S. Iyer',
    ],
  },
  Hyderabad: {
    name: 'Hyderabad',
    batters: [
      'T. Agarwal',
      'A. Reddy',
      'R. Thakur',
      'T. Varma',
      'R. Buddhi',
      'K. Nitish',
      'T. Thyagarajan',
      'C. Milind',
      'M. Siraj',
      'R. Teja',
      'A. Rao',
    ],
    bowlers: [
      'M. Siraj',
      'C. Milind',
      'R. Teja',
      'T. Thyagarajan',
      'K. Nitish',
      'A. Rao',
    ],
  },
  Delhi: {
    name: 'Delhi',
    batters: [
      'Y. Dhull',
      'S. Sharma',
      'H. Singh',
      'A. Badoni',
      'M. Rawat',
      'L. Yadav',
      'S. Mathur',
      'H. Rana',
      'N. Saini',
      'I. Sharma',
      'H. Shokeen',
    ],
    bowlers: [
      'I. Sharma',
      'N. Saini',
      'H. Rana',
      'S. Mathur',
      'H. Shokeen',
      'L. Yadav',
    ],
  },
  Chhattisgarh: {
    name: 'Chhattisgarh',
    batters: [
      'A. Tiwary',
      'E. Kerkar',
      'A. Mandal',
      'S. Singh',
      'A. Khare',
      'S. Bhalla',
      'A. Majumdar',
      'R. Kiran',
      'S. Desai',
      'V. Kumar',
      'A. Patel CG',
    ],
    bowlers: [
      'R. Kiran',
      'V. Kumar',
      'S. Desai',
      'A. Patel CG',
      'S. Singh',
      'A. Majumdar',
    ],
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
  scheduledStartAt?: string | null; // fixed UTC ISO start time for upcoming auto-start
  manuallyPaused?: boolean; // prevents auto-start when admin explicitly pauses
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
