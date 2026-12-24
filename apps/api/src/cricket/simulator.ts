import type { CustomOutcome } from '@krikbuzz/shared';
import { env } from '../env.js';
import {
  buildScorecard,
  recordBallTransaction,
  resetMatchCycleTransaction,
  startSecondInningsTransaction,
  type RecordBallResult,
} from './engine.js';
import { getMatchById } from '../db/queries.js';
import {
  cacheBall,
  clearMatchCycleCache,
  invalidateLeaderboardCache,
  isMatchPausedFlag,
} from '../redis/cache.js';
import { acquireOrRenewLock, releaseLock } from '../redis/lock.js';
import { wsHub } from '../ws/hub.js';
import { generateAndBroadcastCommentary } from '../ai/commentary.js';
import { generateAndBroadcastInningsSummary } from '../ai/summary.js';
import { sendWicketPushNotifications } from '../push/webPush.js';

const DEMO_LOCK_KEY = 'sim:demo:lock';
const LOCK_TTL_MS = 6000;

/**
 * Shared single-ball pipeline invoked by BOTH the always-live demo simulator
 * and the admin `POST /api/matches/:id/simulate` endpoint.
 * Ensures the `"type": "ball"` WS event is published IMMEDIATELY (<50ms),
 * while commentary (M6a), innings summaries (G2), and push alerts run non-blocking async.
 */
export async function executeAndBroadcastBall(
  matchId: string,
  customOutcome: CustomOutcome | null = null,
): Promise<RecordBallResult | null> {
  const result = await recordBallTransaction(
    matchId,
    customOutcome,
    env.DEMO_INNINGS_BREAK_MS,
  );
  if (!result) return null;

  // 1. Cache ball in Redis sorted-set ring buffer for fast reconnect replay
  await cacheBall(result.ball).catch(() => {});

  // 2. IMMEDIATELY publish ball over Redis Pub/Sub -> all WS instances (<50ms)
  await wsHub.publish(matchId, {
    type: 'ball',
    matchId,
    seq: result.ball.seq,
    cycle: result.ball.cycle,
    ball: result.ball,
    scorecard: result.scorecard,
  });

  // 3. If over was scored, invalidate leaderboard cache & broadcast event
  if (result.scoredOver) {
    await invalidateLeaderboardCache(matchId, result.ball.cycle).catch(() => {});
    await wsHub.publish(matchId, {
      type: 'prediction_scored',
      matchId,
      cycle: result.ball.cycle,
      innings: result.scoredOver.innings,
      over: result.scoredOver.over,
      actualRuns: result.scoredOver.actualRuns,
      actualBucket: result.scoredOver.actualBucket,
    });
  }

  // 4. Fire-and-forget async side effects (NEVER block the live ball feed!)
  void generateAndBroadcastCommentary(result.ball);

  if (result.ball.isWicket) {
    void sendWicketPushNotifications(result.ball, result.scorecard);
  }

  if (result.inningsEnded !== null) {
    void generateAndBroadcastInningsSummary(matchId, result.ball.cycle, result.inningsEnded);
  }

  return result;
}

export async function resetAndBroadcastMatch(matchId: string) {
  const reset = await resetMatchCycleTransaction(matchId);
  if (!reset) return null;

  await clearMatchCycleCache(matchId, reset.oldCycle).catch(() => {});
  await clearMatchCycleCache(matchId, Number(reset.match.cycle)).catch(() => {});

  await wsHub.publish(matchId, {
    type: 'match_reset',
    matchId,
    cycle: Number(reset.match.cycle),
    seq: 0,
    scorecard: reset.scorecard,
  });

  return reset;
}

class DemoSimulator {
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;
  private hasLock = false;

  start(): void {
    if (!env.ENABLE_SIMULATOR || this.timer) return;

    this.timer = setInterval(() => {
      void this.tick();
    }, env.DEMO_BALL_INTERVAL_MS);
    // Run an initial check promptly on startup
    void this.tick();
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.hasLock) {
      await releaseLock(DEMO_LOCK_KEY, env.INSTANCE_ID).catch(() => {});
      this.hasLock = false;
    }
  }

  private async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;

    try {
      // Distributed leader election (G1): only 1 instance drives the demo match at a time.
      // Skipped in SINGLE_INSTANCE_ECO mode to preserve Upstash free-tier commands.
      if (!env.SINGLE_INSTANCE_ECO) {
        this.hasLock = await acquireOrRenewLock(DEMO_LOCK_KEY, env.INSTANCE_ID, LOCK_TTL_MS);
        if (!this.hasLock) return;
      }

      const pausedInRedis = await isMatchPausedFlag('demo');
      if (pausedInRedis) return;

      const match = await getMatchById('demo');
      if (!match || match.is_paused) return;

      if (match.status === 'live') {
        await executeAndBroadcastBall('demo', null);
      } else if (match.status === 'innings_break') {
        const breakUntil = match.state_json.inningsBreakUntil ?? 0;
        if (Date.now() >= breakUntil) {
          const started = await startSecondInningsTransaction('demo');
          if (started) {
            await wsHub.publish('demo', {
              type: 'match_state',
              matchId: 'demo',
              cycle: Number(started.cycle),
              scorecard: buildScorecard(started, []),
            });
          }
        }
      } else if (match.status === 'completed') {
        const completedAt = match.state_json.completedAt ?? 0;
        if (Date.now() - completedAt >= env.DEMO_POST_MATCH_RESET_MS) {
          await resetAndBroadcastMatch('demo');
        }
      }
    } catch (err) {
      console.error('[simulator] tick error:', err);
    } finally {
      this.isTicking = false;
    }
  }
}

export const demoSimulator = new DemoSimulator();
