import { IN_RUN_UPGRADES, SPRINT_ANOMALIES } from '../../data/catalog';
import { MICROCOPY } from '../../data/microcopy';
import {
  EVO_TURRET_RECIPES,
  getRelicById,
  getUnlockedRelicPool,
} from '../../data/relicCatalog';
import { computeVaultSprintBuffs } from '../../services/craftGrader';
import { triggerHaptic } from '../../services/nativeBridge';
import { simBus } from '../../services/simBus';
import { addResources, spendResources } from '../../systems/economy';
import {
  applyAnomalyChoice,
  concludeLaunchSprint,
  getInRunUpgradeCost,
} from '../../systems/launchSprint';
import { computeConstellationBonuses } from '../../systems/metaConstellation';
import {
  type InRunCombatUpgradeId,
  type SprintCombatState,
  type SprintExternalBonuses,
  activateUltimate,
  applyDraftedRelic,
  buildSprintRecap,
  createIdleSprintCombatState,
  hydrateRunFromCheckpoint,
  purchaseInRunCombatUpgrade,
  rollRelicDraftChoices,
  serializeRunCheckpoint,
  skipToNextWave,
  spawnGoldenIdeaComet,
  startSprintCombatRun,
  triggerGoldenCometReward,
} from '../../systems/sprintEngine';
import {
  type ActiveSprintState,
  type CommanderDoctrineId,
  type InRunUpgradeId,
  type MidRunCheckpoint,
  STARTER_PORTAL_CODE,
  type SprintRecap,
  type SprintSummary,
  createDefaultSprintState,
} from '../../types/simContract';
import type { SliceCreator } from '../storeTypes';

export interface SprintSlice {
  sprint: ActiveSprintState;
  lastSprintSummary: SprintSummary | null;
  combat: SprintCombatState;
  sprintSpeed: 1 | 2 | 4;
  autoStartWaves: boolean;
  activeHeatLevel: number;
  activeDoctrineId: CommanderDoctrineId;
  lastRunRecap: SprintRecap | null;
  activeMidRunCheckpoint: MidRunCheckpoint | null;
  draftRerollCounter: number;

  // Legacy Phase 1-6 Launch Sprint compatibility
  startLaunchSprint: () => void;
  buyInRunUpgrade: (id: InRunUpgradeId) => boolean;
  resolveSprintAnomaly: (choiceId: string) => void;
  finishLaunchSprintNow: () => void;
  closeSprintSummary: (startAnother?: boolean) => void;

  // Phase 7 Semi-Idle Launch Sprint Combat & Relics
  startCombatSprint: (opts?: { startWave?: number; customSeed?: string }) => void;
  resumeFromCheckpoint: () => boolean;
  buyCombatUpgrade: (id: InRunCombatUpgradeId) => boolean;
  pickRelicChoice: (relicId: string) => void;
  rerollRelicDraft: () => boolean;
  skipRelicDraft: () => void;
  banRelicAndReplace: (relicId: string) => void;
  triggerUltimate: (kind: 'overdrive' | 'cryo_lockdown') => void;
  skipWaveNow: () => void;
  claimGoldenComet: () => boolean;
  spawnGoldenCometNow: () => void;
  triggerRelicDraftNow: () => void;
  setSprintSpeed: (speed: 1 | 2 | 4) => void;
  toggleAutoStartWaves: () => void;
  setActiveHeatLevel: (heat: number) => void;
  setActiveDoctrine: (doctrineId: CommanderDoctrineId) => void;
  extractCombatSprint: () => void;
  dismissRunRecap: (retry?: boolean) => void;
  saveMidRunCheckpointNow: () => void;
}

function buildExternalBonusesFromState(
  state: ReturnType<Parameters<SliceCreator<SprintSlice>>[1]>,
): SprintExternalBonuses {
  const cBonuses = computeConstellationBonuses(state.meta.constellationNodes);
  const worldCode = state.world.activePortalCode;
  const activeBuildings = state.world.buildings.filter(
    (b) => !b.isGhost && b.worldCode === worldCode,
  );
  let tuningCrit = 0;
  let tuningRange = 0;
  for (const stat of state.meta.flagshipTuningStats) {
    if (stat.stat === 'crit_pct') tuningCrit += stat.value / 100;
    if (stat.stat === 'range_pct') tuningRange += stat.value / 100;
  }
  const vaultBuffs = computeVaultSprintBuffs(state.meta.vaultAssets, worldCode);
  return {
    colonyTurretCount: Math.max(2, activeBuildings.length),
    constellationDmgMult: cBonuses.turretDmgMult,
    constellationHpBonus: cBonuses.colonyHpBonus,
    constellationStartShards: cBonuses.startShards,
    constellationHotfixBonus: cBonuses.hotfixDefyBonus,
    constellationStarMult: cBonuses.shipStarMult,
    constellationRerollBonus: cBonuses.rerollBonus,
    constellationCometFrenzyBonusSec: cBonuses.cometFrenzyBonusSec,
    tuningCritBonus: tuningCrit,
    tuningRangeBonus: tuningRange,
    paragonTier: state.meta.planetAscensionTiers[worldCode] ?? 0,
    vaultTurretDmgPct: vaultBuffs.turretDmgPct,
    vaultFireRatePct: vaultBuffs.fireRatePct,
    vaultCritChancePct: vaultBuffs.critChancePct,
    vaultColonyHpBonus: vaultBuffs.colonyHpBonus,
    vaultCreditsBonusPct: vaultBuffs.creditsBonusPct,
  };
}

export const createSprintSlice: SliceCreator<SprintSlice> = (set, get) => ({
  sprint: createDefaultSprintState(1),
  lastSprintSummary: null,
  combat: createIdleSprintCombatState(STARTER_PORTAL_CODE),
  sprintSpeed: 1,
  autoStartWaves: true,
  activeHeatLevel: 0,
  activeDoctrineId: 'architect',
  lastRunRecap: null,
  activeMidRunCheckpoint: null,
  draftRerollCounter: 0,

  startLaunchSprint: () => {
    const state = get();
    const nextNumber = state.meta.sprintsCompleted + 1;
    const freshSprint: ActiveSprintState = {
      ...createDefaultSprintState(nextNumber),
      active: true,
    };

    set((s) => ({
      sprint: {
        ...s.sprint,
        sprint: freshSprint,
        lastSprintSummary: null,
      },
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'sprint',
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'sprint_start' });
    triggerHaptic('confirm');
    simBus.emit('scene:invalidate');
  },

  buyInRunUpgrade: (id) => {
    const state = get();
    if (!state.sprint.sprint.active) return false;
    const spec = IN_RUN_UPGRADES[id];
    const currentLevel = state.sprint.sprint.inRunUpgradeLevels[id] ?? 0;
    if (currentLevel >= spec.maxLevel) return false;

    const cost = getInRunUpgradeCost(id, currentLevel);
    const remaining = spendResources(state.economy.resources, { regolith: cost });
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    set((s) => ({
      economy: {
        ...s.economy,
        resources: remaining,
      },
      sprint: {
        ...s.sprint,
        sprint: {
          ...s.sprint.sprint,
          inRunUpgradeLevels: {
            ...s.sprint.sprint.inRunUpgradeLevels,
            [id]: currentLevel + 1,
          },
        },
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('tap');
    return true;
  },

  resolveSprintAnomaly: (choiceId) => {
    const state = get();
    const anomalyId = state.sprint.sprint.pendingAnomalyId;
    if (!anomalyId) return;
    const anomaly = SPRINT_ANOMALIES.find((a) => a.id === anomalyId);
    const choice = anomaly?.choices.find((c) => c.id === choiceId);
    if (!choice) return;

    const nextSprint = applyAnomalyChoice(state.sprint.sprint, choice);
    set((s) => ({
      sprint: {
        ...s.sprint,
        sprint: nextSprint,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    state.ui.pushToast(`Signal resolved: ${choice.label}`, 'success');
  },

  finishLaunchSprintNow: () => {
    const state = get();
    if (!state.sprint.sprint.active) return;

    const summary = concludeLaunchSprint(
      state.sprint.sprint,
      state.meta.metaUpgradeLevels,
    );
    const nextCompleted = state.meta.sprintsCompleted + 1;

    set((s) => ({
      economy: {
        ...s.economy,
        resources: addResources(s.economy.resources, {
          starlight: summary.starlightEarned,
        }),
        totalHarvested: addResources(s.economy.totalHarvested, {
          starlight: summary.starlightEarned,
        }),
      },
      meta: {
        ...s.meta,
        sprintsCompleted: nextCompleted,
      },
      sprint: {
        ...s.sprint,
        sprint: createDefaultSprintState(nextCompleted + 1),
        lastSprintSummary: summary,
      },
      ui: {
        ...s.ui,
        phase: 'sprint_summary',
        activeDrawer: 'none',
      },
    }));

    get().meta.unlockTab('meta', MICROCOPY.notices.unlockedMeta);
    get().meta.unlockTab('constellation', MICROCOPY.notices.unlockedConstellation);
    get().meta.evaluateUnlockChecklist();
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'sprint_win' });
    triggerHaptic('confirm');
  },

  closeSprintSummary: (startAnother = false) => {
    set((s) => ({
      sprint: {
        ...s.sprint,
        lastSprintSummary: null,
      },
      ui: {
        ...s.ui,
        phase: 'playing',
      },
    }));
    if (startAnother) {
      get().sprint.startLaunchSprint();
    }
  },

  // === PHASE 7: SEMI-IDLE LAUNCH SPRINT COMBAT ===
  startCombatSprint: (opts) => {
    const state = get();
    const worldCode = state.world.activePortalCode;
    const runNum = state.meta.sprintsCompleted + 1;
    const runSeed =
      opts?.customSeed?.trim() ||
      `SIM-${worldCode.slice(4, 8)}-R${String(runNum).padStart(3, '0')}`;
    const bonuses = buildExternalBonusesFromState(state);
    const heat = Math.max(0, Math.min(state.meta.maxUnlockedHeat, state.sprint.activeHeatLevel));

    const freshCombat = startSprintCombatRun({
      worldCode,
      runSeed,
      doctrineId: state.sprint.activeDoctrineId,
      heatLevel: heat,
      startWave: opts?.startWave ?? 1,
      bonuses,
    });
    const checkpoint = serializeRunCheckpoint(freshCombat);

    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: freshCombat,
        lastRunRecap: null,
        activeMidRunCheckpoint: checkpoint,
        draftRerollCounter: 0,
      },
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'none',
      },
    }));

    simBus.emit('audio:cue', { kind: 'sprint_start' });
    triggerHaptic('confirm');
    simBus.emit('scene:invalidate');
  },

  resumeFromCheckpoint: () => {
    const state = get();
    const cp = state.sprint.activeMidRunCheckpoint;
    if (!cp) return false;
    const bonuses = buildExternalBonusesFromState(state);
    const restored = hydrateRunFromCheckpoint(cp, bonuses);

    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: restored,
        lastRunRecap: null,
      },
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'none',
      },
    }));

    simBus.emit('audio:cue', { kind: 'sprint_start' });
    simBus.emit('scene:invalidate');
    return true;
  },

  buyCombatUpgrade: (id) => {
    const state = get();
    const res = purchaseInRunCombatUpgrade(state.sprint.combat, id);
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      return false;
    }

    const nextCheckpoint = serializeRunCheckpoint(res.nextState);
    const highestEvo = Math.max(state.meta.highestEvoInRun, res.nextState.evolvedTurretIds.length);

    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: res.nextState,
        activeMidRunCheckpoint: nextCheckpoint,
      },
      meta: {
        ...s.meta,
        highestEvoInRun: highestEvo,
      },
    }));

    if (res.newlyEvolved.length > 0) {
      const evoName =
        EVO_TURRET_RECIPES.find((r) => r.id === res.newlyEvolved[0])?.name ?? 'EVO Turret';
      simBus.emit('audio:cue', { kind: 'evo_fusion' });
      state.ui.pushToast(`${MICROCOPY.notices.evoForged}: ${evoName}`, 'success');
      get().meta.evaluateUnlockChecklist();
    } else {
      simBus.emit('audio:cue', { kind: 'upgrade' });
    }
    triggerHaptic('tap');
    return true;
  },

  pickRelicChoice: (relicId) => {
    const state = get();
    const { nextState, newlyEvolved } = applyDraftedRelic(state.sprint.combat, relicId);
    const relic = getRelicById(relicId);
    const highestEvo = Math.max(state.meta.highestEvoInRun, nextState.evolvedTurretIds.length);

    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: nextState,
        activeMidRunCheckpoint: serializeRunCheckpoint(nextState),
      },
      meta: {
        ...s.meta,
        highestEvoInRun: highestEvo,
      },
    }));

    if (newlyEvolved.length > 0) {
      const evoName =
        EVO_TURRET_RECIPES.find((r) => r.id === newlyEvolved[0])?.name ?? 'EVO Turret';
      simBus.emit('audio:cue', { kind: 'evo_fusion' });
      state.ui.pushToast(`${MICROCOPY.notices.evoForged}: ${evoName}`, 'success');
      get().meta.evaluateUnlockChecklist();
    } else {
      simBus.emit('audio:cue', { kind: 'upgrade' });
      if (relic) {
        state.ui.pushToast(`Relic drafted: ${relic.name}`, 'success');
      }
    }
    simBus.emit('scene:invalidate');
  },

  rerollRelicDraft: () => {
    const state = get();
    const c = state.sprint.combat;
    if (c.pendingDraftChoices.length === 0 || c.rerollsRemaining <= 0) {
      simBus.emit('audio:cue', { kind: 'error' });
      return false;
    }
    const nextCounter = state.sprint.draftRerollCounter + 1;
    const pool = getUnlockedRelicPool(
      state.meta.completedChecklistIds,
      state.meta.bannedRelicIds,
    );
    const nextChoices = rollRelicDraftChoices(
      c.runSeed,
      c.wave,
      nextCounter,
      pool,
      c.draftedRelicIds,
    );

    set((s) => ({
      sprint: {
        ...s.sprint,
        draftRerollCounter: nextCounter,
        combat: {
          ...s.sprint.combat,
          rerollsRemaining: Math.max(0, s.sprint.combat.rerollsRemaining - 1),
          pendingDraftChoices: nextChoices,
        },
      },
    }));

    simBus.emit('audio:cue', { kind: 'click' });
    return true;
  },

  skipRelicDraft: () => {
    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: {
          ...s.sprint.combat,
          pendingDraftChoices: [],
          inRunShards: s.sprint.combat.inRunShards + 20,
        },
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  banRelicAndReplace: (relicId) => {
    const state = get();
    state.meta.toggleBanRelic(relicId);
    const pool = getUnlockedRelicPool(
      get().meta.completedChecklistIds,
      get().meta.bannedRelicIds,
    );
    const nextCounter = state.sprint.draftRerollCounter + 1;
    const nextChoices = rollRelicDraftChoices(
      state.sprint.combat.runSeed,
      state.sprint.combat.wave,
      nextCounter,
      pool,
      state.sprint.combat.draftedRelicIds,
    );
    set((s) => ({
      sprint: {
        ...s.sprint,
        draftRerollCounter: nextCounter,
        combat: {
          ...s.sprint.combat,
          pendingDraftChoices: nextChoices,
        },
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  triggerUltimate: (kind) => {
    const state = get();
    const res = activateUltimate(state.sprint.combat, kind);
    if (!res.activated) {
      simBus.emit('audio:cue', { kind: 'error' });
      return;
    }
    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: res.nextState,
      },
    }));
    simBus.emit('audio:cue', { kind: kind === 'overdrive' ? 'sprint_start' : 'pulse_scan' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      kind === 'overdrive'
        ? `${MICROCOPY.sprintCombat.overdriveSurge} active (8s)`
        : `${MICROCOPY.sprintCombat.cryoLockdown} active (5s)`,
      'success',
    );
    simBus.emit('scene:invalidate');
  },

  skipWaveNow: () => {
    const state = get();
    const pool = getUnlockedRelicPool(
      state.meta.completedChecklistIds,
      state.meta.bannedRelicIds,
    );
    const res = skipToNextWave(state.sprint.combat, pool);
    if (!res.skipped) return;

    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: res.nextState,
        activeMidRunCheckpoint: serializeRunCheckpoint(res.nextState),
      },
    }));
    simBus.emit('audio:cue', { kind: 'upgrade' });
    state.ui.pushToast(
      `Skipped to Wave ${res.nextState.wave} (${res.bonusMult}x Shards)`,
      'success',
    );
    simBus.emit('scene:invalidate');
  },

  claimGoldenComet: () => {
    const state = get();
    const cBonuses = computeConstellationBonuses(state.meta.constellationNodes);
    const res = triggerGoldenCometReward(state.sprint.combat, cBonuses.cometFrenzyBonusSec);
    if (!res.claimed) return false;

    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: res.nextState,
      },
      economy: {
        ...s.economy,
        credits: Number((s.economy.credits + res.creditsEarned).toFixed(2)),
      },
      meta: {
        ...s.meta,
        totalCometsClicked: s.meta.totalCometsClicked + 1,
      },
    }));

    simBus.emit('COMET_CLAIMED', { shards: res.shardsEarned, credits: res.creditsEarned });
    simBus.emit('audio:cue', { kind: 'comet_claim' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${MICROCOPY.notices.cometCaught} (+${res.shardsEarned} Shards, +${res.creditsEarned} Cr)`,
      'success',
    );
    get().meta.evaluateUnlockChecklist();
    simBus.emit('scene:invalidate');
    return true;
  },

  spawnGoldenCometNow: () => {
    const state = get();
    const nextCombat = spawnGoldenIdeaComet(state.sprint.combat);
    set((s) => ({
      sprint: {
        ...s.sprint,
        combat: nextCombat,
      },
    }));
    simBus.emit('audio:cue', { kind: 'pulse_scan' });
    simBus.emit('scene:invalidate');
  },

  triggerRelicDraftNow: () => {
    const state = get();
    let combat = state.sprint.combat;
    if (!combat.active) {
      const bonuses = buildExternalBonusesFromState(state);
      combat = startSprintCombatRun({
        worldCode: state.world.activePortalCode,
        runSeed: combat.runSeed || 'SIM-QA-DRAFT',
        doctrineId: state.sprint.activeDoctrineId,
        heatLevel: state.sprint.activeHeatLevel,
        startWave: 1,
        bonuses,
      });
    }
    const pool = getUnlockedRelicPool(
      state.meta.completedChecklistIds,
      state.meta.bannedRelicIds,
    );
    const choices = rollRelicDraftChoices(
      combat.runSeed,
      combat.wave,
      state.sprint.draftRerollCounter + 1,
      pool,
      combat.draftedRelicIds,
    );
    set((s) => ({
      sprint: {
        ...s.sprint,
        draftRerollCounter: s.sprint.draftRerollCounter + 1,
        combat: {
          ...combat,
          pendingDraftChoices: choices,
        },
      },
      ui: {
        ...s.ui,
        activeDrawer: 'none',
      },
    }));
    simBus.emit('audio:cue', { kind: 'upgrade' });
    simBus.emit('scene:invalidate');
  },

  setSprintSpeed: (speed) => {
    set((s) => ({
      sprint: {
        ...s.sprint,
        sprintSpeed: speed,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  toggleAutoStartWaves: () => {
    set((s) => ({
      sprint: {
        ...s.sprint,
        autoStartWaves: !s.sprint.autoStartWaves,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  setActiveHeatLevel: (heat) => {
    const maxHeat = get().meta.maxUnlockedHeat;
    const clamped = Math.max(0, Math.min(maxHeat, Math.floor(heat)));
    set((s) => ({
      sprint: {
        ...s.sprint,
        activeHeatLevel: clamped,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  setActiveDoctrine: (doctrineId) => {
    set((s) => ({
      sprint: {
        ...s.sprint,
        activeDoctrineId: doctrineId,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  extractCombatSprint: () => {
    const state = get();
    const combat = state.sprint.combat;
    if (!combat.active) return;

    const recap = buildSprintRecap(combat, 'extracted');
    const nextCompleted = state.meta.sprintsCompleted + 1;
    const nextBestWave = Math.max(state.meta.sprintBestWave, combat.wave);

    set((s) => ({
      economy: {
        ...s.economy,
        credits: Number((s.economy.credits + recap.creditsEarned).toFixed(2)),
        resources: addResources(s.economy.resources, { starlight: recap.starlightEarned }),
        totalHarvested: addResources(s.economy.totalHarvested, { starlight: recap.starlightEarned }),
      },
      meta: {
        ...s.meta,
        sprintsCompleted: nextCompleted,
        shipStars: s.meta.shipStars + recap.shipStarsEarned,
        sprintBestWave: nextBestWave,
      },
      sprint: {
        ...s.sprint,
        combat: createIdleSprintCombatState(
          s.world.activePortalCode,
          s.sprint.activeDoctrineId,
          s.sprint.activeHeatLevel,
        ),
        lastRunRecap: recap,
        activeMidRunCheckpoint: null,
      },
    }));

    get().meta.unlockTab('constellation', MICROCOPY.notices.unlockedConstellation);
    get().meta.evaluateUnlockChecklist();
    simBus.emit('audio:cue', { kind: 'sprint_win' });
    simBus.emit('scene:invalidate');
  },

  dismissRunRecap: (retry = false) => {
    set((s) => ({
      sprint: {
        ...s.sprint,
        lastRunRecap: null,
      },
    }));
    if (retry) {
      get().sprint.startCombatSprint();
    }
  },

  saveMidRunCheckpointNow: () => {
    const combat = get().sprint.combat;
    if (!combat.active) return;
    set((s) => ({
      sprint: {
        ...s.sprint,
        activeMidRunCheckpoint: serializeRunCheckpoint(combat),
      },
    }));
  },
});
