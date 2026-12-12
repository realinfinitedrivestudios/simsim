import { useEffect, useState } from 'react';
import { useSimStore } from '../store/useSimStore';

/**
 * Material Design 3 Expressive Motion Springs
 * Spatial spring: crisp physical rebound with gentle overshoot.
 * Effects spring: critically damped / overdamped (damping ratio >= 1.0) so opacity/color never bounce.
 */
export const M3_SPATIAL_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 28,
  mass: 0.85,
};

export const M3_TAP_SPRING = {
  type: 'spring' as const,
  stiffness: 620,
  damping: 28,
  mass: 0.8,
};

export const M3_EFFECTS_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 40,
  mass: 1,
};

export const M3_REDUCED_FADE = {
  duration: 0.12,
};

/**
 * Computes exact damping ratio zeta = c / (2 * sqrt(k * m)) for spring unit verification.
 */
export function computeSpringDampingRatio(spring: {
  stiffness: number;
  damping: number;
  mass?: number;
}): number {
  const m = spring.mass ?? 1;
  return spring.damping / (2 * Math.sqrt(spring.stiffness * m));
}

/**
 * Unified reduced-motion check combining OS prefers-reduced-motion media query
 * and user settings.reducedMotion toggle.
 */
export function useReducedMotionPref(): boolean {
  const settingsReduced = useSimStore((s) => s.settings.settings.reducedMotion);
  const [osReduced, setOsReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setOsReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return settingsReduced || osReduced;
}
