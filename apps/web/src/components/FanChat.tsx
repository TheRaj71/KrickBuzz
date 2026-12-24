import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Ban, Clock, Flag, Send, ShieldAlert, Trash2, CheckCircle2 } from 'lucide-react';
import type { ChatMessageDTO, UserDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';

interface FanChatProps {
  matchId: string;
  messages: ChatMessageDTO[];
  user: UserDTO | null;
  token: string | null;
  cooldownSeconds?: number;
  onMessageSent: (msg: ChatMessageDTO) => void;
  onMessageDeleted?: (messageId: string) => void;
  onBanDetected?: (reason?: string) => void;
  onRequireAuth: () => void;
  compact?: boolean;
}

const SOURCE_LABELS: Record<string, string> = {
  prefilter: 'Local Filter',
  jev: 'J-Ai',
  gemini_fallback: 'G-Ai',
  fallback: 'G-Ai',
  admin: 'Admin',
};

const IMESSAGE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 30,
  mass: 0.75,
};

export function FanChat({
  matchId,
  messages,
  user,
  token,
  cooldownSeconds = 15,
  onMessageSent,
  onMessageDeleted,
  onBanDetected,
  onRequireAuth,
  compact = false,
}: FanChatProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingBubble, setPendingBubble] = useState<{ id: string; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [muteLeftSec, setMuteLeftSec] = useState(0);
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealNotice, setAppealNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState<{
    status?: number;
    text: string;
    source?: string;
    confidence?: number;
    strikeCount?: number;
  } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const isBanned = Boolean(user?.isChatBanned);
  const isMuted = muteLeftSec > 0;
  const isRestricted = isBanned || isMuted;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pendingBubble?.id]);

  // Ticking slow-mode cooldown timer
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const t = window.setTimeout(() => setCooldownLeft((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownLeft]);

  // Ticking temp-mute countdown timer
  useEffect(() => {
    if (muteLeftSec <= 0) return;
    const t = window.setTimeout(() => setMuteLeftSec((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [muteLeftSec]);

  useEffect(() => {
    if (!isBanned && error?.status === 403 && !isMuted) {
      setError(null);
    }
  }, [isBanned, isMuted, error?.status]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (isRestricted || cooldownLeft > 0) return;

    const trimmed = text.trim();
    if (!trimmed) return;

    // Immediately clear input box + show optimistic iMessage bubble during moderation check
    setText('');
    setSending(true);
    setError(null);
    const tempId = `pending-${Date.now()}`;
    setPendingBubble({ id: tempId, text: trimmed });

    try {
      const res = await api.sendChat(matchId, token, trimmed);
      setPendingBubble(null);
      onMessageSent({
        ...res.message,
        userAvatarUrl: res.message.userAvatarUrl ?? user.avatarUrl ?? null,
      });
      if (user.role !== 'admin' && cooldownSeconds > 0) {
        setCooldownLeft(cooldownSeconds);
      }
    } catch (err) {
      // Retract optimistic bubble cleanly so blocked profanity NEVER stays in chatroom
      setPendingBubble(null);

      if (err instanceof ApiError) {
        if (err.code === 'CHAT_BANNED' || err.banned) {
          onBanDetected?.(err.reason);
        }
        if (err.code === 'CHAT_MUTED' || err.muted) {
          if (err.retryAfterMs) {
            setMuteLeftSec(Math.ceil(err.retryAfterMs / 1000));
          } else {
            setMuteLeftSec(300);
          }
        }
        if (err.status === 429 && err.retryAfterMs) {
          setCooldownLeft(Math.max(1, Math.ceil(err.retryAfterMs / 1000)));
        }
        setError({
          status: err.status,
          text: err.message,
          source: err.sourceLabel ?? (err.source ? SOURCE_LABELS[err.source] : undefined),
          confidence: err.confidence,
          strikeCount: err.strikeCount,
        });
      } else {
        setError({ text: 'Failed to send message.' });
      }
    } finally {
      setSending(false);
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const trimmed = appealReason.trim();
    if (trimmed.length < 5) {
      setAppealNotice({ ok: false, text: 'Please enter at least 5 characters explaining your issue.' });
      return;
    }
    setAppealSubmitting(true);
    setAppealNotice(null);
    try {
      await api.submitChatAppeal(matchId, token, trimmed);
      setAppealReason('');
      setAppealOpen(false);
      setAppealNotice({
        ok: true,
        text: 'Issue submitted. Admins can review the full AI incident log and respond.',
      });
    } catch (err) {
      setAppealNotice({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Unable to submit issue.',
      });
    } finally {
      setAppealSubmitting(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!token || user?.role !== 'admin') return;
    setDeletingId(messageId);
    setError(null);
    try {
      await api.deleteAdminChatMessage(matchId, token, messageId);
      onMessageDeleted?.(messageId);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ status: err.status, text: err.message });
      } else {
        setError({ text: 'Failed to delete message.' });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const formatMuteTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <section
      className={cn(
        'flex flex-col rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden',
        compact ? 'h-[420px]' : 'min-h-[60dvh]',
      )}
    >
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-200">
            Fan Chat
          </h2>
          <p className="text-[10px] text-zinc-500">
            J-Ai &amp; G-Ai moderated
            {cooldownSeconds > 0 ? ` · ${cooldownSeconds}s cooldown` : ' · No slow mode'}
          </p>
        </div>
        <span className="rounded-full border border-white/[0.08] bg-[#1c222b] px-2 py-0.5 text-[10px] font-medium text-[#4285f4] tabular-nums">
          {messages.length} msgs
        </span>
      </div>

      {/* Banned / Muted Read-Only Banner + Raise Issue / Appeal Flow */}
      {isRestricted && (
        <div
          role="alert"
          data-testid="chat-banned-banner"
          className="border-b border-[#ef4444]/30 bg-[#ef4444]/10 px-4 py-3 text-xs text-[#fca5a5] space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <Ban className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold text-white">
                  {isBanned
                    ? 'Chat access restricted (Read-only)'
                    : `Temporarily muted (${formatMuteTime(muteLeftSec)} left)`}
                </p>
                <p className="text-[11px] text-[#fca5a5]/90 mt-0.5">
                  {isBanned
                    ? (user?.chatBannedReason
                        ? `Reason: ${user.chatBannedReason}`
                        : 'You can still read live chat while restricted.')
                    : 'Repeated moderation warnings triggered a short timeout. You can still read live messages.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAppealOpen((o) => !o)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.16] bg-white/[0.08] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              <Flag className="h-3 w-3" />
              Raise Issue
            </button>
          </div>

          {appealOpen && (
            <form onSubmit={handleSubmitAppeal} className="space-y-2 pt-1">
              <textarea
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                rows={2}
                maxLength={600}
                placeholder="Explain why you think this warning or block was a mistake..."
                className="w-full rounded-xl border border-white/[0.12] bg-[#0d1117] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-white/[0.25] focus:outline-none resize-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAppealOpen(false)}
                  className="rounded-lg px-2.5 py-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={appealSubmitting}
                  className="rounded-lg bg-white px-3 py-1 text-[11px] font-semibold text-[#090b0f] hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                >
                  {appealSubmitting ? 'Submitting...' : 'Submit to Admin'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {appealNotice && (
        <div
          className={cn(
            'mx-4 mt-2 flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px]',
            appealNotice.ok
              ? 'border-[#4285f4]/30 bg-[#4285f4]/10 text-[#8ab4f8]'
              : 'border-[#ef4444]/30 bg-[#ef4444]/10 text-[#fca5a5]',
          )}
        >
          {appealNotice.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{appealNotice.text}</span>
        </div>
      )}

      {/* Messages Feed with iMessage Spring Bubble Animations */}
      <div
        className={cn(
          'flex-1 space-y-2.5 overflow-y-auto px-4 py-3',
          compact ? 'max-h-[300px]' : 'max-h-[52dvh]',
        )}
      >
        {messages.length === 0 && !pendingBubble ? (
          <div className="py-12 text-center text-xs text-zinc-500">
            No messages yet. Start the match conversation.
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const isMe = Boolean(user && m.userId === user.id);
              const isAdmin = user?.role === 'admin';
              const avatarSrc = m.userAvatarUrl ?? (isMe ? user?.avatarUrl : null);

              return (
                <motion.div
                  key={m.id}
                  layout
                  initial={{ opacity: 0, y: 12, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88, transition: { duration: 0.16 } }}
                  transition={IMESSAGE_SPRING}
                  style={{ originX: isMe ? 1 : 0, originY: 1 }}
                  className={cn('flex items-end gap-2', isMe && 'flex-row-reverse')}
                >
                  <UserAvatar
                    name={m.userName}
                    avatarUrl={avatarSrc}
                    size="sm"
                    className={isMe ? 'border-[#4285f4]/40' : undefined}
                  />

                  <div
                    className={cn(
                      'max-w-[82%] rounded-2xl border px-3 py-2 text-xs',
                      isMe
                        ? 'rounded-br-sm border-[#4285f4]/35 bg-[#4285f4]/16 text-zinc-100'
                        : 'rounded-bl-sm border-white/[0.08] bg-[#161b22] text-zinc-200',
                    )}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={cn(
                            'truncate font-semibold',
                            isMe ? 'text-[#8ab4f8]' : 'text-zinc-300',
                          )}
                        >
                          {m.userName}
                        </span>
                        <span className="shrink-0 text-zinc-500 tabular-nums">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => void handleDeleteMessage(m.id)}
                          aria-label={`Remove message from ${m.userName}`}
                          title="Remove message"
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[#fca5a5]/80 hover:bg-[#ef4444]/20 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="leading-relaxed break-words">{m.text}</p>
                  </div>
                </motion.div>
              );
            })}

            {pendingBubble && (
              <motion.div
                key={pendingBubble.id}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.9 }}
                animate={{ opacity: 0.65, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 18, scale: 0.85, transition: { duration: 0.16 } }}
                transition={IMESSAGE_SPRING}
                style={{ originX: 1, originY: 1 }}
                className="flex flex-row-reverse items-end gap-2"
              >
                <UserAvatar
                  name={user?.name ?? 'Me'}
                  avatarUrl={user?.avatarUrl}
                  size="sm"
                  className="border-[#4285f4]/30"
                />
                <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-[#4285f4]/25 bg-[#4285f4]/10 px-3 py-2 text-xs text-zinc-200">
                  <p className="leading-relaxed break-words">{pendingBubble.text}</p>
                  <p className="mt-0.5 text-[9px] text-zinc-400">Checking with J-Ai / G-Ai...</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Warning / Error Banner */}
      {error && !isRestricted && (
        <div
          role="alert"
          className={cn(
            'mx-4 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs',
            error.status === 422
              ? 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]'
              : 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d]',
          )}
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <span>
              {error.status === 422 && <strong>Blocked: </strong>}
              {error.text}
            </span>
            {(error.source || typeof error.confidence === 'number') && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                {error.source && (
                  <span className="rounded-full border border-white/[0.12] bg-[#161b22] px-2 py-0.5 font-semibold text-zinc-100">
                    {error.source}
                  </span>
                )}
                {typeof error.confidence === 'number' && (
                  <span className="tabular-nums text-zinc-400">
                    {Math.round(error.confidence * 100)}% confidence
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-white/[0.06] bg-[#161b22]/60 px-3 py-2.5"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isRestricted}
          maxLength={400}
          placeholder={
            isRestricted
              ? 'Read-only mode — raise an issue above to appeal'
              : cooldownLeft > 0
                ? `Slow mode: wait ${cooldownLeft}s...`
                : user
                  ? 'Write a message...'
                  : 'Sign in to join fan chat...'
          }
          className="flex-1 rounded-xl border border-white/[0.10] bg-[#11141a] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-white/[0.25] focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isRestricted || sending || cooldownLeft > 0 || (user !== null && !text.trim())}
          aria-label={cooldownLeft > 0 ? `Wait ${cooldownLeft} seconds` : 'Send chat message'}
          className={cn(
            'flex h-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer tabular-nums',
            cooldownLeft > 0
              ? 'min-w-[44px] bg-[#1c222b] border border-white/[0.10] text-zinc-300 px-2'
              : 'w-9 bg-white text-[#090b0f] hover:bg-zinc-200',
          )}
        >
          {cooldownLeft > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {cooldownLeft}s
            </span>
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </form>
    </section>
  );
}
