import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Fastify, { type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import { env } from './env.js';
import { pool, runMigrationsAndSeed } from './db/pool.js';
import { countBannedUsers } from './db/queries.js';
import { closeRedis, redis, redisSub } from './redis/client.js';
import { initWebPush } from './push/webPush.js';
import { wsHub } from './ws/hub.js';
import { demoSimulator } from './cricket/simulator.js';
import {
  chatBannedUsersTotal,
  httpRequestDurationSeconds,
  httpRequestsTotal,
} from './metrics/prometheus.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { matchRoutes } from './routes/matches.js';
import { predictionRoutes } from './routes/predictions.js';
import { chatRoutes } from './routes/chat.js';
import { askRoutes } from './routes/ask.js';
import { pushRoutes } from './routes/push.js';
import { adminRoutes } from './routes/admin.js';
import { metricsRoutes } from './routes/metrics.js';
import { newsRoutes } from './routes/news.js';

const requestStartTimes = new WeakMap<FastifyRequest, bigint>();

export async function buildServer() {
  const app = Fastify({
    logger: { level: env.LOG_LEVEL },
    trustProxy: true,
  });

  // Leave maxConnections unset (unlimited in Node.js — note 0 rejects all connections!)

  app.addHook('onRequest', async (req) => {
    requestStartTimes.set(req, process.hrtime.bigint());
  });

  app.addHook('onResponse', async (req, reply) => {
    const startNs = requestStartTimes.get(req);
    const route = req.routeOptions?.url ?? 'unmatched';
    const labels = {
      method: req.method,
      route,
      status_code: String(reply.statusCode),
    };
    httpRequestsTotal.inc(labels);
    if (startNs !== undefined) {
      const durationSec = Number(process.hrtime.bigint() - startNs) / 1e9;
      httpRequestDurationSeconds.observe(labels, Math.max(0, durationSec));
    }
  });

  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  await app.register(cors, {
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Clean error handler (never leaks stack traces in prod)
  app.setErrorHandler((err, req, reply) => {
    req.log.error(err);
    const errObj = err as { statusCode?: number; message?: string };
    const statusCode = typeof errObj.statusCode === 'number' ? errObj.statusCode : 500;
    const message =
      statusCode >= 500 && env.NODE_ENV === 'production'
        ? 'Internal server error'
        : errObj.message || 'Request failed';
    reply.code(statusCode).send({ error: message });
  });

  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(matchRoutes);
  await app.register(predictionRoutes);
  await app.register(chatRoutes);
  await app.register(askRoutes);
  await app.register(pushRoutes);
  await app.register(adminRoutes);
  await app.register(metricsRoutes);
  await app.register(newsRoutes);

  // Attach native `ws` server directly to Fastify's raw Node HTTP upgrade event
  app.server.on('upgrade', (req, socket, head) => {
    wsHub.handleUpgrade(req, socket, head);
  });

  return app;
}

async function main() {
  await runMigrationsAndSeed();
  chatBannedUsersTotal.set(await countBannedUsers());
  if (env.SINGLE_INSTANCE_ECO) {
    await redis.ping();
    console.log('[boot] SINGLE_INSTANCE_ECO=true — in-memory fan-out & ball cache enabled (Upstash used for rate limits, OAuth & leaderboard cache).');
  } else {
    await Promise.all([redis.ping(), redisSub.ping()]);
  }
  initWebPush();
  await wsHub.init();

  const app = await buildServer();
  await app.listen({ port: env.PORT, host: env.HOST });
  app.log.info(
    `Krikbuzz Live API (${env.INSTANCE_ID}) listening on http://${env.HOST}:${env.PORT}`,
  );

  demoSimulator.start();

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down gracefully...`);
    await demoSimulator.stop();
    await wsHub.close();
    await app.close();
    await closeRedis();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

// Run only when invoked directly (allows importing buildServer cleanly in tests)
const isMain =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1]!)).href;
if (isMain || process.env.FORCE_START === '1') {
  main().catch((err) => {
    console.error('Fatal startup error:', err);
    process.exit(1);
  });
}
