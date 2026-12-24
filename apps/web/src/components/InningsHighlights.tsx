import { Sparkles } from 'lucide-react';
import type { InningsSummary } from '@krikbuzz/shared';

interface InningsHighlightsProps {
  innings: 1 | 2;
  summary: InningsSummary;
}

export function InningsHighlights({ innings, summary }: InningsHighlightsProps) {
  return (
    <section className="glass rounded-3xl p-4 border-amber-300/25 bg-gradient-to-br from-amber-500/12 via-white/5 to-emerald-500/10 animate-ball-pop">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-200">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">
              Innings {innings} AI Highlights
            </p>
            <h3 className="font-display text-sm font-bold text-white">{summary.headline}</h3>
          </div>
        </div>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-300">
          {summary.source}
        </span>
      </div>

      <ol className="mt-3 space-y-2">
        {summary.highlights.map((h, i) => (
          <li
            key={i}
            className="flex items-start gap-2.5 rounded-2xl bg-black/20 border border-white/10 px-3 py-2 text-xs text-slate-200 leading-relaxed"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[10px] font-bold text-amber-200 tabular-nums mt-0.5">
              {i + 1}
            </span>
            <span>{h}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
