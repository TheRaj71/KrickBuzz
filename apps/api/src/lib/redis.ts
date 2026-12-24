import { Redis } from '@upstash/redis';

/**
 * Upstash Redis REST client (reads UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN from env).
 * Used alongside the persistent `ioredis` TCP client in `src/redis/client.ts` (which handles
 * streaming Pub/Sub `PSUBSCRIBE` across horizontally scaled API instances).
 */
export const upstashRedis = Redis.fromEnv();
