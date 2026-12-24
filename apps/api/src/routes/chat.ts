import type { FastifyInstance } from 'fastify';
import { chatMessageSchema } from '@krikbuzz/shared';
import { requireAuth } from '../auth/jwt.js';
import { getMatchById, getRecentChatMessages } from '../db/queries.js';
import { ChatSubmissionError, submitChatMessage } from '../chat/service.js';

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { id: string } }>('/api/matches/:id/chat', async (req, reply) => {
    const match = await getMatchById(req.params.id);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    const messages = await getRecentChatMessages(match.id, match.cycle, 60);
    return { messages };
  });

  app.post<{ Params: { id: string } }>(
    '/api/matches/:id/chat',
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const parsed = chatMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid chat message',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        const message = await submitChatMessage(
          req.params.id,
          req.authUser!,
          parsed.data.text,
        );
        return reply.code(201).send({ message });
      } catch (err) {
        if (err instanceof ChatSubmissionError) {
          if (err.statusCode === 429 && err.extra?.retryAfterMs !== undefined) {
            const retrySec = Math.max(1, Math.ceil(err.extra.retryAfterMs / 1000));
            reply.header('Retry-After', String(retrySec));
            return reply.code(429).send({
              error: err.message,
              retryAfterMs: err.extra.retryAfterMs,
            });
          }
          if (err.statusCode === 403) {
            return reply.code(403).send({
              error: err.message,
              code: err.code,
              reason: err.extra?.reason ?? null,
            });
          }
          if (err.statusCode === 422) {
            return reply.code(422).send({
              error: err.message,
              source: err.extra?.source,
              confidence: err.extra?.confidence,
            });
          }
          return reply.code(err.statusCode).send({ error: err.message });
        }
        throw err;
      }
    },
  );
}
