import type { ChatMessageDTO, ModerationSource } from '@krikbuzz/shared';
import type { AuthTokenPayload } from '../auth/jwt.js';
import { moderateChatMessage } from '../ai/moderation.js';
import {
  getMatchById,
  getUserBanStatus,
  insertChatMessage,
  insertModerationLog,
} from '../db/queries.js';
import {
  chatMessagesTotal,
  moderationConfidence,
  moderationDecisionsTotal,
  moderationDurationSeconds,
} from '../metrics/prometheus.js';
import { checkSlidingWindowRateLimit } from '../redis/rateLimit.js';
import { wsHub } from '../ws/hub.js';

export const CHAT_MAX_MESSAGES = 5;
export const CHAT_WINDOW_MS = 10_000;

export type ChatErrorCode =
  | 'MATCH_NOT_FOUND'
  | 'AUTH_REQUIRED'
  | 'CHAT_BANNED'
  | 'RATE_LIMITED'
  | 'MODERATION_BLOCKED';

export interface ChatSubmissionErrorExtra {
  retryAfterMs?: number;
  source?: ModerationSource;
  confidence?: number;
  reason?: string | null;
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

/**
 * Shared pre-broadcast chat pipeline used by both HTTP `POST /api/matches/:id/chat`
 * and WebSocket `{ type: 'chat', text }`.
 *
 * Pipeline order:
 * 1. Match check (404)
 * 2. Chat ban check FIRST (403 CHAT_BANNED — incurs zero rate-limit or AI cost)
 * 3. Distributed sliding-window rate limit (429 RATE_LIMITED)
 * 4. Tiered pre-broadcast moderation (422 MODERATION_BLOCKED, logged to moderation_logs)
 * 5. Persist to chat_messages + WS broadcast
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

  // Check ban status BEFORE rate limit and AI moderation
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
    });
  }

  // Distributed Redis sliding-window rate limit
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

  // Tiered pre-broadcast moderation (Tier 1 pre-filter -> Tier 2 Jev -> Tier 3 Gemini fallback)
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
      reason: moderation.reason ?? 'Message blocked by AI moderation.',
      confidence: moderation.confidence,
      actorId: null,
      metadata: moderation.metadata ?? {},
    });

    chatMessagesTotal.inc({ match_id: match.id, status: 'blocked' });
    throw new ChatSubmissionError(
      422,
      'MODERATION_BLOCKED',
      moderation.reason ?? 'Message blocked by AI moderation.',
      {
        source: moderation.source,
        confidence: moderation.confidence,
      },
    );
  }

  try {
    const message = await insertChatMessage(
      match.id,
      match.cycle,
      user.sub,
      user.name,
      text,
    );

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
