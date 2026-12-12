import { useEffect } from 'react';
import { Dices, Play, RotateCw } from 'lucide-react';
import { useI18n } from '../services/i18n';
import { useSimStore } from '../store/useSimStore';
import { TactileButton } from './TactileButton';

export function TitleOverlay() {
  const { t, tp, tip } = useI18n();
  const phase = useSimStore((s) => s.ui.phase);
  const seed = useSimStore((s) => s.world.seed);
  const hasAnySave = useSimStore((s) => s.ui.hasAnySave);
  const slots = useSimStore((s) => s.ui.slots);
  const startPlay = useSimStore((s) => s.ui.startPlay);
  const rollNewSeed = useSimStore((s) => s.world.rollNewSeed);

  const mostRecentSlot = slots
    .filter((s): s is NonNullable<typeof s> => s !== null)
    .sort((a, b) => b.savedAt - a.savedAt)[0];

  useEffect(() => {
    if (phase !== 'title') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        void startPlay(mostRecentSlot?.slotId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, startPlay, mostRecentSlot]);

  if (phase !== 'title') return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Upper-left calm negative-space composition leaving right-center Command Spire unobstructed */}
      <div className="pointer-events-auto max-w-md pt-4 sm:pt-8">
        {/* Bespoke inline SVG crest & title emblem */}
        <div className="flex items-center gap-4">
          <svg
            viewBox="0 0 64 64"
            className="h-14 w-14 shrink-0 sm:h-16 sm:w-16"
            aria-hidden="true"
          >
            <circle
              cx="32"
              cy="32"
              r="28"
              fill="var(--color-surface-hud)"
              stroke="var(--color-border-strong)"
              strokeWidth="2"
            />
            <ellipse
              cx="32"
              cy="34"
              rx="22"
              ry="8"
              fill="none"
              stroke="var(--color-accent-orbital)"
              strokeWidth="2.2"
              transform="rotate(-14 32 34)"
            />
            <polygon
              points="32,11 39,34 35,48 29,48 25,34"
              fill="var(--color-ink-primary)"
              stroke="var(--color-void)"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon
              points="32,11 35,20 29,20"
              fill="var(--color-accent-solar)"
            />
            <circle cx="48" cy="18" r="3.5" fill="var(--color-accent-solar)" />
          </svg>

          <div>
            <h1 className="font-display hud-stroke text-4xl font-bold tracking-tight text-[var(--color-ink-primary)] sm:text-5xl">
              {t('appName')}
            </h1>
            <p className="hud-stroke mt-1 text-sm font-medium text-[var(--color-ink-secondary)]">
              {t('tagline')}
            </p>
          </div>
        </div>

        {/* Seed line (clean unboxed metadata) */}
        <div className="mt-6 flex items-center gap-3 text-xs font-medium text-[var(--color-ink-secondary)]">
          <span>{t('title.seedLabel')}</span>
          <span aria-hidden="true">·</span>
          <span className="font-numeric text-[var(--color-ink-primary)]">{seed}</span>
          {mostRecentSlot && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {t('hud.slotModules', {
                  slot: mostRecentSlot.slotId,
                  modules: tp('hud.module', mostRecentSlot.buildingCount),
                })}
              </span>
            </>
          )}
        </div>

        {/* Primary CTA + Secondary actions (<= 3 actions total) */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <TactileButton
            variant="primary"
            size="lg"
            data-start="true"
            dataTip="Enter the 3D colony basin"
            onClick={(e) => {
              e.currentTarget.blur();
              void startPlay(hasAnySave && mostRecentSlot ? mostRecentSlot.slotId : undefined);
            }}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {hasAnySave ? t('title.continueColony') : t('title.startNew')}
            </span>
          </TactileButton>

          {hasAnySave && (
            <TactileButton
              variant="secondary"
              size="lg"
              dataTip="Begin a fresh seeded colony"
              onClick={(e) => {
                e.currentTarget.blur();
                void startPlay(undefined);
              }}
            >
              <RotateCw className="h-4 w-4" />
              <span>{t('title.startNew')}</span>
            </TactileButton>
          )}

          <TactileButton
            variant="ghost"
            size="lg"
            dataTip={tip('rollSeed')}
            onClick={() => rollNewSeed()}
          >
            <Dices className="h-4 w-4" />
            <span>{t('title.newSeed')}</span>
          </TactileButton>
        </div>
      </div>

      {/* Single flat borderless control hint in bottom safe margin */}
      <div className="text-center">
        <p className="hud-stroke text-xs font-medium text-[var(--color-ink-secondary)]">
          {t('title.controlsHint')}
        </p>
      </div>
    </div>
  );
}
