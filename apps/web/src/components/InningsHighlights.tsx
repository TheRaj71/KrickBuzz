import { MatchMindIcon } from '@/components/BrandIcons';
import type { InningsSummary } from '@krikbuzz/shared';

interface InningsHighlightsProps {
  innings: 1 | 2;
  summary: InningsSummary;
  compact?: boolean;
}

export function InningsHighlights({ innings, summary, compact = false }: InningsHighlightsProps) {
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#f59e0b]/30 bg-[#f59e0b]/12 text-[#f59e0b]">
            <MatchMindIcon size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#f59e0b]">
              Innings {innings} AI Summary
            </p>
            <h3 className="text-sm font-semibold tracking-tight text-zinc-100 mt-0.5 leading-snug">
              {summary.headline}
            </h3>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-white/[0.08] bg-[#161b22] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
          {summary.source === 'gemini' ? 'Gemini' : 'Summary'}
        </span>
      </div>

      <ol className={compact ? 'space-y-2' : 'grid gap-2 sm:grid-cols-3'}>
        {summary.highlights.map((highlight, idx) => (
          <li
            key={`${innings}-${idx}`}
            className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-[#161b22] p-3 text-xs leading-relaxed text-zinc-300"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/[0.10] bg-[#1c222b] text-[10px] font-bold text-zinc-200 tabular-nums mt-0.5">
              {idx + 1}
            </span>
            <span>{highlight}</span>
          </li>
        ))}
      </ol>

      <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] text-zinc-500">
        <span>Generated from verified ball-by-ball log</span>
        <span className="tabular-nums">
          {new Date(summary.generatedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>
    </section>
  );
}
