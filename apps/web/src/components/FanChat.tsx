import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  AtSign,
  Ban,
  CheckCircle2,
  Flag,
  Flame,
  Loader2,
  MessageSquare,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Target,
  Timer,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { ChatMessageDTO, UserDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { UserAvatar } from '@/components/UserAvatar';
import GlassSurface from '@/components/GlassSurface';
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

const QUICK_CHEERS: Array<{ id: string; label: string; icon: typeof Flame }> = [
  { id: 'shot', label: 'What a shot!', icon: Flame },
  { id: 'wicket', label: 'Need a wicket', icon: Target },
  { id: 'over', label: 'Great over', icon: Zap },
  { id: 'hit', label: 'Massive hit', icon: Trophy },
  { id: 'line', label: 'Tight line', icon: Shield },
];

const IMESSAGE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 31,
  mass: 0.72,
};

const GROUP_WINDOW_MS = 2 * 60 * 1000;
const DIVIDER_WINDOW_MS = 15 * 60 * 1000;
const SCROLL_BOTTOM_THRESHOLD = 88;

const RING_SIZE = 36;
const RING_STROKE = 2.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatShortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDividerLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) return time;
  const day = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${day} · ${time}`;
}

function formatMuteTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function renderMessageWithMentions(
  body: string,
  isMe: boolean,
  knownNames: string[],
) {
  const escaped = knownNames
    .filter((n) => n.trim().length > 0)
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern =
    escaped.length > 0
      ? new RegExp(`(@(?:${escaped.join('|')}|[A-Za-z0-9_.-]+))`, 'gi')
      : /(@[A-Za-z0-9_.-]+)/g;
  const parts = body.split(pattern);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={idx}
          className={cn(
            'rounded-md px-1 py-0.5 font-medium',
            isMe
              ? 'bg-white/[0.14] text-white'
              : 'bg-[#4285f4]/16 text-[#8ab4f8]',
          )}
        >
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

interface DecoratedMessage {
  msg: ChatMessageDTO;
  isMe: boolean;
  isGroupStart: boolean;
  isGroupEnd: boolean;
  showDivider: boolean;
  mentionsMe: boolean;
}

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
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<{
    status?: number;
    text: string;
    source?: string;
    confidence?: number;
    strikeCount?: number;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isAtBottomRef = useRef(true);
  const prevMsgCountRef = useRef(messages.length);

  const isBanned = Boolean(user?.isChatBanned);
  const isMuted = muteLeftSec > 0;
  const isRestricted = isBanned || isMuted;

  const knownNames = useMemo(() => {
    const names = new Set<string>();
    for (const m of messages) {
      if (m.userName?.trim()) names.add(m.userName.trim());
    }
    if (user?.name?.trim()) names.add(user.name.trim());
    return Array.from(names);
  }, [messages, user?.name]);

  const decoratedMessages = useMemo<DecoratedMessage[]>(() => {
    const myNameLower = user?.name?.trim().toLowerCase() ?? '';
    return messages.map((msg, idx) => {
      const prev = idx > 0 ? messages[idx - 1] ?? null : null;
      const next = idx < messages.length - 1 ? messages[idx + 1] ?? null : null;
      const currMs = new Date(msg.createdAt).getTime();
      const prevMs = prev ? new Date(prev.createdAt).getTime() : 0;
      const nextMs = next ? new Date(next.createdAt).getTime() : 0;

      const showDivider =
        !prev || Math.abs(currMs - prevMs) >= DIVIDER_WINDOW_MS;

      const sameAsPrev =
        !showDivider &&
        prev !== null &&
        prev.userId === msg.userId &&
        Math.abs(currMs - prevMs) <= GROUP_WINDOW_MS;

      const sameAsNext =
        next !== null &&
        next.userId === msg.userId &&
        Math.abs(nextMs - currMs) <= GROUP_WINDOW_MS &&
        Math.abs(nextMs - currMs) < DIVIDER_WINDOW_MS;

      const isMe = Boolean(user && msg.userId === user.id);
      const mentionsMe =
        Boolean(myNameLower) &&
        !isMe &&
        msg.text.toLowerCase().includes(`@${myNameLower}`);

      return {
        msg,
        isMe,
        isGroupStart: !sameAsPrev,
        isGroupEnd: !sameAsNext,
        showDivider,
        mentionsMe,
      };
    });
  }, [messages, user]);

  const scrollToLatest = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
    }
    setUnreadCount(0);
    setIsAtBottom(true);
    isAtBottomRef.current = true;
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < SCROLL_BOTTOM_THRESHOLD;
    isAtBottomRef.current = nearBottom;
    setIsAtBottom(nearBottom);
    if (nearBottom) {
      setUnreadCount(0);
    }
  };

  // Auto-scroll when pinned to bottom; track unread count when user scrolled up
  useEffect(() => {
    const added = messages.length - prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;

    if (added > 0) {
      if (isAtBottomRef.current) {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        setUnreadCount((c) => c + added);
      }
    }
  }, [messages.length]);

  useEffect(() => {
    if (pendingBubble?.id) {
      scrollToLatest('smooth');
    }
  }, [pendingBubble?.id]);

  // Initial scroll to latest on match switch
  useEffect(() => {
    setUnreadCount(0);
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    const id = window.requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
    return () => window.cancelAnimationFrame(id);
  }, [matchId]);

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

  const handleInsertMention = (targetName: string) => {
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (isRestricted) return;
    const tag = `@${targetName} `;
    setText((prev) => {
      if (prev.toLowerCase().includes(`@${targetName.toLowerCase()}`)) {
        return prev;
      }
      return prev.length === 0 ? tag : `${prev.trimEnd()} ${tag}`;
    });
    inputRef.current?.focus();
  };

  const handleCheerChip = (phrase: string) => {
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (isRestricted) return;
    setText(phrase);
    inputRef.current?.focus();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (isRestricted || cooldownLeft > 0) return;

    const trimmed = text.trim();
    if (!trimmed) return;

    // Immediately clear input + display optimistic spring bubble during moderation check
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
      // Smoothly retract optimistic bubble so blocked content never remains visible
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
      setAppealNotice({
        ok: false,
        text: 'Please enter at least 5 characters explaining your issue.',
      });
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
        text: 'Issue submitted. Admins can review the AI incident log and respond.',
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

  const cooldownProgress =
    cooldownLeft > 0 && cooldownSeconds > 0
      ? Math.min(1, cooldownLeft / cooldownSeconds)
      : 0;
  const ringOffset = RING_CIRCUMFERENCE * (1 - cooldownProgress);

  const canSend =
    !isRestricted &&
    !sending &&
    cooldownLeft <= 0 &&
    (user === null || text.trim().length > 0);

  return (
    <section
      aria-label="Live stadium fan chat"
      className={cn(
        'relative flex flex-col overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#0b0e14]',
        compact ? 'h-[490px]' : 'h-[min(74dvh,700px)] min-h-[520px]',
      )}
    >
      {/* Liquid Glass #1: Floating Room Header Bar (no opaque bg so WebGL2 shader refracts live chat) */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-20">
        <GlassSurface
          width="100%"
          height={compact ? 48 : 54}
          borderRadius={18}
          tint="#121824"
          tintOpacity={0.2}
          frost={8}
          refraction={0.92}
          depth={16}
          zoom={1.03}
          dispersion={0.18}
          saturation={1.25}
          brightness={1.05}
          shine={1.2}
          lightAngle={315}
          shadow={0.38}
          interactive={false}
          followPointer
          adaptive={false}
          intro={false}
          className="pointer-events-auto w-full"
        >
          <div
            className={cn(
              'flex h-full w-full items-center justify-between gap-2 border border-white/[0.09] rounded-[18px]',
              compact ? 'px-3' : 'px-4',
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                <span className="h-2 w-2 rounded-full bg-[#4285f4]" />
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4285f4]/50" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-[13.5px] font-semibold tracking-tight text-white">
                    {compact ? 'Fan Room' : 'Stadium Fan Room'}
                  </h2>
                  {!compact && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#4285f4]/30 bg-[#4285f4]/14 px-2 py-0.5 text-[11px] font-medium text-[#8ab4f8]">
                      <ShieldCheck className="h-3 w-3" />
                      J-Ai · G-Ai
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {cooldownSeconds > 0 && (
                <span
                  title={`Slow mode: ${cooldownSeconds} seconds between messages`}
                  className="inline-flex items-center gap-1 rounded-full border border-white/[0.10] bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-zinc-200 tabular-nums"
                >
                  <Timer className="h-3 w-3 text-[#8ab4f8]" />
                  {cooldownSeconds}s
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full border border-[#4285f4]/30 bg-[#4285f4]/16 px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                {messages.length}
                {!compact && <span className="font-normal text-[#8ab4f8]">msgs</span>}
              </span>
            </div>
          </div>
        </GlassSurface>
      </div>

      {/* Scrollable Feed Wrapper (anchors floating Jump to Latest pill above alerts & composer) */}
      <div className="relative flex min-h-0 flex-1 flex-col">
      {/* Scrollable Live Message Feed (starts below header so bubbles glide underneath Liquid Glass) */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={cn(
          'flex-1 overflow-y-auto overscroll-contain',
          compact ? 'px-3 pt-[68px] pb-4' : 'px-4 sm:px-5 pt-[76px] pb-5',
        )}
      >
        {/* Banned / Muted Read-Only Banner + Raise Issue Appeal Flow */}
        {isRestricted && (
          <div
            role="alert"
            data-testid="chat-banned-banner"
            className="mb-4 rounded-2xl border border-[#ef4444]/35 bg-[#ef4444]/10 p-3.5 text-[13px] text-[#fca5a5] space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/15 text-[#fca5a5]">
                  <Ban className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-white leading-snug">
                    {isBanned
                      ? 'Chat access restricted (Read-only)'
                      : `Temporarily muted · ${formatMuteTime(muteLeftSec)} left`}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#fca5a5]/95">
                    {isBanned
                      ? user?.chatBannedReason
                        ? `Reason: ${user.chatBannedReason}`
                        : 'You can keep following live chat messages while your account is restricted.'
                      : 'Repeated moderation warnings triggered a short timeout. Live messages stay visible.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAppealOpen((o) => !o)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.18] bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/[0.16] transition-colors cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                Raise Issue
              </button>
            </div>

            {appealOpen && (
              <form
                onSubmit={handleSubmitAppeal}
                className="space-y-2.5 border-t border-[#ef4444]/20 pt-3"
              >
                <textarea
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  rows={2}
                  maxLength={600}
                  placeholder="Explain why you believe this restriction or warning was a mistake..."
                  className="w-full rounded-xl border border-white/[0.14] bg-[#0b0e14] px-3 py-2 text-[13px] leading-relaxed text-white placeholder:text-zinc-500 focus:border-[#4285f4]/60 focus:outline-none resize-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAppealOpen(false)}
                    className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={appealSubmitting}
                    className="rounded-lg bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#0b0e14] hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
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
              'mb-3 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[12px]',
              appealNotice.ok
                ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
                : 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]',
            )}
          >
            {appealNotice.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span className="leading-snug">{appealNotice.text}</span>
          </div>
        )}

        {/* Compact mode subtle moderation footer line */}
        {compact && (
          <div className="mb-3 flex items-center justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.06] bg-[#121722] px-2.5 py-1 text-[11px] text-zinc-400">
              <ShieldCheck className="h-3 w-3 text-[#8ab4f8]" />
              Protected by J-Ai &amp; G-Ai
            </span>
          </div>
        )}

        {decoratedMessages.length === 0 && !pendingBubble ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[#4285f4]/25 bg-[#4285f4]/12 text-[#8ab4f8]">
              <MessageSquare className="h-5 w-5" />
            </span>
            <p className="text-[13.5px] font-semibold text-zinc-200">
              Quiet in the stands
            </p>
            <p className="mt-1 max-w-[240px] text-[12px] leading-relaxed text-zinc-400">
              Tap a quick cheer below or share your take on this over.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {decoratedMessages.map(({ msg: m, isMe, isGroupStart, isGroupEnd, showDivider, mentionsMe }) => {
              const isViewerAdmin = user?.role === 'admin';
              const isAuthorMeAdmin = isMe && isViewerAdmin;
              const avatarSrc = m.userAvatarUrl ?? (isMe ? user?.avatarUrl : null);

              return (
                <Fragment key={m.id}>
                  {showDivider && (
                    <div className="my-4 flex items-center gap-3 first:mt-1">
                      <span className="h-px flex-1 bg-white/[0.07]" />
                      <span className="shrink-0 text-[11px] font-medium text-zinc-500 tabular-nums">
                        {formatDividerLabel(m.createdAt)}
                      </span>
                      <span className="h-px flex-1 bg-white/[0.07]" />
                    </div>
                  )}

                  <motion.div
                    layout="position"
                    initial={{ opacity: 0, y: 12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
                    transition={IMESSAGE_SPRING}
                    style={{ originX: isMe ? 1 : 0, originY: 1 }}
                    className={cn(
                      'group relative flex items-start gap-2.5',
                      isMe ? 'justify-end' : 'justify-start',
                      isGroupStart ? 'mt-3.5 first:mt-0' : 'mt-1',
                    )}
                  >
                    {/* Others: real avatar on group start, aligned gutter on continuations */}
                    {!isMe && (
                      <div className="w-8 shrink-0 pt-0.5">
                        {isGroupStart ? (
                          <UserAvatar
                            name={m.userName}
                            avatarUrl={avatarSrc}
                            size="sm"
                            className={mentionsMe ? 'border-[#4285f4]/60' : 'border-white/[0.14]'}
                          />
                        ) : (
                          <span className="mt-1.5 hidden text-right text-[11px] text-zinc-500 tabular-nums group-hover:block leading-none">
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false,
                            })}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Message column */}
                    <div
                      className={cn(
                        'min-w-0 flex flex-col',
                        isMe ? 'items-end max-w-[82%]' : 'items-start max-w-[84%]',
                      )}
                    >
                      {/* Group Header */}
                      {isGroupStart && (
                        <div
                          className={cn(
                            'mb-1 flex items-center gap-2',
                            isMe ? 'flex-row-reverse pr-1' : 'pl-1',
                          )}
                        >
                          <span
                            className={cn(
                              'truncate text-[12px] font-semibold',
                              isMe ? 'text-[#8ab4f8]' : 'text-zinc-200',
                            )}
                          >
                            {isMe ? 'You' : m.userName}
                          </span>
                          {isAuthorMeAdmin && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#4285f4]/40 bg-[#4285f4]/16 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#8ab4f8] leading-none">
                              <Shield className="h-2.5 w-2.5" />
                              Admin
                            </span>
                          )}
                          <span className="shrink-0 text-[11px] text-zinc-500 tabular-nums">
                            {formatShortTime(m.createdAt)}
                          </span>
                        </div>
                      )}

                      <div
                        className={cn(
                          'flex items-center gap-1.5',
                          isMe ? 'flex-row-reverse' : 'flex-row',
                        )}
                      >
                        {isMe ? (
                          /* Self: Crisp Apple-Messages Gemini-blue right-aligned grouped bubble */
                          <div
                            className={cn(
                              'border border-[#4285f4]/40 bg-[#4285f4]/20 px-3.5 py-2 text-[13.5px] leading-[1.48] text-[#f3f7ff] break-words',
                              isGroupStart && isGroupEnd && 'rounded-[18px] rounded-tr-md',
                              isGroupStart && !isGroupEnd && 'rounded-[18px] rounded-br-md rounded-tr-md',
                              !isGroupStart && !isGroupEnd && 'rounded-[18px] rounded-r-md',
                              !isGroupStart && isGroupEnd && 'rounded-[18px] rounded-tr-md rounded-br-md',
                            )}
                          >
                            {renderMessageWithMentions(m.text, true, knownNames)}
                          </div>
                        ) : (
                          /* Others: Distinct broadcast left-rail style (not generic pill soup) */
                          <div
                            className={cn(
                              'border-l-2 px-3 py-1.5 text-[13.5px] leading-[1.48] text-zinc-100 break-words transition-colors',
                              mentionsMe
                                ? 'border-l-[#4285f4] bg-[#4285f4]/12 rounded-r-xl rounded-l-[3px]'
                                : isGroupStart
                                  ? 'border-l-white/[0.18] bg-[#131822] hover:bg-[#171d29] rounded-r-xl rounded-l-[3px]'
                                  : 'border-l-white/[0.09] bg-[#0f131b] hover:bg-[#151b26] rounded-r-xl rounded-l-[3px]',
                            )}
                          >
                            {renderMessageWithMentions(m.text, false, knownNames)}
                          </div>
                        )}

                        {/* Hover Actions: @mention reply + admin remove */}
                        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                          {!isMe && !isRestricted && (
                            <button
                              type="button"
                              onClick={() => handleInsertMention(m.userName)}
                              aria-label={`Mention @${m.userName}`}
                              title={`Reply to @${m.userName}`}
                              className="inline-flex h-7 items-center gap-1 rounded-full border border-white/[0.10] bg-[#151b26] px-2 text-[11px] font-medium text-zinc-300 hover:border-[#4285f4]/50 hover:bg-[#4285f4]/16 hover:text-white transition-colors cursor-pointer"
                            >
                              <AtSign className="h-3 w-3" />
                              {!compact && <span>Reply</span>}
                            </button>
                          )}
                          {isViewerAdmin && (
                            <button
                              type="button"
                              disabled={deletingId === m.id}
                              onClick={() => void handleDeleteMessage(m.id)}
                              aria-label={`Remove message from ${m.userName}`}
                              title="Remove message"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.10] bg-[#151b26] text-[#fca5a5] hover:border-[#ef4444]/50 hover:bg-[#ef4444]/20 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Self avatar only on group start when room is wide */}
                    {isMe && !compact && (
                      <div className="w-8 shrink-0 pt-0.5">
                        {isGroupStart && (
                          <UserAvatar
                            name={user?.name ?? m.userName}
                            avatarUrl={avatarSrc}
                            size="sm"
                            className="border-[#4285f4]/50"
                          />
                        )}
                      </div>
                    )}
                  </motion.div>
                </Fragment>
              );
            })}

            {pendingBubble && (
              <motion.div
                key={pendingBubble.id}
                layout="position"
                initial={{ opacity: 0, y: 14, scale: 0.92 }}
                animate={{ opacity: 0.78, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.86, transition: { duration: 0.18 } }}
                transition={IMESSAGE_SPRING}
                style={{ originX: 1, originY: 1 }}
                className="mt-3 flex items-start justify-end gap-2.5"
              >
                <div className="flex max-w-[82%] flex-col items-end">
                  <div className="rounded-[18px] rounded-tr-md border border-[#4285f4]/30 bg-[#4285f4]/14 px-3.5 py-2 text-[13.5px] leading-[1.48] text-zinc-100 break-words">
                    {pendingBubble.text}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1.5 pr-1 text-[11px] text-zinc-400">
                    <Loader2 className="h-3 w-3 animate-spin text-[#8ab4f8]" />
                    <span>Checking with J-Ai / G-Ai</span>
                  </div>
                </div>
                {!compact && (
                  <div className="w-8 shrink-0 pt-0.5">
                    <UserAvatar
                      name={user?.name ?? 'Me'}
                      avatarUrl={user?.avatarUrl}
                      size="sm"
                      className="border-[#4285f4]/35"
                    />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Liquid Glass #2: Floating "Jump to Latest" Pill when scrolled up */}
      <AnimatePresence>
        {!isAtBottom && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.92 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2"
          >
            <GlassSurface
              width={unreadCount > 0 ? 154 : 132}
              height={36}
              borderRadius={18}
              tint={unreadCount > 0 ? '#4285f4' : '#141a26'}
              tintOpacity={unreadCount > 0 ? 0.34 : 0.24}
              frost={7}
              refraction={1.0}
              depth={18}
              zoom={1.05}
              dispersion={0.22}
              saturation={1.3}
              brightness={1.08}
              shine={1.3}
              shadow={0.45}
              interactive
              adaptive={false}
              intro={false}
              className="pointer-events-auto"
            >
              <button
                type="button"
                onClick={() => scrollToLatest('smooth')}
                aria-label={
                  unreadCount > 0
                    ? `Jump to latest (${unreadCount} new messages)`
                    : 'Jump to latest message'
                }
                className="flex h-full w-full items-center justify-center gap-1.5 rounded-full border border-white/[0.14] px-3 text-[12px] font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                <span>Latest</span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#4285f4] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white tabular-nums">
                    +{unreadCount}
                  </span>
                )}
              </button>
            </GlassSurface>
          </motion.div>
        )}
      </AnimatePresence>
      </div>

      {/* Moderation Warning / Block Alert */}
      <AnimatePresence>
        {error && !isRestricted && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className={cn(
              'mx-3 mb-2 rounded-xl border px-3 py-2.5 text-[12px]',
              error.status === 422
                ? 'border-[#ef4444]/40 bg-[#ef4444]/12 text-[#fca5a5]'
                : 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
            )}
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="leading-snug text-zinc-100">
                  {error.status === 422 && (
                    <strong className="font-semibold text-[#fca5a5]">Blocked: </strong>
                  )}
                  {error.text}
                </p>
                {(error.source || typeof error.confidence === 'number') && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                    {error.source && (
                      <span className="rounded-md border border-white/[0.12] bg-[#0b0e14] px-2 py-0.5 font-semibold text-white">
                        {error.source}
                      </span>
                    )}
                    {typeof error.confidence === 'number' && (
                      <div className="flex items-center gap-1.5">
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-white/[0.12]">
                          <span
                            className="block h-full rounded-full bg-[#ef4444]"
                            style={{
                              width: `${Math.round(Math.min(1, Math.max(0, error.confidence)) * 100)}%`,
                            }}
                          />
                        </span>
                        <span className="font-semibold text-zinc-200 tabular-nums">
                          {Math.round(error.confidence * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss moderation alert"
                className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Dock: Quick Cheer Chips + Elevated Composer */}
      <div className="border-t border-white/[0.07] bg-[#10151f] px-3 pt-2.5 pb-3">
        {/* Quick Cheer Chips (zero emojis — crisp Lucide icons) */}
        <div
          aria-label="Quick cheer phrases"
          className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {QUICK_CHEERS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              disabled={isRestricted}
              onClick={() => handleCheerChip(label)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#161d2b] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#4285f4]/50 hover:bg-[#4285f4]/16 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Icon className="h-3 w-3 text-[#8ab4f8]" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Composer Form */}
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={isRestricted}
              maxLength={400}
              placeholder={
                isRestricted
                  ? 'Read-only mode — raise an issue above'
                  : cooldownLeft > 0
                    ? `Slow mode active · ${cooldownLeft}s left`
                    : user
                      ? 'Message the live room...'
                      : 'Sign in to join the live room...'
              }
              className="h-10 w-full rounded-full border border-white/[0.11] bg-[#0b0e14] pl-4 pr-14 text-[13.5px] text-white placeholder:text-zinc-500 focus:border-[#4285f4]/65 focus:outline-none disabled:opacity-50"
            />
            {text.length >= 280 && (
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400 tabular-nums">
                {text.length}/400
              </span>
            )}
          </div>

          {/* Send Button with Circular SVG Cooldown Ring during slow-mode */}
          <button
            type="submit"
            disabled={!canSend}
            aria-label={
              cooldownLeft > 0
                ? `Slow mode cooldown: ${cooldownLeft} seconds remaining`
                : 'Send message'
            }
            className={cn(
              'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer',
              cooldownLeft > 0
                ? 'bg-[#151b26] border border-white/[0.10] text-[#8ab4f8] cursor-not-allowed'
                : 'bg-[#4285f4] text-white hover:bg-[#5b95f6] disabled:bg-white/[0.08] disabled:text-zinc-500 disabled:cursor-not-allowed',
            )}
          >
            {cooldownLeft > 0 ? (
              <>
                <svg
                  width={RING_SIZE}
                  height={RING_SIZE}
                  viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                  className="-rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth={RING_STROKE}
                  />
                  <circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="#8ab4f8"
                    strokeWidth={RING_STROKE}
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-700 linear"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold tabular-nums text-white">
                  {cooldownLeft}
                </span>
              </>
            ) : (
              <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.5} />
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
