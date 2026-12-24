import { describe, expect, it } from 'vitest';
import {
  bucketForRuns,
  computeRunRate,
  formatBallChip,
  formatOvers,
  scorePrediction,
} from '@krikbuzz/shared';
import {
  applyDeliveryToState,
  buildCustomDeliverySpec,
} from '../../src/cricket/engine.js';
import { createInitialMatchState } from '../../src/cricket/rosters.js';
import { runDeterministicModeration } from '../../src/ai/moderation.js';

describe('cricket formatting & run rate helpers', () => {
  it('formats legal balls into overs without ever producing .6', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('computes run rate safely including zero legal balls', () => {
    expect(computeRunRate(0, 0)).toBe(0);
    expect(computeRunRate(10, 0)).toBe(0);
    expect(computeRunRate(12, 6)).toBe(12);
    expect(computeRunRate(45, 30)).toBe(9);
  });

  it('formats ball chips clearly', () => {
    expect(formatBallChip({ isWicket: true, runsBatter: 0, runsExtras: 0, extraType: null, totalRuns: 0 })).toBe('W');
    expect(formatBallChip({ isWicket: false, runsBatter: 0, runsExtras: 1, extraType: 'wide', totalRuns: 1 })).toBe('wd');
    expect(formatBallChip({ isWicket: false, runsBatter: 4, runsExtras: 1, extraType: 'no_ball', totalRuns: 5 })).toBe('4+nb');
    expect(formatBallChip({ isWicket: false, runsBatter: 6, runsExtras: 0, extraType: null, totalRuns: 6 })).toBe('6');
  });
});

describe('prediction bucket mapping & scoring', () => {
  it('maps runs to 0-5, 6-10, 11+', () => {
    expect(bucketForRuns(0)).toBe('0-5');
    expect(bucketForRuns(5)).toBe('0-5');
    expect(bucketForRuns(6)).toBe('6-10');
    expect(bucketForRuns(10)).toBe('6-10');
    expect(bucketForRuns(11)).toBe('11+');
    expect(bucketForRuns(24)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, 0 for opposite', () => {
    expect(scorePrediction('0-5', 4)).toEqual({ actualBucket: '0-5', points: 10, outcome: 'exact' });
    expect(scorePrediction('0-5', 7)).toEqual({ actualBucket: '6-10', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('6-10', 12)).toEqual({ actualBucket: '11+', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('11+', 8)).toEqual({ actualBucket: '6-10', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('0-5', 14)).toEqual({ actualBucket: '11+', points: 0, outcome: 'miss' });
    expect(scorePrediction('11+', 2)).toEqual({ actualBucket: '0-5', points: 0, outcome: 'miss' });
  });
});

describe('delivery state transitions & cricket laws', () => {
  it('does not advance legalBalls or over on wide and no-ball', () => {
    const start = createInitialMatchState('India Legends', 'Australia Legends');
    const wd = applyDeliveryToState(start, buildCustomDeliverySpec('wide', false), 10, 1, null);
    expect(wd.nextState.legalBalls).toBe(0);
    expect(wd.nextState.runs).toBe(1);
    expect(wd.overNum).toBe(1);
    expect(wd.overLabel).toBe('0.1 wd');
    expect(wd.overCompleted).toBe(false);

    const nb = applyDeliveryToState(wd.nextState, buildCustomDeliverySpec('no_ball', false), 10, 1, null);
    expect(nb.nextState.legalBalls).toBe(0);
    expect(nb.nextState.runs).toBe(3); // 1 wd + (1 nb + 1 bat)
    expect(nb.nextState.isFreeHit).toBe(true);
    expect(nb.overCompleted).toBe(false);
  });

  it('swaps strike on odd run, swaps back on end of over, and rotates bowler', () => {
    let state = createInitialMatchState('India Legends', 'Australia Legends');
    const opener1 = state.striker;
    const opener2 = state.nonStriker;
    const firstBowler = state.bowler;

    // 5 dot balls
    for (let i = 0; i < 5; i++) {
      state = applyDeliveryToState(state, buildCustomDeliverySpec('0', false), 10, 1, null).nextState;
    }
    expect(state.striker).toBe(opener1);

    // 6th legal ball: single (odd run swaps once, end-of-over swaps back -> same striker!)
    const last = applyDeliveryToState(state, buildCustomDeliverySpec('1', false), 10, 1, null);
    expect(last.overCompleted).toBe(true);
    expect(last.overLabel).toBe('0.6');
    expect(last.nextState.legalBalls).toBe(6);
    expect(last.nextState.striker).toBe(opener1);
    expect(last.nextState.nonStriker).toBe(opener2);
    expect(last.nextState.bowler).not.toBe(firstBowler);
  });

  it('only allows run_out on a free hit', () => {
    const start = createInitialMatchState('India Legends', 'Australia Legends');
    const nb = applyDeliveryToState(start, buildCustomDeliverySpec('no_ball', false), 10, 1, null);
    expect(nb.nextState.isFreeHit).toBe(true);
    const wicketSpec = buildCustomDeliverySpec('wicket', nb.nextState.isFreeHit);
    expect(wicketSpec.wicketKind).toBe('run_out');
  });

  it('ends innings 1 immediately on 10th wicket mid-over', () => {
    let state = createInitialMatchState('India Legends', 'Australia Legends');
    state.wickets = 9;
    const res = applyDeliveryToState(state, buildCustomDeliverySpec('wicket', false), 10, 1, null);
    expect(res.nextState.wickets).toBe(10);
    expect(res.inningsEnded).toBe(true);
  });

  it('ends innings 2 immediately when target is chased', () => {
    const state = createInitialMatchState('Australia Legends', 'India Legends');
    state.runs = 99;
    const res = applyDeliveryToState(state, buildCustomDeliverySpec('4', false), 10, 2, 101);
    expect(res.nextState.runs).toBe(103);
    expect(res.inningsEnded).toBe(true);
  });
});

describe('deterministic chat moderation pre-filter', () => {
  it('blocks explicit abuse, slurs, and spam links', () => {
    expect(runDeterministicModeration('you are a f*ck idiot')?.allowed).toBe(false);
    expect(runDeterministicModeration('join https://scam.example/win')?.allowed).toBe(false);
    expect(runDeterministicModeration('kill yourself loser')?.allowed).toBe(false);
  });

  it('allows normal enthusiastic cricket banter', () => {
    expect(runDeterministicModeration('What a massive SIX! Destroy the bowling!')).toBeNull();
    expect(runDeterministicModeration('That was a total choke in the death over')).toBeNull();
    expect(runDeterministicModeration('Brutal yorker from Bumrah')).toBeNull();
  });
});
