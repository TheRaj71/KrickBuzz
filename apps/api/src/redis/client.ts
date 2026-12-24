import { Redis } from 'ioredis';
import { env } from '../env.js';

function createRedisConnection(name: string, lazy = false): Redis {
  const isTls = env.REDIS_URL.startsWith('rediss://');
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: lazy,
    tls: isTls ? { rejectUnauthorized: false } : undefined,
    retryStrategy(times) {
      return Math.min(times * 200, 3000);
    },
  });

  client.on('error', (err) => {
    console.error(`[redis:${name}] error:`, err.message);
  });

  return client;
}

// Normal commands, PUBLISH, caching, rate limits, distributed locks
export const redis = createRedisConnection('pub', false);

// Dedicated subscriber connection (lazy when SINGLE_INSTANCE_ECO=true so no idle TCP sub socket is held)
export const redisSub = createRedisConnection('sub', env.SINGLE_INSTANCE_ECO);

export async function closeRedis(): Promise<void> {
  const tasks: Array<Promise<unknown>> = [redis.quit()];
  if (redisSub.status !== 'wait') {
    tasks.push(redisSub.quit());
  }
  await Promise.allSettled(tasks);
}
