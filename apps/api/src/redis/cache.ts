import type { BallDTO, LeaderboardEntryDTO } from '@krikbuzz/shared';
import { env } from '../env.js';
import { redis } from './client.js';

const RECENT_BALLS_CAP = 500;
const LEADERBOARD_TTL_SEC = 15;
const BALL_CACHE_TTL_SEC = 60 * 60 * 6; // 6 hours

// In-memory ring buffer & counters used ONLY when SINGLE_INSTANCE_ECO=true
// (saves ~300K+/day Redis commands on single-instance free-tier deployments like Render).
const localBallsCache = new Map<string, BallDTO[]>();
const localPausedMatches = new Set<string>();
let localQuotaBucket = -1;
let localQuotaCount = 0;

function ballsKey(matchId: string, cycle: number): string {
  return `match:${matchId}:c${cycle}:balls`;
}

function leaderboardKey(matchId: string, cycle: number): string {
  return `match:${matchId}:c${cycle}:leaderboard`;
}

export function matchEventsChannel(matchId: string): string {
  return `match:${matchId}:events`;
}

export async function cacheBall(ball: BallDTO): Promise<void> {
  const key = ballsKey(ball.matchId, ball.cycle);
  if (env.SINGLE_INSTANCE_ECO) {
    let list = localBallsCache.get(key);
    if (!list) {
      list = [];
      localBallsCache.set(key, list);
    }
    if (!list.some((b) => b.seq === ball.seq)) {
      list.push(ball);
      if (list.length > RECENT_BALLS_CAP) {
        list.splice(0, list.length - RECENT_BALLS_CAP);
      }
    }
    return;
  }

  const pipeline = redis.pipeline();
  pipeline.zadd(key, ball.seq, JSON.stringify(ball));
  // Keep latest RECENT_BALLS_CAP entries by trimming lowest scores if exceeded
  pipeline.zremrangebyrank(key, 0, -(RECENT_BALLS_CAP + 1));
  pipeline.expire(key, BALL_CACHE_TTL_SEC);
  await pipeline.exec();
}

export async function updateCachedBallCommentary(
  matchId: string,
  cycle: number,
  seq: number,
  commentary: string,
): Promise<void> {
  const key = ballsKey(matchId, cycle);
  if (env.SINGLE_INSTANCE_ECO) {
    const list = localBallsCache.get(key);
    const target = list?.find((b) => b.seq === seq);
    if (target) target.commentary = commentary;
    return;
  }

  const existing = await redis.zrangebyscore(key, seq, seq);
  if (!existing.length || !existing[0]) return;
  try {
    const ball = JSON.parse(existing[0]) as BallDTO;
    ball.commentary = commentary;
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, seq, seq);
    pipeline.zadd(key, seq, JSON.stringify(ball));
    pipeline.expire(key, BALL_CACHE_TTL_SEC);
    await pipeline.exec();
  } catch {
    // Ignore cache parse error; Postgres remains source of truth
  }
}

/**
 * Returns cached balls with seq > since if cache fully covers the requested range.
 * Returns null if cache misses so caller falls back to Postgres seamlessly.
 */
export async function getCachedBallsSince(
  matchId: string,
  cycle: number,
  since: number,
  currentLastSeq: number,
): Promise<BallDTO[] | null> {
  if (currentLastSeq === 0 || since >= currentLastSeq) return [];
  const key = ballsKey(matchId, cycle);

  if (env.SINGLE_INSTANCE_ECO) {
    const list = localBallsCache.get(key);
    if (!list || list.length === 0) return null;
    const minSeq = list[0]!.seq;
    if (minSeq > since + 1) return null;
    const filtered = list.filter((b) => b.seq > since).sort((a, b) => a.seq - b.seq);
    const lastBall = filtered[filtered.length - 1];
    if (!lastBall || lastBall.seq < currentLastSeq) return null;
    return filtered;
  }

  const lowest = await redis.zrange(key, 0, 0, 'WITHSCORES');
  if (lowest.length < 2 || lowest[1] === undefined) return null;

  const minSeq = Number(lowest[1]);
  // Cache covers `since` iff the earliest ball in cache is <= since + 1
  if (!Number.isFinite(minSeq) || minSeq > since + 1) {
    return null;
  }

  const raw = await redis.zrangebyscore(key, `(${since}`, '+inf');
  const balls: BallDTO[] = [];
  for (const item of raw) {
    balls.push(JSON.parse(item) as BallDTO);
  }
  balls.sort((a, b) => a.seq - b.seq);

  // Verify contiguity up to currentLastSeq; otherwise fall back to Postgres
  const lastBall = balls[balls.length - 1];
  if (!lastBall || lastBall.seq < currentLastSeq) {
    return null;
  }
  return balls;
}

export async function clearMatchCycleCache(matchId: string, cycle: number): Promise<void> {
  localBallsCache.delete(ballsKey(matchId, cycle));
  await redis.del(
    ...(env.SINGLE_INSTANCE_ECO
      ? [leaderboardKey(matchId, cycle)]
      : [ballsKey(matchId, cycle), leaderboardKey(matchId, cycle)]),
  );
}

export async function getCachedLeaderboard(
  matchId: string,
  cycle: number,
): Promise<LeaderboardEntryDTO[] | null> {
  const raw = await redis.get(leaderboardKey(matchId, cycle));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LeaderboardEntryDTO[];
  } catch {
    return null;
  }
}

export async function setCachedLeaderboard(
  matchId: string,
  cycle: number,
  entries: LeaderboardEntryDTO[],
): Promise<void> {
  await redis.set(leaderboardKey(matchId, cycle), JSON.stringify(entries), 'EX', LEADERBOARD_TTL_SEC);
}

export async function invalidateLeaderboardCache(matchId: string, cycle: number): Promise<void> {
  await redis.del(leaderboardKey(matchId, cycle));
}

export async function setMatchPausedFlag(matchId: string, paused: boolean): Promise<void> {
  if (env.SINGLE_INSTANCE_ECO) {
    if (paused) localPausedMatches.add(matchId);
    else localPausedMatches.delete(matchId);
    return;
  }
  const key = `sim:${matchId}:paused`;
  if (paused) {
    await redis.set(key, '1');
  } else {
    await redis.del(key);
  }
}

export async function isMatchPausedFlag(matchId: string): Promise<boolean> {
  if (env.SINGLE_INSTANCE_ECO) {
    return localPausedMatches.has(matchId);
  }
  const val = await redis.get(`sim:${matchId}:paused`);
  return val === '1';
}

export async function setInstanceViewers(instanceId: string, matchId: string, count: number): Promise<void> {
  if (env.SINGLE_INSTANCE_ECO) return;
  const key = `presence:${matchId}:instances`;
  if (count > 0) {
    await redis.hset(key, instanceId, `${count}:${Date.now()}`);
    await redis.expire(key, 60);
  } else {
    await redis.hdel(key, instanceId);
  }
}

export async function getMatchViewerCount(
  matchId: string,
  localViewerCount?: number,
): Promise<number> {
  if (env.SINGLE_INSTANCE_ECO) {
    if (typeof localViewerCount === 'number' && Number.isFinite(localViewerCount)) {
      return Math.max(0, Math.floor(localViewerCount));
    }
    const { wsHub } = await import('../ws/hub.js');
    return Math.max(0, wsHub.getLocalViewerCount(matchId));
  }

  const key = `presence:${matchId}:instances`;
  const entries = await redis.hgetall(key);
  const now = Date.now();
  let total = 0;
  const staleInstanceIds: string[] = [];

  for (const [instanceId, val] of Object.entries(entries)) {
    const [countStr, tsStr] = val.split(':');
    const ts = Number(tsStr);
    const count = Number(countStr);
    if (Number.isFinite(ts) && Number.isFinite(count) && now - ts < 30_000) {
      total += Math.max(0, Math.floor(count));
    } else {
      staleInstanceIds.push(instanceId);
    }
  }

  if (staleInstanceIds.length > 0) {
    await redis.hdel(key, ...staleInstanceIds);
  }

  return Math.max(0, total);
}

export async function getTotalActiveViewers(matchId: string): Promise<number> {
  return getMatchViewerCount(matchId);
}

/**
 * RPM token bucket for Gemini commentary quota protection.
 * Uses local memory in SINGLE_INSTANCE_ECO mode, or Redis in multi-instance mode.
 */
export async function consumeCommentaryQuota(maxPerMinute: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / 60_000);
  if (env.SINGLE_INSTANCE_ECO) {
    if (bucket !== localQuotaBucket) {
      localQuotaBucket = bucket;
      localQuotaCount = 0;
    }
    localQuotaCount += 1;
    return localQuotaCount <= maxPerMinute;
  }
  const key = `ai:commentary:rpm:${bucket}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, 120);
  }
  return count <= maxPerMinute;
}
