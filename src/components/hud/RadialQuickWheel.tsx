import { useState, type KeyboardEvent } from 'react';
import { useDrag } from '@use-gesture/react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Crosshair,
  Disc3,
  Hammer,
  Layers,
  Pickaxe,
  Radio,
  ScanSearch,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import {
  M3_REDUCED_FADE,
  M3_SPATIAL_SPRING,
  useReducedMotionPref,
} from '../../styles/motionTokens';
import { MULTI_TOOL_MODES } from '../../systems/multiToolEngine';
import type { MultiToolMode } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

const MODE_ICON: Record<MultiToolMode, typeof Pickaxe> = {
  mining: Pickaxe,
  sculptor: Layers,
  visor: ScanSearch,
  defense: Crosshair,
  builder: Hammer,
  extractor: Radio,
};

/**
 * M3 Radial Quick-Swap Wheel & Strip:
 * - Supports 1–6 custom/default hotkeys, compact bar tap, Left/Right arrows + Enter,
 *   AND M3 spring fan-out radial wheel with @use-gesture/react drag-to-slice selection.
 */
export function RadialQuickWheel() {
  const activeMode = useSimStore((s) => s.fleet.activeToolMode);
  const setActiveToolMode = useSimStore((s) => s.fleet.setActiveToolMode);
  const activeDrawer = useSimStore((s) => s.ui.activeDrawer);
  const unlockedTabs = useSimStore((s) => s.meta.unlockedTabs);
  const showAllTabs = useSimStore((s) => s.settings.settings.showAllTabs);
  const reducedMotion = useReducedMotionPref();

  const [radialOpen, setRadialOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const visible =
    activeDrawer === 'none' && (showAllTabs || unlockedTabs.includes('tools'));

  const bindWheelDrag = useDrag(
    ({ active, movement: [mx, my], tap }) => {
      if (tap) return;
      if (active) {
        if (!radialOpen) setRadialOpen(true);
        const dist = Math.hypot(mx, my);
        if (dist >= 24) {
          const angle = Math.atan2(my, mx);
          const norm = ((angle + Math.PI * 2) % (Math.PI * 2));
          const slice = Math.floor((norm / (Math.PI * 2)) * MULTI_TOOL_MODES.length);
          setHoveredIdx(Math.min(MULTI_TOOL_MODES.length - 1, Math.max(0, slice)));
        } else {
          setHoveredIdx(null);
        }
      } else {
        if (hoveredIdx !== null) {
          const chosen = MULTI_TOOL_MODES[hoveredIdx];
          if (chosen) setActiveToolMode(chosen.id);
          setRadialOpen(false);
          setHoveredIdx(null);
        }
      }
    },
    { filterTaps: true },
  );

  if (!visible) return null;

  const handleStripKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = MULTI_TOOL_MODES.findIndex((m) => m.id === activeMode);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = MULTI_TOOL_MODES[(idx + 1) % MULTI_TOOL_MODES.length];
      if (next) setActiveToolMode(next.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev =
        MULTI_TOOL_MODES[(idx - 1 + MULTI_TOOL_MODES.length) % MULTI_TOOL_MODES.length];
      if (prev) setActiveToolMode(prev.id);
    }
  };

  return (
    <div className="relative flex flex-col items-center">
      {/* Floating M3 Radial Pie Overlay when fan-out is open */}
      <AnimatePresence>
        {radialOpen && (
          <motion.div
            role="menu"
            aria-label={MICROCOPY.hud.radialWheelLabel}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
            transition={reducedMotion ? M3_REDUCED_FADE : M3_SPATIAL_SPRING}
            className="pointer-events-auto absolute bottom-14 z-20 flex h-48 w-48 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] shadow-2xl"
          >
            <div className="pointer-events-none text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                {MICROCOPY.hud.radialWheelLabel}
              </div>
              <div className="text-xs font-bold text-[var(--color-accent-solar)]">
                {hoveredIdx !== null
                  ? MULTI_TOOL_MODES[hoveredIdx]?.label
                  : MULTI_TOOL_MODES.find((m) => m.id === activeMode)?.label}
              </div>
            </div>

            {MULTI_TOOL_MODES.map((m, idx) => {
              const Icon = MODE_ICON[m.id];
              const theta = (idx / MULTI_TOOL_MODES.length) * Math.PI * 2 - Math.PI / 2;
              const radius = 64;
              const ox = Math.cos(theta) * radius;
              const oy = Math.sin(theta) * radius;
              const isSelected = hoveredIdx === idx || activeMode === m.id;
              return (
                <div
                  key={m.id}
                  style={{ transform: `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)` }}
                  className="absolute"
                >
                  <TactileButton
                    role="menuitemradio"
                    aria-checked={activeMode === m.id}
                    variant={isSelected ? 'bio' : 'secondary'}
                    size="icon"
                    className="min-h-[44px] min-w-[44px] rounded-full"
                    dataTip={`${m.label} (${m.hotkey})`}
                    onClick={() => {
                      setActiveToolMode(m.id);
                      setRadialOpen(false);
                    }}
                  >
                    <Icon className="h-4 w-4" />
                  </TactileButton>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Horizontal Quick-Swap Strip + Radial Drag Launcher */}
      <div
        data-testid="multitool-wheel"
        data-hud-chrome="true"
        role="radiogroup"
        aria-label="Multi-Tool modes"
        onKeyDown={handleStripKeyDown}
        className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] px-2 py-1 shadow-lg"
      >
        <div {...bindWheelDrag()} className="touch-none">
          <TactileButton
            variant={radialOpen ? 'primary' : 'ghost'}
            size="sm"
            aria-expanded={radialOpen}
            aria-label={MICROCOPY.hud.radialWheelLabel}
            data-testid="radial-wheel-trigger"
            dataTip="Open radial tool wheel or drag to select"
            className="min-h-[38px] shrink-0 px-2"
            onClick={() => setRadialOpen((v) => !v)}
          >
            <Disc3 className="h-3.5 w-3.5" />
          </TactileButton>
        </div>

        {MULTI_TOOL_MODES.map((m) => {
          const Icon = MODE_ICON[m.id];
          const isActive = activeMode === m.id;
          return (
            <TactileButton
              key={m.id}
              role="radio"
              aria-checked={isActive}
              variant={isActive ? 'bio' : 'ghost'}
              size="sm"
              active={isActive}
              data-testid={`tool-mode-${m.id}`}
              dataTip={`${m.label} (${m.hotkey}) · ${m.summary}`}
              className="min-h-[38px] shrink-0 gap-1 px-2 text-[11px]"
              onClick={() => setActiveToolMode(m.id)}
            >
              <span className="hidden font-numeric text-[10px] opacity-75 sm:inline">
                {m.hotkey}
              </span>
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">{m.label.split(' ')[0]}</span>
            </TactileButton>
          );
        })}
      </div>
    </div>
  );
}
