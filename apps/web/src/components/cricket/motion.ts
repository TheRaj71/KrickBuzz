import type { TargetAndTransition, Transition, Variants } from 'framer-motion';

/**
 * Shared Apple-grade motion tokens for Krikbuzz Live.
 * Solid editorial broadcast feel: purposeful springs, crisp deceleration,
 * full prefers-reduced-motion support.
 */

export const broadcastEase = [0.22, 1, 0.36, 1] as const;

export const appleSpring: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 32,
  mass: 0.9,
};

export const snappySpring: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 36,
  mass: 0.7,
};

export const sheetSpring: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 38,
  mass: 0.95,
};

export const gentleSpring: Transition = {
  type: 'spring',
  stiffness: 240,
  damping: 28,
  mass: 1,
};

export const broadcastTransition: Transition = {
  duration: 0.28,
  ease: broadcastEase,
};

export const instantTransition: Transition = {
  duration: 0,
};

export const reducedMotionConfig = {
  reducedMotion: 'user' as const,
  transition: instantTransition,
};

export function getMotionTransition(
  shouldReduceMotion: boolean | null | undefined,
  fallback: Transition = appleSpring,
): Transition {
  return shouldReduceMotion ? instantTransition : fallback;
}

export const cardReveal: Variants = {
  hidden: {
    opacity: 0,
    y: 12,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: appleSpring,
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.18, ease: broadcastEase },
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.025,
      staggerDirection: -1,
    },
  },
};

export const panelSlide: Variants = {
  hidden: {
    opacity: 0,
    x: 16,
  },
  visible: {
    opacity: 1,
    x: 0,
    transition: appleSpring,
  },
  exit: {
    opacity: 0,
    x: -12,
    transition: { duration: 0.18, ease: broadcastEase },
  },
};

export const overlayBanner: Variants = {
  hidden: {
    opacity: 0,
    y: -18,
    scale: 0.96,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: snappySpring,
  },
  exit: {
    opacity: 0,
    y: -12,
    scale: 0.97,
    transition: { duration: 0.2, ease: broadcastEase },
  },
};

export const hoverLift: TargetAndTransition = {
  y: -2,
  transition: snappySpring,
};

export const tapPress: TargetAndTransition = {
  scale: 0.975,
  transition: snappySpring,
};

export const cardInteraction = {
  whileHover: hoverLift,
  whileTap: tapPress,
} as const;
