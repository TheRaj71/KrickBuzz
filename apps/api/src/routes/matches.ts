import type { FastifyInstance } from 'fastify';
import {
  getAllMatches,
  getBallsSince,
  getMatchById,
  getRecentBallsForInnings,
} from '../db/queries.js';
import { buildMatchSummary } from '../cricket/engine.js';
import { buildMatchFactSheet } from '../cricket/factSheet.js';
import { getMatchInfoForMatch } from '../cricket/matchCatalog.js';
import { getCachedBallsSince, getMatchViewerCount } from '../redis/cache.js';

export async function matchRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/matches', async () => {
    const rows = await getAllMatches();
    const matches = await Promise.all(
      rows.map(async (row) => {
        const [recent, viewerCount] = await Promise.all([
          getRecentBallsForInnings(row.id, row.cycle, row.current_innings, 12),
          getMatchViewerCount(row.id),
        ]);
        return {
          ...buildMatchSummary(row, recent, viewerCount),
          meta: getMatchInfoForMatch(row),
        };
      }),
    );
    return { matches };
  });

  app.get<{ Params: { id: string } }>('/api/matches/:id', async (req, reply) => {
    const row = await getMatchById(req.params.id);
    if (!row) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    const [recent, viewerCount] = await Promise.all([
      getRecentBallsForInnings(row.id, row.cycle, row.current_innings, 12),
      getMatchViewerCount(row.id),
    ]);
    return {
      match: {
        ...buildMatchSummary(row, recent, viewerCount),
        meta: getMatchInfoForMatch(row),
      },
    };
  });

  app.get<{ Params: { id: string } }>('/api/matches/:id/info', async (req, reply) => {
    const row = await getMatchById(req.params.id);
    if (!row) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    return { info: getMatchInfoForMatch(row) };
  });

  app.get<{ Params: { id: string } }>('/api/matches/:id/viewers', async (req, reply) => {
    const match = await getMatchById(req.params.id);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    const viewerCount = await getMatchViewerCount(match.id);
    return { matchId: match.id, viewerCount };
  });

  app.get<{
    Params: { id: string };
    Querystring: { since?: string };
  }>('/api/matches/:id/balls', async (req, reply) => {
    const match = await getMatchById(req.params.id);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }

    const parsedSince = req.query.since !== undefined ? Number.parseInt(req.query.since, 10) : 0;
    const since = Number.isFinite(parsedSince) && parsedSince > 0 ? parsedSince : 0;

    let balls = await getCachedBallsSince(match.id, match.cycle, since, Number(match.last_seq));
    if (balls === null) {
      balls = await getBallsSince(match.id, match.cycle, since);
    }

    return { balls };
  });

  app.get<{ Params: { id: string } }>('/api/matches/:id/scorecard', async (req, reply) => {
    const factSheet = await buildMatchFactSheet(req.params.id);
    if (!factSheet) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    return { factSheet };
  });
}
