import { useLayoutEffect, useRef, useState } from 'react';
import { ListOrdered, MessageSquare, Radio, Target } from 'lucide-react';
import GlassSurface, { GlassGroup } from '@/components/GlassSurface';
import { cn } from '@/lib/utils';
import type { TabKey } from '@/lib/formatters';

interface DesktopGlassDockProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

const DOCK_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'live', label: 'Live', icon: Radio },
  { key: 'scorecard', label: 'Score', icon: ListOrdered },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
  { key: 'predict', label: 'Predict', icon: Target },
];

/**
 * Floating Apple Liquid Glass command dock for desktop (`>= 1024px`).
 * Powered directly by React Bits `<GlassGroup>` + `<GlassSurface />`
 * WebGL2 refraction floating above scrolling match cards, charts, and commentary.
 */
export function DesktopGlassDock({ activeTab, onSelectTab }: DesktopGlassDockProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [dockWidth, setDockWidth] = useState(356);

  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el) return;

    const measure = () => {
      // Generous padding accounts for the curved WebGL rim on both ends.
      const needed = Math.ceil(el.scrollWidth) + 24;
      const maxAllowed = Math.max(300, window.innerWidth - 32);
      setDockWidth(Math.min(Math.max(336, needed), maxAllowed));
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    if ('fonts' in document) {
      void document.fonts.ready.then(measure);
    }

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return (
    <div
      aria-label="Quick navigation dock"
      className="hidden lg:flex fixed bottom-5 right-6 z-40 max-w-[calc(100vw-2rem)] pointer-events-auto"
    >
      {/* Hidden intrinsic-width sizer keeps GlassSurface wide enough for any browser font/zoom */}
      <div
        ref={rowRef}
        aria-hidden="true"
        className="pointer-events-none invisible fixed -top-[9999px] left-0 inline-flex items-center gap-1 whitespace-nowrap"
      >
        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <span
              key={item.key}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 px-3 text-[12px] font-medium"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </span>
          );
        })}
      </div>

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
        style={{ display: 'flex', alignItems: 'center' }}
      >
        <GlassSurface
          width={dockWidth}
          height={54}
          borderRadius={27}
          tint="#141923"
          tintOpacity={0.2}
          elasticity={1}
          interactive
          intro={false}
          className="shrink-0"
        >
          <div className="flex h-full w-full items-center justify-between gap-1 overflow-hidden rounded-[27px] px-2.5">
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
                    'flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap',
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
      </GlassGroup>
    </div>
  );
}
