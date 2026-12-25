import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { X } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  AnimatedBatIcon,
  AnimatedCricketBall,
  AnimatedStumpsIcon,
} from './AnimatedCricketIcons';
import { broadcastEase, overlayBanner, snappySpring } from './motion';

export type MatchEventKind =
  | 'six'
  | 'four'
  | 'wicket'
  | 'free_hit'
  | 'over_complete'
  | 'innings_break';

export interface MatchEvent {
  id: string | number;
  kind: MatchEventKind;
  title?: string;
  subtitle?: string;
  batter?: string;
  bowler?: string;
  runs?: number;
}

export interface MatchEventOverlayProps {
  event: MatchEvent | null;
  onComplete?: () => void;
  durationMs?: number;
  className?: string;
}

interface EventTheme {
  rail: string;
  border: string;
  pillBg: string;
  pillText: string;
  headlineColor: string;
  defaultTitle: string;
  defaultPill: string;
}

const EVENT_THEMES: Record<MatchEventKind, EventTheme> = {
  six: {
    rail: '#4285f4',
    border: 'rgba(66, 133, 244, 0.45)',
    pillBg: '#4285f4',
    pillText: '#ffffff',
    headlineColor: '#eff6ff',
    defaultTitle: 'SIX',
    defaultPill: '+6 RUNS',
  },
  four: {
    rail: '#3b82f6',
    border: 'rgba(59, 130, 246, 0.45)',
    pillBg: '#3b82f6',
    pillText: '#eff6ff',
    headlineColor: '#eff6ff',
    defaultTitle: 'FOUR',
    defaultPill: '+4 RUNS',
  },
  wicket: {
    rail: '#ef4444',
    border: 'rgba(239, 68, 68, 0.5)',
    pillBg: '#ef4444',
    pillText: '#fef2f2',
    headlineColor: '#fef2f2',
    defaultTitle: 'WICKET',
    defaultPill: 'OUT',
  },
  free_hit: {
    rail: '#f59e0b',
    border: 'rgba(245, 158, 11, 0.45)',
    pillBg: '#f59e0b',
    pillText: '#1a1102',
    headlineColor: '#fffbeb',
    defaultTitle: 'FREE HIT',
    defaultPill: 'NO BALL',
  },
  over_complete: {
    rail: '#64748b',
    border: 'rgba(255, 255, 255, 0.14)',
    pillBg: '#1e2530',
    pillText: '#e2e8f0',
    headlineColor: '#f8fafc',
    defaultTitle: 'OVER COMPLETE',
    defaultPill: 'END OVER',
  },
  innings_break: {
    rail: '#3b82f6',
    border: 'rgba(148, 163, 184, 0.3)',
    pillBg: '#1e293b',
    pillText: '#e2e8f0',
    headlineColor: '#f8fafc',
    defaultTitle: 'INNINGS BREAK',
    defaultPill: 'INTERVAL',
  },
};

function SixArcGraphic({ reduced }: { reduced: boolean }) {
  return (
    <div className="relative flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden">
      <svg
        width="56"
        height="44"
        viewBox="0 0 56 44"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0"
      >
        <motion.path
          d="M6 36Q28 -2 50 18"
          stroke="#4285f4"
          strokeWidth="1.5"
          strokeDasharray="3 3"
          strokeLinecap="round"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.55, ease: broadcastEase }}
          opacity={0.75}
        />
        <motion.circle
          r="3.2"
          fill="#4285f4"
          stroke="#eff6ff"
          strokeWidth="1"
          initial={reduced ? { cx: 44, cy: 14 } : { cx: 8, cy: 34 }}
          animate={
            reduced
              ? { cx: 44, cy: 14 }
              : {
                  cx: [8, 22, 36, 48],
                  cy: [34, 15, 11, 17],
                }
          }
          transition={reduced ? { duration: 0 } : { duration: 0.62, ease: broadcastEase }}
        />
      </svg>
      <div className="relative z-10 -translate-x-2 translate-y-1.5">
        <AnimatedBatIcon size={24} swing color="#eff6ff" />
      </div>
    </div>
  );
}

function FourSweepGraphic({ reduced }: { reduced: boolean }) {
  return (
    <div className="relative flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden">
      <motion.div
        className="absolute bottom-3 left-1 right-1 h-[2px] rounded-full bg-[#3b82f6]"
        style={{ transformOrigin: 'left center' }}
        initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={reduced ? { duration: 0 } : { duration: 0.4, ease: broadcastEase }}
      />
      <motion.div
        className="absolute bottom-4"
        initial={reduced ? { x: 8, opacity: 1 } : { x: -20, opacity: 0.2 }}
        animate={{ x: 10, opacity: 1 }}
        transition={reduced ? { duration: 0 } : { duration: 0.52, ease: broadcastEase }}
      >
        <AnimatedCricketBall size={20} spinning variant="boundary" />
      </motion.div>
    </div>
  );
}

function EventVisual({ kind, reduced }: { kind: MatchEventKind; reduced: boolean }) {
  if (kind === 'six') {
    return <SixArcGraphic reduced={reduced} />;
  }
  if (kind === 'four') {
    return <FourSweepGraphic reduced={reduced} />;
  }
  if (kind === 'wicket') {
    return (
      <div className="flex h-11 w-12 shrink-0 items-center justify-center rounded-lg bg-[#1f0d0f] border border-[#ef4444]/30">
        <AnimatedStumpsIcon size={28} shatter color="#fef2f2" bailColor="#ef4444" />
      </div>
    );
  }
  if (kind === 'free_hit') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#221a09] border border-[#f59e0b]/40">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <motion.circle
            cx="12"
            cy="12"
            r="8.5"
            stroke="#f59e0b"
            strokeWidth="1.75"
            strokeDasharray="4 2.5"
            initial={reduced ? { rotate: 0 } : { rotate: 0 }}
            animate={reduced ? { rotate: 0 } : { rotate: 180 }}
            transition={{ duration: 1.6, ease: 'linear', repeat: Infinity }}
            style={{ originX: '12px', originY: '12px' }}
          />
          <circle cx="12" cy="12" r="4" fill="#f59e0b" />
          <path d="M9.5 12h5" stroke="#1a1102" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  if (kind === 'over_complete') {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#161b22] border border-white/10">
        <AnimatedCricketBall size={22} variant="leather" />
      </div>
    );
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#161b22] border border-white/10">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="6" y="5" width="4" height="14" rx="1" fill="#3b82f6" />
        <rect x="14" y="5" width="4" height="14" rx="1" fill="#94a3b8" />
      </svg>
    </div>
  );
}

function buildSubtitle(event: MatchEvent): string | null {
  if (event.subtitle) return event.subtitle;
  if (event.kind === 'wicket' && event.batter && event.bowler) {
    return `${event.batter} b ${event.bowler}`;
  }
  if (event.batter && event.bowler) {
    return `${event.batter} vs ${event.bowler}`;
  }
  if (event.batter) return event.batter;
  if (event.bowler) return event.bowler;
  return null;
}

function buildPillText(event: MatchEvent, theme: EventTheme): string {
  if (event.kind === 'over_complete' && typeof event.runs === 'number') {
    return `${event.runs} ${event.runs === 1 ? 'RUN' : 'RUNS'}`;
  }
  if (typeof event.runs === 'number' && (event.kind === 'six' || event.kind === 'four')) {
    return `+${event.runs} RUNS`;
  }
  return theme.defaultPill;
}

function SwipeableEventToast({
  event,
  durationMs,
  shouldReduceMotion,
  onDismiss,
}: {
  event: MatchEvent;
  durationMs: number;
  shouldReduceMotion: boolean;
  onDismiss: () => void;
}) {
  const theme = EVENT_THEMES[event.kind];
  const subtitle = buildSubtitle(event);
  const pillText = buildPillText(event, theme);
  const headline = event.title ?? theme.defaultTitle;
  const isEditorial =
    event.kind === 'over_complete' || event.kind === 'innings_break';

  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const dragOpacity = useTransform([dragX, dragY], (values: number[]) => {
    const x = values[0] ?? 0;
    const y = values[1] ?? 0;
    const xRatio = Math.abs(x) / 140;
    const yRatio = y < 0 ? Math.abs(y) / 100 : 0;
    return Math.max(0.2, 1 - Math.max(xRatio, yRatio) * 0.8);
  });

  const dismissedRef = useRef(false);
  const triggerDismiss = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onDismiss();
  };

  return (
    <motion.div
      variants={
        shouldReduceMotion
          ? {
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { duration: 0.15 } },
              exit: { opacity: 0, transition: { duration: 0.15 } },
            }
          : overlayBanner
      }
      initial="hidden"
      animate="visible"
      exit="exit"
      drag
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={{ left: 0.75, right: 0.75, top: 0.75, bottom: 0.12 }}
      dragTransition={{ bounceStiffness: 420, bounceDamping: 32 }}
      onDragEnd={(_e, info) => {
        if (
          Math.abs(info.offset.x) > 45 ||
          Math.abs(info.velocity.x) > 280 ||
          info.offset.y < -40 ||
          info.velocity.y < -280
        ) {
          triggerDismiss();
        }
      }}
      style={{
        x: dragX,
        y: dragY,
        opacity: shouldReduceMotion ? undefined : dragOpacity,
        border: `1px solid ${theme.border}`,
      }}
      className={cn(
        'pointer-events-auto relative flex w-full max-w-[390px] touch-none select-none items-center gap-3 overflow-hidden rounded-2xl bg-[#0e1218]/96 py-2.5 pl-4 pr-2.5 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.8)] backdrop-blur-xl md:w-auto md:min-w-[320px] cursor-grab active:cursor-grabbing',
        isEditorial && 'py-2',
      )}
    >
      {/* Solid architectural left accent rail */}
      <span
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: theme.rail }}
        aria-hidden="true"
      />

      <EventVisual kind={event.kind} reduced={shouldReduceMotion} />

      <div className="min-w-0 flex-1 pr-1">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'font-bold tracking-tight',
              isEditorial ? 'text-xs uppercase tracking-[0.08em]' : 'text-lg leading-none',
            )}
            style={{ color: theme.headlineColor }}
          >
            {headline}
          </span>
          <span
            className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] tabular-nums"
            style={{
              backgroundColor: theme.pillBg,
              color: theme.pillText,
            }}
          >
            {pillText}
          </span>
        </div>
        {subtitle && (
          <p className="mt-1 truncate text-xs font-medium text-[#94a3b8]">
            {subtitle}
          </p>
        )}
      </div>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          triggerDismiss();
        }}
        aria-label="Dismiss alert"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      {/* Depleting solid duration hairline */}
      <motion.span
        key={`bar-${event.id}`}
        className="absolute inset-x-0 bottom-0 h-[2px]"
        style={{
          backgroundColor: theme.rail,
          transformOrigin: 'left center',
          opacity: 0.7,
        }}
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{
          duration: durationMs / 1000,
          ease: 'linear',
        }}
        aria-hidden="true"
      />
    </motion.div>
  );
}

/**
 * Non-intrusive Apple Sports / ESPN+ style broadcast banner for key match moments.
 * Floats top-right on desktop and compactly above the floating bottom pill on mobile.
 * Supports swipe left/right/up to dismiss with live opacity fade.
 */
export function MatchEventOverlay({
  event,
  onComplete,
  durationMs = 2400,
  className,
}: MatchEventOverlayProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(() => {
      onCompleteRef.current?.();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [event?.id, durationMs]);

  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-3 bottom-[88px] z-50 flex justify-center md:inset-x-auto md:bottom-auto md:left-auto md:right-5 md:top-5 md:translate-x-0',
        className,
      )}
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence mode="wait">
        {event && (
          <SwipeableEventToast
            key={event.id}
            event={event}
            durationMs={durationMs}
            shouldReduceMotion={shouldReduceMotion}
            onDismiss={() => onCompleteRef.current?.()}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export interface DesktopParallaxCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  interactive?: boolean;
}

/**
 * Subtle desktop-only hover lift and cursor tilt wrapper for featured cards.
 * Zero gradients: uses crisp top hairline edge highlight on hover.
 */
export function DesktopParallaxCard({
  children,
  className,
  maxTilt = 3,
  interactive = true,
}: DesktopParallaxCardProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const cardRef = useRef<HTMLDivElement>(null);
  const [canHover, setCanHover] = useState(false);
  const [hovered, setHovered] = useState(false);

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const springRotateX = useSpring(rotateX, { stiffness: 320, damping: 28, mass: 0.6 });
  const springRotateY = useSpring(rotateY, { stiffness: 320, damping: 28, mass: 0.6 });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const enabled = interactive && canHover && !shouldReduceMotion;

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!enabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(px * maxTilt * 2);
    rotateX.set(-py * maxTilt * 2);
  };

  const handleMouseEnter = () => {
    if (!enabled) return;
    setHovered(true);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={
        enabled
          ? {
              transformPerspective: 900,
              rotateX: springRotateX,
              rotateY: springRotateY,
            }
          : undefined
      }
      whileHover={enabled ? { y: -2 } : undefined}
      transition={snappySpring}
      className={cn(
        'relative rounded-2xl border border-white/[0.08] transition-colors duration-200',
        hovered && enabled && 'border-white/[0.18]',
        className,
      )}
    >
      {/* Crisp solid top-edge aluminum sheen hairline (no gradient) */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-4 top-0 h-px bg-white/30 transition-opacity duration-200',
          hovered && enabled ? 'opacity-100' : 'opacity-0',
        )}
      />
      {children}
    </motion.div>
  );
}
