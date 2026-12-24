import { useEffect, useRef, useState } from 'react';
import { Ban, Send, ShieldAlert, Trash2 } from 'lucide-react';
import type { ChatMessageDTO, UserDTO } from '@krikbuzz/shared';
import { api, ApiError } from '../lib/api';

interface FanChatProps {
  matchId: string;
  messages: ChatMessageDTO[];
  user: UserDTO | null;
  token: string | null;
  onMessageSent: (msg: ChatMessageDTO) => void;
  onMessageDeleted?: (messageId: string) => void;
  onBanDetected?: (reason?: string) => void;
  onRequireAuth: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  prefilter: 'Local Filter',
  jev: 'Jev AI',
  gemini_fallback: 'Gemini Fallback',
  admin: 'Admin',
};

export function FanChat({
  matchId,
  messages,
  user,
  token,
  onMessageSent,
  onMessageDeleted,
  onBanDetected,
  onRequireAuth,
}: FanChatProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<{
    status?: number;
    text: string;
    source?: string;
    confidence?: number;
  } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const isBanned = Boolean(user?.isChatBanned);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Clear stale 403 ban error if user gets unbanned via WS
  useEffect(() => {
    if (!isBanned && error?.status === 403) {
      setError(null);
    }
  }, [isBanned, error?.status]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (isBanned) return;

    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      const res = await api.sendChat(matchId, token, trimmed);
      onMessageSent(res.message);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403 && err.code === 'CHAT_BANNED') {
          onBanDetected?.(err.reason);
        }
        setError({
          status: err.status,
          text: err.message,
          source: err.source,
          confidence: err.confidence,
        });
      } else {
        setError({ text: 'Failed to send message.' });
      }
    } finally {
      setSending(false);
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

  return (
    <section className="glass rounded-3xl p-4 flex flex-col min-h-[58dvh]">
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <div>
          <h2 className="font-display text-sm font-bold text-white">Live Fan Chat</h2>
          <p className="text-[10px] text-slate-400">Pre-broadcast AI-moderated · Max 5 msgs / 10s</p>
        </div>
        <span className="glass-pill rounded-full px-2 py-0.5 text-[10px] text-emerald-300 tabular-nums">
          {messages.length} msgs
        </span>
      </div>

      {isBanned && (
        <div
          role="alert"
          data-testid="chat-banned-banner"
          className="mt-3 flex items-start gap-2.5 rounded-2xl border border-rose-400/45 bg-rose-500/20 px-3.5 py-2.5 text-xs text-rose-100"
        >
          <Ban className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" />
          <div className="min-w-0">
            <p className="font-semibold text-rose-50">You are banned from live chat</p>
            <p className="text-[11px] text-rose-200/90 mt-0.5">
              {user?.chatBannedReason
                ? `Reason: ${user.chatBannedReason}`
                : 'A match moderator has restricted your chat access.'}
            </p>
          </div>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto py-3 max-h-[50dvh] pr-1">
        {messages.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No messages yet. Kick off the stadium banter!
          </div>
        ) : (
          messages.map((m) => {
            const isMe = user && m.userId === user.id;
            const isAdmin = user?.role === 'admin';
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} animate-ball-pop`}
              >
                <div
                  className={`group max-w-[85%] rounded-2xl px-3 py-2 text-xs border ${
                    isMe
                      ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-50'
                      : 'bg-white/[0.07] border-white/12 text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`font-semibold truncate ${isMe ? 'text-emerald-200' : 'text-sky-200'}`}>
                        {m.userName}
                      </span>
                      <span className="text-slate-400 tabular-nums shrink-0">
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={deletingId === m.id}
                        onClick={() => void handleDeleteMessage(m.id)}
                        aria-label={`Remove message from ${m.userName}`}
                        title="Remove message"
                        className="inline-flex h-5 w-5 items-center justify-center rounded-md text-rose-300/80 hover:bg-rose-500/25 hover:text-rose-100 transition cursor-pointer disabled:opacity-40 shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className="leading-relaxed break-words">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && !isBanned && (
        <div
          role="alert"
          className={`mb-2 flex items-start gap-2 rounded-2xl border px-3 py-2 text-xs ${
            error.status === 422
              ? 'border-rose-400/45 bg-rose-500/20 text-rose-100'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
          }`}
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <span>
              {error.status === 422 && <strong>Blocked: </strong>}
              {error.text}
            </span>
            {(error.source || typeof error.confidence === 'number') && (
              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-rose-200/90">
                {error.source && (
                  <span className="rounded-full bg-rose-400/20 border border-rose-300/35 px-2 py-0.5 font-medium">
                    {SOURCE_LABELS[error.source] ?? error.source}
                  </span>
                )}
                {typeof error.confidence === 'number' && (
                  <span className="tabular-nums">
                    {Math.round(error.confidence * 100)}% confidence
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSend} className="flex items-center gap-2 pt-2 border-t border-white/10">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isBanned}
          maxLength={400}
          placeholder={
            isBanned
              ? 'Chat access disabled for your account'
              : user
                ? 'Cheer your team…'
                : 'Sign in to join fan chat…'
          }
          className="flex-1 rounded-2xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={isBanned || sending || (user !== null && !text.trim())}
          aria-label="Send chat message"
          className="glass-btn flex h-10 w-10 items-center justify-center rounded-2xl transition disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
