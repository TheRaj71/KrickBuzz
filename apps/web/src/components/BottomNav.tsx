import {
  ListOrdered,
  MessageSquare,
  Radio,
  ShieldCheck,
  Target,
} from 'lucide-react';
import GlassSurface, { GlassGroup } from '@/components/GlassSurface';
import { MatchMindIcon } from '@/components/BrandIcons';
import { cn } from '@/lib/utils';
import type { TabKey } from '@/lib/formatters';

interface BottomNavProps {
  active: TabKey;
  isAdmin: boolean;
  onChange: (tab: TabKey) => void;
}

const CORE_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'live', label: 'Live', icon: Radio },
  { key: 'scorecard', label: 'Score', icon: ListOrdered },
  { key: 'predict', label: 'Predict', icon: Target },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
];

export function BottomNav({ active, isAdmin, onChange }: BottomNavProps) {
  const items = isAdmin
    ? [...CORE_ITEMS, { key: 'admin' as TabKey, label: 'Admin', icon: ShieldCheck }]
    : CORE_ITEMS;

  const isAskActive = active === 'ask';

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 px-3 pb-3 pb-safe pointer-events-none lg:hidden"
    >
      <div className="mx-auto w-full max-w-[366px] pointer-events-auto">
        <GlassGroup
          merge={16}
          frost={8}
          refraction={1}
          depth={20}
          dispersion={0.22}
          saturation={1.25}
          brightness={1.06}
          shine={1.25}
          shadow={0.55}
          followPointer
          style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}
        >
          {/* Main Liquid Glass Capsule Pill (no opaque CSS fallback covering WebGL2 shader) */}
          <GlassSurface
            width={isAdmin ? 298 : 292}
            height={58}
            borderRadius={29}
            tint="#1a202c"
            tintOpacity={0.22}
            elasticity={1}
            interactive
            intro={false}
            className="shrink-0"
          >
            <div className="flex h-full w-full items-center justify-between gap-0.5 px-1.5">
              {items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  active === item.key ||
                  (item.key === 'live' &&
                    (active === 'info' || active === 'highlights')) ||
                  (item.key === 'scorecard' &&
                    (active === 'squads' || active === 'overs' || active === 'graphs'));

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onChange(item.key)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 px-1 text-[10px] font-medium transition-colors cursor-pointer min-w-0',
                      isActive
                        ? 'bg-white/[0.14] text-white'
                        : 'text-zinc-300 hover:text-white',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-[#4285f4]' : 'text-zinc-200',
                      )}
                    />
                    <span className="truncate leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </GlassSurface>

          {/* Detached Circular Liquid Glass Ask Match Button */}
          <GlassSurface
            width={58}
            height={58}
            borderRadius={29}
            tint={isAskActive ? '#4285f4' : '#1a202c'}
            tintOpacity={isAskActive ? 0.34 : 0.24}
            elasticity={1}
            interactive
            intro={false}
            className="shrink-0"
          >
            <button
              type="button"
              onClick={() => onChange('ask')}
              aria-label="Ask Match AI"
              aria-current={isAskActive ? 'page' : undefined}
              className={cn(
                'flex h-full w-full items-center justify-center rounded-full transition-colors cursor-pointer',
                isAskActive ? 'text-white' : 'text-zinc-100 hover:text-white',
              )}
            >
              <MatchMindIcon size={20} />
            </button>
          </GlassSurface>
        </GlassGroup>
      </div>
    </nav>
  );
}
