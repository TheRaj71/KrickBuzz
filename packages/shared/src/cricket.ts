import type { PredictionBucket } from './types.js';

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;

/**
 * Formats legal deliveries into standard cricket overs notation (e.g., 14 -> "2.2", 6 -> "1.0").
 * Never produces "0.6".
 */
export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safe / 6);
  const ballsInCurrent = safe % 6;
  return `${completedOvers}.${ballsInCurrent}`;
}

/**
 * Computes runs per over from runs and legal balls. Returns 0 when legalBalls is 0.
 */
export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

/**
 * Maps total runs in an over (including all extras) to its prediction bucket.
 */
export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a fan prediction against actual runs in the over:
 * - 10 points for exact bucket match
 * - 3 points for adjacent bucket (0-5 <-> 6-10, 6-10 <-> 11+)
 * - 0 points otherwise (0-5 <-> 11+ are NOT adjacent)
 */
export function scorePrediction(predicted: PredictionBucket, actualRuns: number): {
  actualBucket: PredictionBucket;
  points: number;
  outcome: 'exact' | 'adjacent' | 'miss';
} {
  const actualBucket = bucketForRuns(actualRuns);
  const predIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  const diff = Math.abs(predIdx - actualIdx);

  if (diff === 0) {
    return { actualBucket, points: 10, outcome: 'exact' };
  }
  if (diff === 1) {
    return { actualBucket, points: 3, outcome: 'adjacent' };
  }
  return { actualBucket, points: 0, outcome: 'miss' };
}

/**
 * Formats a compact chip label for a ball in the "This over" / recent ball strip.
 */
export function formatBallChip(params: {
  isWicket: boolean;
  runsBatter: number;
  runsExtras: number;
  extraType: string | null;
  totalRuns: number;
}): string {
  if (params.isWicket) return 'W';
  if (params.extraType === 'wide') {
    return params.totalRuns > 1 ? `${params.totalRuns}wd` : 'wd';
  }
  if (params.extraType === 'no_ball') {
    return params.runsBatter > 0 ? `${params.runsBatter}+nb` : 'nb';
  }
  if (params.extraType === 'bye') {
    return `${params.runsExtras}b`;
  }
  if (params.extraType === 'leg_bye') {
    return `${params.runsExtras}lb`;
  }
  return String(params.totalRuns);
}
