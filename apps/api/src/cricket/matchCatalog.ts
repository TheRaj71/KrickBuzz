import type {
  FixtureState,
  MatchInfoDTO,
  MatchStatus,
  SquadPlayerDTO,
  TeamSquadDTO,
} from '@krikbuzz/shared';
import { getRosterForTeam } from './rosters.js';

export interface MatchRowLike {
  id: string;
  title?: string;
  team_a: string;
  team_b: string;
  overs_limit: number;
  status: MatchStatus;
  last_seq: number;
  winner_text?: string | null;
}

const TEAM_CODE_MAP: Record<string, string> = {
  'India Legends': 'IND-L',
  'Australia Legends': 'AUS-L',
  India: 'IND',
  'Sri Lanka': 'SL',
  'India Women': 'INDW',
  'South Africa Women': 'RSAW',
  'Melbourne Renegades': 'MLR',
  'Hobart Hurricanes': 'HBH',
  'Sydney Thunder': 'SYT',
  'Adelaide Strikers': 'ADS',
  Mumbai: 'MUM',
  Hyderabad: 'HYD',
  Delhi: 'DEL',
  Chhattisgarh: 'CG',
};

export function deriveTeamCode(teamName: string): string {
  const known = TEAM_CODE_MAP[teamName];
  if (known) return known;
  const words = teamName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return (words[0] ?? 'TM').slice(0, 3).toUpperCase();
  }
  return words
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 4);
}

function buildFallbackSquad(team: string): TeamSquadDTO {
  const roster = getRosterForTeam(team);
  const bowlerSet = new Set(roster.bowlers);
  const players: SquadPlayerDTO[] = roster.batters.map((name, idx) => {
    const isBowler = bowlerSet.has(name);
    const role: SquadPlayerDTO['role'] =
      idx === 4
        ? 'WK-Batter'
        : isBowler && idx <= 6
          ? 'All-rounder'
          : isBowler
            ? 'Bowler'
            : 'Batter';
    return {
      name,
      role,
      ...(idx === 0 ? { isCaptain: true } : {}),
      ...(idx === 4 ? { isKeeper: true } : {}),
      battingStyle: idx % 3 === 0 ? 'Left-hand bat' : 'Right-hand bat',
      ...(isBowler
        ? { bowlingStyle: idx % 2 === 0 ? 'Right-arm fast' : 'Right-arm offbreak' }
        : {}),
    };
  });

  return {
    team,
    code: deriveTeamCode(team),
    players,
    supportStaff: [
      { name: 'Head Coach', role: 'Head Coach' },
      { name: 'Bowling Coach', role: 'Bowling Coach' },
    ],
  };
}

// Shared verified 2026 India vs Sri Lanka T20I series squads & staff
const IND_2026_T20I_SQUAD: TeamSquadDTO = {
  team: 'India',
  code: 'IND',
  players: [
    { name: 'I. Kishan', role: 'WK-Batter', isKeeper: true, battingStyle: 'Left-hand bat' },
    { name: 'S. Iyer', role: 'Batter', isCaptain: true, battingStyle: 'Right-hand bat' },
    { name: 'A. Sharma', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
    { name: 'T. Varma', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak' },
    { name: 'V. Sooryavanshi', role: 'Batter', battingStyle: 'Left-hand bat' },
    { name: 'N. Dhir', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
    { name: 'S. Dube', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium' },
    { name: 'A. Patel', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
    { name: 'A. Singh', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm medium-fast' },
    { name: 'V. Chakaravarthy', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
    { name: 'P. Yadav', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
  ],
  supportStaff: [
    { name: 'G. Gambhir', role: 'Head Coach' },
    { name: 'S. Kotak', role: 'Batting Coach' },
    { name: 'M. Morkel', role: 'Bowling Coach' },
    { name: 'S. Bahutule', role: 'Spin Bowling Coach' },
  ],
};

const SL_2026_T20I_SQUAD: TeamSquadDTO = {
  team: 'Sri Lanka',
  code: 'SL',
  players: [
    { name: 'P. Nissanka', role: 'Batter', battingStyle: 'Right-hand bat' },
    { name: 'K. Mendis', role: 'WK-Batter', isCaptain: true, isKeeper: true, battingStyle: 'Right-hand bat' },
    { name: 'L. Udara', role: 'Batter', battingStyle: 'Right-hand bat' },
    { name: 'K. Mendis Jr', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Ambidextrous spin' },
    { name: 'D. Shanaka', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
    { name: 'C. Wickramasinghe', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
    { name: 'S. Jayawardena', role: 'Batter', battingStyle: 'Left-hand bat' },
    { name: 'M. Theekshana', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
    { name: 'N. Thushara', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
    { name: 'B. Fernando', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm medium-fast' },
    { name: 'V. Viyaskanth', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
  ],
  supportStaff: [
    { name: 'G. Kirsten', role: 'Head Coach' },
    { name: 'V. Rathour', role: 'Batting Coach' },
    { name: 'R. van Niekerk', role: 'Fielding Coach' },
    { name: 'R. Ferdinands', role: 'Spin Coach' },
  ],
};

// Fixed UTC ISO schedules so countdowns stay accurate across reloads and auto-start on time
const IND_SL_2ND_START_ISO = '2026-12-24T13:30:00.000Z'; // 7:00 PM IST
const IND_SL_3RD_START_ISO = '2026-12-26T13:30:00.000Z'; // 7:00 PM IST
const MLR_HBH_START_ISO = '2026-12-25T08:15:00.000Z'; // 1:45 PM IST / 7:15 PM AEDT

export const MATCH_CATALOG: Record<string, MatchInfoDTO> = {
  demo: {
    matchId: 'demo',
    format: 'T20',
    category: 'international',
    fixtureState: 'live',
    series: 'Legends Champions Showcase 2026',
    matchNumber: 'Live Demo',
    venue: 'Wankhede Stadium',
    city: 'Mumbai',
    country: 'India',
    dateLabel: 'Today',
    startTimeLocal: '7:30 PM IST',
    startTimeGmt: '2:00 PM GMT',
    startTimeIst: '7:30 PM IST',
    toss: 'India Legends won the toss and elected to bat first',
    umpires: ['N. Menon', 'R. Kettleborough'],
    thirdUmpire: 'M. Gough',
    referee: 'J. Srinath',
    pitchReport:
      'True bounce with even pace off a freshly rolled red-soil surface. Short square boundaries encourage powerplay strokeplay while seamers get subtle movement under lights.',
    weather: {
      condition: 'Clear Evening',
      tempC: 27,
      humidityPct: 68,
      windKph: 14,
    },
    teamACode: 'IND-L',
    teamBCode: 'AUS-L',
    teamASquad: {
      team: 'India Legends',
      code: 'IND-L',
      players: [
        { name: 'R. Sharma', role: 'Batter', isCaptain: true, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'S. Gill', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'V. Kohli', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'S. Yadav', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'R. Pant', role: 'WK-Batter', isKeeper: true, battingStyle: 'Left-hand bat' },
        { name: 'H. Pandya', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'R. Jadeja', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'A. Patel', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'J. Bumrah', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'M. Shami', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'A. Singh', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm medium-fast' },
      ],
      supportStaff: [
        { name: 'G. Gambhir', role: 'Head Coach' },
        { name: 'M. Morkel', role: 'Bowling Coach' },
        { name: 'T. Dilip', role: 'Fielding Coach' },
        { name: 'A. Nayar', role: 'Assistant Coach' },
      ],
    },
    teamBSquad: {
      team: 'Australia Legends',
      code: 'AUS-L',
      players: [
        { name: 'T. Head', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'D. Warner', role: 'Batter', battingStyle: 'Left-hand bat' },
        { name: 'M. Marsh', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'G. Maxwell', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'M. Stoinis', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'T. David', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'J. Inglis', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'P. Cummins', role: 'Bowler', isCaptain: true, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'M. Starc', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast' },
        { name: 'A. Zampa', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: 'J. Hazlewood', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium' },
      ],
      supportStaff: [
        { name: 'A. McDonald', role: 'Head Coach' },
        { name: 'D. Vettori', role: 'Bowling Coach' },
        { name: 'M. Di Venuto', role: 'Batting Coach' },
        { name: 'A. Borovec', role: 'Fielding Coach' },
      ],
    },
    headToHead: {
      played: 32,
      teamAWins: 20,
      teamBWins: 11,
      noResult: 1,
      teamARecentForm: ['W', 'W', 'L', 'W', 'W'],
      teamBRecentForm: ['L', 'W', 'W', 'L', 'L'],
      avgFirstInnings: 184,
      highestTotal: '235/4 (IND-L)',
      venueAvgScore: 189,
    },
    previewSummary:
      'Always-live simulation loop showcasing real-time ball-by-ball commentary, over predictions, AI innings summaries, and live fan chat.',
  },

  'ind-sl-1st-t20i': {
    matchId: 'ind-sl-1st-t20i',
    format: 'T20I',
    category: 'international',
    fixtureState: 'completed',
    series: 'Sri Lanka tour of India 2026',
    matchNumber: '1st T20I',
    venue: 'Wankhede Stadium',
    city: 'Mumbai',
    country: 'India',
    dateLabel: 'Dec 22',
    startTimeLocal: '7:00 PM IST',
    startTimeGmt: '1:30 PM GMT',
    startTimeIst: '7:00 PM IST',
    toss: 'Sri Lanka won the toss and elected to bowl first',
    umpires: ['N. Menon', 'J. Madanagopal'],
    thirdUmpire: 'A. Chaudhary',
    referee: 'R. Madugalle',
    pitchReport:
      'True bounce and quick outfield under lights produced a high-scoring opener with swing available for the first three overs.',
    weather: {
      condition: 'Clear Evening',
      tempC: 26,
      humidityPct: 65,
      windKph: 12,
    },
    teamACode: 'IND',
    teamBCode: 'SL',
    teamADisplayScore: '198-5',
    teamAOvers: '20.0',
    teamBDisplayScore: '170-8',
    teamBOvers: '20.0',
    resultText: 'India won by 28 runs',
    playerOfMatch: 'S. Iyer',
    teamASquad: IND_2026_T20I_SQUAD,
    teamBSquad: SL_2026_T20I_SQUAD,
    headToHead: {
      played: 31,
      teamAWins: 21,
      teamBWins: 9,
      noResult: 1,
      teamARecentForm: ['W', 'W', 'W', 'L', 'W'],
      teamBRecentForm: ['L', 'W', 'L', 'L', 'W'],
      avgFirstInnings: 171,
      highestTotal: '260/5 (IND)',
      venueAvgScore: 186,
    },
    previewSummary:
      'India took a 1-0 lead in the three-match T20I series behind Shreyas Iyer and sharp death bowling from Arshdeep Singh and Varun Chakaravarthy.',
  },

  'ind-sl-2nd-t20i': {
    matchId: 'ind-sl-2nd-t20i',
    format: 'T20I',
    category: 'international',
    fixtureState: 'upcoming',
    series: 'Sri Lanka tour of India 2026',
    matchNumber: '2nd T20I',
    venue: 'Barabati Stadium',
    city: 'Cuttack',
    country: 'India',
    dateLabel: 'Today · Dec 24',
    startTimeLocal: '7:00 PM IST',
    startTimeGmt: '1:30 PM GMT',
    startTimeIst: '7:00 PM IST',
    startsAtIso: IND_SL_2ND_START_ISO,
    umpires: ['A. Chaudhary', 'J. Madanagopal'],
    thirdUmpire: 'N. Menon',
    referee: 'R. Madugalle',
    pitchReport:
      'Dry black-soil track that offers crisp value for shots early on before slowing down under dew in the second innings. Toss winners typically prefer chasing.',
    weather: {
      condition: 'Hazy Clear',
      tempC: 24,
      humidityPct: 72,
      windKph: 10,
    },
    teamACode: 'IND',
    teamBCode: 'SL',
    teamASquad: IND_2026_T20I_SQUAD,
    teamBSquad: SL_2026_T20I_SQUAD,
    headToHead: {
      played: 31,
      teamAWins: 21,
      teamBWins: 9,
      noResult: 1,
      teamARecentForm: ['W', 'W', 'W', 'L', 'W'],
      teamBRecentForm: ['L', 'W', 'L', 'L', 'W'],
      avgFirstInnings: 171,
      highestTotal: '260/5 (IND)',
      venueAvgScore: 168,
    },
    previewSummary:
      'India lead 1-0 heading to Cuttack after a commanding win in Mumbai. A victory here seals the three-match T20I series with a game to spare.',
  },

  'ind-sl-3rd-t20i': {
    matchId: 'ind-sl-3rd-t20i',
    format: 'T20I',
    category: 'international',
    fixtureState: 'upcoming',
    series: 'Sri Lanka tour of India 2026',
    matchNumber: '3rd T20I',
    venue: 'Eden Gardens',
    city: 'Kolkata',
    country: 'India',
    dateLabel: 'Dec 26',
    startTimeLocal: '7:00 PM IST',
    startTimeGmt: '1:30 PM GMT',
    startTimeIst: '7:00 PM IST',
    startsAtIso: IND_SL_3RD_START_ISO,
    umpires: ['N. Menon', 'V. Sharma'],
    thirdUmpire: 'J. Madanagopal',
    referee: 'R. Madugalle',
    pitchReport:
      'Classic Eden Gardens surface with generous bounce, fast outfield, and evening dew coming into play around over 10 of the chase.',
    weather: {
      condition: 'Cool Clear Evening',
      tempC: 21,
      humidityPct: 60,
      windKph: 9,
    },
    teamACode: 'IND',
    teamBCode: 'SL',
    teamASquad: IND_2026_T20I_SQUAD,
    teamBSquad: SL_2026_T20I_SQUAD,
    headToHead: {
      played: 31,
      teamAWins: 21,
      teamBWins: 9,
      noResult: 1,
      teamARecentForm: ['W', 'W', 'W', 'L', 'W'],
      teamBRecentForm: ['L', 'W', 'L', 'L', 'W'],
      avgFirstInnings: 171,
      highestTotal: '260/5 (IND)',
      venueAvgScore: 179,
    },
    previewSummary:
      'Series finale under lights at Eden Gardens. Both teams are expected to test squad depth ahead of the upcoming international calendar.',
  },

  'mlr-hbh-bbl-11': {
    matchId: 'mlr-hbh-bbl-11',
    format: 'T20',
    category: 'league',
    fixtureState: 'upcoming',
    series: 'Big Bash League 2026',
    matchNumber: '11th Match',
    venue: 'Docklands Stadium',
    city: 'Melbourne',
    country: 'Australia',
    dateLabel: 'Tomorrow · Dec 25',
    startTimeLocal: '7:15 PM AEDT',
    startTimeGmt: '8:15 AM GMT',
    startTimeIst: '1:45 PM IST',
    startsAtIso: MLR_HBH_START_ISO,
    umpires: ['G. Abood', 'S. Nogajski'],
    thirdUmpire: 'B. Oxenford',
    referee: 'B. Bernard',
    pitchReport:
      'Under the closed roof at Docklands, the drop-in strip yields reliable carry for quicks and lets power-hitters clear the straight boundaries comfortably.',
    weather: {
      condition: 'Indoor Roof Closed',
      tempC: 21,
      humidityPct: 50,
      windKph: 6,
    },
    teamACode: 'MLR',
    teamBCode: 'HBH',
    teamASquad: {
      team: 'Melbourne Renegades',
      code: 'MLR',
      players: [
        { name: 'J. Fraser-McGurk', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'J. Brown', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'J. Bethell', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'T. Seifert', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'J. Wells', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'W. Sutherland', role: 'All-rounder', isCaptain: true, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'L. Evans', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'T. Rogers', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'A. Zampa', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: 'K. Richardson', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'G. Sandhu', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
      ],
      supportStaff: [
        { name: 'C. White', role: 'Head Coach' },
        { name: 'C. Rogers', role: 'Batting Coach' },
        { name: 'C. Sayers', role: 'Bowling Coach' },
      ],
    },
    teamBSquad: {
      team: 'Hobart Hurricanes',
      code: 'HBH',
      players: [
        { name: 'M. Owen', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'C. Jewell', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'S. Hope', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'B. McDermott', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'T. David', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'M. Wade', role: 'WK-Batter', isKeeper: true, battingStyle: 'Left-hand bat' },
        { name: 'C. Jordan', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'N. Ellis', role: 'Bowler', isCaptain: true, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'R. Meredith', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'W. Salamkheil', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm wrist-spin' },
        { name: 'B. Stanlake', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast' },
      ],
      supportStaff: [
        { name: 'J. Vaughan', role: 'Head Coach' },
        { name: 'B. Hilfenhaus', role: 'Bowling Coach' },
        { name: 'R. Ponting', role: 'Head of Strategy' },
      ],
    },
    headToHead: {
      played: 20,
      teamAWins: 9,
      teamBWins: 11,
      noResult: 0,
      teamARecentForm: ['L', 'W', 'W', 'L', 'W'],
      teamBRecentForm: ['W', 'W', 'L', 'W', 'L'],
      avgFirstInnings: 164,
      highestTotal: '222/4 (HBH)',
      venueAvgScore: 166,
    },
    previewSummary:
      'Power-packed BBL clash under the Docklands roof with Jake Fraser-McGurk taking on Riley Meredith and Nathan Ellis in the powerplay surge.',
  },

  'indw-rsaw-3rd-odi': {
    matchId: 'indw-rsaw-3rd-odi',
    format: 'ODI',
    category: 'women',
    fixtureState: 'completed',
    series: 'South Africa Women tour of India 2026',
    matchNumber: '3rd ODI',
    venue: 'M. Chinnaswamy Stadium',
    city: 'Bengaluru',
    country: 'India',
    dateLabel: 'Yesterday',
    startTimeLocal: '1:30 PM IST',
    startTimeGmt: '8:00 AM GMT',
    startTimeIst: '1:30 PM IST',
    toss: 'India Women won the toss and elected to bat first',
    umpires: ['V. Rathi', 'G. Venugopalan'],
    thirdUmpire: 'N. Pandit',
    referee: 'G. S. Lakshmi',
    pitchReport:
      'Belter of a batting track with quick outfield and true bounce throughout both innings. Spinners earned turn only through subtle changes of pace.',
    weather: {
      condition: 'Partly Cloudy',
      tempC: 26,
      humidityPct: 54,
      windKph: 11,
    },
    teamACode: 'INDW',
    teamBCode: 'RSAW',
    teamADisplayScore: '378-5',
    teamBDisplayScore: '224',
    teamAOvers: '50',
    teamBOvers: '38.3',
    resultText: 'India Women won by 154 runs',
    playerOfMatch: 'S. Mandhana',
    teamASquad: {
      team: 'India Women',
      code: 'INDW',
      players: [
        { name: 'S. Mandhana', role: 'Batter', battingStyle: 'Left-hand bat' },
        { name: 'S. Verma', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'J. Rodrigues', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'H. Kaur', role: 'Batter', isCaptain: true, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'R. Ghosh', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'D. Sharma', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'A. Kaur', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'S. Rana', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'R. Yadav', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'A. Reddy', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
        { name: 'R. Singh Thakur', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
      ],
      supportStaff: [
        { name: 'A. Muzumdar', role: 'Head Coach' },
        { name: 'A. Sharma', role: 'Bowling Coach' },
        { name: 'M. Singh', role: 'Fielding Coach' },
      ],
    },
    teamBSquad: {
      team: 'South Africa Women',
      code: 'RSAW',
      players: [
        { name: 'L. Wolvaardt', role: 'Batter', isCaptain: true, battingStyle: 'Right-hand bat' },
        { name: 'T. Brits', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'A. Bosch', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'S. Luus', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: 'M. Kapp', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
        { name: 'C. Tryon', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'N. de Klerk', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'S. Jafta', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'N. Mlaba', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'A. Khaka', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'M. Klaas', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
      ],
      supportStaff: [
        { name: 'M. du Preez', role: 'Head Coach' },
        { name: 'D. van Niekerk', role: 'Assistant Coach' },
        { name: 'R. Botha', role: 'Bowling Coach' },
      ],
    },
    headToHead: {
      played: 31,
      teamAWins: 19,
      teamBWins: 11,
      noResult: 1,
      teamARecentForm: ['W', 'W', 'W', 'L', 'W'],
      teamBRecentForm: ['L', 'L', 'L', 'W', 'L'],
      avgFirstInnings: 262,
      highestTotal: '378/5 (INDW)',
      venueAvgScore: 274,
    },
    previewSummary:
      'Commanding series sweep completed by India Women as Smriti Mandhana led a record-breaking 378-5 total before disciplined spin bowling closed out the chase.',
  },

  'syt-ads-bbl-10': {
    matchId: 'syt-ads-bbl-10',
    format: 'T20',
    category: 'league',
    fixtureState: 'completed',
    series: 'Big Bash League 2026',
    matchNumber: '10th Match',
    venue: 'ENGIE Stadium',
    city: 'Sydney',
    country: 'Australia',
    dateLabel: 'Yesterday',
    startTimeLocal: '7:15 PM AEDT',
    startTimeGmt: '8:15 AM GMT',
    startTimeIst: '1:45 PM IST',
    toss: 'Adelaide Strikers won the toss and elected to bowl first',
    umpires: ['D. Koch', 'P. Gillespie'],
    thirdUmpire: 'S. Nogajski',
    referee: 'D. Tallon',
    pitchReport:
      'Slightly two-paced surface with grip for wrist-spinners and seamers hitting hard lengths back of a length. Disciplined bowling kept scoring tight throughout.',
    weather: {
      condition: 'Clear Night',
      tempC: 22,
      humidityPct: 58,
      windKph: 16,
    },
    teamACode: 'SYT',
    teamBCode: 'ADS',
    teamADisplayScore: '133-9',
    teamBDisplayScore: '134-6',
    teamAOvers: '20',
    teamBOvers: '18.4',
    resultText: 'Adelaide Strikers won by 4 wkts',
    playerOfMatch: 'C. Boyce',
    teamASquad: {
      team: 'Sydney Thunder',
      code: 'SYT',
      players: [
        { name: 'D. Warner', role: 'Batter', isCaptain: true, battingStyle: 'Left-hand bat' },
        { name: 'C. Bancroft', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'O. Davies', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'S. Billings', role: 'WK-Batter', battingStyle: 'Right-hand bat' },
        { name: 'S. Rutherford', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'C. Green', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'D. Sams', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium' },
        { name: 'T. Sangha', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: 'L. Ferguson', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'W. Agar', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'T. Andrews', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
      ],
      supportStaff: [
        { name: 'T. Bayliss', role: 'Head Coach' },
        { name: 'D. Thornely', role: 'Batting Coach' },
        { name: 'S. Tait', role: 'Bowling Coach' },
      ],
    },
    teamBSquad: {
      team: 'Adelaide Strikers',
      code: 'ADS',
      players: [
        { name: 'M. Short', role: 'All-rounder', isCaptain: true, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'D. Short', role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm wrist-spin' },
        { name: 'C. Lynn', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'O. Pope', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'A. Ross', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'J. Overton', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'L. Pope', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: 'H. Thornton', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'B. Doggett', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' },
        { name: 'C. Boyce', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: "F. O'Neill", role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
      ],
      supportStaff: [
        { name: 'T. Paine', role: 'Head Coach' },
        { name: 'R. Harris', role: 'Bowling Coach' },
        { name: 'J. Gillespie', role: 'Director of Cricket' },
      ],
    },
    headToHead: {
      played: 22,
      teamAWins: 10,
      teamBWins: 11,
      noResult: 1,
      teamARecentForm: ['L', 'W', 'L', 'W', 'L'],
      teamBRecentForm: ['W', 'L', 'W', 'W', 'L'],
      avgFirstInnings: 158,
      highestTotal: '214/5 (ADS)',
      venueAvgScore: 154,
    },
    previewSummary:
      'Low-scoring thriller in Sydney where Adelaide Strikers squeezed Thunder to 133-9 before calmly wrapping up the chase with eight balls to spare.',
  },

  'hyd-mum-ranji': {
    matchId: 'hyd-mum-ranji',
    format: 'T20',
    category: 'domestic',
    fixtureState: 'live',
    series: 'Ranji Elite Domestic Showcase 2026',
    matchNumber: 'Elite Group A',
    venue: 'Rajiv Gandhi International Stadium',
    city: 'Hyderabad',
    country: 'India',
    dateLabel: 'Today',
    startTimeLocal: '2:00 PM IST',
    startTimeGmt: '8:30 AM GMT',
    startTimeIst: '2:00 PM IST',
    toss: 'Hyderabad won the toss and elected to bat first',
    umpires: ['K. Ananthapadmanabhan', 'R. Pandit'],
    thirdUmpire: 'U. Gandhe',
    referee: 'P. Dharmani',
    pitchReport:
      'Even bounce with good pace on offer during the opening powerplay. Outfield is lightning fast with rewards for drives through extra cover.',
    weather: {
      condition: 'Sunny',
      tempC: 29,
      humidityPct: 44,
      windKph: 12,
    },
    teamACode: 'HYD',
    teamBCode: 'MUM',
    teamASquad: {
      team: 'Hyderabad',
      code: 'HYD',
      players: [
        { name: 'T. Agarwal', role: 'Batter', battingStyle: 'Left-hand bat' },
        { name: 'A. Reddy', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'R. Thakur', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'T. Varma', role: 'Batter', isCaptain: true, battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'R. Buddhi', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'K. Nitish', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
        { name: 'T. Thyagarajan', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'C. Milind', role: 'Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm medium-fast' },
        { name: 'M. Siraj', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'R. Teja', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' },
        { name: 'A. Rao', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
      ],
      supportStaff: [
        { name: 'V. Chamundeshwaranath', role: 'Head Coach' },
        { name: 'P. Ojha', role: 'Bowling Coach' },
      ],
    },
    teamBSquad: {
      team: 'Mumbai',
      code: 'MUM',
      players: [
        { name: 'A. Mhatre', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'P. Shaw', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'A. Rahane', role: 'Batter', isCaptain: true, battingStyle: 'Right-hand bat' },
        { name: 'S. Iyer', role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak' },
        { name: 'S. Lad', role: 'Batter', battingStyle: 'Right-hand bat' },
        { name: 'S. Mulani', role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox' },
        { name: 'T. Kotian', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak' },
        { name: 'S. Thakur', role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
        { name: 'H. Tamore', role: 'WK-Batter', isKeeper: true, battingStyle: 'Right-hand bat' },
        { name: 'M. Avasthi', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast' },
        { name: 'R. Dias', role: 'Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast' },
      ],
      supportStaff: [
        { name: 'O. Salvi', role: 'Head Coach' },
        { name: 'A. Mazumdar', role: 'Batting Coach' },
      ],
    },
    headToHead: {
      played: 24,
      teamAWins: 8,
      teamBWins: 14,
      noResult: 2,
      teamARecentForm: ['W', 'L', 'W', 'W', 'L'],
      teamBRecentForm: ['W', 'W', 'W', 'L', 'W'],
      avgFirstInnings: 162,
      highestTotal: '218/6 (MUM)',
      venueAvgScore: 167,
    },
    previewSummary:
      'Active domestic showcase match paused mid-innings so fans can inspect live scorecard, overs breakdown, and run-rate graphs side by side with the Legends demo.',
  },
};

export function getMatchInfoForMatch(matchRowOrId: MatchRowLike | string): MatchInfoDTO {
  const id = typeof matchRowOrId === 'string' ? matchRowOrId : matchRowOrId.id;
  const row = typeof matchRowOrId === 'string' ? null : matchRowOrId;

  const catalogEntry = MATCH_CATALOG[id];
  if (catalogEntry) {
    let fixtureState: FixtureState = catalogEntry.fixtureState;
    if (row) {
      if (catalogEntry.fixtureState === 'upcoming') {
        fixtureState = row.last_seq === 0 && row.status === 'live' ? 'upcoming' : row.status;
      } else {
        fixtureState = row.status;
      }
    }
    return {
      ...catalogEntry,
      fixtureState,
      ...(row?.winner_text ? { resultText: row.winner_text } : {}),
    };
  }

  // Fallback metadata for any admin-created custom match
  const teamA = row?.team_a ?? 'Team A';
  const teamB = row?.team_b ?? 'Team B';
  const teamACode = deriveTeamCode(teamA);
  const teamBCode = deriveTeamCode(teamB);
  const oversLimit = row?.overs_limit ?? 20;
  const format = oversLimit >= 50 ? 'ODI' : oversLimit <= 20 ? 'T20' : 'T20';

  return {
    matchId: id,
    format,
    category: 'international',
    fixtureState: row?.status ?? 'live',
    series: 'Krikbuzz Live Custom Series',
    matchNumber: `${oversLimit}-Over Match`,
    venue: 'Krikbuzz Central Ground',
    city: 'Mumbai',
    country: 'India',
    dateLabel: 'Today',
    startTimeLocal: '7:30 PM IST',
    startTimeGmt: '2:00 PM GMT',
    startTimeIst: '7:30 PM IST',
    toss: `${teamA} elected to bat first`,
    umpires: ['On-Field Umpire 1', 'On-Field Umpire 2'],
    thirdUmpire: 'TV Umpire',
    referee: 'Match Referee',
    pitchReport: 'Balanced surface offering equal contest between bat and ball across both innings.',
    weather: {
      condition: 'Clear',
      tempC: 26,
      humidityPct: 55,
      windKph: 10,
    },
    teamACode,
    teamBCode,
    teamASquad: buildFallbackSquad(teamA),
    teamBSquad: buildFallbackSquad(teamB),
    headToHead: {
      played: 6,
      teamAWins: 3,
      teamBWins: 3,
      noResult: 0,
      teamARecentForm: ['W', 'L', 'W', 'L', 'W'],
      teamBRecentForm: ['L', 'W', 'L', 'W', 'L'],
      avgFirstInnings: oversLimit * 8,
      highestTotal: `${oversLimit * 9 + 12}/6 (${teamACode})`,
      venueAvgScore: oversLimit * 8 - 4,
    },
    ...(row?.winner_text ? { resultText: row.winner_text } : {}),
  };
}
