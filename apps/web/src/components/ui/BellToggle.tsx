import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useReducedMotion,
} from 'framer-motion';
import { cn } from '@/lib/utils';

export type BellToggleSize = 'sm' | 'md' | 'lg';

export interface BellToggleProps {
  /** Controlled active/subscribed state */
  active?: boolean;
  /** Uncontrolled initial state */
  defaultActive?: boolean;
  /** Callback fired when toggled */
  onChange?: (active: boolean) => void;
  /** Optional count badge shown when active (or when > 0) */
  badge?: number | string;
  /** Show subtle count/status dot badge when active */
  showDot?: boolean;
  /** Visual size preset */
  size?: BellToggleSize;
  /** Accessible label describing what this bell toggles */
  label?: string;
  /** Optional compact text label rendered inside the pill */
  text?: string;
  /** Active text label override when toggled on */
  activeText?: string;
  /** Disable interactions */
  disabled?: boolean;
  /** Override active accent background color (solid hex) */
  activeColor?: string;
  className?: string;
}

const SIZE_CONFIG: Record<
  BellToggleSize,
  {
    button: string;
    buttonWithText: string;
    icon: number;
    waveLeft: string;
    waveRight: string;
    badge: string;
    dot: string;
  }
> = {
  sm: {
    button: 'h-8 w-8',
    buttonWithText: 'h-8 px-2.5 gap-1.5 text-xs',
    icon: 15,
    waveLeft: '-left-1.5 h-3.5 w-1.5',
    waveRight: '-right-1.5 h-3.5 w-1.5',
    badge: '-right-1 -top-1 min-w-[16px] h-4 px-1 text-[10px]',
    dot: 'right-1.5 top-1.5 h-1.5 w-1.5',
  },
  md: {
    button: 'h-9 w-9',
    buttonWithText: 'h-9 px-3 gap-1.5 text-xs',
    icon: 17,
    waveLeft: '-left-2 h-4 w-2',
    waveRight: '-right-2 h-4 w-2',
    badge: '-right-1 -top-1 min-w-[18px] h-[18px] px-1 text-[10px]',
    dot: 'right-1.5 top-1.5 h-2 w-2',
  },
  lg: {
    button: 'h-11 w-11',
    buttonWithText: 'h-11 px-4 gap-2 text-sm',
    icon: 20,
    waveLeft: '-left-2.5 h-5 w-2.5',
    waveRight: '-right-2.5 h-5 w-2.5',
    badge: '-right-1.5 -top-1.5 min-w-[20px] h-5 px-1.5 text-[11px]',
    dot: 'right-2 top-2 h-2 w-2',
  },
};

/**
 * Animated BellToggle button (React Bits BellToggle pattern) tuned for dark obsidian UI.
 * Uses spring pendulum swing, radiating acoustic wave arcs, and optional badge/dot.
 * Zero gradients, zero emojis, full keyboard + ARIA support.
 */
export function BellToggle({
  active: controlledActive,
  defaultActive = false,
  onChange,
  badge,
  showDot = false,
  size = 'sm',
  label = 'Toggle match notifications',
  text,
  activeText,
  disabled = false,
  activeColor = '#4285f4',
  className,
}: BellToggleProps) {
  const isControlled = typeof controlledActive === 'boolean';
  const [internalActive, setInternalActive] = useState(defaultActive);
  const isActive = isControlled ? controlledActive : internalActive;

  const shouldReduceMotion = useReducedMotion() ?? false;
  const bellControls = useAnimationControls();
  const [ringCycle, setRingCycle] = useState(0);

  const dims = SIZE_CONFIG[size];
  const displayText = isActive ? (activeText ?? text) : text;
  const hasBadge = badge !== undefined && badge !== null && badge !== 0 && badge !== '';

  useEffect(() => {
    if (shouldReduceMotion || !isActive || ringCycle === 0) return;
    void bellControls.start({
      rotate: [0, 18, -16, 12, -9, 5, -2, 0],
      transition: {
        duration: 0.72,
        ease: [0.22, 1, 0.36, 1],
      },
    });
  }, [bellControls, isActive, ringCycle, shouldReduceMotion]);

  const handleToggle = () => {
    if (disabled) return;
    const next = !isActive;
    if (!isControlled) {
      setInternalActive(next);
    }
    if (next) {
      setRingCycle((c) => c + 1);
    } else if (!shouldReduceMotion) {
      void bellControls.start({
        rotate: [0, -8, 4, 0],
        transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
      });
    }
    onChange?.(next);
  };

  return (
    <motion.button
      type="button"
      onClick={handleToggle}
      disabled={disabled}
      aria-pressed={isActive}
      aria-label={label}
      title={label}
      whileTap={disabled || shouldReduceMotion ? undefined : { scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
      style={
        isActive
          ? {
              backgroundColor: activeColor,
              borderColor: activeColor,
            }
          : undefined
      }
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full border font-semibold transition-colors duration-200 select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285f4]/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[#090b0f] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap',
        isActive
          ? 'text-white shadow-[0_0_0_1px_rgba(66,133,244,0.28)]'
          : 'border-white/[0.12] bg-[#161b22] text-zinc-300 hover:border-white/[0.24] hover:bg-[#1c222b] hover:text-white',
        displayText ? dims.buttonWithText : dims.button,
        className,
      )}
    >
      <span className="relative inline-flex items-center justify-center">
        {/* Radiating acoustic sound waves on activation */}
        <AnimatePresence>
          {isActive && ringCycle > 0 && !shouldReduceMotion && (
            <>
              <motion.svg
                key={`wave-l-${ringCycle}`}
                viewBox="0 0 8 18"
                fill="none"
                aria-hidden="true"
                className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2', dims.waveLeft)}
                initial={{ opacity: 0, x: 2, scale: 0.65 }}
                animate={{ opacity: [0, 0.95, 0], x: [-1, -3, -5], scale: [0.7, 1, 1.15] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              >
                <path
                  d="M6.5 2C2.5 5.5 2.5 12.5 6.5 16"
                  stroke="#ffffff"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </motion.svg>
              <motion.svg
                key={`wave-r-${ringCycle}`}
                viewBox="0 0 8 18"
                fill="none"
                aria-hidden="true"
                className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2', dims.waveRight)}
                initial={{ opacity: 0, x: -2, scale: 0.65 }}
                animate={{ opacity: [0, 0.95, 0], x: [1, 3, 5], scale: [0.7, 1, 1.15] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              >
                <path
                  d="M1.5 2C5.5 5.5 5.5 12.5 1.5 16"
                  stroke="#ffffff"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </motion.svg>
            </>
          )}
        </AnimatePresence>

        {/* Pendulum swinging bell icon */}
        <motion.span
          animate={bellControls}
          style={{ transformOrigin: '50% 14%' }}
          className="inline-flex items-center justify-center"
        >
          <Bell
            size={dims.icon}
            strokeWidth={isActive ? 2.2 : 1.9}
            fill={isActive ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        </motion.span>
      </span>

      {displayText && <span className="leading-none">{displayText}</span>}

      {/* Numeric/text badge */}
      <AnimatePresence>
        {hasBadge && (
          <motion.span
            key={String(badge)}
            initial={shouldReduceMotion ? { opacity: 1 } : { scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
            className={cn(
              'pointer-events-none absolute inline-flex items-center justify-center rounded-full border border-[#090b0f] bg-[#ef4444] font-bold leading-none text-white tabular-nums',
              dims.badge,
            )}
          >
            {badge}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Subtle active dot (when no numeric badge is provided) */}
      <AnimatePresence>
        {showDot && isActive && !hasBadge && !displayText && (
          <motion.span
            initial={shouldReduceMotion ? { opacity: 1 } : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute rounded-full bg-white ring-1 ring-[#4285f4]',
              dims.dot,
            )}
          />
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export default BellToggle;
