import { useState } from 'react';
import { Flag, Flame, Play, Radio, Rocket, Shield, Star, Swords, TrendingUp } from 'lucide-react';
import {
  IN_RUN_UPGRADES,
  IN_RUN_UPGRADE_ORDER,
  SPRINT_ANOMALIES,
} from '../../data/catalog';
import { MICROCOPY } from '../../data/microcopy';
import { COMMANDER_DOCTRINES } from '../../data/relicCatalog';
import { useSimStore } from '../../store/useSimStore';
import { canAfford } from '../../systems/economy';
import {
  computeSprintQuotaRate,
  getInRunUpgradeCost,
} from '../../systems/launchSprint';
import { ResourceIcon } from '../ResourceIcon';
import { TactileButton } from '../TactileButton';

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function SprintDrawer() {
  const [customSeed, setCustomSeed] = useState('');

  const sprint = useSimStore((s) => s.sprint.sprint);
  const combat = useSimStore((s) => s.sprint.combat);
  const activeHeatLevel = useSimStore((s) => s.sprint.activeHeatLevel);
  const activeDoctrineId = useSimStore((s) => s.sprint.activeDoctrineId);
  const activeMidRunCheckpoint = useSimStore((s) => s.sprint.activeMidRunCheckpoint);
  const maxUnlockedHeat = useSimStore((s) => s.meta.maxUnlockedHeat);
  const sprintBestWave = useSimStore((s) => s.meta.sprintBestWave);
  const shipStars = useSimStore((s) => s.meta.shipStars);
  const rates = useSimStore((s) => s.economy.rates);
  const resources = useSimStore((s) => s.economy.resources);
  const sprintsCompleted = useSimStore((s) => s.meta.sprintsCompleted);

  const startLaunchSprint = useSimStore((s) => s.sprint.startLaunchSprint);
  const buyInRunUpgrade = useSimStore((s) => s.sprint.buyInRunUpgrade);
  const resolveSprintAnomaly = useSimStore((s) => s.sprint.resolveSprintAnomaly);
  const finishLaunchSprintNow = useSimStore((s) => s.sprint.finishLaunchSprintNow);
  const startCombatSprint = useSimStore((s) => s.sprint.startCombatSprint);
  const resumeFromCheckpoint = useSimStore((s) => s.sprint.resumeFromCheckpoint);
  const setActiveHeatLevel = useSimStore((s) => s.sprint.setActiveHeatLevel);
  const setActiveDoctrine = useSimStore((s) => s.sprint.setActiveDoctrine);
  const openDrawer = useSimStore((s) => s.ui.openDrawer);

  const pendingAnomaly = sprint.pendingAnomalyId
    ? SPRINT_ANOMALIES.find((a) => a.id === sprint.pendingAnomalyId) ?? null
    : null;

  const quotaRate = computeSprintQuotaRate(sprint, rates);

  return (
    <div className="space-y-4">
      {/* Phase 7 Primary Semi-Idle Combat Sprint Console */}
      <div
        className="rounded-2xl border border-[var(--color-accent-solar)]/40 bg-[var(--color-surface-elevated)] p-4 space-y-3"
        data-testid="sprint-combat-console"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-ink-primary)]">
              <Swords className="h-4 w-4 text-[var(--color-accent-solar)]" />
              <span>{MICROCOPY.sprintCombat.title}</span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
              {MICROCOPY.sprintCombat.subtitle}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2 py-0.5 font-numeric text-[var(--color-accent-solar)]">
              Best W{sprintBestWave}
            </span>
            <TactileButton
              variant="secondary"
              size="sm"
              dataTip="Open the 24-node Constellation Tree and Paragon Ascension"
              onClick={() => openDrawer('constellation')}
            >
              <Star className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
              <span className="font-numeric">{shipStars} ★</span>
            </TactileButton>
          </div>
        </div>

        {/* Commander Doctrine Picker */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
            <Shield className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
            <span>{MICROCOPY.constellation.doctrineSelectorLabel}</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {COMMANDER_DOCTRINES.map((doc) => (
              <TactileButton
                key={doc.id}
                variant={activeDoctrineId === doc.id ? 'bio' : 'ghost'}
                size="sm"
                className="justify-between text-left"
                dataTip={doc.summary}
                onClick={() => setActiveDoctrine(doc.id)}
              >
                <span className="font-semibold">{doc.name}</span>
                <span className="truncate text-[10px] text-[var(--color-ink-muted)]">
                  {doc.id === activeDoctrineId ? 'Active' : ''}
                </span>
              </TactileButton>
            ))}
          </div>
        </div>

        {/* Anomaly Heat & Optional Custom Seed */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1 font-semibold text-[var(--color-ink-primary)]">
                <Flame className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                {MICROCOPY.constellation.heatSelectorLabel}
              </span>
              <span className="font-numeric text-[11px] text-[var(--color-accent-solar)]">
                +{activeHeatLevel * 20}% ★
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: 11 }, (_, h) => (
                <TactileButton
                  key={h}
                  variant={activeHeatLevel === h ? 'primary' : 'ghost'}
                  size="sm"
                  disabled={h > maxUnlockedHeat}
                  className="!min-h-[28px] !px-2 font-numeric text-[11px]"
                  dataTip={`Set Anomaly Heat ${h}`}
                  onClick={() => setActiveHeatLevel(h)}
                >
                  {h}
                </TactileButton>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5 flex flex-col justify-between gap-1.5">
            <label className="text-xs font-semibold text-[var(--color-ink-primary)]" htmlFor="sprint-run-seed">
              Custom Run Seed (optional)
            </label>
            <input
              id="sprint-run-seed"
              type="text"
              value={customSeed}
              onChange={(e) => setCustomSeed(e.target.value.slice(0, 28))}
              placeholder="Auto deterministic seed"
              className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-1.5 font-numeric text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent-cyan)] focus:outline-none"
            />
          </div>
        </div>

        {/* Launch / Resume Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <TactileButton
            variant="primary"
            size="md"
            className="flex-1"
            disabled={combat.active}
            dataTip="Begin a Semi-Idle wave and 3D Boss Launch Sprint with 64 Relics"
            data-testid="start-combat-sprint-btn"
            onClick={() =>
              startCombatSprint({
                customSeed: customSeed.trim() || undefined,
              })
            }
          >
            <Swords className="h-4 w-4" />
            <span>{combat.active ? `Active Wave ${combat.wave}` : 'Start combat sprint'}</span>
          </TactileButton>

          {activeMidRunCheckpoint && !combat.active && (
            <TactileButton
              variant="bio"
              size="md"
              dataTip="Restore your saved mid-run wave checkpoint"
              data-testid="resume-sprint-checkpoint-btn"
              onClick={() => resumeFromCheckpoint()}
            >
              <Play className="h-4 w-4" />
              <span>
                {MICROCOPY.sprintCombat.resumeCheckpoint} (W{activeMidRunCheckpoint.wave})
              </span>
            </TactileButton>
          )}
        </div>
      </div>

      {/* Phase 1-6 Classic Orbital Quota Sprint */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
              <Rocket className="h-4 w-4 text-[var(--color-accent-solar)]" />
              <span>
                {sprint.active
                  ? `Orbital Quota Sprint #${sprint.sprintNumber} in progress`
                  : `Orbital Quota Sprint #${sprintsCompleted + 1}`}
              </span>
            </div>
            <p className="mt-1 font-numeric text-xs text-[var(--color-ink-secondary)]">
              {sprint.active
                ? `Quota ${Math.round(sprint.quotaCurrent)} / ${Math.round(sprint.quotaTarget)} · +${quotaRate.toFixed(1)}/s · ${formatClock(sprint.durationSec - sprint.elapsedSec)} left`
                : `Target quota ${Math.round(sprint.quotaTarget)} units · 3:00 surge window`}
            </p>
          </div>

          {!sprint.active ? (
            <TactileButton
              variant="secondary"
              size="md"
              dataTip="Begin a 3-minute orbital surge run"
              onClick={() => startLaunchSprint()}
            >
              <Rocket className="h-4 w-4" />
              <span>{MICROCOPY.sheets.startSprint}</span>
            </TactileButton>
          ) : (
            <TactileButton
              variant="secondary"
              size="sm"
              dataTip="Land early and collect starlight for current progress"
              onClick={() => finishLaunchSprintNow()}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{MICROCOPY.sheets.endSprintEarly}</span>
            </TactileButton>
          )}
        </div>

        {sprint.active && (
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-base)]">
            <div
              className="h-full bg-[var(--color-accent-solar)] origin-left transition-transform duration-150"
              style={{
                transform: `scaleX(${Math.min(1, sprint.quotaCurrent / Math.max(1, sprint.quotaTarget))})`,
              }}
            />
          </div>
        )}
      </div>

      {/* Pending Orbital Signal Anomaly Dilemma */}
      {sprint.active && pendingAnomaly && (
        <div className="rounded-xl border border-[var(--color-accent-orbital)] bg-[var(--color-surface-base)] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-accent-orbital)]">
            <Radio className="h-4 w-4" />
            <span>
              {MICROCOPY.sheets.anomalyHeader}: {pendingAnomaly.title}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
            {pendingAnomaly.description}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {pendingAnomaly.choices.map((choice) => (
              <TactileButton
                key={choice.id}
                variant="secondary"
                size="md"
                className="flex-col items-start text-left h-auto py-2.5"
                onClick={() => resolveSprintAnomaly(choice.id)}
              >
                <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {choice.label}
                </span>
                <span className="text-[11px] font-normal text-[var(--color-ink-secondary)]">
                  {choice.summary}
                </span>
              </TactileButton>
            ))}
          </div>
        </div>
      )}

      {/* Decoupled In-Run Surge Upgrades */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--color-ink-primary)]">
            {MICROCOPY.sheets.inRunHeader}
          </h3>
          <span className="text-xs text-[var(--color-ink-muted)]">
            {MICROCOPY.sheets.inRunNote}
          </span>
        </div>

        <div className="mt-2.5 space-y-2">
          {IN_RUN_UPGRADE_ORDER.map((id) => {
            const spec = IN_RUN_UPGRADES[id];
            const level = sprint.inRunUpgradeLevels[id] ?? 0;
            const cost = getInRunUpgradeCost(id, level);
            const atMax = level >= spec.maxLevel;
            const affordable = sprint.active && !atMax && canAfford(resources, { regolith: cost });

            return (
              <div
                key={id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                    <span>{spec.name}</span>
                    <span className="font-numeric text-xs text-[var(--color-accent-solar)]">
                      Tier {level}/{spec.maxLevel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                    {spec.effectText}
                  </p>
                </div>

                <TactileButton
                  variant="primary"
                  size="sm"
                  disabled={!affordable}
                  dataTip={
                    sprint.active
                      ? `Boost ${spec.name.toLowerCase()} for this sprint only`
                      : 'Start a launch sprint to activate boosters'
                  }
                  onClick={() => buyInRunUpgrade(id)}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span className="inline-flex items-center gap-1 font-numeric">
                    {atMax ? (
                      'Max'
                    ) : (
                      <>
                        <ResourceIcon id="regolith" className="h-3.5 w-3.5" />
                        {cost}
                      </>
                    )}
                  </span>
                </TactileButton>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
