import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { env } from '../env.js';
import { metricsRegistry } from '../metrics/prometheus.js';

function isAuthorizedMetricsRequest(authHeader: string | undefined): boolean {
  if (!env.METRICS_TOKEN) return true;
  if (!authHeader) return false;
  const expected = `Bearer ${env.METRICS_TOKEN}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function metricsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/metrics', async (req, reply) => {
    if (!isAuthorizedMetricsRequest(req.headers.authorization)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const metricsText = await metricsRegistry.metrics();
    return reply
      .code(200)
      .header('Content-Type', metricsRegistry.contentType)
      .send(metricsText);
  });
}
