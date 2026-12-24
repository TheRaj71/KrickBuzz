import { Activity, MessageCircle, ShieldCheck, Sparkles, Trophy } from 'lucide-react';

export type TabKey = 'live' | 'predict' | 'chat' | 'ask' | 'admin';

interface BottomNavProps {
  active: TabKey;
  isAdmin: boolean;
  onChange: (tab: TabKey) => void;
}

export function BottomNav({ active, isAdmin, onChange }: BottomNavProps) {
  const tabs: Array<{ key: TabKey; label: string; icon: typeof Activity }> = [
    { key: 'live', label: 'Live', icon: Activity },
    { key: 'predict', label: 'Predict', icon: Trophy },
    { key: 'chat', label: 'Chat', icon: MessageCircle },
    { key: 'ask', label: 'Ask AI', icon: Sparkles },
    ...(isAdmin ? [{ key: 'admin' as const, label: 'Admin', icon: ShieldCheck }] : []),
  ];

  return (
    <nav
      aria-label="Match centre navigation"
      className="fixed bottom-0 inset-x-0 z-30 px-3 pb-safe pointer-events-none"
    >
      <div className="glass-strong mx-auto max-w-md rounded-full p-1.5 flex items-center justify-between gap-1 pointer-events-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = active === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[10px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                isActive
                  ? 'bg-emerald-400/22 text-emerald-200 border border-emerald-300/35'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
