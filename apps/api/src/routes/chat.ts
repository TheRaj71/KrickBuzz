import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatMessageSchema } from '@krikbuzz/shared';
import { requireAuth } from '../auth/jwt.js';
import {
  createChatAppeal,
  getMatchById,
  getRecentChatMessages,
} from '../db/queries.js';
import { resolveAvatarUrl } from '../lib/storage.js';
import {
  ChatSubmissionError,
  formatModerationSourceLabel,
  getMatchChatCooldown,
  getUserStrikeCount,
  submitChatMessage,
} from '../chat/service.js';

const appealSchema = z.object({
  reason: z.string().trim().min(5, 'Please briefly explain your issue (at least 5 characters).').max(600),
});

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { id: string } }>('/api/matches/:id/chat/config', async (req, reply) => {
    const match = await getMatchById(req.params.id);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    const cooldownSeconds = await getMatchChatCooldown(match.id);
    return { matchId: match.id, cooldownSeconds };
  });

  app.get<{ Params: { id: string } }>('/api/matches/:id/chat', async (req, reply) => {
    const match = await getMatchById(req.params.id);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    const rawMessages = await getRecentChatMessages(match.id, match.cycle, 60);
    const messages = await Promise.all(
      rawMessages.map(async (m) => ({
        ...m,
        userAvatarUrl: await resolveAvatarUrl(m.userAvatarUrl),
      })),
    );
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
          const sourceLabel = err.extra?.source
            ? formatModerationSourceLabel(err.extra.source)
            : undefined;
          if (err.statusCode === 429 && err.extra?.retryAfterMs !== undefined) {
            const retrySec = Math.max(1, Math.ceil(err.extra.retryAfterMs / 1000));
            reply.header('Retry-After', String(retrySec));
            return reply.code(429).send({
              error: err.message,
              code: err.code,
              retryAfterMs: err.extra.retryAfterMs,
            });
          }
          if (err.statusCode === 403) {
            return reply.code(403).send({
              error: err.message,
              code: err.code,
              reason: err.extra?.reason ?? null,
              source: err.extra?.source,
              sourceLabel,
              confidence: err.extra?.confidence,
              strikeCount: err.extra?.strikeCount,
              retryAfterMs: err.extra?.retryAfterMs,
              muted: err.extra?.muted,
              banned: err.extra?.banned,
            });
          }
          if (err.statusCode === 422) {
            return reply.code(422).send({
              error: err.message,
              code: err.code,
              source: err.extra?.source,
              sourceLabel,
              confidence: err.extra?.confidence,
              strikeCount: err.extra?.strikeCount,
            });
          }
          return reply.code(err.statusCode).send({ error: err.message, code: err.code });
        }
        throw err;
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/matches/:id/chat/appeals',
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const match = await getMatchById(req.params.id);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }
      const parsed = appealSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid appeal reason',
        });
      }
      const strikeCount = await getUserStrikeCount(match.id, req.authUser!.sub);
      const appeal = await createChatAppeal({
        matchId: match.id,
        userId: req.authUser!.sub,
        userName: req.authUser!.name,
        userEmail: req.authUser!.email,
        reason: parsed.data.reason,
        strikeCount,
      });
      return reply.code(201).send({ appeal });
    },
  );
}
