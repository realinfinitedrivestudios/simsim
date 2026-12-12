import { Clock, Home, Play, Rocket, RotateCcw, Save } from 'lucide-react';
import { useI18n } from '../services/i18n';
import { useSimStore } from '../store/useSimStore';
import { formatDecimal } from '../systems/economy';
import type { ResourceId } from '../types/simContract';
import { ResourceIcon } from './ResourceIcon';
import { TactileButton } from './TactileButton';

export function StatusModals() {
  const { t, tp, formatDuration } = useI18n();
  const phase = useSimStore((s) => s.ui.phase);
  const activeSlotId = useSimStore((s) => s.world.activeSlotId);
  const buildingCount = useSimStore((s) => s.world.buildings.length);
  const sprintsCompleted = useSimStore((s) => s.meta.sprintsCompleted);
  const starlight = useSimStore((s) => s.economy.resources.starlight);
  const offlineReceipt = useSimStore((s) => s.economy.offlineReceipt);
  const sprintSummary = useSimStore((s) => s.sprint.lastSprintSummary);

  const setPhase = useSimStore((s) => s.ui.setPhase);
  const saveToSlot = useSimStore((s) => s.ui.saveToSlot);
  const resetColony = useSimStore((s) => s.resetColony);
  const collectOfflineReceipt = useSimStore((s) => s.economy.collectOfflineReceipt);
  const closeSprintSummary = useSimStore((s) => s.sprint.closeSprintSummary);

  // 1. Pause Modal
  if (phase === 'paused') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--color-surface-scrim)] p-4">
        <section
          role="dialog"
          aria-modal="true"
          aria-label={t('modals.pauseTitle')}
          className="w-full max-w-md rounded-[var(--radius-sheet)] border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-6 shadow-2xl"
        >
          <h2 className="font-display text-2xl font-bold text-[var(--color-ink-primary)]">
            {t('modals.pauseTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
            {t('modals.pauseSubtitle')}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-center">
              <div className="font-numeric text-lg font-bold text-[var(--color-ink-primary)]">
                {buildingCount}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">
                {tp('hud.module', buildingCount)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-center">
              <div className="font-numeric text-lg font-bold text-[var(--color-ink-primary)]">
                {sprintsCompleted}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">{t('hud.sprintActive')}</div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-center">
              <div className="font-numeric text-lg font-bold text-[var(--color-accent-starlight)]">
                {formatDecimal(starlight)}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">{t('resources.starlight')}</div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <TactileButton
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => setPhase('playing')}
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{t('modals.resume')}</span>
            </TactileButton>

            <div className="grid grid-cols-2 gap-2.5">
              <TactileButton
                variant="secondary"
                size="md"
                onClick={async () => {
                  await saveToSlot(activeSlotId);
                  setPhase('playing');
                }}
              >
                <Save className="h-4 w-4" />
                <span>{t('modals.saveAndContinue')}</span>
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="md"
                onClick={() => resetColony()}
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t('modals.restartColony')}</span>
              </TactileButton>
            </div>

            <TactileButton
              variant="ghost"
              size="md"
              className="w-full"
              onClick={() => setPhase('title')}
            >
              <Home className="h-4 w-4" />
              <span>{t('modals.returnTitle')}</span>
            </TactileButton>
          </div>
        </section>
      </div>
    );
  }

  // 2. Launch Sprint Summary Modal
  if (phase === 'sprint_summary' && sprintSummary) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--color-surface-scrim)] p-4">
        <section
          role="dialog"
          aria-modal="true"
          aria-label={
            sprintSummary.succeeded
              ? t('modals.sprintVictoryTitle')
              : t('modals.sprintCompleteTitle')
          }
          className="w-full max-w-md rounded-[var(--radius-sheet)] border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-6 shadow-2xl"
        >
          <div className="flex items-center gap-2.5">
            <Rocket className="h-6 w-6 text-[var(--color-accent-solar)]" />
            <h2 className="font-display text-2xl font-bold text-[var(--color-ink-primary)]">
              {sprintSummary.succeeded
                ? t('modals.sprintVictoryTitle')
                : t('modals.sprintCompleteTitle')}
            </h2>
          </div>
          <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
            {t('modals.sprintSubtitle')}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-center">
              <div className="font-numeric text-base font-bold text-[var(--color-ink-primary)]">
                {sprintSummary.quotaReached}/{sprintSummary.quotaTarget}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">{t('hud.sprintQuota')}</div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-center">
              <div className="font-numeric text-base font-bold text-[var(--color-ink-primary)]">
                {formatDuration(sprintSummary.durationSec)}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">Elapsed</div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-center">
              <div className="inline-flex items-center gap-1 font-numeric text-base font-bold text-[var(--color-accent-starlight)]">
                <ResourceIcon id="starlight" className="h-4 w-4" />+{sprintSummary.starlightEarned}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">{t('resources.starlight')}</div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <TactileButton
              variant="primary"
              size="lg"
              data-start="true"
              className="flex-1"
              onClick={() => closeSprintSummary(true)}
            >
              <Rocket className="h-4 w-4" />
              <span>{t('modals.newSprint')}</span>
            </TactileButton>
            <TactileButton
              variant="secondary"
              size="lg"
              className="flex-1"
              onClick={() => closeSprintSummary(false)}
            >
              <span>{t('modals.returnColony')}</span>
            </TactileButton>
          </div>
        </section>
      </div>
    );
  }

  // 3. Honest Offline Receipt Modal
  if (phase === 'playing' && offlineReceipt) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--color-surface-scrim)] p-4">
        <section
          role="dialog"
          aria-modal="true"
          aria-label={t('modals.offlineTitle')}
          className="w-full max-w-md rounded-[var(--radius-sheet)] border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-6 shadow-2xl"
        >
          <div className="flex items-center gap-2 text-[var(--color-accent-orbital)]">
            <Clock className="h-5 w-5" />
            <span className="text-xs font-semibold">
              {t('hud.awayLabel', { duration: formatDuration(offlineReceipt.elapsedSec) })}
            </span>
          </div>
          <h2 className="font-display mt-1 text-2xl font-bold text-[var(--color-ink-primary)]">
            {t('modals.offlineTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
            {t('modals.offlineSubtitle')}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {Object.entries(offlineReceipt.gains).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
              >
                <ResourceIcon id={k as ResourceId} className="h-4 w-4" />
                <div>
                  <div className="font-numeric text-sm font-bold text-[var(--color-ink-primary)]">
                    +{formatDecimal(v)}
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-muted)]">
                    {t(`resources.${k}`)}
                  </div>
                </div>
              </div>
            ))}
            {(offlineReceipt.creditsGain ?? 0) > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
                <div>
                  <div className="font-numeric text-sm font-bold text-[var(--color-accent-bio)]">
                    +{formatDecimal(offlineReceipt.creditsGain ?? 0)} Cr
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-muted)]">
                    Net Credits ({tp('hud.world', offlineReceipt.worldsCount ?? 1)})
                  </div>
                </div>
              </div>
            )}
            {(offlineReceipt.blueprintsGain ?? 0) > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
                <div>
                  <div className="font-numeric text-sm font-bold text-[var(--color-accent-cyan)]">
                    +{formatDecimal(offlineReceipt.blueprintsGain ?? 0)} BP
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-muted)]">
                    Research Blueprints
                  </div>
                </div>
              </div>
            )}
          </div>

          {((offlineReceipt.starportExports ?? 0) > 0 || (offlineReceipt.loanServicePaid ?? 0) > 0) && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-[11px] text-[var(--color-ink-secondary)]">
              {(offlineReceipt.starportExports ?? 0) > 0 && (
                <span>Starport exports: +{formatDecimal(offlineReceipt.starportExports ?? 0)} Cr</span>
              )}
              {(offlineReceipt.loanServicePaid ?? 0) > 0 && (
                <span>Loan service (&le;35% cap): -{formatDecimal(offlineReceipt.loanServicePaid ?? 0)} Cr</span>
              )}
            </div>
          )}

          {offlineReceipt.wasCapped && (
            <p className="mt-3 text-xs text-[var(--color-ink-muted)]">
              {t('modals.offlineCappedNote', { hours: offlineReceipt.offlineCapHours ?? 4 })}
              {(offlineReceipt.offlineCapHours ?? 4) < 24
                ? ' (build Archive Lighthouse for 24h)'
                : ' (Archive Lighthouse active)'}
            </p>
          )}

          <div className="mt-5">
            <TactileButton
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => collectOfflineReceipt()}
            >
              <span>{t('modals.collectOffline')}</span>
            </TactileButton>
          </div>
        </section>
      </div>
    );
  }

  return null;
}
