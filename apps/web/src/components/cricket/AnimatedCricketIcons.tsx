import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { broadcastEase, snappySpring } from './motion';

export interface AnimatedBatIconProps {
  size?: number;
  swing?: boolean;
  className?: string;
  color?: string;
}

/**
 * Minimal editorial cricket bat SVG with smooth swing arc physics.
 * Solid fills and strokes only.
 */
export function AnimatedBatIcon({
  size = 24,
  swing = false,
  className,
  color = 'currentColor',
}: AnimatedBatIconProps) {
  const shouldReduceMotion = useReducedMotion();
  const animateSwing = swing && !shouldReduceMotion;

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 overflow-visible', className)}
      initial={{ rotate: 0 }}
      animate={
        animateSwing
          ? {
              rotate: [0, 34, -52, -30, 0],
              x: [0, 1.5, -2, -1, 0],
              y: [0, -0.5, 1, 0, 0],
            }
          : { rotate: 0, x: 0, y: 0 }
      }
      transition={
        animateSwing
          ? {
              duration: 0.68,
              times: [0, 0.22, 0.48, 0.72, 1],
              ease: broadcastEase,
            }
          : snappySpring
      }
      style={{ transformOrigin: '19px 4px' }}
    >
      {/* Handle grip */}
      <path
        d="M19.5 3.5L15.4 7.6"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Crisp grip band rings */}
      <path
        d="M18.3 4.7L19.1 5.5M16.9 6.1L17.7 6.9"
        stroke="#090b0f"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity={0.65}
      />
      {/* Blade */}
      <path
        d="M14.3 6.5L17.5 9.7L9.3 19.3C8.5 20.2 7.2 20.3 6.3 19.5L4.5 17.7C3.7 16.8 3.8 15.5 4.7 14.7L14.3 6.5Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Spine ridge */}
      <path
        d="M15.1 9.1L6.6 17.6"
        stroke={color}
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity={0.75}
      />
      {/* Sweet spot tick */}
      <path
        d="M10.2 12.6L11.8 14.2"
        stroke={color}
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity={0.45}
      />
    </motion.svg>
  );
}

export type CricketBallVariant = 'leather' | 'boundary' | 'six' | 'wicket';

export interface AnimatedCricketBallProps {
  size?: number;
  spinning?: boolean;
  variant?: CricketBallVariant;
  className?: string;
}

const BALL_PALETTE: Record<
  CricketBallVariant,
  { fill: string; stroke: string; seam: string; sheen: string }
> = {
  leather: {
    fill: '#b91c1c',
    stroke: '#7f1d1d',
    seam: '#f8fafc',
    sheen: '#fca5a5',
  },
  boundary: {
    fill: '#2563eb',
    stroke: '#1d4ed8',
    seam: '#eff6ff',
    sheen: '#93c5fd',
  },
  six: {
    fill: '#1a73e8',
    stroke: '#174ea6',
    seam: '#ecfdf5',
    sheen: '#8ab4f8',
  },
  wicket: {
    fill: '#dc2626',
    stroke: '#991b1b',
    seam: '#fef2f2',
    sheen: '#fca5a5',
  },
};

/**
 * Crisp stitched cricket ball SVG with continuous seam rotation.
 * Zero gradients: uses solid tone + clean specular arc stroke.
 */
export function AnimatedCricketBall({
  size = 24,
  spinning = false,
  variant = 'leather',
  className,
}: AnimatedCricketBallProps) {
  const shouldReduceMotion = useReducedMotion();
  const palette = BALL_PALETTE[variant];
  const shouldSpin = spinning && !shouldReduceMotion;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <circle
        cx="12"
        cy="12"
        r="9.25"
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth="1.25"
      />
      {/* Rotating stitched seam */}
      <motion.g
        style={{ transformOrigin: '12px 12px' }}
        animate={shouldSpin ? { rotate: 360 } : { rotate: 0 }}
        transition={
          shouldSpin
            ? {
                duration: 2.4,
                ease: 'linear',
                repeat: Infinity,
              }
            : { duration: 0 }
        }
      >
        <path
          d="M5.6 5.6C9.2 9.2 9.2 14.8 5.6 18.4"
          stroke={palette.seam}
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <path
          d="M18.4 5.6C14.8 9.2 14.8 14.8 18.4 18.4"
          stroke={palette.seam}
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <path
          d="M7.7 4.4C11.9 8.7 11.9 15.3 7.7 19.6"
          stroke={palette.seam}
          strokeWidth="0.95"
          strokeDasharray="1.4 1.8"
          strokeLinecap="round"
          opacity={0.85}
        />
        <path
          d="M16.3 4.4C12.1 8.7 12.1 15.3 16.3 19.6"
          stroke={palette.seam}
          strokeWidth="0.95"
          strokeDasharray="1.4 1.8"
          strokeLinecap="round"
          opacity={0.85}
        />
      </motion.g>
      {/* Crisp solid specular arc (no gradient) */}
      <path
        d="M7.4 6.7A7.2 7.2 0 0 1 13.8 4.9"
        stroke={palette.sheen}
        strokeWidth="1"
        strokeLinecap="round"
        opacity={0.45}
      />
    </svg>
  );
}

export interface AnimatedStumpsIconProps {
  size?: number;
  shatter?: boolean;
  className?: string;
  color?: string;
  bailColor?: string;
}

/**
 * Cricket stumps icon with flying bails and tilted off-stump animation on wicket.
 */
export function AnimatedStumpsIcon({
  size = 24,
  shatter = false,
  className,
  color = '#f1f5f9',
  bailColor,
}: AnimatedStumpsIconProps) {
  const shouldReduceMotion = useReducedMotion();
  const isShattering = shatter && !shouldReduceMotion;
  const resolvedBailColor = bailColor ?? (shatter ? '#ef4444' : '#cbd5e1');

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 overflow-visible', className)}
    >
      {/* Popping crease baseline */}
      <path
        d="M4 20.5H20"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity={0.35}
      />
      {/* Leg stump */}
      <motion.rect
        x="6.4"
        y="6.5"
        width="2"
        height="13.5"
        rx="0.9"
        fill={color}
        style={{ transformOrigin: '7.4px 20px' }}
        animate={isShattering ? { rotate: [0, -5, -3] } : { rotate: 0 }}
        transition={
          isShattering
            ? { duration: 0.52, ease: broadcastEase }
            : snappySpring
        }
      />
      {/* Middle stump */}
      <motion.rect
        x="11"
        y="6.5"
        width="2"
        height="13.5"
        rx="0.9"
        fill={color}
        style={{ transformOrigin: '12px 20px' }}
        animate={isShattering ? { rotate: [0, -10, -7], y: [0, 0.3, 0] } : { rotate: 0, y: 0 }}
        transition={
          isShattering
            ? { duration: 0.55, ease: broadcastEase }
            : snappySpring
        }
      />
      {/* Off stump (tilts dramatically on wicket) */}
      <motion.rect
        x="15.6"
        y="6.5"
        width="2"
        height="13.5"
        rx="0.9"
        fill={shatter ? '#ef4444' : color}
        style={{ transformOrigin: '16.6px 20px' }}
        animate={
          isShattering
            ? { rotate: [0, 26, 20], x: [0, 2.2, 1.8] }
            : shatter
              ? { rotate: 16, x: 1.2 }
              : { rotate: 0, x: 0 }
        }
        transition={
          isShattering
            ? { duration: 0.58, times: [0, 0.45, 1], ease: broadcastEase }
            : snappySpring
        }
      />
      {/* Left flying bail */}
      <motion.rect
        x="6.6"
        y="4.3"
        width="4.9"
        height="1.6"
        rx="0.7"
        fill={resolvedBailColor}
        style={{ transformOrigin: '9px 5.1px' }}
        animate={
          isShattering
            ? {
                x: [0, -2.8, -4.6],
                y: [0, -5.2, -3.4],
                rotate: [0, -52, -78],
                opacity: [1, 1, 0.85],
              }
            : shatter
              ? { x: -2.2, y: -2.5, rotate: -38 }
              : { x: 0, y: 0, rotate: 0, opacity: 1 }
        }
        transition={
          isShattering
            ? { duration: 0.65, times: [0, 0.5, 1], ease: broadcastEase }
            : snappySpring
        }
      />
      {/* Right flying bail */}
      <motion.rect
        x="12.5"
        y="4.3"
        width="4.9"
        height="1.6"
        rx="0.7"
        fill={resolvedBailColor}
        style={{ transformOrigin: '15px 5.1px' }}
        animate={
          isShattering
            ? {
                x: [0, 3.6, 5.8],
                y: [0, -6.2, -3.8],
                rotate: [0, 62, 96],
                opacity: [1, 1, 0.85],
              }
            : shatter
              ? { x: 2.8, y: -2.8, rotate: 46 }
              : { x: 0, y: 0, rotate: 0, opacity: 1 }
        }
        transition={
          isShattering
            ? { duration: 0.68, times: [0, 0.48, 1], ease: broadcastEase }
            : snappySpring
        }
      />
    </motion.svg>
  );
}

export type LivePulseTone = 'live' | 'reconnecting' | 'offline';

export interface LivePulseDotProps {
  active?: boolean;
  tone?: LivePulseTone;
  size?: number;
  className?: string;
}

const PULSE_TONE_COLORS: Record<LivePulseTone, string> = {
  live: '#4285f4',
  reconnecting: '#f59e0b',
  offline: '#64748b',
};

/**
 * Calm Apple broadcast live status dot with expanding hairline ring.
 */
export function LivePulseDot({
  active = true,
  tone = 'live',
  size = 8,
  className,
}: LivePulseDotProps) {
  const shouldReduceMotion = useReducedMotion();
  const color = PULSE_TONE_COLORS[tone];
  const shouldPulse = active && tone !== 'offline' && !shouldReduceMotion;

  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {shouldPulse && (
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{ border: `1.5px solid ${color}` }}
          initial={{ scale: 1, opacity: 0.7 }}
          animate={{ scale: 2.35, opacity: 0 }}
          transition={{
            duration: tone === 'reconnecting' ? 1.3 : 1.9,
            ease: broadcastEase,
            repeat: Infinity,
          }}
        />
      )}
      <span
        className="relative rounded-full"
        style={{
          width: size,
          height: size,
          backgroundColor: color,
        }}
      />
    </span>
  );
}

export type BoundaryBadgeKind = 'four' | 'six' | 'wicket' | 'free_hit';

export interface BoundaryBadgeIconProps {
  kind: BoundaryBadgeKind;
  size?: number;
  className?: string;
}

const BADGE_CONFIG: Record<
  BoundaryBadgeKind,
  { bg: string; border: string; ink: string; accent: string; label: string }
> = {
  four: {
    bg: '#1e3a8a',
    border: '#3b82f6',
    ink: '#eff6ff',
    accent: '#93c5fd',
    label: '4',
  },
  six: {
    bg: '#064e3b',
    border: '#4285f4',
    ink: '#ecfdf5',
    accent: '#8ab4f8',
    label: '6',
  },
  wicket: {
    bg: '#7f1d1d',
    border: '#ef4444',
    ink: '#fef2f2',
    accent: '#fca5a5',
    label: 'W',
  },
  free_hit: {
    bg: '#78350f',
    border: '#f59e0b',
    ink: '#fffbeb',
    accent: '#fcd34d',
    label: 'FH',
  },
};

/**
 * Minimal animated solid badge mark for key cricket deliveries.
 */
export function BoundaryBadgeIcon({
  kind,
  size = 24,
  className,
}: BoundaryBadgeIconProps) {
  const shouldReduceMotion = useReducedMotion();
  const cfg = BADGE_CONFIG[kind];

  return (
    <motion.span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md font-bold tabular-nums tracking-tight select-none',
        className,
      )}
      style={{
        width: size,
        height: size,
        backgroundColor: cfg.bg,
        border: `1px solid ${cfg.border}`,
        color: cfg.ink,
        fontSize: kind === 'free_hit' ? Math.max(8, Math.round(size * 0.36)) : Math.max(10, Math.round(size * 0.52)),
        lineHeight: 1,
      }}
      initial={shouldReduceMotion ? { opacity: 1 } : { scale: 0.78, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={shouldReduceMotion ? { duration: 0 } : snappySpring}
      aria-label={
        kind === 'four'
          ? 'Four runs'
          : kind === 'six'
            ? 'Six runs'
            : kind === 'wicket'
              ? 'Wicket'
              : 'Free hit'
      }
    >
      {/* Subtle animated boundary accent bar along bottom */}
      {!shouldReduceMotion && (kind === 'four' || kind === 'six') && (
        <motion.span
          className="absolute inset-x-0 bottom-0 h-[2px]"
          style={{ backgroundColor: cfg.accent, transformOrigin: 'left center' }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.38, ease: broadcastEase }}
        />
      )}
      {!shouldReduceMotion && kind === 'wicket' && (
        <motion.span
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ backgroundColor: cfg.accent, transformOrigin: 'center' }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.32, ease: broadcastEase }}
        />
      )}
      <span className="relative z-10">{cfg.label}</span>
    </motion.span>
  );
}
