import { redis } from './client.js';

const RENEW_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('PEXPIRE', KEYS[1], ARGV[2])
end
return 0
`;

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

/**
 * Distributed leader lock ensuring only 1 instance runs the auto demo ball simulator
 * in a multi-instance G1 deployment, with automatic failover when TTL expires.
 */
export async function acquireOrRenewLock(
  lockKey: string,
  ownerId: string,
  ttlMs: number,
): Promise<boolean> {
  const current = await redis.set(lockKey, ownerId, 'PX', ttlMs, 'NX');
  if (current === 'OK') return true;

  const renewed = (await redis.eval(RENEW_LOCK_LUA, 1, lockKey, ownerId, String(ttlMs))) as number;
  return renewed === 1;
}

export async function releaseLock(lockKey: string, ownerId: string): Promise<void> {
  await redis.eval(RELEASE_LOCK_LUA, 1, lockKey, ownerId);
}
