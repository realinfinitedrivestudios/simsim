import { useEffect, useState } from 'react';
import {
  Check,
  Flame,
  Heart,
  Scan,
  ShieldAlert,
  Sparkles,
  X,
  ZapOff,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import {
  ecosystemBridge,
  type ProjectedCitizenMood,
  type ProjectedVisorTarget,
} from '../../scene/visorTargetsBridge';
import { playSpeciesCall } from '../../services/proceduralAudioBio';
import { simBus } from '../../services/simBus';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

/**
 * Visor Scanner HUD + Street-Level Diorama Citizen Mood Bubbles + All-Fauna Completion Banner.
 * Maintains 80%+ unobstructed 3D viewport: thin corner brackets (pointer-events-none) and
 * crisp click-to-scan projected reticles with 0.55s radial lock fill.
 */
export function VisorScannerHud() {
  const phase = useSimStore((s) => s.ui.phase);
  const visorActive = useSimStore((s) => s.ui.visorActive);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const discoveredSpecies = useSimStore((s) => s.meta.discoveredSpecies);
  const faunaCompleteBanner = useSimStore((s) => s.meta.faunaCompleteBanner);

  const toggleVisor = useSimStore((s) => s.ui.toggleVisor);
  const openDrawer = useSimStore((s) => s.ui.openDrawer);
  const scanSpecies = useSimStore((s) => s.meta.scanSpecies);
  const dismissFaunaBanner = useSimStore((s) => s.meta.dismissFaunaBanner);

  const [targets, setTargets] = useState<ProjectedVisorTarget[]>([]);
  const [moods, setMoods] = useState<ProjectedCitizenMood[]>([]);
  const [lockingId, setLockingId] = useState<string | null>(null);
  const [lockProgress, setLockProgress] = useState(0);

  // Lightweight 10 Hz poll from the zero-GC Three.js bridge
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      if (visorActive) {
        setTargets([...ecosystemBridge.visorTargets]);
        setMoods([]);
      } else {
        setTargets([]);
        setMoods([...ecosystemBridge.citizenMoods]);
      }
    }, 110);
    return () => window.clearInterval(id);
  }, [phase, visorActive]);

  if (phase !== 'playing') return null;

  const discoveredSet = new Set(discoveredSpecies.map((d) => d.dnaHash));

  const handleLockAndScan = (target: ProjectedVisorTarget) => {
    if (lockingId) return;
    setLockingId(target.id);
    setLockProgress(0);
    simBus.emit('audio:cue', { kind: 'visor_lock' });

    const durationMs = 550;
    const start = performance.now();
    const tick = () => {
      const elapsed = performance.now() - start;
      const pct = Math.min(1, elapsed / durationMs);
      setLockProgress(pct);
      if (pct < 1) {
        window.requestAnimationFrame(tick);
      } else {
        setLockingId(null);
        setLockProgress(0);
        if (target.bioVoiceDna) {
          void playSpeciesCall(target.bioVoiceDna, {
            distanceMeters: target.distanceM,
            priority: 'user',
          });
        }
        scanSpecies({
          dnaHash: target.dnaHash,
          portalCode: activePortalCode,
          category: target.category,
          name: target.name,
          niche: target.niche,
          yieldMaterial: target.yieldMaterial,
          paletteHex: target.paletteHex,
          morphologySeed: target.morphologySeed,
          bioVoiceDna: target.bioVoiceDna,
        });
      }
    };
    window.requestAnimationFrame(tick);
  };

  return (
    <>
      {/* Street-level Diorama Citizen Mood Bubbles (visible only when camera < 24m) */}
      {!visorActive && moods.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
        >
          {moods.map((m) => (
            <div
              key={m.id}
              style={{
                left: `${(m.screenX * 100).toFixed(1)}%`,
                top: `${(m.screenY * 100).toFixed(1)}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-full rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] p-1 shadow-md"
            >
              {m.mood === 'healthy' && (
                <Heart className="h-3 w-3 text-[var(--color-accent-bio)]" />
              )}
              {m.mood === 'overheated' && (
                <Flame className="h-3 w-3 text-[var(--color-accent-solar)]" />
              )}
              {m.mood === 'low_power' && (
                <ZapOff className="h-3 w-3 text-[var(--color-accent-danger)]" />
              )}
              {m.mood === 'sheltering' && (
                <ShieldAlert className="h-3 w-3 text-[var(--color-accent-cyan)]" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Celebratory 100% Planet Fauna Completion Banner */}
      {faunaCompleteBanner && (
        <div
          role="status"
          data-testid="all-fauna-banner"
          className="pointer-events-auto fixed left-1/2 top-24 z-30 flex w-[92%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[var(--color-accent-bio)] bg-[var(--color-surface-panel)] px-4 py-3 shadow-2xl"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="h-5 w-5 shrink-0 text-[var(--color-accent-bio)]" />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-[var(--color-ink-primary)]">
                {MICROCOPY.discovery.allFaunaFound}
              </div>
              <div className="text-xs text-[var(--color-accent-bio)]">
                {MICROCOPY.discovery.allFaunaSub} (+{faunaCompleteBanner.bonusPct}% total)
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <TactileButton
              variant="bio"
              size="sm"
              onClick={() => {
                dismissFaunaBanner();
                openDrawer('atlas');
              }}
            >
              <span>{MICROCOPY.tabs.atlasShort}</span>
            </TactileButton>
            <TactileButton
              variant="ghost"
              size="sm"
              aria-label="Dismiss banner"
              onClick={() => dismissFaunaBanner()}
            >
              <X className="h-4 w-4" />
            </TactileButton>
          </div>
        </div>
      )}

      {/* Sleek Bio-Visor Scanner Overlay */}
      {visorActive && (
        <div
          data-testid="visor-scanner-hud"
          className="pointer-events-none fixed inset-0 z-20"
        >
          {/* Thin Corner Targeting Brackets (keeps center 80%+ completely open) */}
          <div className="absolute left-5 top-20 h-10 w-10 border-l-2 border-t-2 border-[var(--color-accent-cyan)] opacity-80" />
          <div className="absolute right-5 top-20 h-10 w-10 border-r-2 border-t-2 border-[var(--color-accent-cyan)] opacity-80" />
          <div className="absolute bottom-24 left-5 h-10 w-10 border-b-2 border-l-2 border-[var(--color-accent-cyan)] opacity-80" />
          <div className="absolute bottom-24 right-5 h-10 w-10 border-b-2 border-r-2 border-[var(--color-accent-cyan)] opacity-80" />

          {/* Slim Bottom-Center Visor Status Strip (keeps top HUD & horizon reticles 100% unobstructed) */}
          <div className="pointer-events-auto fixed bottom-20 left-1/2 z-30 flex w-fit max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl border border-[var(--color-accent-cyan)] bg-[var(--color-surface-hud)] px-3.5 py-1.5 shadow-xl sm:bottom-24">
            <Scan className="h-4 w-4 shrink-0 text-[var(--color-accent-cyan)]" />
            <div className="text-xs">
              <span className="font-semibold text-[var(--color-ink-primary)]">
                {MICROCOPY.discovery.visorTitle}
              </span>
              <span className="ml-2 hidden text-[var(--color-ink-secondary)] sm:inline">
                {MICROCOPY.discovery.visorHint}
              </span>
            </div>
            <TactileButton
              variant="ghost"
              size="sm"
              aria-label="Exit bio-visor"
              onClick={() => toggleVisor(false)}
            >
              <X className="h-3.5 w-3.5" />
            </TactileButton>
          </div>

          {/* Projected Screen-Space Organism & Vein Target Reticles */}
          {targets.map((target) => {
            const isScanned = discoveredSet.has(target.dnaHash);
            const isLocking = lockingId === target.id;
            const ringStroke = 2 * Math.PI * 16;
            return (
              <button
                key={target.id}
                type="button"
                data-testid={`visor-reticle-${target.category}`}
                aria-label={`${isScanned ? 'Inspect' : 'Scan'} ${target.name}`}
                style={{
                  left: `${(target.screenX * 100).toFixed(1)}%`,
                  top: `${(target.screenY * 100).toFixed(1)}%`,
                }}
                onClick={() => handleLockAndScan(target)}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 focus-visible:outline-none"
              >
                <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] shadow-lg">
                  <svg className="absolute inset-0 h-10 w-10 -rotate-90" viewBox="0 0 40 40">
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      fill="none"
                      stroke={isScanned ? 'var(--color-accent-bio)' : 'var(--color-accent-cyan)'}
                      strokeWidth="2.5"
                      strokeDasharray={ringStroke}
                      strokeDashoffset={
                        isLocking ? ringStroke * (1 - lockProgress) : isScanned ? 0 : ringStroke * 0.65
                      }
                    />
                  </svg>
                  {isScanned ? (
                    <Check className="h-4 w-4 text-[var(--color-accent-bio)]" />
                  ) : (
                    <Scan className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                  )}
                </span>
                <span className="max-w-[140px] truncate rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-ink-primary)] shadow">
                  {target.name} · {target.distanceM}m
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
