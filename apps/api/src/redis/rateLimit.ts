import crypto from 'node:crypto';
import { redis } from './client.js';

// Atomic sliding-window log rate limiter:
// Removes expired timestamps, checks count, inserts unique member if under limit, refreshes TTL.
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local max_count = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window_ms)
local count = redis.call('ZCARD', key)

if count >= max_count then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry_after_ms = window_ms
  if #oldest >= 2 then
    retry_after_ms = math.max(100, window_ms - (now - tonumber(oldest[2])))
  end
  return {0, count, retry_after_ms}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window_ms + 1000)
return {1, count + 1, 0}
`;

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  retryAfterMs: number;
}

/**
 * Exact distributed sliding-window rate limit across all API instances (G1 safe).
 * Default for chat: 5 messages per 10,000 ms per user.
 */
export async function checkSlidingWindowRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const member = `${now}:${crypto.randomUUID()}`;
  const res = (await redis.eval(
    SLIDING_WINDOW_LUA,
    1,
    bucketKey,
    String(now),
    String(windowMs),
    String(maxRequests),
    member,
  )) as [number, number, number];

  return {
    allowed: res[0] === 1,
    count: Number(res[1]),
    retryAfterMs: Number(res[2]),
  };
}
