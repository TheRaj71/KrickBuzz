import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { AdminAiReportDTO, MatchSummaryDTO } from '@krikbuzz/shared';
import { MatchMindIcon } from '@/components/BrandIcons';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AdminCopilotTabProps {
  token: string;
  matchId: string;
  matches: MatchSummaryDTO[];
}

const QUICK_PROMPTS = [
  'Which match currently has the most viewers?',
  'Summarize chat safety, blocks, and open appeals',
  'Who are the top performers in the active match?',
  'Check server runtime health, memory, and traffic',
];

export function AdminCopilotTab({ token, matchId, matches }: AdminCopilotTabProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ query: string | null; report: AdminAiReportDTO }>>(
    [],
  );

  const activeMatch = matches.find((m) => m.id === matchId);

  const runCopilot = async (customQuestion?: string) => {
    const q = (customQuestion ?? '').trim() || undefined;
    setLoading(true);
    setError(null);
    if (q) setQuestion('');
    try {
      const report = await api.runAdminAiReport(token, {
        matchId,
        ...(q ? { question: q } : {}),
      });
      setHistory((prev) => [{ query: q ?? null, report }, ...prev].slice(0, 8));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate AI ops report.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    void runCopilot(question);
  };

  return (
    <div className="space-y-5">
      {/* Header + 1-Click Report Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.10] bg-[#161b22] text-[#8ab4f8]">
            <MatchMindIcon size={18} />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              Admin AI Copilot
            </h2>
            <p className="text-xs text-zinc-400">
              Live operations summaries and Q&amp;A grounded in match data, safety logs &amp; metrics
              {activeMatch ? ` (${activeMatch.id})` : ''}
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => void runCopilot()}
          disabled={loading}
          className="bg-white text-[#090b0f] hover:bg-zinc-200 font-semibold"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileText className="h-3.5 w-3.5" />
          )}
          Generate Ops Report
        </Button>
      </div>

      {/* Live Q&A Composer */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about live viewers, match stats, open appeals, moderation, or server health..."
            aria-label="Ask Admin AI Copilot"
            className="flex-1 min-w-0 rounded-xl border border-white/[0.10] bg-[#161b22] px-3.5 py-2.5 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-[#4285f4]/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#1a73e8] px-4 text-xs font-semibold text-white hover:bg-[#4285f4] disabled:opacity-45 transition-colors cursor-pointer"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Ask
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void runCopilot(prompt)}
              className="rounded-lg border border-white/[0.08] bg-[#161b22] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-white/[0.18] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/12 px-4 py-2.5 text-[13px] text-[#fca5a5]"
        >
          {error}
        </div>
      )}

      {/* Empty State */}
      {history.length === 0 && !loading && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-2">
          <ShieldCheck className="mx-auto h-6 w-6 text-zinc-500" />
          <p className="text-sm font-semibold text-zinc-200">
            Ready to inspect live operations
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-zinc-400">
            Click <strong className="text-zinc-200">Generate Ops Report</strong> for an executive briefing across all 8 match rooms, chat safety, open appeals, and server health — or ask a specific question above.
          </p>
        </div>
      )}

      {/* Report / Answer Cards */}
      <div className="space-y-3.5">
        {history.map(({ query, report }, idx) => (
          <article
            key={`${report.generatedAt}-${idx}`}
            className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                {query && (
                  <p className="text-xs font-medium text-[#8ab4f8]">
                    Question: {query}
                  </p>
                )}
                <h3 className="text-[15px] font-semibold tracking-tight text-white">
                  {report.headline}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
                    report.source === 'gemini'
                      ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
                      : 'border-white/[0.12] bg-[#161b22] text-zinc-300',
                  )}
                >
                  {report.source === 'gemini' ? 'G-Ai Verified' : 'Live Snapshot'}
                </span>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {new Date(report.generatedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>

            <p className="text-[13.5px] leading-relaxed text-zinc-200">{report.answer}</p>

            {report.bullets.length > 0 && (
              <ul className="grid gap-2 sm:grid-cols-2">
                {report.bullets.map((b, bi) => (
                  <li
                    key={bi}
                    className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-[#161b22] px-3 py-2.5 text-xs leading-relaxed text-zinc-300"
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4285f4]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}

            {report.riskFlags.length > 0 ? (
              <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
                {report.riskFlags.map((flag, fi) => (
                  <span
                    key={fi}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#f59e0b]/35 bg-[#f59e0b]/10 px-3 py-1 text-xs font-medium text-[#fcd34d]"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {flag}
                  </span>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 border-t border-white/[0.06] pt-3 text-xs text-zinc-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4285f4]" />
                No active risk flags detected.
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
