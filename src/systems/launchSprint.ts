import {
  IN_RUN_UPGRADES,
  META_RELICS,
  SPRINT_ANOMALIES,
} from '../data/catalog';
import type {
  ActiveSprintState,
  InRunUpgradeId,
  SprintAnomalyChoice,
  SprintSummary,
} from '../types/simContract';
import type { ColonyRatesSnapshot } from './economy';

export function getInRunUpgradeCost(id: InRunUpgradeId, currentLevel: number): number {
  const spec = IN_RUN_UPGRADES[id];
  return Math.round(spec.baseRegolithCost * Math.pow(spec.costFactor, currentLevel));
}

export function getMetaRelicCost(
  id: keyof typeof META_RELICS,
  currentLevel: number,
): number {
  const spec = META_RELICS[id];
  return Math.round(spec.baseStarlightCost * Math.pow(spec.costFactor, currentLevel));
}

export function computeSprintDroneMultiplier(sprint: ActiveSprintState): number {
  if (!sprint.active) return 1;
  const afterburnerLvl = sprint.inRunUpgradeLevels.drone_afterburners ?? 0;
  return 1 + afterburnerLvl * IN_RUN_UPGRADES.drone_afterburners.yieldBonusPerLevel;
}

export function computeSprintQuotaRate(
  sprint: ActiveSprintState,
  rates: ColonyRatesSnapshot,
): number {
  if (!sprint.active) return 0;
  const drillLvl = sprint.inRunUpgradeLevels.overclock_extractors ?? 0;
  const mirrorLvl = sprint.inRunUpgradeLevels.solar_amplifiers ?? 0;
  const fluxLvl = sprint.inRunUpgradeLevels.foundry_catalyst ?? 0;

  const inRunBoost =
    1 +
    drillLvl * IN_RUN_UPGRADES.overclock_extractors.yieldBonusPerLevel +
    mirrorLvl * IN_RUN_UPGRADES.solar_amplifiers.yieldBonusPerLevel +
    fluxLvl * IN_RUN_UPGRADES.foundry_catalyst.yieldBonusPerLevel;

  const baseFlow =
    1.1 +
    rates.perSec.regolith * 0.25 +
    rates.perSec.alloy * 1.15 +
    rates.perSec.biogel * 0.85 +
    rates.perSec.energy * 0.2;

  return baseFlow * inRunBoost * sprint.yieldMultiplier * rates.powerEfficiency;
}

export function calculateStarlightReward(
  sprint: ActiveSprintState,
  metaUpgradeLevels: Record<string, number>,
): number {
  const compassLvl = metaUpgradeLevels.stellar_compass ?? 0;
  const compassMult = 1 + compassLvl * META_RELICS.stellar_compass.bonusPerLevel;

  const ratio = Math.min(2.2, sprint.quotaCurrent / Math.max(1, sprint.quotaTarget));
  const succeeded = sprint.quotaCurrent >= sprint.quotaTarget;
  const baseReward = succeeded
    ? 4 + sprint.sprintNumber * 1.5 + ratio * 3.5 + sprint.resolvedAnomalies * 1.5
    : Math.max(1, Math.floor(ratio * 3.5) + sprint.resolvedAnomalies);

  return Math.max(1, Math.round(baseReward * compassMult));
}

export interface SprintTickResult {
  nextSprint: ActiveSprintState;
  finishedSummary: SprintSummary | null;
  anomalyTriggered: boolean;
}

export function advanceLaunchSprint(
  sprint: ActiveSprintState,
  rates: ColonyRatesSnapshot,
  metaUpgradeLevels: Record<string, number>,
  dt: number,
): SprintTickResult {
  if (!sprint.active || dt <= 0) {
    return {
      nextSprint: sprint,
      finishedSummary: null,
      anomalyTriggered: false,
    };
  }

  const nextElapsed = Math.min(sprint.durationSec, sprint.elapsedSec + dt);
  const quotaGain = computeSprintQuotaRate(sprint, rates) * dt;
  const nextQuota = sprint.quotaCurrent + quotaGain;

  let pendingAnomalyId = sprint.pendingAnomalyId;
  let anomalyTriggered = false;

  // Deterministic anomaly checkpoints at 30% and 68% of sprint duration
  const progress = nextElapsed / sprint.durationSec;
  if (!pendingAnomalyId && sprint.resolvedAnomalies === 0 && progress >= 0.3) {
    const anomaly = SPRINT_ANOMALIES[(sprint.sprintNumber - 1) % SPRINT_ANOMALIES.length];
    if (anomaly) {
      pendingAnomalyId = anomaly.id;
      anomalyTriggered = true;
    }
  } else if (!pendingAnomalyId && sprint.resolvedAnomalies === 1 && progress >= 0.68) {
    const anomaly = SPRINT_ANOMALIES[sprint.sprintNumber % SPRINT_ANOMALIES.length];
    if (anomaly) {
      pendingAnomalyId = anomaly.id;
      anomalyTriggered = true;
    }
  }

  const nextSprint: ActiveSprintState = {
    ...sprint,
    elapsedSec: nextElapsed,
    quotaCurrent: nextQuota,
    pendingAnomalyId,
  };

  if (nextElapsed >= sprint.durationSec || nextQuota >= sprint.quotaTarget) {
    const summary = concludeLaunchSprint(nextSprint, metaUpgradeLevels);
    return {
      nextSprint: {
        ...nextSprint,
        active: false,
        pendingAnomalyId: null,
      },
      finishedSummary: summary,
      anomalyTriggered,
    };
  }

  return {
    nextSprint,
    finishedSummary: null,
    anomalyTriggered,
  };
}

export function applyAnomalyChoice(
  sprint: ActiveSprintState,
  choice: SprintAnomalyChoice,
): ActiveSprintState {
  return {
    ...sprint,
    yieldMultiplier: Math.max(0.5, sprint.yieldMultiplier + choice.yieldMultiplierDelta),
    powerMultiplier: Math.max(0.6, sprint.powerMultiplier + choice.powerMultiplierDelta),
    quotaCurrent: sprint.quotaCurrent + choice.instantQuotaBonus,
    pendingAnomalyId: null,
    resolvedAnomalies: sprint.resolvedAnomalies + 1,
  };
}

export function concludeLaunchSprint(
  sprint: ActiveSprintState,
  metaUpgradeLevels: Record<string, number>,
): SprintSummary {
  const starlightEarned = calculateStarlightReward(sprint, metaUpgradeLevels);
  const upgradesPurchased = Object.values(sprint.inRunUpgradeLevels).reduce(
    (sum, lvl) => sum + lvl,
    0,
  );
  return {
    sprintNumber: sprint.sprintNumber,
    succeeded: sprint.quotaCurrent >= sprint.quotaTarget,
    quotaReached: Math.round(sprint.quotaCurrent),
    quotaTarget: Math.round(sprint.quotaTarget),
    durationSec: Math.round(sprint.elapsedSec),
    starlightEarned,
    resolvedAnomalies: sprint.resolvedAnomalies,
    upgradesPurchased,
  };
}
