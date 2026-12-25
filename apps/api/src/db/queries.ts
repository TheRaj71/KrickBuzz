import type {
  AdminUserDTO,
  BallDTO,
  ChatAppealDTO,
  ChatMessageDTO,
  ExtraType,
  InningsSummary,
  LeaderboardEntryDTO,
  MatchStatus,
  ModerationAction,
  ModerationLogDTO,
  ModerationSource,
  PredictionBucket,
  PredictionDTO,
  Role,
  UserDTO,
  WicketKind,
} from '@krikbuzz/shared';
import { pool } from './pool.js';
import type { MatchEngineState } from '../cricket/rosters.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DbMatchRow {
  id: string;
  title: string;
  team_a: string;
  team_b: string;
  overs_limit: number;
  status: MatchStatus;
  cycle: number;
  last_seq: number;
  current_innings: 1 | 2;
  batting_team: string;
  bowling_team: string;
  innings1_runs: number | null;
  innings1_wickets: number | null;
  innings1_legal_balls: number | null;
  innings1_summary: InningsSummary | null;
  innings2_summary: InningsSummary | null;
  state_json: MatchEngineState;
  winner_text: string | null;
  is_paused: boolean;
  updated_at: Date;
  created_at: Date;
}

export interface DbBallRow {
  id: string;
  match_id: string;
  cycle: number;
  seq: number;
  innings: 1 | 2;
  over_num: number;
  ball_in_over: number;
  over_label: string;
  is_legal: boolean;
  runs_batter: number;
  runs_extras: number;
  extra_type: ExtraType | null;
  total_runs: number;
  is_wicket: boolean;
  wicket_kind: WicketKind | null;
  dismissed_batter: string | null;
  striker: string;
  non_striker: string;
  bowler: string;
  commentary: string | null;
  created_at: Date;
}

export function mapBallRow(r: DbBallRow): BallDTO {
  return {
    seq: Number(r.seq),
    matchId: r.match_id,
    cycle: Number(r.cycle),
    innings: r.innings,
    over: Number(r.over_num),
    ballInOver: Number(r.ball_in_over),
    overLabel: r.over_label,
    isLegal: Boolean(r.is_legal),
    runsBatter: Number(r.runs_batter),
    runsExtras: Number(r.runs_extras),
    extraType: r.extra_type,
    totalRuns: Number(r.total_runs),
    isWicket: Boolean(r.is_wicket),
    wicketKind: r.wicket_kind,
    dismissedBatter: r.dismissed_batter,
    striker: r.striker,
    nonStriker: r.non_striker,
    bowler: r.bowler,
    commentary: r.commentary,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

export interface DbUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  avatar_url: string | null;
  role: Role;
  is_chat_banned?: boolean;
  chat_banned_at?: Date | null;
  chat_banned_reason?: string | null;
  chat_banned_by?: string | null;
  created_at: Date;
}

export function mapUserRow(r: DbUserRow): UserDTO {
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    avatarUrl: r.avatar_url,
    isChatBanned: Boolean(r.is_chat_banned),
    chatBannedReason: r.chat_banned_reason ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

export interface DbAdminUserRow extends DbUserRow {
  blocked_count: string | number;
}

export function mapAdminUserRow(r: DbAdminUserRow): AdminUserDTO {
  return {
    ...mapUserRow(r),
    isChatBanned: Boolean(r.is_chat_banned),
    chatBannedAt:
      r.chat_banned_at instanceof Date
        ? r.chat_banned_at.toISOString()
        : r.chat_banned_at
          ? String(r.chat_banned_at)
          : null,
    chatBannedReason: r.chat_banned_reason ?? null,
    blockedCount: Number(r.blocked_count ?? 0),
  };
}

export async function getUserByEmail(email: string): Promise<DbUserRow | null> {
  const res = await pool.query<DbUserRow>('SELECT * FROM users WHERE email = $1', [email]);
  return res.rows[0] ?? null;
}

export async function getUserById(userId: string): Promise<DbUserRow | null> {
  if (!UUID_RE.test(userId)) return null;
  const res = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [userId]);
  return res.rows[0] ?? null;
}

export async function getUserBanStatus(
  userId: string,
): Promise<{ exists: boolean; isChatBanned: boolean; reason: string | null }> {
  if (!UUID_RE.test(userId)) {
    return { exists: false, isChatBanned: false, reason: null };
  }
  const res = await pool.query<{ is_chat_banned: boolean; chat_banned_reason: string | null }>(
    'SELECT is_chat_banned, chat_banned_reason FROM users WHERE id = $1',
    [userId],
  );
  const row = res.rows[0];
  if (!row) {
    return { exists: false, isChatBanned: false, reason: null };
  }
  return {
    exists: true,
    isChatBanned: Boolean(row.is_chat_banned),
    reason: row.chat_banned_reason ?? null,
  };
}

export async function getAllMatches(): Promise<DbMatchRow[]> {
  const res = await pool.query<DbMatchRow>('SELECT * FROM matches ORDER BY (id = \'demo\') DESC, created_at DESC');
  return res.rows;
}

export async function getMatchById(matchId: string): Promise<DbMatchRow | null> {
  const res = await pool.query<DbMatchRow>('SELECT * FROM matches WHERE id = $1', [matchId]);
  return res.rows[0] ?? null;
}

export async function getBallsSince(
  matchId: string,
  cycle: number,
  since: number,
): Promise<BallDTO[]> {
  const res = await pool.query<DbBallRow>(
    `SELECT * FROM balls
     WHERE match_id = $1 AND cycle = $2 AND seq > $3
     ORDER BY seq ASC`,
    [matchId, cycle, since],
  );
  return res.rows.map(mapBallRow);
}

export async function getAllBallsForCycle(matchId: string, cycle: number): Promise<BallDTO[]> {
  const res = await pool.query<DbBallRow>(
    `SELECT * FROM balls
     WHERE match_id = $1 AND cycle = $2
     ORDER BY seq ASC`,
    [matchId, cycle],
  );
  return res.rows.map(mapBallRow);
}

export async function getRecentBallsForInnings(
  matchId: string,
  cycle: number,
  innings: 1 | 2,
  limit = 18,
): Promise<BallDTO[]> {
  const res = await pool.query<DbBallRow>(
    `SELECT * FROM balls
     WHERE match_id = $1 AND cycle = $2 AND innings = $3
     ORDER BY seq DESC
     LIMIT $4`,
    [matchId, cycle, innings, limit],
  );
  return res.rows.map(mapBallRow).reverse();
}

export async function updateBallCommentary(
  matchId: string,
  cycle: number,
  seq: number,
  commentary: string,
): Promise<void> {
  await pool.query(
    `UPDATE balls
     SET commentary = $1
     WHERE match_id = $2 AND cycle = $3 AND seq = $4`,
    [commentary, matchId, cycle, seq],
  );
}

export async function updateMatchInningsSummary(
  matchId: string,
  cycle: number,
  innings: 1 | 2,
  summary: InningsSummary,
): Promise<void> {
  const col = innings === 1 ? 'innings1_summary' : 'innings2_summary';
  await pool.query(
    `UPDATE matches
     SET ${col} = $1::jsonb, updated_at = NOW()
     WHERE id = $2 AND cycle = $3`,
    [JSON.stringify(summary), matchId, cycle],
  );
}

export async function getLeaderboardFromDb(
  matchId: string,
  cycle: number,
): Promise<LeaderboardEntryDTO[]> {
  const res = await pool.query<{
    user_id: string;
    name: string;
    points: string;
    exact_hits: string;
    adjacent_hits: string;
    predictions_count: string;
  }>(
    `SELECT
       p.user_id,
       u.name,
       COALESCE(SUM(p.points_awarded), 0)::text AS points,
       COUNT(*) FILTER (WHERE p.points_awarded = 10)::text AS exact_hits,
       COUNT(*) FILTER (WHERE p.points_awarded = 3)::text AS adjacent_hits,
       COUNT(*)::text AS predictions_count
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.cycle = $2
     GROUP BY p.user_id, u.name
     ORDER BY
       COALESCE(SUM(p.points_awarded), 0) DESC,
       COUNT(*) FILTER (WHERE p.points_awarded = 10) DESC,
       COUNT(*) DESC,
       u.name ASC
     LIMIT 100`,
    [matchId, cycle],
  );

  return res.rows.map((r, i) => ({
    rank: i + 1,
    userId: r.user_id,
    name: r.name,
    points: Number(r.points),
    exactHits: Number(r.exact_hits),
    adjacentHits: Number(r.adjacent_hits),
    predictionsCount: Number(r.predictions_count),
  }));
}

export async function getUserPredictions(
  matchId: string,
  cycle: number,
  userId: string,
): Promise<PredictionDTO[]> {
  const res = await pool.query<{
    id: string;
    match_id: string;
    cycle: number;
    user_id: string;
    innings: 1 | 2;
    over_num: number;
    bucket: PredictionBucket;
    actual_runs: number | null;
    actual_bucket: PredictionBucket | null;
    points_awarded: number | null;
    created_at: Date;
  }>(
    `SELECT * FROM predictions
     WHERE match_id = $1 AND cycle = $2 AND user_id = $3
     ORDER BY innings ASC, over_num ASC`,
    [matchId, cycle, userId],
  );

  return res.rows.map((r) => ({
    id: r.id,
    matchId: r.match_id,
    cycle: Number(r.cycle),
    userId: r.user_id,
    innings: r.innings,
    over: Number(r.over_num),
    bucket: r.bucket,
    actualRuns: r.actual_runs === null ? null : Number(r.actual_runs),
    actualBucket: r.actual_bucket,
    pointsAwarded: r.points_awarded === null ? null : Number(r.points_awarded),
    createdAt: r.created_at.toISOString(),
  }));
}

export async function insertChatMessage(
  matchId: string,
  cycle: number,
  userId: string,
  userName: string,
  text: string,
): Promise<ChatMessageDTO> {
  const res = await pool.query<{
    id: string;
    match_id: string;
    cycle: number;
    user_id: string;
    user_name: string;
    text: string;
    created_at: Date;
  }>(
    `INSERT INTO chat_messages (match_id, cycle, user_id, user_name, text)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [matchId, cycle, userId, userName, text],
  );
  const r = res.rows[0]!;
  return {
    id: r.id,
    matchId: r.match_id,
    cycle: Number(r.cycle),
    userId: r.user_id,
    userName: r.user_name,
    text: r.text,
    createdAt: r.created_at.toISOString(),
  };
}

export async function getRecentChatMessages(
  matchId: string,
  cycle: number,
  limit = 60,
): Promise<ChatMessageDTO[]> {
  const res = await pool.query<{
    id: string;
    match_id: string;
    cycle: number;
    user_id: string;
    user_name: string;
    user_avatar_url: string | null;
    text: string;
    created_at: Date;
  }>(
    `SELECT cm.*, u.avatar_url AS user_avatar_url
     FROM chat_messages cm
     LEFT JOIN users u ON u.id = cm.user_id
     WHERE cm.match_id = $1 AND cm.cycle = $2 AND cm.deleted_at IS NULL
     ORDER BY cm.created_at DESC
     LIMIT $3`,
    [matchId, cycle, limit],
  );
  return res.rows
    .reverse()
    .map((r) => ({
      id: r.id,
      matchId: r.match_id,
      cycle: Number(r.cycle),
      userId: r.user_id,
      userName: r.user_name,
      userAvatarUrl: r.user_avatar_url,
      text: r.text,
      createdAt: r.created_at.toISOString(),
    }));
}

export async function softDeleteChatMessage(
  matchId: string,
  messageId: string,
  adminId: string,
): Promise<{
  id: string;
  matchId: string;
  cycle: number;
  userId: string;
  userName: string;
  text: string;
} | null> {
  if (!UUID_RE.test(messageId) || !UUID_RE.test(adminId)) return null;
  const res = await pool.query<{
    id: string;
    match_id: string;
    cycle: number;
    user_id: string;
    user_name: string;
    text: string;
  }>(
    `UPDATE chat_messages
     SET deleted_at = NOW(), deleted_by = $3
     WHERE id = $2 AND match_id = $1 AND deleted_at IS NULL
     RETURNING id, match_id, cycle, user_id, user_name, text`,
    [matchId, messageId, adminId],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    matchId: row.match_id,
    cycle: Number(row.cycle),
    userId: row.user_id,
    userName: row.user_name,
    text: row.text,
  };
}

export interface DbModerationLogRow {
  id: string;
  match_id: string | null;
  cycle: number;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  message_id: string | null;
  message_text: string | null;
  action: ModerationAction;
  source: Exclude<ModerationSource, 'fallback'>;
  reason: string;
  confidence: number | null;
  actor_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: Date;
}

function mapModerationLogRow(r: DbModerationLogRow): ModerationLogDTO {
  const rawConf = r.confidence;
  const parsedConf =
    rawConf === null || rawConf === undefined ? null : Number(rawConf);
  const confidence =
    parsedConf !== null && Number.isFinite(parsedConf)
      ? Math.max(0, Math.min(1, parsedConf))
      : null;

  return {
    id: r.id,
    matchId: r.match_id,
    cycle: Number(r.cycle),
    userId: r.user_id,
    userName: r.user_name,
    userEmail: r.user_email,
    messageId: r.message_id,
    messageText: r.message_text,
    action: r.action,
    source: r.source,
    reason: typeof r.reason === 'string' && r.reason.trim().length > 0 ? r.reason : 'Flagged by moderation',
    confidence,
    actorId: r.actor_id,
    metadata: r.metadata ?? {},
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

export interface InsertModerationLogInput {
  matchId: string | null;
  cycle?: number;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  messageId?: string | null;
  messageText?: string | null;
  action: ModerationAction;
  source: Exclude<ModerationSource, 'fallback'>;
  reason: string;
  confidence?: number | null;
  actorId?: string | null;
  metadata?: Record<string, unknown>;
}

export async function insertModerationLog(
  input: InsertModerationLogInput,
): Promise<ModerationLogDTO> {
  const res = await pool.query<DbModerationLogRow>(
    `INSERT INTO moderation_logs (
       match_id, cycle, user_id, user_name, user_email,
       message_id, message_text, action, source, reason,
       confidence, actor_id, metadata
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
     RETURNING *`,
    [
      input.matchId,
      input.cycle ?? 1,
      input.userId ?? null,
      input.userName ?? null,
      input.userEmail ?? null,
      input.messageId ?? null,
      input.messageText ?? null,
      input.action,
      input.source,
      input.reason,
      input.confidence ?? null,
      input.actorId ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
  return mapModerationLogRow(res.rows[0]!);
}

export async function getModerationLogsForMatch(
  matchId: string,
  opts: {
    limit?: number;
    source?: string;
    action?: string;
    cycle?: number;
  } = {},
): Promise<{
  logs: ModerationLogDTO[];
  summary: {
    total: number;
    bySource: {
      prefilter: number;
      jev: number;
      gemini_fallback: number;
      admin: number;
    };
  };
}> {
  const limit = Math.min(500, Math.max(1, opts.limit ?? 100));
  const whereClauses: string[] = ['match_id = $1'];
  const params: unknown[] = [matchId];

  if (typeof opts.cycle === 'number' && Number.isFinite(opts.cycle)) {
    params.push(opts.cycle);
    whereClauses.push(`cycle = $${params.length}`);
  }
  if (opts.source) {
    params.push(opts.source);
    whereClauses.push(`source = $${params.length}`);
  }
  if (opts.action) {
    params.push(opts.action);
    whereClauses.push(`action = $${params.length}`);
  }

  const whereSql = whereClauses.join(' AND ');
  const listParams = [...params, limit];
  const logsRes = await pool.query<DbModerationLogRow>(
    `SELECT * FROM moderation_logs
     WHERE ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${listParams.length}`,
    listParams,
  );

  // Summary across all cycles (or requested cycle) for this match
  const summaryWhere =
    typeof opts.cycle === 'number' && Number.isFinite(opts.cycle)
      ? 'match_id = $1 AND cycle = $2'
      : 'match_id = $1';
  const summaryParams =
    typeof opts.cycle === 'number' && Number.isFinite(opts.cycle) ? [matchId, opts.cycle] : [matchId];

  const summaryRes = await pool.query<{
    total: string;
    prefilter: string;
    jev: string;
    gemini_fallback: string;
    admin: string;
  }>(
    `SELECT
       COUNT(*)::text AS total,
       COUNT(*) FILTER (WHERE source = 'prefilter')::text AS prefilter,
       COUNT(*) FILTER (WHERE source = 'jev')::text AS jev,
       COUNT(*) FILTER (WHERE source = 'gemini_fallback')::text AS gemini_fallback,
       COUNT(*) FILTER (WHERE source = 'admin')::text AS admin
     FROM moderation_logs
     WHERE ${summaryWhere}`,
    summaryParams,
  );

  const s = summaryRes.rows[0];
  return {
    logs: logsRes.rows.map(mapModerationLogRow),
    summary: {
      total: Number(s?.total ?? 0),
      bySource: {
        prefilter: Number(s?.prefilter ?? 0),
        jev: Number(s?.jev ?? 0),
        gemini_fallback: Number(s?.gemini_fallback ?? 0),
        admin: Number(s?.admin ?? 0),
      },
    },
  };
}

const ADMIN_USER_SELECT = `
  SELECT
    u.*,
    COALESCE((
      SELECT COUNT(*)::int
      FROM moderation_logs ml
      WHERE ml.user_id = u.id AND ml.action = 'blocked'
    ), 0) AS blocked_count
  FROM users u
`;

export async function getAdminUserById(userId: string): Promise<AdminUserDTO | null> {
  if (!UUID_RE.test(userId)) return null;
  const res = await pool.query<DbAdminUserRow>(`${ADMIN_USER_SELECT} WHERE u.id = $1`, [userId]);
  return res.rows[0] ? mapAdminUserRow(res.rows[0]) : null;
}

export async function banUserFromChat(
  userId: string,
  adminId: string,
  reason: string | null,
): Promise<AdminUserDTO | null> {
  if (!UUID_RE.test(userId) || !UUID_RE.test(adminId)) return null;
  const res = await pool.query<DbUserRow>(
    `UPDATE users
     SET is_chat_banned = TRUE,
         chat_banned_at = NOW(),
         chat_banned_reason = $2,
         chat_banned_by = $3
     WHERE id = $1
     RETURNING *`,
    [userId, reason, adminId],
  );
  if (!res.rows[0]) return null;
  return getAdminUserById(userId);
}

export async function unbanUserFromChat(userId: string): Promise<AdminUserDTO | null> {
  if (!UUID_RE.test(userId)) return null;
  const res = await pool.query<DbUserRow>(
    `UPDATE users
     SET is_chat_banned = FALSE,
         chat_banned_at = NULL,
         chat_banned_reason = NULL,
         chat_banned_by = NULL
     WHERE id = $1
     RETURNING *`,
    [userId],
  );
  if (!res.rows[0]) return null;
  return getAdminUserById(userId);
}

export async function listBannedUsers(): Promise<AdminUserDTO[]> {
  const res = await pool.query<DbAdminUserRow>(
    `${ADMIN_USER_SELECT}
     WHERE u.is_chat_banned = TRUE
     ORDER BY u.chat_banned_at DESC NULLS LAST, u.created_at DESC`,
  );
  return res.rows.map(mapAdminUserRow);
}

export async function listAdmins(): Promise<AdminUserDTO[]> {
  const res = await pool.query<DbAdminUserRow>(
    `${ADMIN_USER_SELECT}
     WHERE u.role = 'admin'
     ORDER BY u.created_at ASC`,
  );
  return res.rows.map(mapAdminUserRow);
}

export async function searchUsersForAdmin(query: string, limit = 10): Promise<AdminUserDTO[]> {
  const clampedLimit = Math.min(25, Math.max(1, limit));
  const trimmed = query.trim();
  if (!trimmed) {
    const res = await pool.query<DbAdminUserRow>(
      `${ADMIN_USER_SELECT}
       ORDER BY u.created_at DESC
       LIMIT $1`,
      [clampedLimit],
    );
    return res.rows.map(mapAdminUserRow);
  }

  const escaped = trimmed.replace(/[\\%_]/g, '\\$&');
  const pattern = `%${escaped}%`;
  const res = await pool.query<DbAdminUserRow>(
    `${ADMIN_USER_SELECT}
     WHERE u.email ILIKE $1 ESCAPE '\\' OR u.name ILIKE $1 ESCAPE '\\'
     ORDER BY (u.email ILIKE $2 ESCAPE '\\') DESC, u.created_at DESC
     LIMIT $3`,
    [pattern, `${escaped}%`, clampedLimit],
  );
  return res.rows.map(mapAdminUserRow);
}

export async function setUserRole(userId: string, role: Role): Promise<AdminUserDTO | null> {
  if (!UUID_RE.test(userId)) return null;
  const res = await pool.query<DbUserRow>(
    `UPDATE users SET role = $2 WHERE id = $1 RETURNING *`,
    [userId, role],
  );
  if (!res.rows[0]) return null;
  return getAdminUserById(userId);
}

export async function countAdmins(): Promise<number> {
  const res = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM users WHERE role = 'admin'",
  );
  return Number(res.rows[0]?.count ?? 0);
}

export async function countBannedUsers(): Promise<number> {
  const res = await pool.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM users WHERE is_chat_banned = TRUE',
  );
  return Number(res.rows[0]?.count ?? 0);
}

export async function getAdminModerationAndChatStats(): Promise<{
  moderationCounts: {
    prefilter: number;
    jev: number;
    gemini_fallback: number;
    admin: number;
  };
  bannedUsersCount: number;
  totalMessagesLastHour: number;
  blockedLastHour: number;
}> {
  const [modRes, banCount, chatHourRes, blockedHourRes] = await Promise.all([
    pool.query<{
      prefilter: string;
      jev: string;
      gemini_fallback: string;
      admin: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE source = 'prefilter')::text AS prefilter,
         COUNT(*) FILTER (WHERE source = 'jev')::text AS jev,
         COUNT(*) FILTER (WHERE source = 'gemini_fallback')::text AS gemini_fallback,
         COUNT(*) FILTER (WHERE source = 'admin')::text AS admin
       FROM moderation_logs`,
    ),
    countBannedUsers(),
    pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM chat_messages
       WHERE created_at >= NOW() - INTERVAL '1 hour' AND deleted_at IS NULL`,
    ),
    pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM moderation_logs
       WHERE action = 'blocked' AND created_at >= NOW() - INTERVAL '1 hour'`,
    ),
  ]);

  const m = modRes.rows[0];
  return {
    moderationCounts: {
      prefilter: Number(m?.prefilter ?? 0),
      jev: Number(m?.jev ?? 0),
      gemini_fallback: Number(m?.gemini_fallback ?? 0),
      admin: Number(m?.admin ?? 0),
    },
    bannedUsersCount: banCount,
    totalMessagesLastHour: Number(chatHourRes.rows[0]?.count ?? 0),
    blockedLastHour: Number(blockedHourRes.rows[0]?.count ?? 0),
  };
}

export async function upsertPushSubscription(
  userId: string | null,
  endpoint: string,
  p256dh: string,
  auth: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id),
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth`,
    [userId, endpoint, p256dh, auth],
  );
}

export async function getAllPushSubscriptions(): Promise<
  Array<{ endpoint: string; p256dh: string; auth: string }>
> {
  const res = await pool.query<{ endpoint: string; p256dh: string; auth: string }>(
    'SELECT endpoint, p256dh, auth FROM push_subscriptions',
  );
  return res.rows;
}

export async function deletePushSubscription(endpoint: string): Promise<number> {
  const res = await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
  return res.rowCount ?? 0;
}

export async function setMatchPaused(matchId: string, isPaused: boolean): Promise<void> {
  await pool.query(
    'UPDATE matches SET is_paused = $2, updated_at = NOW() WHERE id = $1',
    [matchId, isPaused],
  );
}

export async function getUserModerationLogs(
  userId: string,
  limit = 30,
): Promise<ModerationLogDTO[]> {
  if (!UUID_RE.test(userId)) return [];
  const res = await pool.query<DbModerationLogRow>(
    `SELECT * FROM moderation_logs
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return res.rows.map(mapModerationLogRow);
}

interface DbChatAppealRow {
  id: string;
  match_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  strike_count: number;
  admin_note: string | null;
  resolved_at: Date | null;
  created_at: Date;
}

export async function createChatAppeal(params: {
  matchId: string;
  userId: string;
  userName: string;
  userEmail: string;
  reason: string;
  strikeCount: number;
}): Promise<ChatAppealDTO> {
  const res = await pool.query<DbChatAppealRow>(
    `INSERT INTO chat_appeals (match_id, user_id, user_name, user_email, reason, strike_count)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      params.matchId,
      params.userId,
      params.userName,
      params.userEmail,
      params.reason,
      params.strikeCount,
    ],
  );
  const r = res.rows[0]!;
  const incidents = await getUserModerationLogs(r.user_id, 20);
  return {
    id: r.id,
    matchId: r.match_id,
    userId: r.user_id,
    userName: r.user_name,
    userEmail: r.user_email,
    reason: r.reason,
    status: r.status,
    strikeCount: Number(r.strike_count),
    adminNote: r.admin_note,
    createdAt: r.created_at.toISOString(),
    resolvedAt: r.resolved_at ? r.resolved_at.toISOString() : null,
    incidents,
  };
}

export async function listChatAppeals(
  status?: 'open' | 'resolved' | 'dismissed',
  limit = 50,
): Promise<ChatAppealDTO[]> {
  const res = status
    ? await pool.query<DbChatAppealRow>(
        `SELECT * FROM chat_appeals WHERE status = $1 ORDER BY created_at DESC LIMIT $2`,
        [status, limit],
      )
    : await pool.query<DbChatAppealRow>(
        `SELECT * FROM chat_appeals ORDER BY (status = 'open') DESC, created_at DESC LIMIT $1`,
        [limit],
      );
  return Promise.all(
    res.rows.map(async (r) => ({
      id: r.id,
      matchId: r.match_id,
      userId: r.user_id,
      userName: r.user_name,
      userEmail: r.user_email,
      reason: r.reason,
      status: r.status,
      strikeCount: Number(r.strike_count),
      adminNote: r.admin_note,
      createdAt: r.created_at.toISOString(),
      resolvedAt: r.resolved_at ? r.resolved_at.toISOString() : null,
      incidents: await getUserModerationLogs(r.user_id, 25),
    })),
  );
}

export async function resolveChatAppeal(params: {
  appealId: string;
  status: 'resolved' | 'dismissed';
  adminId: string;
  adminNote: string | null;
}): Promise<DbChatAppealRow | null> {
  if (!UUID_RE.test(params.appealId)) return null;
  const res = await pool.query<DbChatAppealRow>(
    `UPDATE chat_appeals
     SET status = $2,
         admin_note = $3,
         resolved_by = $4,
         resolved_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [params.appealId, params.status, params.adminNote, params.adminId],
  );
  return res.rows[0] ?? null;
}

export async function resolveOpenAppealsForUser(params: {
  userId: string;
  status: 'resolved' | 'dismissed';
  adminId: string;
  adminNote: string | null;
}): Promise<{ resolvedCount: number; matchIds: string[] }> {
  if (!UUID_RE.test(params.userId) || !UUID_RE.test(params.adminId)) {
    return { resolvedCount: 0, matchIds: [] };
  }
  const res = await pool.query<{ id: string; match_id: string }>(
    `UPDATE chat_appeals
     SET status = $2,
         admin_note = $3,
         resolved_by = $4,
         resolved_at = NOW()
     WHERE user_id = $1 AND status = 'open'
     RETURNING id, match_id`,
    [params.userId, params.status, params.adminNote, params.adminId],
  );
  const matchIds = [...new Set(res.rows.map((r) => r.match_id))];
  return { resolvedCount: res.rows.length, matchIds };
}
