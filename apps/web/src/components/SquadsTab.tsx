import { Shield } from 'lucide-react';
import type { MatchInfoDTO, TeamSquadDTO } from '@krikbuzz/shared';
import { TeamFlag } from '@/components/TeamFlag';
import { getInitials } from '@/lib/formatters';

interface SquadsTabProps {
  info: MatchInfoDTO | null;
  loading?: boolean;
}

function SquadColumn({ squad }: { squad: TeamSquadDTO }) {
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <TeamFlag team={squad.team} code={squad.code} size="md" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white">{squad.team}</h3>
            <p className="text-[10px] text-zinc-500 tabular-nums">
              {squad.players.length} squad members
            </p>
          </div>
        </div>
        <span className="rounded-md border border-white/[0.08] bg-[#1c222b] px-2 py-0.5 text-[10px] font-bold text-zinc-300">
          {squad.code}
        </span>
      </div>

      {/* Players */}
      <ul className="divide-y divide-white/[0.06]">
        {squad.players.map((p) => (
          <li
            key={p.name}
            className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.02] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#161b22] text-[10px] font-semibold text-zinc-300">
                {getInitials(p.name)}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="truncate text-xs font-medium text-zinc-100">{p.name}</span>
                  {p.isCaptain && (
                    <span className="rounded bg-[#f59e0b]/20 border border-[#f59e0b]/35 px-1 py-0.5 text-[9px] font-bold text-[#fcd34d]">
                      C
                    </span>
                  )}
                  {p.isKeeper && (
                    <span className="rounded bg-[#3b82f6]/20 border border-[#3b82f6]/35 px-1 py-0.5 text-[9px] font-bold text-[#93c5fd]">
                      WK
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-zinc-500 mt-0.5 leading-snug">
                  <span>{p.role}</span>
                  {p.battingStyle ? <span> · {p.battingStyle}</span> : null}
                  {p.bowlingStyle ? <span className="hidden sm:inline"> · {p.bowlingStyle}</span> : null}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Support Staff */}
      {squad.supportStaff.length > 0 && (
        <div className="border-t border-white/[0.08] bg-[#161b22]/60 px-4 py-3 space-y-2">
          <div className="flex items-center gap-1.5">
            <Shield className="h-3 w-3 text-zinc-500" />
            <h4 className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Support Staff
            </h4>
          </div>
          <div className="grid gap-1.5">
            {squad.supportStaff.map((s) => (
              <div
                key={s.name}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-zinc-200 font-medium">{s.name}</span>
                <span className="text-[11px] text-zinc-500">{s.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function SquadsTab({ info, loading = false }: SquadsTabProps) {
  if (loading && !info) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-96 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
        <div className="h-96 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
      </div>
    );
  }

  if (!info) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
        <p className="text-sm font-semibold text-zinc-200">Squads Unavailable</p>
        <p className="text-xs text-zinc-500">
          Lineups and support staff details will appear once match metadata is loaded.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <SquadColumn squad={info.teamASquad} />
      <SquadColumn squad={info.teamBSquad} />
    </div>
  );
}
