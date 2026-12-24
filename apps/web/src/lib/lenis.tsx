import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Lenis from 'lenis';
import { usePrefersReducedMotion } from './useMediaQuery';

export interface ScrollToOptions {
  offset?: number;
  immediate?: boolean;
  duration?: number;
}

export interface LenisContextValue {
  lenis: Lenis | null;
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | number | HTMLElement, options?: ScrollToOptions) => void;
}

const LenisContext = createContext<LenisContextValue>({
  lenis: null,
  stop: () => {},
  start: () => {},
  scrollTo: () => {},
});

export function useLenis(): LenisContextValue {
  return useContext(LenisContext);
}

export interface SmoothScrollProviderProps {
  children: ReactNode;
  /** Disable Lenis on coarse touch devices for native momentum scrolling. Defaults to true. */
  disableOnTouch?: boolean;
}

function isBodyScrollLocked(): boolean {
  if (typeof document === 'undefined') return false;
  const body = document.body;
  return (
    body.style.overflow === 'hidden' ||
    body.hasAttribute('data-scroll-locked') ||
    document.documentElement.style.overflow === 'hidden'
  );
}

export function SmoothScrollProvider({
  children,
  disableOnTouch = true,
}: SmoothScrollProviderProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion) {
      return;
    }

    if (disableOnTouch && typeof window.matchMedia === 'function') {
      const isCoarse = window.matchMedia('(pointer: coarse)').matches;
      if (isCoarse) return;
    }

    const instance = new Lenis({
      duration: 0.95,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
      wheelMultiplier: 0.95,
      prevent: (node: HTMLElement) => {
        if (!node) return false;
        return Boolean(
          node.closest('[data-lenis-prevent]') ||
            node.closest('[role="dialog"]') ||
            node.closest('[data-radix-scroll-area-viewport]')
        );
      },
    });

    lenisRef.current = instance;
    setLenis(instance);

    let rafId = 0;
    const raf = (time: number) => {
      instance.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    const syncScrollLock = () => {
      if (isBodyScrollLocked()) {
        instance.stop();
      } else {
        instance.start();
      }
    };

    const observer = new MutationObserver(syncScrollLock);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'data-scroll-locked'],
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
    });

    syncScrollLock();

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
      instance.destroy();
      lenisRef.current = null;
      setLenis(null);
    };
  }, [prefersReducedMotion, disableOnTouch]);

  const stop = useCallback(() => {
    lenisRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    lenisRef.current?.start();
  }, []);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options?: ScrollToOptions) => {
      const instance = lenisRef.current;
      if (instance) {
        instance.scrollTo(target, options);
        return;
      }

      if (typeof window === 'undefined') return;
      if (typeof target === 'number') {
        window.scrollTo({
          top: target,
          behavior: options?.immediate ? 'auto' : 'smooth',
        });
        return;
      }
      const el =
        typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
      el?.scrollIntoView({
        behavior: options?.immediate ? 'auto' : 'smooth',
      });
    },
    []
  );

  const value = useMemo<LenisContextValue>(
    () => ({ lenis, stop, start, scrollTo }),
    [lenis, stop, start, scrollTo]
  );

  return <LenisContext.Provider value={value}>{children}</LenisContext.Provider>;
}
