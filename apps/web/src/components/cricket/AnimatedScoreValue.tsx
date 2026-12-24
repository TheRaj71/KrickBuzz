import { useEffect, useRef } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type SpringOptions,
} from 'framer-motion';
import { cn } from '@/lib/utils';
import { snappySpring } from './motion';

export interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  format?: (val: number) => string;
  springOptions?: SpringOptions;
}

const DEFAULT_NUMBER_SPRING: SpringOptions = {
  stiffness: 220,
  damping: 28,
  mass: 0.85,
};

/**
 * Spring-interpolated tabular numeral counter for live runs, wickets,
 * run rates, overs, and viewer counts. Mutates textContent directly
 * for zero-re-render 60fps updates.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className,
  format,
  springOptions,
}: AnimatedNumberProps) {
  const shouldReduceMotion = useReducedMotion();
  const nodeRef = useRef<HTMLSpanElement>(null);
  const safeValue = Number.isFinite(value) ? value : 0;

  const motionVal = useMotionValue(safeValue);
  const springVal = useSpring(motionVal, springOptions ?? DEFAULT_NUMBER_SPRING);

  const formatOutput = (n: number): string => {
    if (format) {
      return `${prefix}${format(n)}${suffix}`;
    }
    const clamped = decimals === 0 ? Math.round(n) : n;
    return `${prefix}${clamped.toFixed(decimals)}${suffix}`;
  };

  const formatRef = useRef(formatOutput);
  formatRef.current = formatOutput;

  useEffect(() => {
    if (shouldReduceMotion) {
      motionVal.jump(safeValue);
      if (nodeRef.current) {
        nodeRef.current.textContent = formatRef.current(safeValue);
      }
      return;
    }
    motionVal.set(safeValue);
  }, [safeValue, shouldReduceMotion, motionVal]);

  useEffect(() => {
    const unsubscribe = springVal.on('change', (latest) => {
      if (nodeRef.current) {
        nodeRef.current.textContent = formatRef.current(latest);
      }
    });
    return unsubscribe;
  }, [springVal]);

  return (
    <span ref={nodeRef} className={cn('tabular-nums', className)}>
      {formatOutput(safeValue)}
    </span>
  );
}

export interface AnimatedScorelineProps {
  runs: number;
  wickets: number;
  className?: string;
  separator?: string;
  separatorClassName?: string;
  wicketsClassName?: string;
}

/**
 * Broadcast scoreline with vertical flip/roll transition whenever runs
 * or wickets change. Honors prefers-reduced-motion.
 */
export function AnimatedScoreline({
  runs,
  wickets,
  className,
  separator = '/',
  separatorClassName,
  wicketsClassName,
}: AnimatedScorelineProps) {
  const shouldReduceMotion = useReducedMotion();
  const prevRunsRef = useRef(runs);
  const prevWicketsRef = useRef(wickets);

  const runsDirection = runs >= prevRunsRef.current ? 1 : -1;
  const wicketsDirection = wickets >= prevWicketsRef.current ? 1 : -1;

  useEffect(() => {
    prevRunsRef.current = runs;
  }, [runs]);

  useEffect(() => {
    prevWicketsRef.current = wickets;
  }, [wickets]);

  return (
    <span
      className={cn(
        'inline-flex items-baseline tabular-nums tracking-tight',
        className,
      )}
    >
      <span className="relative inline-flex overflow-hidden align-baseline">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={runs}
            className="inline-block"
            initial={
              shouldReduceMotion
                ? { opacity: 1 }
                : { y: runsDirection * 14, opacity: 0 }
            }
            animate={{ y: 0, opacity: 1 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { y: runsDirection * -14, opacity: 0 }
            }
            transition={shouldReduceMotion ? { duration: 0 } : snappySpring}
          >
            {runs}
          </motion.span>
        </AnimatePresence>
      </span>
      <span
        className={cn('mx-[0.06em] opacity-45', separatorClassName)}
        aria-hidden="true"
      >
        {separator}
      </span>
      <span
        className={cn(
          'relative inline-flex overflow-hidden align-baseline',
          wicketsClassName,
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={wickets}
            className="inline-block"
            initial={
              shouldReduceMotion
                ? { opacity: 1 }
                : { y: wicketsDirection * 14, opacity: 0 }
            }
            animate={{ y: 0, opacity: 1 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { y: wicketsDirection * -14, opacity: 0 }
            }
            transition={shouldReduceMotion ? { duration: 0 } : snappySpring}
          >
            {wickets}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}
