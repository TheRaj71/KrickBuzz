import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pushSubscribeSchema } from '@krikbuzz/shared';
import { env } from '../env.js';
import { optionalAuth } from '../auth/jwt.js';
import { deletePushSubscription, upsertPushSubscription } from '../db/queries.js';
import { isPushEnabled } from '../push/webPush.js';

const pushUnsubscribeSchema = z.object({
  endpoint: pushSubscribeSchema.shape.endpoint,
});

export async function pushRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/push/vapid-public-key', async () => {
    return {
      enabled: isPushEnabled(),
      publicKey: isPushEnabled() ? env.VAPID_PUBLIC_KEY : null,
    };
  });

  app.post('/api/push/subscribe', { preHandler: [optionalAuth] }, async (req, reply) => {
    const parsed = pushSubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid push subscription' });
    }

    await upsertPushSubscription(
      req.authUser?.sub ?? null,
      parsed.data.endpoint,
      parsed.data.keys.p256dh,
      parsed.data.keys.auth,
    );

    return reply.code(201).send({ ok: true });
  });

  app.post('/api/push/unsubscribe', { preHandler: [optionalAuth] }, async (req, reply) => {
    const parsed = pushUnsubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid push endpoint' });
    }

    const removed = await deletePushSubscription(parsed.data.endpoint);
    return reply.code(200).send({ ok: true, removed });
  });
}
