import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  banUserSchema,
  createMatchSchema,
  deleteChatSchema,
  promoteAdminSchema,
  simulateSchema,
  type AdminMetricsSummaryDTO,
} from '@krikbuzz/shared';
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
}
