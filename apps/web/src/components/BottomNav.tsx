import { useEffect, useState } from 'react';
import {
  ListOrdered,
  MessageSquare,
  Radio,
  ShieldCheck,
  Target,
} from 'lucide-react';
import GlassSurface, { GlassGroup } from '@/components/GlassSurface';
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

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 390,
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const targetWidth = isAdmin ? 388 : 344;
  const pillWidth = Math.max(264, Math.min(targetWidth, viewportWidth - 24));

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 px-3 pb-3 pb-safe pointer-events-none lg:hidden"
    >
      <div className="mx-auto flex w-full justify-center pointer-events-auto">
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
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          {/* Main Liquid Glass Capsule Pill */}
          <GlassSurface
            width={pillWidth}
            height={58}
            borderRadius={29}
            tint="#1a202c"
            tintOpacity={0.22}
            elasticity={1}
            interactive
            intro={false}
            className="shrink-0"
          >
            <div className="flex h-full w-full items-center justify-between gap-0.5 overflow-hidden rounded-[29px] px-2">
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
                      'flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 px-1 text-[11px] font-medium transition-colors cursor-pointer min-w-0',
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
                    <span className="max-w-full truncate leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </GlassSurface>
        </GlassGroup>
      </div>
    </nav>
  );
}
