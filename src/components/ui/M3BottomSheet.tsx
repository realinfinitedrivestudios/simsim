import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useDrag } from '@use-gesture/react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import {
  M3_REDUCED_FADE,
  M3_SPATIAL_SPRING,
  useReducedMotionPref,
} from '../../styles/motionTokens';
import type { SheetHeightMode } from '../../types/simContract';
import { TactileButton } from './TactileButton';

export interface M3BottomSheetProps {
  open: boolean;
  heading: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

const SHEET_HEIGHT_CLASSES: Record<SheetHeightMode, string> = {
  peek: 'max-h-[42vh] min-h-[38vh]',
  half: 'max-h-[78vh] min-h-[54vh]',
  full: 'max-h-[92vh] min-h-[84vh]',
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible Material Design 3 Bottom Sheet:
 * - WAI-ARIA role="dialog", aria-modal="true", aria-labelledby, aria-describedby
 * - Keyboard focus trap (Tab / Shift+Tab) + Escape dismiss + focus restoration on close
 * - 48dp-tall drag handle supporting @use-gesture/react swipe height cycling & click/Enter cycle
 * - Strictly zero backdrop-filter on .sheet-scroll body
 */
export function M3BottomSheet({
  open,
  heading,
  subtitle,
  onClose,
  children,
}: M3BottomSheetProps) {
  const titleId = useId();
  const subtitleId = useId();
  const sheetRef = useRef<HTMLElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const reducedMotion = useReducedMotionPref();
  const sheetHeightMode = useSimStore((s) => s.settings.settings.sheetHeightMode);
  const setSheetHeightMode = useSimStore((s) => s.settings.setSheetHeightMode);
  const cycleSheetHeightMode = useSimStore((s) => s.settings.cycleSheetHeightMode);

  // Focus capture, Tab focus trap, Escape close & focus restore
  useEffect(() => {
    if (!open) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;

    const focusFirstTimer = window.setTimeout(() => {
      const container = sheetRef.current;
      if (!container) return;
      if (!container.contains(document.activeElement)) {
        const first = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        if (first) {
          first.focus({ preventScroll: true });
        } else {
          container.focus({ preventScroll: true });
        }
      }
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      const container = sheetRef.current;
      if (!container) return;
      if (e.key === 'Tab') {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keydown', onEscape, false);
    return () => {
      window.clearTimeout(focusFirstTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keydown', onEscape, false);
      const prev = lastFocusedRef.current;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [open]);

  const bindDrag = useDrag(
    ({ last, movement: [, my], velocity: [, vy], direction: [, dy] }) => {
      if (!last) return;
      const fastSwipeDown = dy > 0 && vy > 0.65 && my > 48;
      const dragDown = my > 72;
      const dragUp = my < -64;

      if (fastSwipeDown && sheetHeightMode === 'peek') {
        onClose();
        return;
      }
      if (dragDown || fastSwipeDown) {
        if (sheetHeightMode === 'full') setSheetHeightMode('half');
        else if (sheetHeightMode === 'half') setSheetHeightMode('peek');
        else onClose();
      } else if (dragUp) {
        if (sheetHeightMode === 'peek') setSheetHeightMode('half');
        else if (sheetHeightMode === 'half') setSheetHeightMode('full');
      }
    },
    { axis: 'y', filterTaps: true },
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-30 flex items-end justify-center p-0 sm:p-4">
          {/* Dismiss scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.08 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--color-surface-scrim)] backdrop-blur-[2px]"
            aria-hidden="true"
          />

          {/* M3 Bottom Sheet Panel */}
          <motion.section
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={subtitle ? subtitleId : undefined}
            tabIndex={-1}
            data-sheet-height={sheetHeightMode}
            data-testid="m3-bottom-sheet"
            initial={reducedMotion ? { opacity: 0 } : { y: 36, opacity: 0.85 }}
            animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
            exit={
              reducedMotion
                ? { opacity: 0, transition: { duration: 0.08 } }
                : { y: 24, opacity: 0, transition: { duration: 0.12, ease: [0.2, 0, 0, 1] } }
            }
            transition={
              reducedMotion
                ? M3_REDUCED_FADE
                : {
                    y: M3_SPATIAL_SPRING,
                    opacity: { duration: 0.08 },
                  }
            }
            className={`relative z-10 flex w-full max-w-[640px] flex-col overflow-hidden rounded-t-[var(--radius-sheet)] border border-b-0 border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] shadow-2xl transition-[max-height] duration-200 sm:rounded-[var(--radius-sheet)] sm:border-b ${SHEET_HEIGHT_CLASSES[sheetHeightMode]}`}
          >
            {/* 48dp Accessible Drag & Snap Handle Bar */}
            <div
              {...bindDrag()}
              className="flex min-h-[48px] touch-none select-none items-center justify-between px-5 pt-1"
            >
              <TactileButton
                variant="ghost"
                size="icon"
                className="min-h-[44px] min-w-[44px]"
                data-testid="sheet-height-cycle-btn"
                aria-label={`${MICROCOPY.tooltips.cycleSheetHeight} (${sheetHeightMode})`}
                dataTip={MICROCOPY.tooltips.cycleSheetHeight}
                onClick={() => cycleSheetHeightMode()}
              >
                {sheetHeightMode === 'full' ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </TactileButton>

              <button
                type="button"
                aria-label={`${MICROCOPY.tooltips.cycleSheetHeight}: ${sheetHeightMode}`}
                data-tip={MICROCOPY.tooltips.cycleSheetHeight}
                onClick={() => cycleSheetHeightMode()}
                className="flex h-12 flex-1 cursor-grab items-center justify-center active:cursor-grabbing"
              >
                <span className="h-1.5 w-12 rounded-full bg-[var(--color-border-strong)]" />
              </button>

              <TactileButton
                variant="ghost"
                size="icon"
                data-testid="sheet-close-btn"
                aria-label="Close panel"
                dataTip="Close drawer"
                onClick={onClose}
              >
                <X className="h-5 w-5" />
              </TactileButton>
            </div>

            {/* Header */}
            <div className="border-b border-[var(--color-border-subtle)] px-5 pb-3">
              <h2
                id={titleId}
                className="font-display text-lg font-bold text-[var(--color-ink-primary)]"
              >
                {heading}
              </h2>
              {subtitle && (
                <p id={subtitleId} className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {subtitle}
                </p>
              )}
            </div>

            {/* Scrollable Body (strictly zero backdrop-filter) */}
            <div className="sheet-scroll flex-1 overflow-y-auto px-5 py-4">{children}</div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
