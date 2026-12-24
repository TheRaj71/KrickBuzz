import type { ChatMessageDTO, ModerationSource } from '@krikbuzz/shared';
import type { AuthTokenPayload } from '../auth/jwt.js';
import { moderateChatMessage } from '../ai/moderation.js';
import { MATCH_CATALOG } from '../cricket/matchCatalog.js';
import {
  banUserFromChat,
  countBannedUsers,
  getMatchById,
  getUserBanStatus,
  getUserById,
  insertChatMessage,
  insertModerationLog,
} from '../db/queries.js';
import { resolveAvatarUrl } from '../lib/storage.js';
import {
  chatBannedUsersTotal,
  chatMessagesTotal,
  moderationConfidence,
  moderationDecisionsTotal,
  moderationDurationSeconds,
} from '../metrics/prometheus.js';
import { redis } from '../redis/client.js';
import { checkSlidingWindowRateLimit } from '../redis/rateLimit.js';
import { wsHub } from '../ws/hub.js';

export const CHAT_MAX_MESSAGES = 5;
export const CHAT_WINDOW_MS = 10_000;
export const DEFAULT_SLOW_MODE_SEC = 15;
export const MUTE_STRIKE_THRESHOLD = 3;
export const BAN_STRIKE_THRESHOLD = 5;
export const TEMP_MUTE_SEC = 300; // 5 minutes
export const STRIKE_TTL_SEC = 24 * 3600; // 24 hours

export type ChatErrorCode =
  | 'MATCH_NOT_FOUND'
  | 'AUTH_REQUIRED'
  | 'CHAT_BANNED'
  | 'CHAT_MUTED'
  | 'COOLDOWN_ACTIVE'
  | 'RATE_LIMITED'
  | 'MODERATION_BLOCKED';

export interface ChatSubmissionErrorExtra {
  retryAfterMs?: number;
  source?: ModerationSource;
  confidence?: number;
  reason?: string | null;
  strikeCount?: number;
  muted?: boolean;
  banned?: boolean;
}

export class ChatSubmissionError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ChatErrorCode,
    message: string,
    public readonly extra?: ChatSubmissionErrorExtra,
  ) {
    super(message);
    this.name = 'ChatSubmissionError';
  }
}

export function formatModerationSourceLabel(source: ModerationSource): string {
  if (source === 'jev') return 'J-Ai';
  if (source === 'gemini_fallback' || source === 'fallback') return 'G-Ai';
  if (source === 'prefilter') return 'Local Filter';
  return 'Admin';
}

export async function getMatchChatCooldown(matchId: string): Promise<number> {
  try {
    const raw = await redis.get(`chat:cfg:cooldown:${matchId}`);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 120) return parsed;
    }
  } catch {
    // Fall through to default
  }
  // Catalog/showcase matches default to 15s slow mode; ad-hoc matches (e.g. contract tests) start at 0s
  return matchId in MATCH_CATALOG ? DEFAULT_SLOW_MODE_SEC : 0;
}

export async function setMatchChatCooldown(
  matchId: string,
  cooldownSeconds: number,
): Promise<number> {
  const clamped = Math.max(0, Math.min(120, Math.round(cooldownSeconds)));
  await redis.set(`chat:cfg:cooldown:${matchId}`, String(clamped));
  await wsHub.publish(matchId, {
    type: 'chat_config',
    matchId,
    cooldownSeconds: clamped,
  });
  return clamped;
}

export async function getUserStrikeCount(matchId: string, userId: string): Promise<number> {
  try {
    const raw = await redis.get(`chat:strikes:${matchId}:${userId}`);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export async function getUserMuteRemainingMs(matchId: string, userId: string): Promise<number> {
  try {
    const ttl = await redis.pttl(`chat:mute:${matchId}:${userId}`);
    return ttl > 0 ? ttl : 0;
  } catch {
    return 0;
  }
}

export async function clearUserChatRestrictions(matchId: string, userId: string): Promise<void> {
  await Promise.all([
    redis.del(`chat:strikes:${matchId}:${userId}`).catch(() => {}),
    redis.del(`chat:mute:${matchId}:${userId}`).catch(() => {}),
    redis.del(`chat:cd:${matchId}:${userId}`).catch(() => {}),
  ]);
}

/**
 * Shared pre-broadcast chat pipeline used by both HTTP `POST /api/matches/:id/chat`
 * and WebSocket `{ type: 'chat', text }`.
 *
 * 1. Match check (404)
 * 2. Chat ban check FIRST (403 CHAT_BANNED)
 * 3. Temporary strike mute check (403 CHAT_MUTED)
 * 4. Distributed sliding-window rate limit (429 RATE_LIMITED)
 * 5. Per-match slow-mode cooldown (429 COOLDOWN_ACTIVE — fans only)
 * 6. Tiered pre-broadcast moderation (Local Filter -> J-Ai -> G-Ai)
 *    - Blocked -> NEVER enters chat! Increments strike counter:
 *      1-2: warning (422), 3-4: auto 5-min mute (403), 5+: auto chat ban (403)
 * 7. Persist + resolve real avatar URL + WS broadcast
 */
export async function submitChatMessage(
  matchId: string,
  user: AuthTokenPayload,
  text: string,
): Promise<ChatMessageDTO> {
  const match = await getMatchById(matchId);
  if (!match) {
    throw new ChatSubmissionError(404, 'MATCH_NOT_FOUND', 'Match not found');
  }

  const banStatus = await getUserBanStatus(user.sub);
  if (!banStatus.exists) {
    throw new ChatSubmissionError(
      401,
      'AUTH_REQUIRED',
      'Session user not found; please log in again.',
    );
  }
  if (banStatus.isChatBanned) {
    chatMessagesTotal.inc({ match_id: match.id, status: 'banned' });
    throw new ChatSubmissionError(403, 'CHAT_BANNED', 'You are banned from chat.', {
      reason: banStatus.reason,
      banned: true,
    });
  }

  const muteRemainingMs = await getUserMuteRemainingMs(match.id, user.sub);
  if (muteRemainingMs > 0) {
    const mins = Math.max(1, Math.ceil(muteRemainingMs / 60_000));
    chatMessagesTotal.inc({ match_id: match.id, status: 'banned' });
    throw new ChatSubmissionError(
      403,
      'CHAT_MUTED',
      `Temporarily muted after repeated warnings (${mins}m remaining). You can raise an issue with admins.`,
      { retryAfterMs: muteRemainingMs, muted: true },
    );
  }

  // Sliding-window burst protection (always enforced)
  const rl = await checkSlidingWindowRateLimit(
    `rl:chat:${match.id}:${user.sub}`,
    CHAT_MAX_MESSAGES,
    CHAT_WINDOW_MS,
  );
  if (!rl.allowed) {
    chatMessagesTotal.inc({ match_id: match.id, status: 'rate_limited' });
    const retrySec = Math.max(1, Math.ceil(rl.retryAfterMs / 1000));
    throw new ChatSubmissionError(
      429,
      'RATE_LIMITED',
      `Rate limit exceeded: max ${CHAT_MAX_MESSAGES} messages per 10 seconds. Try again in ${retrySec}s.`,
      { retryAfterMs: rl.retryAfterMs },
    );
  }

  // Per-match configurable slow-mode cooldown (fans only; default 15s on showcase matches)
  const cooldownSec = user.role === 'admin' ? 0 : await getMatchChatCooldown(match.id);
  if (cooldownSec > 0) {
    const cdKey = `chat:cd:${match.id}:${user.sub}`;
    const ttlMs = await redis.pttl(cdKey).catch(() => -2);
    if (ttlMs > 0) {
      const waitSec = Math.max(1, Math.ceil(ttlMs / 1000));
      throw new ChatSubmissionError(
        429,
        'COOLDOWN_ACTIVE',
        `Slow mode active — please wait ${waitSec}s before sending again.`,
        { retryAfterMs: ttlMs },
      );
    }
  }

  // Tiered pre-broadcast moderation (Tier 1 Local -> Tier 2 J-Ai -> Tier 3 G-Ai)
  const startNs = process.hrtime.bigint();
  const moderation = await moderateChatMessage(text);
  const durationSec = Number(process.hrtime.bigint() - startNs) / 1e9;
  const outcome = moderation.allowed ? 'allowed' : 'blocked';

  moderationDurationSeconds.observe({ tier: moderation.source }, durationSec);
  moderationDecisionsTotal.inc({
    tier: moderation.source,
    outcome,
    match_id: match.id,
  });
  moderationConfidence.observe({ tier: moderation.source, outcome }, moderation.confidence);

  if (!moderation.allowed) {
    const logSource = moderation.source === 'fallback' ? 'gemini_fallback' : moderation.source;
    const sourceLabel = formatModerationSourceLabel(moderation.source);
    const strikeKey = `chat:strikes:${match.id}:${user.sub}`;
    const strikeCount = await redis.incr(strikeKey).catch(() => 1);
    if (strikeCount === 1) {
      await redis.expire(strikeKey, STRIKE_TTL_SEC).catch(() => {});
    }

    await insertModerationLog({
      matchId: match.id,
      cycle: Number(match.cycle),
      userId: user.sub,
      userName: user.name,
      userEmail: user.email,
      messageId: null,
      messageText: text,
      action: 'blocked',
      source: logSource,
      reason: moderation.reason ?? `Blocked by ${sourceLabel} moderation.`,
      confidence: moderation.confidence,
      actorId: null,
      metadata: {
        ...(moderation.metadata ?? {}),
        strikeCount,
        displaySource: sourceLabel,
      },
    });

    chatMessagesTotal.inc({ match_id: match.id, status: 'blocked' });

    // Auto-ban on 5+ strikes (fans only — never auto-ban admins)
    if (user.role !== 'admin' && strikeCount >= BAN_STRIKE_THRESHOLD) {
      const banReason = `Auto-banned after ${strikeCount} moderation strikes (last trigger: ${sourceLabel})`;
      await banUserFromChat(user.sub, user.sub, banReason).catch(() => {});
      await insertModerationLog({
        matchId: match.id,
        cycle: Number(match.cycle),
        userId: user.sub,
        userName: user.name,
        userEmail: user.email,
        action: 'banned',
        source: logSource,
        reason: banReason,
        confidence: moderation.confidence,
        actorId: null,
        metadata: { autoAction: 'ban', strikeCount, displaySource: sourceLabel },
      });
      chatBannedUsersTotal.set(await countBannedUsers().catch(() => 0));
      await wsHub.publish(match.id, {
        type: 'user_ban_updated',
        matchId: match.id,
        userId: user.sub,
        isChatBanned: true,
      });
      throw new ChatSubmissionError(
        403,
        'CHAT_BANNED',
        `You have been auto-banned from chat after ${strikeCount} warnings (${sourceLabel}). Raise an issue below to appeal.`,
        {
          source: moderation.source,
          confidence: moderation.confidence,
          strikeCount,
          banned: true,
          reason: banReason,
        },
      );
    }

    // Auto temporary timeout on 3-4 strikes (5 minutes)
    if (user.role !== 'admin' && strikeCount >= MUTE_STRIKE_THRESHOLD) {
      await redis.set(`chat:mute:${match.id}:${user.sub}`, '1', 'EX', TEMP_MUTE_SEC).catch(() => {});
      const muteMs = TEMP_MUTE_SEC * 1000;
      throw new ChatSubmissionError(
        403,
        'CHAT_MUTED',
        `Warning ${strikeCount}: muted for 5 minutes after repeated violations (${sourceLabel}). Raise an issue if you think this was a mistake.`,
        {
          source: moderation.source,
          confidence: moderation.confidence,
          strikeCount,
          retryAfterMs: muteMs,
          muted: true,
          reason: moderation.reason ?? `Blocked by ${sourceLabel}`,
        },
      );
    }

    throw new ChatSubmissionError(
      422,
      'MODERATION_BLOCKED',
      `Warning ${strikeCount}/${MUTE_STRIKE_THRESHOLD}: ${moderation.reason ?? 'Message blocked.'}`,
      {
        source: moderation.source,
        confidence: moderation.confidence,
        strikeCount,
      },
    );
  }

  try {
    const dbUser = await getUserById(user.sub);
    const resolvedAvatar = await resolveAvatarUrl(dbUser?.avatar_url);

    const inserted = await insertChatMessage(
      match.id,
      match.cycle,
      user.sub,
      user.name,
      text,
    );
    const message: ChatMessageDTO = {
      ...inserted,
      userAvatarUrl: resolvedAvatar,
    };

    // Start slow-mode cooldown ONLY after a message is successfully posted
    if (cooldownSec > 0) {
      await redis.set(`chat:cd:${match.id}:${user.sub}`, '1', 'EX', cooldownSec).catch(() => {});
    }

    chatMessagesTotal.inc({ match_id: match.id, status: 'allowed' });

    await wsHub.publish(match.id, {
      type: 'chat',
      matchId: match.id,
      cycle: Number(match.cycle),
      message,
    });

    return message;
  } catch (err: unknown) {
    if ((err as { code?: string }).code === '23503') {
      throw new ChatSubmissionError(
        401,
        'AUTH_REQUIRED',
        'Session user not found; please log in again.',
      );
    }
    throw err;
  }
}

export const processChatSubmission = submitChatMessage;
