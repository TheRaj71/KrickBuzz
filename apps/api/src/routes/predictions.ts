import type { FastifyInstance } from 'fastify';
import { createPredictionSchema } from '@krikbuzz/shared';
import { pool } from '../db/pool.js';
import {
  getLeaderboardFromDb,
  getMatchById,
  getUserPredictions,
  type DbMatchRow,
} from '../db/queries.js';
import { requireAuth } from '../auth/jwt.js';
import { getCachedLeaderboard, setCachedLeaderboard } from '../redis/cache.js';

export async function predictionRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Params: { id: string } }>(
    '/api/matches/:id/predictions',
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const parsed = createPredictionSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid prediction payload. Expected { innings: 1|2, over: >=1, bucket: "0-5"|"6-10"|"11+" }',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const matchId = req.params.id;
      const { innings, over, bucket } = parsed.data;
      const userId = req.authUser!.sub;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // Acquire the SAME FOR UPDATE lock as recordBallTransaction to eliminate TOCTOU races
        const matchRes = await client.query<DbMatchRow>(
          'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
          [matchId],
        );
        const match = matchRes.rows[0];
        if (!match) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ error: 'Match not found' });
        }

        if (match.status === 'completed') {
          await client.query('ROLLBACK');
          return reply.code(409).send({ error: 'Match is already completed; predictions closed.' });
        }

        if (over > match.overs_limit) {
          await client.query('ROLLBACK');
          return reply.code(400).send({ error: `Over must be between 1 and ${match.overs_limit}.` });
        }

        if (innings < match.current_innings) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ error: `Innings ${innings} is already over.` });
        }

        // Strict lock: once ANY delivery (even a wide/no-ball) exists for (innings, over), lock it
        const startedRes = await client.query(
          `SELECT 1 FROM balls
           WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4
           LIMIT 1`,
          [matchId, match.cycle, innings, over],
        );
        if ((startedRes.rowCount ?? 0) > 0) {
          await client.query('ROLLBACK');
          return reply.code(409).send({
            error: `Over ${over} (Innings ${innings}) has already started. Predictions are locked.`,
          });
        }

        const insertRes = await client.query(
          `INSERT INTO predictions (match_id, cycle, user_id, innings, over_num, bucket)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING *`,
          [matchId, match.cycle, userId, innings, over, bucket],
        );

        await client.query('COMMIT');
        const r = insertRes.rows[0]!;
        return reply.code(201).send({
          prediction: {
            id: r.id,
            matchId: r.match_id,
            cycle: Number(r.cycle),
            userId: r.user_id,
            innings: r.innings,
            over: Number(r.over_num),
            bucket: r.bucket,
            actualRuns: null,
            actualBucket: null,
            pointsAwarded: null,
            createdAt: r.created_at.toISOString(),
          },
        });
      } catch (err: unknown) {
        await client.query('ROLLBACK');
        const code = (err as { code?: string }).code;
        if (code === '23505') {
          return reply.code(409).send({
            error: `You have already submitted a prediction for Innings ${innings}, Over ${over}.`,
          });
        }
        if (code === '23503') {
          return reply.code(401).send({ error: 'Session user not found; please log in again.' });
        }
        throw err;
      } finally {
        client.release();
      }
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/matches/:id/predictions/me',
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const match = await getMatchById(req.params.id);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }
      const predictions = await getUserPredictions(match.id, match.cycle, req.authUser!.sub);
      return { matchId: match.id, cycle: Number(match.cycle), predictions };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/matches/:id/leaderboard',
    async (req, reply) => {
      const match = await getMatchById(req.params.id);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }

      let leaderboard = await getCachedLeaderboard(match.id, match.cycle);
      if (!leaderboard) {
        leaderboard = await getLeaderboardFromDb(match.id, match.cycle);
        await setCachedLeaderboard(match.id, match.cycle, leaderboard).catch(() => {});
      }

      return { matchId: match.id, cycle: Number(match.cycle), leaderboard };
    },
  );
}
