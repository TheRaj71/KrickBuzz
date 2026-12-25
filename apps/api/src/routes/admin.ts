import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  banUserSchema,
  createMatchSchema,
  deleteChatSchema,
  promoteAdminSchema,
  simulateSchema,
  type AdminAiReportDTO,
  type AdminMetricsSummaryDTO,
} from '@krikbuzz/shared';
import { generateGeminiText } from '../ai/gemini.js';
import { buildMatchFactSheet } from '../cricket/factSheet.js';
import { env } from '../env.js';
import { requireAdmin } from '../auth/jwt.js';
import { pool } from '../db/pool.js';
import {
  banUserFromChat,
  countAdmins,
  countBannedUsers,
  getAdminModerationAndChatStats,
  getAllMatches,
  getMatchById,
  getModerationLogsForMatch,
  getUserById,
  insertModerationLog,
  listAdmins,
  listBannedUsers,
  listChatAppeals,
  resolveChatAppeal,
  resolveOpenAppealsForUser,
  searchUsersForAdmin,
  setUserRole,
  softDeleteChatMessage,
  unbanUserFromChat,
  type DbMatchRow,
} from '../db/queries.js';
import {
  clearUserChatRestrictions,
  getMatchChatCooldown,
  setMatchChatCooldown,
} from '../chat/service.js';
import { createInitialMatchState } from '../cricket/rosters.js';
import {
  buildMatchSummary,
  buildScorecard,
  startSecondInningsTransaction,
} from '../cricket/engine.js';
import { executeAndBroadcastBall, resetAndBroadcastMatch } from '../cricket/simulator.js';
import { chatBannedUsersTotal, metricsRegistry, moderationDecisionsTotal } from '../metrics/prometheus.js';
import { getMatchViewerCount, setMatchPausedFlag } from '../redis/cache.js';
import { wsHub } from '../ws/hub.js';

const uuidSchema = z.string().uuid();

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/matches', { preHandler: [requireAdmin] }, async (req, reply) => {
    const parsed = createMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid match payload',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { id, title, teamA, teamB, oversLimit } = parsed.data;
    const state = createInitialMatchState(teamA, teamB);

    try {
      const res = await pool.query<DbMatchRow>(
        `INSERT INTO matches (
           id, title, team_a, team_b, overs_limit, status, cycle, last_seq,
           current_innings, batting_team, bowling_team, state_json, is_paused
         )
         VALUES ($1, $2, $3, $4, $5, 'live', 1, 0, 1, $3, $4, $6::jsonb, TRUE)
         RETURNING *`,
        [id, title, teamA, teamB, oversLimit, JSON.stringify(state)],
      );
      return reply.code(201).send({ match: buildMatchSummary(res.rows[0]!, []) });
    } catch (err: unknown) {
      if ((err as { code?: string }).code === '23505') {
        return reply.code(409).send({ error: `Match '${id}' already exists` });
      }
      throw err;
    }
  });

  app.post<{ Params: { id: string } }>(
    '/api/matches/:id/simulate',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const parsed = simulateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid simulate command',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const matchId = req.params.id;
      const match = await getMatchById(matchId);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }

      const { action, outcome } = parsed.data;

      if (action === 'pause' || action === 'resume') {
        const paused = action === 'pause';
        await pool.query('UPDATE matches SET is_paused = $1, updated_at = NOW() WHERE id = $2', [
          paused,
          matchId,
        ]);
        await setMatchPausedFlag(matchId, paused);
        const updated = await getMatchById(matchId);
        if (updated) {
          await wsHub.publish(matchId, {
            type: 'match_state',
            matchId,
            cycle: Number(updated.cycle),
            scorecard: buildScorecard(updated, []),
          });
        }
        return reply.code(200).send({ ok: true, isPaused: paused });
      }

      if (action === 'reset') {
        const reset = await resetAndBroadcastMatch(matchId);
        if (!reset) return reply.code(404).send({ error: 'Match not found' });
        await setMatchPausedFlag(matchId, false);
        return reply.code(200).send({
          ok: true,
          cycle: Number(reset.match.cycle),
          scorecard: reset.scorecard,
        });
      }

      // If currently in innings_break, allow admin simulate to jump directly into innings 2
      if (match.status === 'innings_break') {
        await startSecondInningsTransaction(matchId);
      }

      const chosenOutcome = action === 'custom' ? (outcome ?? '0') : null;
      const result = await executeAndBroadcastBall(matchId, chosenOutcome);
      if (!result) {
        return reply.code(409).send({
          error: 'Match is completed. Reset the match to simulate new deliveries.',
        });
      }

      return reply.code(200).send({
        ok: true,
        ball: result.ball,
        scorecard: result.scorecard,
        scoredOver: result.scoredOver,
      });
    },
  );

  // 1. Soft-delete chat message
  app.delete<{ Params: { id: string; messageId: string } }>(
    '/api/admin/matches/:id/chat/:messageId',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const parsed = deleteChatSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid delete payload',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { id: matchId, messageId } = req.params;
      const match = await getMatchById(matchId);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }

      const deleted = await softDeleteChatMessage(matchId, messageId, req.authUser!.sub);
      if (!deleted) {
        return reply.code(404).send({ error: 'Chat message not found' });
      }

      const reason = parsed.data.reason?.trim() || 'Removed by admin';
      await insertModerationLog({
        matchId,
        cycle: deleted.cycle,
        userId: deleted.userId,
        userName: deleted.userName,
        messageId: deleted.id,
        messageText: deleted.text,
        action: 'removed',
        source: 'admin',
        reason,
        confidence: 1.0,
        actorId: req.authUser!.sub,
      });

      moderationDecisionsTotal.inc({
        tier: 'admin',
        outcome: 'removed',
        match_id: matchId,
      });

      await wsHub.publish(matchId, {
        type: 'chat_deleted',
        matchId,
        cycle: deleted.cycle,
        messageId: deleted.id,
      });

      return reply.code(200).send({ ok: true, messageId: deleted.id });
    },
  );

  // 2. Per-match moderation logs (across all cycles by default, optional ?cycle=)
  app.get<{
    Params: { id: string };
    Querystring: { limit?: string; source?: string; action?: string; cycle?: string };
  }>(
    '/api/admin/matches/:id/moderation-logs',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const matchId = req.params.id;
      const match = await getMatchById(matchId);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }

      const parsedLimit = req.query.limit ? Number.parseInt(req.query.limit, 10) : 100;
      const limit = Number.isFinite(parsedLimit) ? Math.min(500, Math.max(1, parsedLimit)) : 100;

      let cycle: number | undefined;
      if (req.query.cycle !== undefined && req.query.cycle !== '') {
        const parsedCycle = Number.parseInt(req.query.cycle, 10);
        if (!Number.isFinite(parsedCycle) || parsedCycle < 1) {
          return reply.code(400).send({ error: 'Invalid cycle filter' });
        }
        cycle = parsedCycle;
      }

      const source = req.query.source?.trim() || undefined;
      const action = req.query.action?.trim() || undefined;

      const data = await getModerationLogsForMatch(matchId, {
        limit,
        source,
        action,
        cycle,
      });

      return reply.code(200).send({
        matchId,
        logs: data.logs,
        summary: data.summary,
      });
    },
  );

  // 3. Ban user from chat
  app.post<{ Params: { userId: string } }>(
    '/api/admin/users/:userId/ban',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const { userId } = req.params;
      if (!uuidSchema.safeParse(userId).success) {
        return reply.code(404).send({ error: 'User not found' });
      }

      const parsed = banUserSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid ban payload',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      if (userId === req.authUser!.sub) {
        return reply.code(400).send({ error: 'Cannot ban yourself' });
      }

      const target = await getUserById(userId);
      if (!target) {
        return reply.code(404).send({ error: 'User not found' });
      }

      if (target.role === 'admin') {
        return reply.code(409).send({ error: 'Cannot ban an admin user. Demote them first.' });
      }

      const reason = parsed.data.reason?.trim() || 'Banned from chat by admin';
      const matchId = parsed.data.matchId?.trim() || null;

      const user = await banUserFromChat(userId, req.authUser!.sub, reason);
      if (!user) {
        return reply.code(404).send({ error: 'User not found' });
      }

      await insertModerationLog({
        matchId,
        cycle: 1,
        userId: target.id,
        userName: target.name,
        userEmail: target.email,
        action: 'banned',
        source: 'admin',
        reason,
        confidence: 1.0,
        actorId: req.authUser!.sub,
      });

      chatBannedUsersTotal.set(await countBannedUsers());
      moderationDecisionsTotal.inc({
        tier: 'admin',
        outcome: 'banned',
        match_id: matchId ?? 'global',
      });

      if (matchId) {
        await wsHub.publish(matchId, {
          type: 'user_ban_updated',
          matchId,
          userId,
          isChatBanned: true,
        });
      }

      return reply.code(200).send({ user });
    },
  );

  // 4. Unban user from chat
  app.post<{ Params: { userId: string } }>(
    '/api/admin/users/:userId/unban',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const { userId } = req.params;
      if (!uuidSchema.safeParse(userId).success) {
        return reply.code(404).send({ error: 'User not found' });
      }

      const parsed = banUserSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid unban payload',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const target = await getUserById(userId);
      if (!target) {
        return reply.code(404).send({ error: 'User not found' });
      }

      const reason = parsed.data.reason?.trim() || 'Unbanned by admin';
      const matchId = parsed.data.matchId?.trim() || null;

      const user = await unbanUserFromChat(userId);
      if (!user) {
        return reply.code(404).send({ error: 'User not found' });
      }

      const autoResolveNote = parsed.data.reason?.trim()
        ? `Auto-resolved when user was unbanned by admin: ${parsed.data.reason.trim()}`
        : 'Auto-resolved when user was unbanned by admin';

      const { resolvedCount: resolvedAppealsCount, matchIds: appealMatchIds } =
        await resolveOpenAppealsForUser({
          userId,
          status: 'resolved',
          adminId: req.authUser!.sub,
          adminNote: autoResolveNote,
        });

      const matchesToClear = new Set<string>(appealMatchIds);
      if (matchId) {
        matchesToClear.add(matchId);
      } else {
        const allMatches = await getAllMatches();
        for (const m of allMatches) {
          matchesToClear.add(m.id);
        }
      }

      await Promise.all(
        [...matchesToClear].map((mId) => clearUserChatRestrictions(mId, userId)),
      );

      await insertModerationLog({
        matchId,
        cycle: 1,
        userId: target.id,
        userName: target.name,
        userEmail: target.email,
        action: 'unbanned',
        source: 'admin',
        reason,
        confidence: 1.0,
        actorId: req.authUser!.sub,
        metadata: { resolvedAppealsCount, clearedMatches: [...matchesToClear] },
      });

      chatBannedUsersTotal.set(await countBannedUsers());
      moderationDecisionsTotal.inc({
        tier: 'admin',
        outcome: 'unbanned',
        match_id: matchId ?? 'global',
      });

      await Promise.all(
        [...matchesToClear].map((mId) =>
          wsHub.publish(mId, {
            type: 'user_ban_updated',
            matchId: mId,
            userId,
            isChatBanned: false,
          }),
        ),
      );

      return reply.code(200).send({ user, resolvedAppealsCount });
    },
  );

  // 5. List banned users
  app.get('/api/admin/bans', { preHandler: [requireAdmin] }, async (_req, reply) => {
    const users = await listBannedUsers();
    return reply.code(200).send({ users });
  });

  // 6. List current admins
  app.get('/api/admin/admins', { preHandler: [requireAdmin] }, async (_req, reply) => {
    const admins = await listAdmins();
    return reply.code(200).send({ admins });
  });

  // 7. Autocomplete user search
  app.get<{ Querystring: { q?: string; limit?: string } }>(
    '/api/admin/users/search',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const parsedLimit = req.query.limit ? Number.parseInt(req.query.limit, 10) : 10;
      const limit = Number.isFinite(parsedLimit) ? Math.min(25, Math.max(1, parsedLimit)) : 10;
      const users = await searchUsersForAdmin(req.query.q ?? '', limit);
      return reply.code(200).send({ users });
    },
  );

  // 8. Promote user to admin
  app.post('/api/admin/admins/promote', { preHandler: [requireAdmin] }, async (req, reply) => {
    const parsed = promoteAdminSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid promote payload',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { userId } = parsed.data;
    const target = await getUserById(userId);
    if (!target) {
      return reply.code(404).send({ error: 'User not found' });
    }

    if (target.is_chat_banned) {
      return reply.code(409).send({ error: 'Unban user before promoting to admin' });
    }

    const user = await setUserRole(userId, 'admin');
    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }

    await insertModerationLog({
      matchId: null,
      cycle: 1,
      userId: target.id,
      userName: target.name,
      userEmail: target.email,
      messageText: null,
      action: 'promoted',
      source: 'admin',
      reason: 'Promoted to admin',
      confidence: 1.0,
      actorId: req.authUser!.sub,
    });

    return reply.code(200).send({ user });
  });

  // 9. Demote admin to fan
  app.post('/api/admin/admins/demote', { preHandler: [requireAdmin] }, async (req, reply) => {
    const parsed = promoteAdminSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid demote payload',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { userId } = parsed.data;
    if (userId === req.authUser!.sub) {
      return reply.code(400).send({ error: 'Cannot demote yourself' });
    }

    const target = await getUserById(userId);
    if (!target) {
      return reply.code(404).send({ error: 'User not found' });
    }

    if (target.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase()) {
      return reply.code(409).send({ error: 'Cannot demote the primary seeded admin' });
    }

    const adminCount = await countAdmins();
    if (target.role === 'admin' && adminCount <= 1) {
      return reply.code(409).send({ error: 'Cannot demote the last remaining admin' });
    }

    const user = await setUserRole(userId, 'fan');
    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }

    await insertModerationLog({
      matchId: null,
      cycle: 1,
      userId: target.id,
      userName: target.name,
      userEmail: target.email,
      messageText: null,
      action: 'demoted',
      source: 'admin',
      reason: 'Demoted from admin',
      confidence: 1.0,
      actorId: req.authUser!.sub,
    });

    return reply.code(200).send({ user });
  });

  // 10. Admin observability metrics summary
  app.get('/api/admin/metrics/summary', { preHandler: [requireAdmin] }, async (_req, reply) => {
    const [matches, stats, rawMetrics] = await Promise.all([
      getAllMatches(),
      getAdminModerationAndChatStats(),
      metricsRegistry.getMetricsAsJSON().catch(() => []),
    ]);

    const sumMetric = (name: string): number => {
      const m = rawMetrics.find((entry) => entry.name === name);
      if (!m || !Array.isArray(m.values)) return 0;
      return m.values.reduce((acc, v) => acc + (typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0), 0);
    };

    const getSingleMetric = (name: string): number | null => {
      const m = rawMetrics.find((entry) => entry.name === name);
      const first = m && Array.isArray(m.values) ? m.values[0] : undefined;
      return typeof first?.value === 'number' && Number.isFinite(first.value) ? first.value : null;
    };

    const viewerEntries = await Promise.all(
      matches.map(async (m) => [m.id, await getMatchViewerCount(m.id)] as const),
    );
    const viewersByMatch: Record<string, number> = {};
    let totalViewers = 0;
    for (const [matchId, count] of viewerEntries) {
      viewersByMatch[matchId] = count;
      totalViewers += count;
    }

    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();
    const eventLoopLagSec = getSingleMetric('krikbuzz_nodejs_eventloop_lag_p99_seconds');
    const configuredGrafanaUrl = (process.env.GRAFANA_URL ?? '').trim().replace(/\/+$/, '') || null;

    const summary: AdminMetricsSummaryDTO = {
      instanceId: env.INSTANCE_ID,
      mode: env.SINGLE_INSTANCE_ECO ? 'single_instance_eco' : 'redis_cluster',
      uptimeSeconds: Math.floor(process.uptime()),
      memoryRssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      totalViewers,
      viewersByMatch,
      moderationCounts: stats.moderationCounts,
      bannedUsersCount: stats.bannedUsersCount,
      chatStats: {
        totalMessagesLastHour: stats.totalMessagesLastHour,
        blockedLastHour: stats.blockedLastHour,
      },
      grafanaUrl: configuredGrafanaUrl,
      runtime: {
        nodeVersion: process.version,
        heapTotalMb: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
        externalMb: Math.round((mem.external / (1024 * 1024)) * 10) / 10,
        wsConnectionsLocal: Math.round(sumMetric('krikbuzz_ws_connections_active')),
        cpuUserSec: Math.round((cpu.user / 1_000_000) * 100) / 100,
        cpuSystemSec: Math.round((cpu.system / 1_000_000) * 100) / 100,
        eventLoopLagP99Ms:
          eventLoopLagSec !== null ? Math.round(eventLoopLagSec * 1000 * 100) / 100 : null,
      },
      counters: {
        ballsBowledTotal: Math.round(sumMetric('krikbuzz_balls_bowled_total')),
        httpRequestsTotal: Math.round(sumMetric('krikbuzz_http_requests_total')),
        wsMessagesSentTotal: Math.round(sumMetric('krikbuzz_ws_messages_sent_total')),
        jevFallbackTotal: Math.round(sumMetric('krikbuzz_jev_fallback_total')),
      },
    };

    return reply.code(200).send(summary);
  });

  app.post<{
    Params: { id: string };
    Body: { cooldownSeconds?: number };
  }>(
    '/api/admin/matches/:id/chat/config',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const match = await getMatchById(req.params.id);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }
      const raw = Number(req.body?.cooldownSeconds);
      if (!Number.isFinite(raw) || raw < 0 || raw > 120) {
        return reply.code(400).send({ error: 'cooldownSeconds must be between 0 and 120.' });
      }
      const cooldownSeconds = await setMatchChatCooldown(match.id, raw);
      return reply.code(200).send({ matchId: match.id, cooldownSeconds });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/admin/matches/:id/chat/config',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const match = await getMatchById(req.params.id);
      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }
      return reply.code(200).send({
        matchId: match.id,
        cooldownSeconds: await getMatchChatCooldown(match.id),
      });
    },
  );

  app.get<{
    Querystring: { status?: string; limit?: string };
  }>(
    '/api/admin/appeals',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const status =
        req.query.status === 'open' ||
        req.query.status === 'resolved' ||
        req.query.status === 'dismissed'
          ? req.query.status
          : undefined;
      const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit ?? '50', 10) || 50));
      const appeals = await listChatAppeals(status, limit);
      return reply.code(200).send({ appeals });
    },
  );

  app.post<{
    Params: { appealId: string };
    Body: { action?: 'unblock' | 'dismiss'; note?: string };
  }>(
    '/api/admin/appeals/:appealId/resolve',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const { appealId } = req.params;
      if (!uuidSchema.safeParse(appealId).success) {
        return reply.code(404).send({ error: 'Appeal not found' });
      }
      const action = req.body?.action;
      if (action !== 'unblock' && action !== 'dismiss') {
        return reply.code(400).send({ error: 'action must be "unblock" or "dismiss".' });
      }
      const note =
        typeof req.body?.note === 'string'
          ? req.body.note.trim().slice(0, 400) || null
          : null;

      const resolved = await resolveChatAppeal({
        appealId,
        status: action === 'unblock' ? 'resolved' : 'dismissed',
        adminId: req.authUser!.sub,
        adminNote: note,
      });
      if (!resolved) {
        return reply.code(404).send({ error: 'Appeal not found' });
      }

      if (action === 'unblock') {
        await unbanUserFromChat(resolved.user_id);

        const syncNote = note
          ? `Auto-resolved alongside approved appeal: ${note}`
          : 'Auto-resolved alongside approved appeal — user unblocked and strikes cleared';
        const { resolvedCount: additionalResolvedCount, matchIds: otherMatchIds } =
          await resolveOpenAppealsForUser({
            userId: resolved.user_id,
            status: 'resolved',
            adminId: req.authUser!.sub,
            adminNote: syncNote,
          });
        const resolvedAppealsCount = 1 + additionalResolvedCount;

        const matchesToClear = new Set<string>([resolved.match_id, ...otherMatchIds]);
        await Promise.all(
          [...matchesToClear].map((mId) => clearUserChatRestrictions(mId, resolved.user_id)),
        );

        await insertModerationLog({
          matchId: resolved.match_id,
          cycle: 1,
          userId: resolved.user_id,
          userName: resolved.user_name,
          userEmail: resolved.user_email,
          action: 'unbanned',
          source: 'admin',
          reason: note ?? 'Appeal approved — user unblocked and strikes cleared',
          confidence: 1.0,
          actorId: req.authUser!.sub,
          metadata: {
            appealId: resolved.id,
            resolvedAppealsCount,
            clearedMatches: [...matchesToClear],
          },
        });
        chatBannedUsersTotal.set(await countBannedUsers().catch(() => 0));
        await Promise.all(
          [...matchesToClear].map((mId) =>
            wsHub.publish(mId, {
              type: 'user_ban_updated',
              matchId: mId,
              userId: resolved.user_id,
              isChatBanned: false,
            }),
          ),
        );

        return reply.code(200).send({
          ok: true,
          status: resolved.status,
          resolvedAppealsCount,
        });
      }

      return reply.code(200).send({ ok: true, status: resolved.status, resolvedAppealsCount: 1 });
    },
  );

  // 11. Authenticated raw Prometheus metrics dump (so admins never hit 401 in browser)
  app.get('/api/admin/metrics/raw', { preHandler: [requireAdmin] }, async (_req, reply) => {
    const text = await metricsRegistry.metrics();
    return reply.code(200).send({
      contentType: metricsRegistry.contentType,
      text,
      generatedAt: new Date().toISOString(),
    });
  });

  // 12. Admin AI Ops Copilot — generates executive report or answers grounded live questions
  app.post<{ Body: { matchId?: string; question?: string } }>(
    '/api/admin/ai/report',
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const requestedMatchId =
        typeof req.body?.matchId === 'string' && req.body.matchId.trim().length > 0
          ? req.body.matchId.trim()
          : 'demo';
      const question =
        typeof req.body?.question === 'string' && req.body.question.trim().length > 0
          ? req.body.question.trim().slice(0, 500)
          : null;
      const mode: 'report' | 'qa' = question ? 'qa' : 'report';

      const [matches, stats, openAppeals, rawMetrics] = await Promise.all([
        getAllMatches(),
        getAdminModerationAndChatStats(),
        listChatAppeals('open', 25).catch(() => []),
        metricsRegistry.getMetricsAsJSON().catch(() => []),
      ]);

      const viewerEntries = await Promise.all(
        matches.map(async (m) => ({
          id: m.id,
          title: m.title,
          status: m.status,
          isPaused: m.is_paused,
          oversLimit: m.overs_limit,
          teamA: m.team_a,
          teamB: m.team_b,
          viewers: await getMatchViewerCount(m.id),
        })),
      );

      const totalViewers = viewerEntries.reduce((sum, m) => sum + m.viewers, 0);
      const topMatch = [...viewerEntries].sort((a, b) => b.viewers - a.viewers)[0] ?? null;

      const activeMatch =
        matches.find((m) => m.id === requestedMatchId) ?? matches[0] ?? null;
      let matchSnapshot: {
        matchId: string;
        title: string;
        status: string;
        currentInnings: number;
        totalBalls: number;
        target: number | null;
        runsNeeded: number | null;
        ballsRemaining: number | null;
        requiredRunRate: number | null;
        winnerText: string | null;
        totalSixes: number;
        totalFours: number;
        overallTopScorer: unknown;
        overallBestBowler: unknown;
        inningsSummary: Array<{
          innings: number;
          battingTeam: string;
          runs: number;
          wickets: number;
          overs: string;
          runRate: number;
        }>;
      } | null = null;
      if (activeMatch) {
        const fs = await buildMatchFactSheet(activeMatch.id).catch(() => null);
        if (fs) {
          matchSnapshot = {
            matchId: fs.matchId,
            title: fs.title,
            status: fs.status,
            currentInnings: fs.currentInnings,
            totalBalls: fs.lastSeq,
            target: fs.target,
            runsNeeded: fs.runsNeeded,
            ballsRemaining: fs.ballsRemaining,
            requiredRunRate: fs.requiredRunRate,
            winnerText: fs.winnerText,
            totalSixes: fs.totalSixes,
            totalFours: fs.totalFours,
            overallTopScorer: fs.overallTopScorer,
            overallBestBowler: fs.overallBestBowler,
            inningsSummary: fs.innings.map((inn) => ({
              innings: inn.innings,
              battingTeam: inn.battingTeam,
              runs: inn.runs,
              wickets: inn.wickets,
              overs: inn.overs,
              runRate: inn.runRate,
            })),
          };
        }
      }

      const sumMetric = (name: string): number => {
        const m = rawMetrics.find((entry) => entry.name === name);
        if (!m || !Array.isArray(m.values)) return 0;
        return m.values.reduce(
          (acc, v) => acc + (typeof v.value === 'number' && Number.isFinite(v.value) ? v.value : 0),
          0,
        );
      };

      const mem = process.memoryUsage();
      const rssMb = Math.round((mem.rss / (1024 * 1024)) * 10) / 10;
      const heapMb = Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10;
      const uptimeSec = Math.floor(process.uptime());

      const contextPayload = {
        platform: {
          instanceId: env.INSTANCE_ID,
          mode: env.SINGLE_INSTANCE_ECO ? 'single_instance_eco' : 'redis_cluster',
          uptimeSeconds: uptimeSec,
          memoryRssMb: rssMb,
          heapUsedMb: heapMb,
          totalViewers,
          httpRequestsTotal: Math.round(sumMetric('krikbuzz_http_requests_total')),
          wsMessagesSentTotal: Math.round(sumMetric('krikbuzz_ws_messages_sent_total')),
          ballsBowledTotal: Math.round(sumMetric('krikbuzz_balls_bowled_total')),
          jevFallbackTotal: Math.round(sumMetric('krikbuzz_jev_fallback_total')),
        },
        matches: viewerEntries,
        safety: {
          chatLastHourTotal: stats.totalMessagesLastHour,
          chatLastHourBlocked: stats.blockedLastHour,
          bannedUsersCount: stats.bannedUsersCount,
          openAppealsCount: openAppeals.length,
          moderationCounts: stats.moderationCounts,
          sampleOpenAppeals: openAppeals.slice(0, 5).map((a) => ({
            matchId: a.matchId,
            userName: a.userName,
            reason: a.reason,
            strikeCount: a.strikeCount,
          })),
        },
        activeMatch: matchSnapshot,
      };

      const systemInstruction = [
        'You are the Krikbuzz Live Admin Operations Copilot.',
        'Answer strictly using the provided LIVE_CONTEXT JSON. Never invent numbers, player names, or metrics.',
        'Respond ONLY with a valid JSON object matching:',
        '{"headline": string (max 10 words), "answer": string (2-4 crisp sentences), "bullets": string[] (max 4 short verified facts), "riskFlags": string[] (0-3 concise warnings like "3 open appeals pending", or empty array if healthy)}',
      ].join(' ');

      const userPrompt = question
        ? `ADMIN QUESTION: ${question}\n\nLIVE_CONTEXT:\n${JSON.stringify(contextPayload)}`
        : `Generate a concise executive live operations & match status report.\n\nLIVE_CONTEXT:\n${JSON.stringify(contextPayload)}`;

      const aiRaw = await generateGeminiText({
        model: env.GEMINI_MODEL_REASONING,
        systemInstruction,
        prompt: userPrompt,
        responseMimeType: 'application/json',
        maxOutputTokens: 512,
        temperature: 0.2,
        timeoutMs: 8000,
      });

      if (aiRaw) {
        try {
          const parsed = JSON.parse(aiRaw) as {
            headline?: string;
            answer?: string;
            bullets?: unknown[];
            riskFlags?: unknown[];
          };
          if (parsed.answer && typeof parsed.answer === 'string') {
            const report: AdminAiReportDTO = {
              mode,
              headline:
                typeof parsed.headline === 'string' && parsed.headline.trim()
                  ? parsed.headline.trim()
                  : mode === 'qa'
                    ? 'Live Admin Answer'
                    : 'Live Operations Report',
              answer: parsed.answer.trim(),
              bullets: Array.isArray(parsed.bullets)
                ? parsed.bullets.map((b) => String(b)).slice(0, 4)
                : [],
              riskFlags: Array.isArray(parsed.riskFlags)
                ? parsed.riskFlags.map((r) => String(r)).slice(0, 3)
                : [],
              source: 'gemini',
              generatedAt: new Date().toISOString(),
              matchId: activeMatch?.id ?? null,
            };
            return reply.code(200).send(report);
          }
        } catch {
          // Fall through to deterministic snapshot
        }
      }

      // Deterministic grounded fallback when Gemini is unavailable/rate-limited
      const riskFlags: string[] = [];
      if (openAppeals.length > 0) {
        riskFlags.push(`${openAppeals.length} open appeal${openAppeals.length === 1 ? '' : 's'} awaiting review`);
      }
      if (stats.bannedUsersCount > 0) {
        riskFlags.push(`${stats.bannedUsersCount} user${stats.bannedUsersCount === 1 ? '' : 's'} currently chat-banned`);
      }
      if (rssMb > 380) {
        riskFlags.push(`Elevated memory usage (${rssMb} MB RSS)`);
      }

      const liveCount = viewerEntries.filter((m) => m.status === 'live' && !m.isPaused).length;
      const latestInn = matchSnapshot?.inningsSummary.at(-1);
      const fallback: AdminAiReportDTO = {
        mode,
        headline: mode === 'qa' ? 'Live Telemetry Snapshot' : 'Cluster & Match Operations Snapshot',
        answer:
          `Instance ${env.INSTANCE_ID} is healthy with ${totalViewers} active viewer${totalViewers === 1 ? '' : 's'} across ${liveCount} running match room${liveCount === 1 ? '' : 's'}. ` +
          `In the last hour, ${stats.totalMessagesLastHour} chat message${stats.totalMessagesLastHour === 1 ? '' : 's'} were processed (${stats.blockedLastHour} blocked), with ${openAppeals.length} open appeal${openAppeals.length === 1 ? '' : 's'}.` +
          (matchSnapshot && latestInn
            ? ` Active match ${matchSnapshot.matchId} stands at ${latestInn.runs}/${latestInn.wickets} (${latestInn.overs}).`
            : ''),
        bullets: [
          topMatch
            ? `Top room: ${topMatch.id} (${topMatch.viewers} watching)`
            : 'No active rooms reported',
          `Runtime: ${rssMb} MB RSS, ${heapMb} MB heap, up ${Math.floor(uptimeSec / 60)}m ${uptimeSec % 60}s`,
          `Counters: ${Math.round(sumMetric('krikbuzz_http_requests_total'))} HTTP, ${Math.round(sumMetric('krikbuzz_balls_bowled_total'))} balls bowled`,
          `Moderation totals: Local ${stats.moderationCounts.prefilter}, J-Ai ${stats.moderationCounts.jev}, G-Ai ${stats.moderationCounts.gemini_fallback}, Admin ${stats.moderationCounts.admin}`,
        ],
        riskFlags,
        source: 'snapshot',
        generatedAt: new Date().toISOString(),
        matchId: activeMatch?.id ?? null,
      };
      return reply.code(200).send(fallback);
    },
  );
}
