import { LineChart, ListOrdered, Radio, Target } from 'lucide-react';
import GlassSurface, { GlassGroup } from '@/components/GlassSurface';
import { MatchMindIcon } from '@/components/BrandIcons';
import { cn } from '@/lib/utils';
import type { TabKey } from '@/lib/formatters';

interface DesktopGlassDockProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

const DOCK_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'live', label: 'Live', icon: Radio },
  { key: 'scorecard', label: 'Score', icon: ListOrdered },
  { key: 'graphs', label: 'Graphs', icon: LineChart },
  { key: 'predict', label: 'Predict', icon: Target },
];

/**
 * Floating Apple Liquid Glass command dock for desktop (`>= 1024px`).
 * Powered directly by React Bits `<GlassGroup merge={18}>` + `<GlassSurface />`
 * WebGL2 refraction floating above scrolling match cards, charts, and commentary.
 */
export function DesktopGlassDock({ activeTab, onSelectTab }: DesktopGlassDockProps) {
  const isAskActive = activeTab === 'ask';

  return (
    <div
      aria-label="Quick navigation dock"
      className="hidden lg:flex fixed bottom-5 right-6 z-40 pointer-events-auto"
    >
      <GlassGroup
        merge={18}
        frost={7}
        refraction={1}
        depth={22}
        zoom={1.04}
        dispersion={0.28}
        saturation={1.3}
        brightness={1.08}
        shine={1.35}
        lightAngle={315}
        shadow={0.55}
        followPointer
        style={{ display: 'flex', alignItems: 'center', gap: 12 }}
      >
        <GlassSurface
          width={276}
          height={54}
          borderRadius={27}
          tint="#141923"
          tintOpacity={0.2}
          elasticity={1}
          interactive
          intro={false}
          className="shrink-0"
        >
          <div className="flex h-full w-full items-center justify-between gap-1 px-2">
            {DOCK_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectTab(item.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-white/[0.16] text-white'
                      : 'text-zinc-200 hover:text-white',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      isActive ? 'text-[#4285f4]' : 'text-zinc-200',
                    )}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </GlassSurface>

        <GlassSurface
          width={54}
          height={54}
          borderRadius={27}
          tint={isAskActive ? '#4285f4' : '#141923'}
          tintOpacity={isAskActive ? 0.36 : 0.22}
          elasticity={1}
          interactive
          intro={false}
          className="shrink-0"
        >
          <button
            type="button"
            onClick={() => onSelectTab('ask')}
            aria-label="Ask Match AI"
            title="Ask Match AI"
            aria-current={isAskActive ? 'page' : undefined}
            className="flex h-full w-full items-center justify-center rounded-full text-white cursor-pointer"
          >
            <MatchMindIcon size={20} />
          </button>
        </GlassSurface>
      </GlassGroup>
    </div>
  );
}
