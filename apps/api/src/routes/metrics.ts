import type { FastifyInstance } from 'fastify';
import { metricsRegistry } from '../metrics/prometheus.js';

export async function metricsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/metrics', async (_req, reply) => {
    const metricsText = await metricsRegistry.metrics();
    return reply
      .code(200)
      .header('Content-Type', metricsRegistry.contentType)
      .send(metricsText);
  });
}
