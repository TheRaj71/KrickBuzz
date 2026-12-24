import type { FastifyInstance } from 'fastify';
import { askQuestionSchema } from '@krikbuzz/shared';
import { getMatchById } from '../db/queries.js';
import { answerMatchQuestion } from '../ai/ask.js';

export async function askRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Params: { id: string } }>('/api/matches/:id/ask', async (req, reply) => {
    const parsed = askQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid question',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const match = await getMatchById(req.params.id);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }

    const answer = await answerMatchQuestion(match.id, parsed.data.question);
    return reply.code(200).send({ answer });
  });
}
