import { describe, expect, it } from 'vitest';
import type { BallDTO, ScorecardDTO, WsServerMessage } from '@krikbuzz/shared';
import { mergeReplayAndBuffer } from '../../src/ws/hub.js';

function makeBall(seq: number, cycle = 1): BallDTO {
  return {
    seq,
    matchId: 'demo',
    cycle,
    innings: 1,
    over: Math.floor((seq - 1) / 6) + 1,
    ballInOver: ((seq - 1) % 6) + 1,
    overLabel: `${Math.floor((seq - 1) / 6)}.${((seq - 1) % 6) + 1}`,
    isLegal: true,
    runsBatter: 1,
    runsExtras: 0,
    extraType: null,
    totalRuns: 1,
    isWicket: false,
    wicketKind: null,
    dismissedBatter: null,
    striker: 'R. Sharma',
    nonStriker: 'S. Gill',
    bowler: 'P. Cummins',
    commentary: null,
    createdAt: new Date().toISOString(),
  };
}

describe('WebSocket gap-free replay merge', () => {
  it('delivers missed balls in strict ascending order with zero duplicates against live buffer', () => {
    const initialSince = 2;
    const missedFromDb = [makeBall(5), makeBall(3), makeBall(4)]; // intentionally unsorted
    const bufferedLive: WsServerMessage[] = [
      { type: 'ball', matchId: 'demo', seq: 4, cycle: 1, ball: makeBall(4), scorecard: {} as ScorecardDTO }, // duplicate!
      { type: 'ball', matchId: 'demo', seq: 5, cycle: 1, ball: makeBall(5), scorecard: {} as ScorecardDTO }, // duplicate!
      { type: 'ball', matchId: 'demo', seq: 6, cycle: 1, ball: makeBall(6), scorecard: {} as ScorecardDTO }, // brand new
      { type: 'ball', matchId: 'demo', seq: 7, cycle: 1, ball: makeBall(7), scorecard: {} as ScorecardDTO }, // brand new
    ];

    const { toSend, finalLastSeq } = mergeReplayAndBuffer(initialSince, missedFromDb, bufferedLive);
    const seqs = toSend.filter((m) => m.type === 'ball').map((m) => m.seq);

    expect(seqs).toEqual([3, 4, 5, 6, 7]);
    expect(finalLastSeq).toBe(7);
  });

  it('preserves commentary and chat events interleaved in buffer', () => {
    const { toSend, finalLastSeq } = mergeReplayAndBuffer(
      1,
      [makeBall(2)],
      [
        { type: 'commentary', matchId: 'demo', cycle: 1, seq: 2, commentary: 'Single taken.' },
        { type: 'ball', matchId: 'demo', seq: 3, cycle: 1, ball: makeBall(3), scorecard: {} as ScorecardDTO },
      ],
    );

    expect(toSend.map((m) => m.type)).toEqual(['ball', 'commentary', 'ball']);
    expect(finalLastSeq).toBe(3);
  });

  it('resets lastSentSeq on match_reset mid-buffer', () => {
    const { toSend, finalLastSeq } = mergeReplayAndBuffer(
      10,
      [makeBall(11, 1)],
      [
        { type: 'match_reset', matchId: 'demo', cycle: 2, seq: 0, scorecard: {} as ScorecardDTO },
        { type: 'ball', matchId: 'demo', seq: 1, cycle: 2, ball: makeBall(1, 2), scorecard: {} as ScorecardDTO },
      ],
    );

    expect(toSend.map((m) => `${m.type}:${'seq' in m ? m.seq : ''}`)).toEqual([
      'ball:11',
      'match_reset:0',
      'ball:1',
    ]);
    expect(finalLastSeq).toBe(1);
  });
});
