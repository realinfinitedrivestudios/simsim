import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ecosystemBridge } from '../scene/visorTargetsBridge';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { M3_EFFECTS_SPRING, M3_REDUCED_FADE, useReducedMotionPref } from '../styles/motionTokens';
import { AnimatePresence, motion } from 'motion/react';

interface TooltipState {
  text: string;
  x: number;
  y: number;
  placement: 'top' | 'bottom';
}

const COLD_HOVER_DELAY_MS = 260;
const WARM_HOVER_DELAY_MS = 60;
const WARM_WINDOW_MS = 500;
const FOCUS_DELAY_MS = 120;

/**
 * Hardened Root Portal Tooltip Layer:
 * - Renders [data-tip] inside document.body at z-[9999]
 * - Desktop mouse/pen hover (260ms cold / 60ms warm) & keyboard :focus-visible (120ms) ONLY
 * - Strictly ignores coarse/touch pointers so tooltips never get stuck on Android or iPad
 * - Auto-flips top/bottom and clamps 12px inside viewport safe edges
 * - Dismisses immediately on pointerdown, scroll, wheel, Escape, element disconnect,
 *   settings.tooltipsEnabled = false, or PREVIEW_CARD_STATE { open: true }
 */
export function GlobalTooltipLayer() {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const tooltipsEnabled = useSimStore((s) => s.settings.settings.tooltipsEnabled);
  const reducedMotion = useReducedMotionPref();

  useEffect(() => {
    if (!tooltipsEnabled) {
      setTip(null);
      return;
    }

    let activeTarget: HTMLElement | null = null;
    let delayTimer: number | null = null;
    let lastHideTimestamp = 0;

    const clearTimer = () => {
      if (delayTimer !== null) {
        window.clearTimeout(delayTimer);
        delayTimer = null;
      }
    };

    const showFor = (el: HTMLElement) => {
      if (!el.isConnected || ecosystemBridge.previewCardOpen) return;
      const text = el.getAttribute('data-tip');
      if (!text) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      const spaceAbove = rect.top;
      const placement: 'top' | 'bottom' = spaceAbove > 72 ? 'top' : 'bottom';
      const minX = 124;
      const maxX = Math.max(minX, window.innerWidth - 124);
      const x = Math.min(Math.max(rect.left + rect.width / 2, minX), maxX);
      const y = placement === 'top' ? Math.max(12, rect.top - 10) : Math.min(window.innerHeight - 12, rect.bottom + 10);
      setTip({ text, x, y, placement });
    };

    const scheduleShow = (el: HTMLElement, delayMs: number) => {
      clearTimer();
      activeTarget = el;
      if (delayMs <= 0) {
        showFor(el);
        return;
      }
      delayTimer = window.setTimeout(() => {
        delayTimer = null;
        if (activeTarget === el && el.isConnected) {
          showFor(el);
        }
      }, delayMs);
    };

    const clear = () => {
      clearTimer();
      if (activeTarget) {
        lastHideTimestamp = performance.now();
      }
      activeTarget = null;
      setTip(null);
    };

    const unsubPreview = simBus.on('PREVIEW_CARD_STATE', ({ open }) => {
      if (open) clear();
    });

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || ecosystemBridge.previewCardOpen) {
        clear();
        return;
      }
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tip]');
      if (target) {
        if (target === activeTarget) return;
        const isWarm = performance.now() - lastHideTimestamp <= WARM_WINDOW_MS;
        scheduleShow(target, isWarm ? WARM_HOVER_DELAY_MS : COLD_HOVER_DELAY_MS);
      } else if (activeTarget) {
        clear();
      }
    };

    const onPointerOut = (e: PointerEvent) => {
      if (!activeTarget) return;
      const related = (e.relatedTarget as HTMLElement | null)?.closest<HTMLElement>('[data-tip]');
      if (related !== activeTarget) {
        clear();
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (ecosystemBridge.previewCardOpen) return;
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tip]');
      if (target && target.matches(':focus-visible')) {
        scheduleShow(target, FOCUS_DELAY_MS);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear();
    };

    const onPointerDown = () => clear();
    const onScroll = () => clear();
    const onWheel = () => clear();

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', clear, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('blur', clear);

    return () => {
      clearTimer();
      unsubPreview();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', clear, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('blur', clear);
    };
  }, [tooltipsEnabled]);

  if (!tooltipsEnabled || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {tip && (
        <motion.div
          role="tooltip"
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.96 }}
          transition={reducedMotion ? M3_REDUCED_FADE : M3_EFFECTS_SPRING}
          className="pointer-events-none fixed z-[9999] max-w-[248px] rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-center text-xs font-medium text-[var(--color-ink-primary)] shadow-xl"
          style={{
            left: `${tip.x}px`,
            top: `${tip.y}px`,
            transform:
              tip.placement === 'top'
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0%)',
          }}
        >
          {tip.text}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
