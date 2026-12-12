import { create } from 'zustand';
import { getCatalogValidationReport } from '../data/catalogCompiler';
import { createStarterMaterialStock, normalizeMaterialId } from '../data/materialMatrix';
import { MICROCOPY } from '../data/microcopy';
import { getUnlockedRelicPool } from '../data/relicCatalog';
import { audioEngine } from '../services/audioEngine';
import {
  computeVaultEconomyMultiplier,
  computeVaultSprintBuffs,
} from '../services/craftGrader';
import { loadWorldChunkDeltas } from '../services/saveManager';
import { simBus } from '../services/simBus';
import { clearUndoStaging } from '../services/undoDeleteManager';
import { advanceCraftQueue } from '../systems/crafting';
import {
  INITIAL_RESOURCES,
  addResources,
  computeColonyRates,
} from '../systems/economy';
import {
  BASE_OFFLINE_CAP_SEC,
  calculateMacroOfflineReceipt,
  evaluateColonyAutomator,
  evaluateMacroEconomy,
  stepMacroEconomyTick,
} from '../systems/economyEngine';
import { advanceDroneFleet, createStarterDrones } from '../systems/fleet';
import {
  advanceLaunchSprint,
  computeSprintDroneMultiplier,
} from '../systems/launchSprint';
import {
  decayMarketFlowRatios,
  generateSeededContracts,
  rollSeededMarketEvent,
} from '../systems/marketAndContracts';
import {
  computeConstellationBonuses,
  generateDailyBounties,
  getActiveFrontierEvent,
  getLocalDateString,
} from '../systems/metaConstellation';
import { advanceRefinerQueues } from '../systems/refinerEngine';
import {
  createIdleSprintCombatState,
  serializeRunCheckpoint,
  stepSprintCombatTick,
} from '../systems/sprintEngine';
import { advanceWeatherAndSurvival } from '../systems/weatherAndSurvival';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createDefaultCatalogPersistState,
  createDefaultEcosystemState,
  createDefaultExocraftPos,
  createDefaultMacroEconomyState,
  createDefaultMusicAudioState,
  createDefaultRoguelitePersistState,
  createDefaultSprintState,
  createDefaultSurvivalState,
  createDefaultUniverseState,
  createDefaultVaultPersistState,
  createStarterCorvette,
  createStarterFreighter,
  createStarterMultiTool,
  createStarterStarship,
  type ColonySaveData,
  type DrawerTab,
  type GamePhase,
  type ResourceId,
} from '../types/simContract';
import { resolvePlanetProfile } from '../universe/archetypes';
import { setActiveSurfaceContext } from '../universe/terrainGenerator';
import { createCraftingSlice } from './slices/craftingSlice';
import { createEconomySlice } from './slices/economySlice';
import { createFleetSlice } from './slices/fleetSlice';
import { createMetaSlice } from './slices/metaSlice';
import { createSettingsSlice } from './slices/settingsSlice';
import { createSprintSlice } from './slices/sprintSlice';
import { createUiSlice } from './slices/uiSlice';
import { createStarterBuildings, createWorldSlice } from './slices/worldSlice';
import type { SimStoreState } from './storeTypes';

function mergeProducedMaterials(
  base: Record<string, number>,
  produced: Record<string, number>,
): Record<string, number> {
  const entries = Object.entries(produced);
  if (entries.length === 0) return base;
  const next = { ...base };
  for (const [k, v] of entries) {
    if (v <= 0) continue;
    const canon = normalizeMaterialId(k);
    next[canon] = (next[canon] ?? 0) + v;
  }
  return next;
}

// Module-scope periodic accumulators for 10s market decay, 5s automator, and 10Hz snapshot throttling
let marketDecayAccumSec = 0;
let automatorAccumSec = 0;
let macroHudAccumSec = 0;
let soundtrackEvalAccumSec = 0;

export const useSimStore = create<SimStoreState>()((set, get, api) => ({
  world: createWorldSlice(set, get, api),
  economy: createEconomySlice(set, get, api),
  crafting: createCraftingSlice(set, get, api),
  fleet: createFleetSlice(set, get, api),
  sprint: createSprintSlice(set, get, api),
  meta: createMetaSlice(set, get, api),
  ui: createUiSlice(set, get, api),
  settings: createSettingsSlice(set, get, api),

  stepSimulation: (fixedDt) => {
    const state = get();
    if (state.ui.phase !== 'playing') return;

    const cBonuses = computeConstellationBonuses(state.meta.constellationNodes);
    const activeWorldParagonTier =
      state.meta.planetAscensionTiers[state.world.activePortalCode] ?? 0;

    const rates = state.economy.rates;
    const paragonOutMult = 1 + 0.75 * activeWorldParagonTier;
    const outMult = cBonuses.colonyOutputMult * paragonOutMult;
    const gains: Partial<Record<ResourceId, number>> = {
      regolith: rates.perSec.regolith * fixedDt * outMult,
      alloy: rates.perSec.alloy * fixedDt * outMult,
      energy: rates.perSec.energy * fixedDt * cBonuses.powerGridMult,
      biogel: rates.perSec.biogel * fixedDt * outMult,
    };

    // Advance legacy workbench crafting queue
    const craftRes = advanceCraftQueue(state.crafting.craftQueue, fixedDt);
    for (const [k, v] of Object.entries(craftRes.gainedResources)) {
      if (typeof v === 'number') {
        const key = k as ResourceId;
        gains[key] = (gains[key] ?? 0) + v;
      }
    }

    // Advance 1/2/3-input Refiner queues (boosted by Constellation Alchemy speed)
    const refinerRes = advanceRefinerQueues(
      state.crafting.refinerQueues,
      fixedDt * cBonuses.refinerSpeedMult,
    );
    let nextMaterials = mergeProducedMaterials(
      state.crafting.materials,
      refinerRes.producedMaterials,
    );

    // Advance Phase 6 4-Layer Macroeconomic Engine (multi-stage I/O, Credits/BP, loans <=35% cap)
    const profile = resolvePlanetProfile(state.world.activePortalCode);
    const vaultEcoSummary = computeVaultEconomyMultiplier(state.meta.vaultAssets);
    const macroTick = stepMacroEconomyTick(
      {
        buildings: state.world.buildings,
        activePortalCode: state.world.activePortalCode,
        materials: nextMaterials,
        policies: state.economy.policies,
        specialists: state.economy.specialists,
        starportRoutes: state.economy.starportRoutes,
        starships: state.fleet.starships,
        activeLoans: state.economy.activeLoans,
        worldEconomyCache: state.economy.worldEconomyCache,
        metaUpgradeLevels: state.meta.metaUpgradeLevels,
        sprint: state.sprint.sprint,
        modifiers: profile.archetype.modifiers,
        weatherState: state.world.weatherState,
        carvedCanalCount: state.world.carvedCanalCount,
        completedPlanetFaunaCount: state.meta.completedPlanetFaunaBonus.length,
        achievementsUnlockedCount:
          state.meta.sprintsCompleted + state.meta.completedPlanetFaunaBonus.length,
        overheatTestBonusHeat: state.economy.overheatTestBonusHeat,
        worldParagonTier: activeWorldParagonTier,
        constellationOutputMult: cBonuses.colonyOutputMult,
        constellationPowerMult: cBonuses.powerGridMult,
        constellationCoolingBonus: cBonuses.coolingBonus,
        constellationCreditsMult: cBonuses.creditsMult,
        constellationBlueprintsMult: cBonuses.blueprintsMult,
        constellationOfflineBonusHours: cBonuses.offlineBonusHours,
        vaultEconomyMult: vaultEcoSummary.multiplier,
      },
      state.economy.credits,
      state.economy.blueprints,
      fixedDt,
    );

    nextMaterials = macroTick.nextMaterials;
    let nextCredits = macroTick.nextCredits;
    let nextBlueprints = macroTick.nextBlueprints;
    let nextLicenseSeals = state.economy.licenseSeals;
    let nextLoans = macroTick.nextLoans;
    let nextPolicies = state.economy.policies;
    let nextContracts = state.economy.activeContracts;
    let nextFlowRatios = state.economy.marketFlowRatios;
    let nextCostBasis = state.economy.marketCostBasis;
    let nextMarketEvent = state.economy.activeMarketEvent;

    // 10-second smooth 3% market flow ratio mean-reversion & 4-min seeded market event check
    marketDecayAccumSec += fixedDt;
    if (marketDecayAccumSec >= 10) {
      marketDecayAccumSec -= 10;
      nextFlowRatios = decayMarketFlowRatios(nextFlowRatios, 1);
      const nowMs = Date.now();
      if (!nextMarketEvent || nowMs >= nextMarketEvent.endsAtMs) {
        nextMarketEvent = rollSeededMarketEvent(state.world.activePortalCode, nowMs);
      }
    }

    // 5-second Colony Automator safe rule tick (opt-in)
    let automatorQueueRecipeId: string | null = null;
    automatorAccumSec += fixedDt;
    if (automatorAccumSec >= 5) {
      automatorAccumSec -= 5;
      if (state.economy.automatorEnabled) {
        const autoOut = evaluateColonyAutomator({
          enabled: true,
          rules: state.economy.automatorRules,
          policies: nextPolicies,
          snapshot: macroTick.snapshot,
          credits: nextCredits,
          blueprints: nextBlueprints,
          licenseSeals: nextLicenseSeals,
          materials: nextMaterials,
          contracts: nextContracts,
          activeEvent: nextMarketEvent,
          flowRatios: nextFlowRatios,
          costBasis: nextCostBasis,
          refinerQueues: refinerRes.nextQueues,
        });
        if (autoOut.changed) {
          nextPolicies = autoOut.nextPolicies;
          nextCredits = autoOut.nextCredits;
          nextBlueprints = autoOut.nextBlueprints;
          nextLicenseSeals = autoOut.nextLicenseSeals;
          nextMaterials = autoOut.nextMaterials;
          nextContracts = autoOut.nextContracts;
          nextFlowRatios = autoOut.nextFlowRatios;
          nextCostBasis = autoOut.nextCostBasis;
          automatorQueueRecipeId = autoOut.queuedRefinerRecipeId;
        }
      }
    }

    // Throttle HUD macro snapshot propagation cleanly at 10 Hz
    macroHudAccumSec += fixedDt;
    const shouldPublishMacroHud = macroHudAccumSec >= 0.1;
    if (shouldPublishMacroHud) {
      macroHudAccumSec = 0;
    }

    // 1 Hz Adaptive 4-Mood Soundtrack evaluation
    soundtrackEvalAccumSec += fixedDt;
    if (soundtrackEvalAccumSec >= 1.0) {
      soundtrackEvalAccumSec = 0;
      get().settings.evaluateAdaptiveSoundtrack();
    }

    // Advance autonomous drone fleet (active-world buildings)
    const activeWorldBuildings = state.world.buildings.filter(
      (b) => b.worldCode === state.world.activePortalCode,
    );
    const droneBoost = computeSprintDroneMultiplier(state.sprint.sprint);
    const fleetRes = advanceDroneFleet(
      state.fleet.drones,
      activeWorldBuildings,
      state.meta.metaUpgradeLevels,
      droneBoost,
      14,
      fixedDt,
    );
    if (fleetRes.deliveredRegolith > 0) {
      gains.regolith = (gains.regolith ?? 0) + fleetRes.deliveredRegolith;
    }

    // Advance legacy Launch Sprint if active
    const sprintRes = advanceLaunchSprint(
      state.sprint.sprint,
      rates,
      state.meta.metaUpgradeLevels,
      fixedDt,
    );

    // Advance Phase 7 Semi-Idle Launch Sprint Combat (at 1x / 2x / 4x speed; paused when drafting)
    const unlockedRelicPool = getUnlockedRelicPool(
      state.meta.completedChecklistIds,
      state.meta.bannedRelicIds,
    );
    let tuningCrit = 0;
    let tuningRange = 0;
    for (const st of state.meta.flagshipTuningStats) {
      if (st.stat === 'crit_pct') tuningCrit += st.value / 100;
      if (st.stat === 'range_pct') tuningRange += st.value / 100;
    }
    const vaultSprintBuffs = computeVaultSprintBuffs(
      state.meta.vaultAssets,
      state.world.activePortalCode,
    );
    const combatStep = stepSprintCombatTick(
      state.sprint.combat,
      fixedDt * state.sprint.sprintSpeed,
      unlockedRelicPool,
      {
        colonyTurretCount: Math.max(2, activeWorldBuildings.length),
        constellationDmgMult: cBonuses.turretDmgMult,
        constellationHpBonus: cBonuses.colonyHpBonus,
        constellationStartShards: cBonuses.startShards,
        constellationHotfixBonus: cBonuses.hotfixDefyBonus,
        constellationStarMult: cBonuses.shipStarMult,
        constellationRerollBonus: cBonuses.rerollBonus,
        constellationCometFrenzyBonusSec: cBonuses.cometFrenzyBonusSec,
        tuningCritBonus: tuningCrit,
        tuningRangeBonus: tuningRange,
        paragonTier: activeWorldParagonTier,
        vaultTurretDmgPct: vaultSprintBuffs.turretDmgPct,
        vaultFireRatePct: vaultSprintBuffs.fireRatePct,
        vaultCritChancePct: vaultSprintBuffs.critChancePct,
        vaultColonyHpBonus: vaultSprintBuffs.colonyHpBonus,
        vaultCreditsBonusPct: vaultSprintBuffs.creditsBonusPct,
      },
      state.sprint.autoStartWaves,
    );

    // Advance deterministic 4-state Markov weather & city-aligned survival gauges
    const survivalRes = advanceWeatherAndSurvival(
      {
        weatherState: state.world.weatherState,
        weatherTimerSec: state.world.weatherTimerSec,
        stormWarningSec: state.world.stormWarningSec,
        hazardIntensity: state.world.hazardIntensity,
        weatherCycleCount: state.world.weatherCycleCount,
      },
      state.world.survival,
      profile,
      state.world.buildings,
      state.world.cameraFocusWorld.x,
      state.world.cameraFocusWorld.z,
      rates.powerEfficiency,
      fixedDt,
    );

    const nextCraftedCounts = { ...state.crafting.craftedCounts };
    for (const recipeId of craftRes.completedRecipes) {
      nextCraftedCounts[recipeId] = (nextCraftedCounts[recipeId] ?? 0) + 1;
    }

    let nextResources = addResources(state.economy.resources, gains);
    let nextHarvested = addResources(state.economy.totalHarvested, gains);
    let nextSprintsCompleted = state.meta.sprintsCompleted;
    let nextPhase: GamePhase = state.ui.phase;
    let nextSprint = sprintRes.nextSprint;
    let nextSummary = state.sprint.lastSprintSummary;
    let nextActiveDrawer: DrawerTab = state.ui.activeDrawer;

    // Phase 7 combat step integration
    let nextCombat = combatStep.nextState;
    let nextRunRecap = state.sprint.lastRunRecap;
    let nextCheckpoint = state.sprint.activeMidRunCheckpoint;
    let nextShipStars = state.meta.shipStars;
    let nextBestWave = state.meta.sprintBestWave;
    let nextMaxHeat = state.meta.maxUnlockedHeat;
    let nextTotalBosses = state.meta.totalBossesDefeated;
    let nextBossByWorld = state.meta.bossWavesClearedByWorld;

    if (combatStep.waveCleared !== null) {
      nextBestWave = Math.max(nextBestWave, combatStep.waveCleared);
      nextCheckpoint = serializeRunCheckpoint(nextCombat);
    }

    if (combatStep.bossDefeatedWave !== null) {
      const wCode = state.world.activePortalCode;
      nextTotalBosses += 1;
      nextBossByWorld = {
        ...nextBossByWorld,
        [wCode]: Math.max(nextBossByWorld[wCode] ?? 0, combatStep.bossDefeatedWave),
      };
      if (nextCombat.heatLevel >= nextMaxHeat && nextMaxHeat < 10) {
        nextMaxHeat = Math.min(10, nextCombat.heatLevel + 1);
      }
      nextCheckpoint = serializeRunCheckpoint(nextCombat);
    }

    if (combatStep.recap) {
      nextSprintsCompleted += 1;
      nextShipStars += combatStep.recap.shipStarsEarned;
      nextBestWave = Math.max(nextBestWave, combatStep.recap.waveReached);
      nextCredits = Number((nextCredits + combatStep.recap.creditsEarned).toFixed(2));
      nextResources = addResources(nextResources, {
        starlight: combatStep.recap.starlightEarned,
      });
      nextHarvested = addResources(nextHarvested, {
        starlight: combatStep.recap.starlightEarned,
      });
      nextRunRecap = combatStep.recap;
      nextCheckpoint = null;
      nextCombat = createIdleSprintCombatState(
        state.world.activePortalCode,
        state.sprint.activeDoctrineId,
        state.sprint.activeHeatLevel,
      );
    }

    if (sprintRes.finishedSummary) {
      nextSprintsCompleted += 1;
      nextResources = addResources(nextResources, {
        starlight: sprintRes.finishedSummary.starlightEarned,
      });
      nextHarvested = addResources(nextHarvested, {
        starlight: sprintRes.finishedSummary.starlightEarned,
      });
      nextSprint = createDefaultSprintState(nextSprintsCompleted + 1);
      nextSummary = sprintRes.finishedSummary;
      nextPhase = 'sprint_summary';
      nextActiveDrawer = 'none';
    }

    // Emergency recall returns camera focus gently to the nearest habitat or origin
    let nextFocus = state.world.cameraFocusWorld;
    let nextOriginX = state.world.originTileX;
    let nextOriginZ = state.world.originTileZ;
    if (survivalRes.emergencyRecalled) {
      const safeB = activeWorldBuildings.find(
        (b) => b.type === 'command_spire' || b.type === 'bio_dome',
      );
      nextFocus = safeB ? { x: safeB.x, z: safeB.z } : { x: 0, z: 0 };
      nextOriginX = Math.round(nextFocus.x / 2);
      nextOriginZ = Math.round(nextFocus.z / 2);
    }

    set((s) => ({
      world: {
        ...s.world,
        weatherState: survivalRes.nextWeather.weatherState,
        weatherTimerSec: survivalRes.nextWeather.weatherTimerSec,
        stormWarningSec: survivalRes.nextWeather.stormWarningSec,
        hazardIntensity: survivalRes.nextWeather.hazardIntensity,
        weatherCycleCount: survivalRes.nextWeather.weatherCycleCount,
        survival: survivalRes.nextSurvival,
        cameraFocusWorld: nextFocus,
        originTileX: nextOriginX,
        originTileZ: nextOriginZ,
      },
      economy: {
        ...s.economy,
        resources: nextResources,
        totalHarvested: nextHarvested,
        totalPlaySeconds: s.economy.totalPlaySeconds + fixedDt,
        credits: nextCredits,
        blueprints: nextBlueprints,
        licenseSeals: nextLicenseSeals,
        policies: nextPolicies,
        activeLoans: nextLoans,
        activeContracts: nextContracts,
        activeMarketEvent: nextMarketEvent,
        marketFlowRatios: nextFlowRatios,
        marketCostBasis: nextCostBasis,
        ...(shouldPublishMacroHud
          ? {
              macroSnapshot: macroTick.snapshot,
              cityHappiness: macroTick.snapshot.cityHappiness,
              bottleneckIds: macroTick.snapshot.bottleneckIds,
              bottleneckReasons: macroTick.snapshot.bottleneckReasons,
              unlockedOfflineCapSec: macroTick.snapshot.unlockedOfflineCapSec,
            }
          : {}),
      },
      crafting: {
        ...s.crafting,
        craftQueue: craftRes.nextQueue,
        craftedCounts: nextCraftedCounts,
        materials: nextMaterials,
        refinerQueues: refinerRes.nextQueues,
      },
      fleet: {
        ...s.fleet,
        drones: fleetRes.nextDrones,
      },
      sprint: {
        ...s.sprint,
        sprint: nextSprint,
        lastSprintSummary: nextSummary,
        combat: nextCombat,
        lastRunRecap: nextRunRecap,
        activeMidRunCheckpoint: nextCheckpoint,
      },
      meta: {
        ...s.meta,
        sprintsCompleted: nextSprintsCompleted,
        shipStars: nextShipStars,
        sprintBestWave: nextBestWave,
        maxUnlockedHeat: nextMaxHeat,
        totalBossesDefeated: nextTotalBosses,
        bossWavesClearedByWorld: nextBossByWorld,
      },
      settings: {
        ...s.settings,
        lastBuildActivitySec: s.settings.lastBuildActivitySec + fixedDt,
      },
      ui: {
        ...s.ui,
        phase: nextPhase,
        activeDrawer: nextActiveDrawer,
      },
    }));

    if (automatorQueueRecipeId) {
      get().crafting.enqueueRefinerJob(automatorQueueRecipeId, 1);
    }

    if (survivalRes.weatherChanged) {
      get().economy.recomputeRates();
      simBus.emit('WEATHER_CHANGED', {
        weatherState: survivalRes.nextWeather.weatherState,
        hazardIntensity: survivalRes.nextWeather.hazardIntensity,
        stormWarningSec: survivalRes.nextWeather.stormWarningSec,
      });
      if (survivalRes.nextWeather.weatherState === 'gathering') {
        get().ui.pushToast(MICROCOPY.notices.stormWarning, 'warning');
      }
      simBus.emit('scene:invalidate');
    }

    if (survivalRes.emergencyRecalled) {
      simBus.emit('audio:cue', { kind: 'warp_engage' });
      get().ui.pushToast(MICROCOPY.notices.emergencyRecall, 'neutral');
      simBus.emit('scene:invalidate');
    }

    if (craftRes.completedRecipes.length > 0) {
      simBus.emit('audio:cue', { kind: 'craft' });
      if (craftRes.completedRecipes.includes('forge_starcore')) {
        get().meta.unlockTab('meta', MICROCOPY.notices.unlockedMeta);
      }
    }

    if (refinerRes.completedRecipeIds.length > 0) {
      simBus.emit('audio:cue', { kind: 'refine_complete' });
      get().meta.recordBountyProgress('refine_batches', refinerRes.completedRecipeIds.length);
    }

    if (sprintRes.anomalyTriggered) {
      simBus.emit('audio:cue', { kind: 'sprint_start' });
      get().ui.pushToast(MICROCOPY.hud.sprintAnomalyReady, 'warning');
    }

    if (sprintRes.finishedSummary) {
      get().meta.unlockTab('meta', MICROCOPY.notices.unlockedMeta);
      get().meta.unlockTab('constellation', MICROCOPY.notices.unlockedConstellation);
      get().economy.recomputeRates();
      simBus.emit('audio:cue', { kind: 'sprint_win' });
    }

    // Phase 7 Sprint Combat side-effects & cues
    if (combatStep.hotfixDefyTriggered) {
      simBus.emit('audio:cue', { kind: 'hotfix_defy' });
      get().ui.pushToast(MICROCOPY.notices.hotfixDefy, 'success');
    }
    if (combatStep.bossPhase2Triggered && combatStep.nextState.boss) {
      simBus.emit('audio:cue', { kind: 'sprint_start' });
      get().ui.pushToast(
        `${combatStep.nextState.boss.name}: ${combatStep.nextState.boss.phase2Title}`,
        'warning',
      );
    }
    if (combatStep.cometSpawned) {
      simBus.emit('audio:cue', { kind: 'pulse_scan' });
      get().ui.pushToast(`${MICROCOPY.sprintCombat.cometBonusTitle} streaking overhead`, 'success');
    }
    if (combatStep.bossDefeatedWave !== null) {
      simBus.emit('BOSS_DEFEATED', {
        wave: combatStep.bossDefeatedWave,
        worldCode: state.world.activePortalCode,
        heatLevel: combatStep.nextState.heatLevel,
      });
      simBus.emit('audio:cue', { kind: 'sprint_win' });
      get().meta.unlockTab('constellation', MICROCOPY.notices.unlockedConstellation);
      get().meta.evaluateUnlockChecklist();
    }
    if (combatStep.waveCleared !== null) {
      simBus.emit('SPRINT_WAVE_CLEARED', {
        wave: combatStep.waveCleared,
        isBoss: combatStep.waveCleared % 5 === 0,
        worldCode: state.world.activePortalCode,
      });
      get().meta.recordBountyProgress('clear_waves', 1);
      get().meta.evaluateUnlockChecklist();
    }
    if (combatStep.recap) {
      get().meta.unlockTab('constellation', MICROCOPY.notices.unlockedConstellation);
      get().meta.evaluateUnlockChecklist();
      // Strictly play calm muted defeat chord on defeat (zero deceptive win chimes)
      simBus.emit('audio:cue', {
        kind: combatStep.recap.outcome === 'defeat' ? 'sprint_defeat' : 'sprint_win',
      });
      simBus.emit('scene:invalidate');
    }
  },

  buildSaveSnapshot: (slotIdOverride) => {
    const s = get();
    const report = getCatalogValidationReport();
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      slotId: slotIdOverride ?? s.world.activeSlotId,
      colonyName: s.world.colonyName,
      seed: s.world.activePortalCode || s.world.seed,
      savedAt: Date.now(),
      totalPlaySeconds: s.economy.totalPlaySeconds,
      resources: { ...s.economy.resources },
      totalHarvested: { ...s.economy.totalHarvested },
      buildings: s.world.buildings.map((b) => ({ ...b })),
      flattenedPads: s.world.flattenedPads.map((p) => ({ ...p })),
      craftQueue: s.crafting.craftQueue.map((j) => ({ ...j })),
      craftedCounts: { ...s.crafting.craftedCounts },
      drones: s.fleet.drones.map((d) => ({ ...d })),
      sprint: {
        ...s.sprint.sprint,
        inRunUpgradeLevels: { ...s.sprint.sprint.inRunUpgradeLevels },
      },
      metaUpgradeLevels: { ...s.meta.metaUpgradeLevels },
      sprintsCompleted: s.meta.sprintsCompleted,
      unlockedTabs: [...s.meta.unlockedTabs],
      settings: { ...s.settings.settings },
      universe: {
        activePortalCode: s.world.activePortalCode,
        originTileX: s.world.originTileX,
        originTileZ: s.world.originTileZ,
        bookmarkedWorlds: s.world.bookmarkedWorlds.map((b) => ({ ...b })),
        weatherState: s.world.weatherState,
        weatherTimerSec: s.world.weatherTimerSec,
        stormWarningSec: s.world.stormWarningSec,
        hazardIntensity: s.world.hazardIntensity,
        weatherCycleCount: s.world.weatherCycleCount,
      },
      survival: { ...s.world.survival },
      ecosystem: {
        discoveredSpecies: s.meta.discoveredSpecies.map((d) => ({ ...d })),
        completedPlanetFaunaBonus: [...s.meta.completedPlanetFaunaBonus],
        customWorldNames: { ...s.meta.customWorldNames },
      },
      catalog: {
        verifiedCatalogCount: report.totalCount,
        catalogZeroCloneVerified: report.valid,
        favoriteCatalogIds: [...s.world.favoriteCatalogIds],
        savedDistrictStamps: s.world.savedDistrictStamps.map((st) => ({
          id: st.id,
          name: st.name,
          items: st.items.map((item) => ({ ...item })),
        })),
        materials: { ...s.crafting.materials },
        multiTools: s.fleet.multiTools.map((t) => ({
          ...t,
          slots: t.slots.map((sl) => ({ ...sl })),
        })),
        activeMultiToolId: s.fleet.activeMultiToolId,
        activeToolMode: s.fleet.activeToolMode,
        starships: s.fleet.starships.map((sh) => ({
          ...sh,
          dna: { ...sh.dna },
          slots: sh.slots.map((sl) => ({ ...sl })),
        })),
        activeStarshipId: s.fleet.activeStarshipId,
        salvagedShipParts: { ...s.fleet.salvagedShipParts },
        corvette: {
          ...s.fleet.corvette,
          modules: s.fleet.corvette.modules.map((m) => ({ ...m })),
        },
        freighter: {
          ...s.fleet.freighter,
          frigates: s.fleet.freighter.frigates.map((f) => ({ ...f })),
          activeExpeditions: s.fleet.freighter.activeExpeditions.map((e) => ({
            ...e,
            frigateIds: [...e.frigateIds],
            rewardMaterials: { ...e.rewardMaterials },
          })),
        },
        activeExocraft: s.fleet.activeExocraft,
        exocraftPos: { ...s.fleet.exocraftPos },
        refinerQueues: s.crafting.refinerQueues.map((j) => ({ ...j })),
        unlockedRecipes: [...s.crafting.unlockedRecipes],
      },
      macroEconomy: {
        credits: s.economy.credits,
        blueprints: s.economy.blueprints,
        licenseSeals: s.economy.licenseSeals,
        policies: { ...s.economy.policies },
        specialists: s.economy.specialists.map((sp) => ({ ...sp })),
        starportRoutes: s.economy.starportRoutes.map((r) => ({ ...r })),
        activeContracts: s.economy.activeContracts.map((c) => ({ ...c })),
        activeMarketEvent: s.economy.activeMarketEvent
          ? {
              ...s.economy.activeMarketEvent,
              affectedMaterialIds: [...s.economy.activeMarketEvent.affectedMaterialIds],
            }
          : null,
        marketFlowRatios: { ...s.economy.marketFlowRatios },
        marketCostBasis: { ...s.economy.marketCostBasis },
        activeLoans: s.economy.activeLoans.map((l) => ({ ...l })),
        cityHappiness: s.economy.cityHappiness,
        bottleneckIds: [...s.economy.bottleneckIds],
        worldEconomyCache: { ...s.economy.worldEconomyCache },
        staggeredGoals: { ...s.economy.staggeredGoals },
        automatorEnabled: s.economy.automatorEnabled,
        automatorRules: { ...s.economy.automatorRules },
        unlockedOfflineCapSec: s.economy.unlockedOfflineCapSec,
      },
      roguelite: {
        runSeed: s.sprint.combat.runSeed,
        inRunShards: Math.round(s.sprint.combat.inRunShards),
        evolvedTurretIds: [...s.sprint.combat.evolvedTurretIds],
        pendingDraftChoices: [...s.sprint.combat.pendingDraftChoices],
        bannedRelicIds: [...s.meta.bannedRelicIds],
        completedChecklistIds: [...s.meta.completedChecklistIds],
        flagshipTuningStats: s.meta.flagshipTuningStats.map((st) => ({ ...st })),
        sprintBestWave: s.meta.sprintBestWave,
        maxUnlockedHeat: s.meta.maxUnlockedHeat,
        activeHeatLevel: s.sprint.activeHeatLevel,
        activeDoctrineId: s.sprint.activeDoctrineId,
        constellationNodes: { ...s.meta.constellationNodes },
        shipStars: s.meta.shipStars,
        planetAscensionTiers: { ...s.meta.planetAscensionTiers },
        bossWavesClearedByWorld: { ...s.meta.bossWavesClearedByWorld },
        paragonRank: s.meta.paragonRank,
        sprintSpeed: s.sprint.sprintSpeed,
        autoStartWaves: s.sprint.autoStartWaves,
        lastRunRecap: s.sprint.lastRunRecap ? { ...s.sprint.lastRunRecap } : null,
        activeMidRunCheckpoint: s.sprint.combat.active
          ? serializeRunCheckpoint(s.sprint.combat)
          : s.sprint.activeMidRunCheckpoint
            ? { ...s.sprint.activeMidRunCheckpoint }
            : null,
        dailyBounties: s.meta.dailyBounties.map((b) => ({ ...b })),
        dailyBountiesDate: s.meta.dailyBountiesDate,
        activeEventProgress: s.meta.activeEventProgress
          ? { ...s.meta.activeEventProgress }
          : null,
        unlockedShowcaseBiomes: [...s.meta.unlockedShowcaseBiomes],
        activeShowcaseOverride: { ...s.meta.activeShowcaseOverride },
        totalBossesDefeated: s.meta.totalBossesDefeated,
        totalCometsClicked: s.meta.totalCometsClicked,
        totalBountiesClaimed: s.meta.totalBountiesClaimed,
        highestEvoInRun: s.meta.highestEvoInRun,
      },
      vaultState: {
        assets: s.meta.vaultAssets.map((a) => ({
          ...a,
          tags: [...a.tags],
          tuningSubStats: a.tuningSubStats.map((st) => ({ ...st })),
          metrics: {
            ...a.metrics,
            rmsProfile: a.metrics.rmsProfile ? [...a.metrics.rmsProfile] : undefined,
            warnings: [...a.metrics.warnings],
          },
        })),
        searchBookmarks: s.meta.searchBookmarks.map((b) => ({ ...b })),
        notes: s.meta.notes.map((n) => ({
          ...n,
          checklist: n.checklist.map((c) => ({ ...c })),
          tags: [...n.tags],
        })),
        tuningRollCount: s.meta.vaultTuningRollCount,
        lastManifestAuditAt: s.meta.lastManifestAuditAt,
        acknowledgedLegalTermsVersion: s.meta.acknowledgedLegalTermsVersion,
      },
      musicAudio: {
        ...s.settings.musicAudio,
        volumes: { ...s.settings.musicAudio.volumes },
        playlists: s.settings.musicAudio.playlists.map((pl) => ({
          ...pl,
          trackSha256s: [...pl.trackSha256s],
        })),
        trackLibrary: { ...s.settings.musicAudio.trackLibrary },
      },
    };
  },

  applySaveSnapshot: (save, computeOffline) => {
    const resources = {
      regolith: save.resources.regolith ?? INITIAL_RESOURCES.regolith,
      alloy: save.resources.alloy ?? INITIAL_RESOURCES.alloy,
      energy: save.resources.energy ?? INITIAL_RESOURCES.energy,
      biogel: save.resources.biogel ?? INITIAL_RESOURCES.biogel,
      starlight: save.resources.starlight ?? INITIAL_RESOURCES.starlight,
    };
    const totalHarvested = {
      regolith: save.totalHarvested.regolith ?? resources.regolith,
      alloy: save.totalHarvested.alloy ?? resources.alloy,
      energy: save.totalHarvested.energy ?? resources.energy,
      biogel: save.totalHarvested.biogel ?? resources.biogel,
      starlight: save.totalHarvested.starlight ?? resources.starlight,
    };

    const universe = save.universe ?? createDefaultUniverseState();
    const survival = save.survival ?? createDefaultSurvivalState();
    const ecosystem = save.ecosystem ?? createDefaultEcosystemState();
    const catalogPersist = save.catalog ?? createDefaultCatalogPersistState();
    const macroPersist = save.macroEconomy ?? createDefaultMacroEconomyState();
    const roguelitePersist = save.roguelite ?? createDefaultRoguelitePersistState();
    const vaultPersist = save.vaultState ?? createDefaultVaultPersistState();
    const musicPersist = save.musicAudio ?? createDefaultMusicAudioState();
    const hydratedVaultMult = computeVaultEconomyMultiplier(vaultPersist.assets).multiplier;
    const todayStr = getLocalDateString();
    const activeEvent = getActiveFrontierEvent();
    const hydratedBounties =
      roguelitePersist.dailyBountiesDate === todayStr && roguelitePersist.dailyBounties.length > 0
        ? roguelitePersist.dailyBounties
        : generateDailyBounties(todayStr);
    const hydratedEventProg =
      roguelitePersist.activeEventProgress &&
      roguelitePersist.activeEventProgress.cycleId === activeEvent.cycleId
        ? roguelitePersist.activeEventProgress
        : {
            cycleId: activeEvent.cycleId,
            eventId: activeEvent.eventId,
            score: 0,
            claimedTier: 0,
          };
    const profile = resolvePlanetProfile(universe.activePortalCode);

    const rates = computeColonyRates(
      save.buildings,
      save.metaUpgradeLevels,
      save.sprint,
      {
        activePortalCode: universe.activePortalCode,
        modifiers: profile.archetype.modifiers,
        weatherState: universe.weatherState,
        carvedCanalCount: 0,
        completedPlanetFaunaCount: ecosystem.completedPlanetFaunaBonus.length,
        vaultEconomyMult: hydratedVaultMult,
      },
    );

    const elapsedSec = Math.max(0, (Date.now() - save.savedAt) / 1000);
    const hydratedBaseMaterials = catalogPersist.materials ?? createStarterMaterialStock();
    const hydratedShips =
      catalogPersist.starships && catalogPersist.starships.length > 0
        ? catalogPersist.starships
        : [createStarterStarship()];

    const macroSnapshot = evaluateMacroEconomy({
      buildings: save.buildings,
      activePortalCode: universe.activePortalCode,
      materials: hydratedBaseMaterials,
      policies: macroPersist.policies,
      specialists: macroPersist.specialists,
      starportRoutes: macroPersist.starportRoutes,
      starships: hydratedShips,
      activeLoans: macroPersist.activeLoans,
      worldEconomyCache: macroPersist.worldEconomyCache,
      metaUpgradeLevels: save.metaUpgradeLevels,
      sprint: save.sprint,
      modifiers: profile.archetype.modifiers,
      weatherState: universe.weatherState,
      carvedCanalCount: 0,
      completedPlanetFaunaCount: ecosystem.completedPlanetFaunaBonus.length,
      achievementsUnlockedCount: save.sprintsCompleted + ecosystem.completedPlanetFaunaBonus.length,
      vaultEconomyMult: hydratedVaultMult,
    });

    const effectiveCapSec = Math.max(
      macroPersist.unlockedOfflineCapSec,
      macroSnapshot.unlockedOfflineCapSec,
    );
    const colonizedWorldsCount = Math.max(
      1,
      Object.keys({
        ...macroPersist.worldEconomyCache,
        [universe.activePortalCode]: macroSnapshot.activeWorldCacheEntry,
      }).length,
    );

    const offlineCalc = computeOffline
      ? calculateMacroOfflineReceipt(
          elapsedSec,
          rates,
          macroSnapshot,
          macroPersist.activeLoans,
          effectiveCapSec,
          colonizedWorldsCount,
        )
      : {
          receipt: null,
          creditsGain: 0,
          blueprintsGain: 0,
          loanServicePaid: 0,
          nextLoans: macroPersist.activeLoans,
        };

    // Monotonic offline Refiner catch-up capped at dynamic offline cap
    const cappedOfflineSec = computeOffline ? Math.min(elapsedSec, effectiveCapSec) : 0;
    const offlineRefiner = advanceRefinerQueues(
      catalogPersist.refinerQueues ?? [],
      cappedOfflineSec,
    );
    const hydratedMaterials = mergeProducedMaterials(
      hydratedBaseMaterials,
      offlineRefiner.producedMaterials,
    );
    const hydratedContracts =
      macroPersist.activeContracts.length > 0
        ? macroPersist.activeContracts
        : generateSeededContracts(
            universe.activePortalCode,
            1,
            save.buildings.length,
            Date.now(),
          );
    const hydratedMarketEvent =
      macroPersist.activeMarketEvent && macroPersist.activeMarketEvent.endsAtMs > Date.now()
        ? macroPersist.activeMarketEvent
        : rollSeededMarketEvent(universe.activePortalCode, Date.now());

    audioEngine.setConfig(save.settings.muted, save.settings.volume);
    setActiveSurfaceContext(profile, null);

    set((s) => ({
      world: {
        ...s.world,
        seed: universe.activePortalCode,
        activePortalCode: universe.activePortalCode,
        originTileX: universe.originTileX,
        originTileZ: universe.originTileZ,
        bookmarkedWorlds: universe.bookmarkedWorlds,
        weatherState: universe.weatherState,
        weatherTimerSec: universe.weatherTimerSec,
        stormWarningSec: universe.stormWarningSec,
        hazardIntensity: universe.hazardIntensity,
        weatherCycleCount: universe.weatherCycleCount,
        survival,
        colonyName: save.colonyName,
        activeSlotId: save.slotId,
        buildings: save.buildings,
        flattenedPads: save.flattenedPads,
        chunkDeltas: new Map(),
        chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        carvedCanalCount: 0,
        undoStack: [],
        redoStack: [],
        placementType: null,
        placementCatalogId: null,
        activeStampId: null,
        movingBuildingId: null,
        activeHeatmap: 'none',
        favoriteCatalogIds:
          catalogPersist.favoriteCatalogIds.length > 0
            ? catalogPersist.favoriteCatalogIds
            : s.world.favoriteCatalogIds,
        savedDistrictStamps: catalogPersist.savedDistrictStamps.map((st) => ({
          id: st.id,
          name: st.name,
          items: st.items.map((item) => ({
            catalogId: item.catalogId,
            relX: item.relX,
            relZ: item.relZ,
            rotQuarter: (item.rotQuarter % 4) as 0 | 1 | 2 | 3,
          })),
        })),
        flattenMode: false,
        selectedBuildingId: null,
      },
      economy: {
        ...s.economy,
        resources,
        totalHarvested,
        rates,
        totalPlaySeconds: save.totalPlaySeconds,
        offlineReceipt: offlineCalc.receipt,
        credits: macroPersist.credits,
        blueprints: macroPersist.blueprints,
        licenseSeals: macroPersist.licenseSeals,
        policies: macroPersist.policies,
        specialists: macroPersist.specialists,
        starportRoutes: macroPersist.starportRoutes,
        activeContracts: hydratedContracts,
        activeMarketEvent: hydratedMarketEvent,
        marketFlowRatios: macroPersist.marketFlowRatios,
        marketCostBasis: macroPersist.marketCostBasis,
        activeLoans: offlineCalc.nextLoans,
        cityHappiness: macroSnapshot.cityHappiness,
        bottleneckIds: macroSnapshot.bottleneckIds,
        bottleneckReasons: macroSnapshot.bottleneckReasons,
        worldEconomyCache: {
          ...macroPersist.worldEconomyCache,
          [universe.activePortalCode]: macroSnapshot.activeWorldCacheEntry,
        },
        staggeredGoals: macroPersist.staggeredGoals,
        automatorEnabled: macroPersist.automatorEnabled,
        automatorRules: macroPersist.automatorRules,
        unlockedOfflineCapSec: effectiveCapSec,
        overheatTestBonusHeat: 0,
        macroSnapshot,
      },
      crafting: {
        ...s.crafting,
        craftQueue: save.craftQueue,
        craftedCounts: save.craftedCounts,
        materials: hydratedMaterials,
        refinerQueues: offlineRefiner.nextQueues,
        unlockedRecipes: catalogPersist.unlockedRecipes ?? [],
      },
      fleet: {
        ...s.fleet,
        drones: save.drones.length > 0 ? save.drones : createStarterDrones(),
        multiTools:
          catalogPersist.multiTools && catalogPersist.multiTools.length > 0
            ? catalogPersist.multiTools
            : [createStarterMultiTool()],
        activeMultiToolId:
          catalogPersist.activeMultiToolId ||
          catalogPersist.multiTools?.[0]?.id ||
          'mt-starter-pistol',
        activeToolMode: catalogPersist.activeToolMode ?? 'mining',
        starships:
          catalogPersist.starships && catalogPersist.starships.length > 0
            ? catalogPersist.starships
            : [createStarterStarship()],
        activeStarshipId:
          catalogPersist.activeStarshipId ||
          catalogPersist.starships?.[0]?.id ||
          'ship-starter-explorer',
        salvagedShipParts: catalogPersist.salvagedShipParts ?? {
          cockpit_core: 2,
          fuselage_frame: 2,
          wing_assembly: 2,
          thruster_pack: 2,
        },
        corvette: catalogPersist.corvette ?? createStarterCorvette(),
        freighter: catalogPersist.freighter ?? createStarterFreighter(),
        activeExocraft: catalogPersist.activeExocraft ?? 'roamer',
        exocraftPos:
          catalogPersist.exocraftPos ?? createDefaultExocraftPos(universe.activePortalCode),
        exocraftDriving: false,
      },
      sprint: {
        ...s.sprint,
        sprint: save.sprint,
        lastSprintSummary: null,
        combat: createIdleSprintCombatState(
          universe.activePortalCode,
          roguelitePersist.activeDoctrineId,
          roguelitePersist.activeHeatLevel,
        ),
        sprintSpeed: roguelitePersist.sprintSpeed,
        autoStartWaves: roguelitePersist.autoStartWaves,
        activeHeatLevel: roguelitePersist.activeHeatLevel,
        activeDoctrineId: roguelitePersist.activeDoctrineId,
        lastRunRecap: roguelitePersist.lastRunRecap,
        activeMidRunCheckpoint: roguelitePersist.activeMidRunCheckpoint,
      },
      meta: {
        ...s.meta,
        metaUpgradeLevels: save.metaUpgradeLevels,
        sprintsCompleted: save.sprintsCompleted,
        unlockedTabs: save.unlockedTabs.length > 0 ? save.unlockedTabs : ['build'],
        discoveredSpecies: ecosystem.discoveredSpecies,
        completedPlanetFaunaBonus: ecosystem.completedPlanetFaunaBonus,
        customWorldNames: ecosystem.customWorldNames,
        faunaCompleteBanner: null,
        shipStars: roguelitePersist.shipStars,
        constellationNodes: roguelitePersist.constellationNodes,
        planetAscensionTiers: roguelitePersist.planetAscensionTiers,
        bossWavesClearedByWorld: roguelitePersist.bossWavesClearedByWorld,
        paragonRank: roguelitePersist.paragonRank,
        sprintBestWave: roguelitePersist.sprintBestWave,
        maxUnlockedHeat: roguelitePersist.maxUnlockedHeat,
        bannedRelicIds: roguelitePersist.bannedRelicIds,
        completedChecklistIds: roguelitePersist.completedChecklistIds,
        flagshipTuningStats:
          roguelitePersist.flagshipTuningStats.length > 0
            ? roguelitePersist.flagshipTuningStats
            : createDefaultRoguelitePersistState().flagshipTuningStats,
        dailyBounties: hydratedBounties,
        dailyBountiesDate: todayStr,
        activeEventProgress: hydratedEventProg,
        unlockedShowcaseBiomes: roguelitePersist.unlockedShowcaseBiomes,
        activeShowcaseOverride: roguelitePersist.activeShowcaseOverride,
        totalBossesDefeated: roguelitePersist.totalBossesDefeated,
        totalCometsClicked: roguelitePersist.totalCometsClicked,
        totalBountiesClaimed: roguelitePersist.totalBountiesClaimed,
        highestEvoInRun: roguelitePersist.highestEvoInRun,
        vaultAssets: vaultPersist.assets,
        searchBookmarks: vaultPersist.searchBookmarks,
        notes: vaultPersist.notes,
        vaultTuningRollCount: vaultPersist.tuningRollCount,
        lastManifestAuditAt: vaultPersist.lastManifestAuditAt ?? null,
        acknowledgedLegalTermsVersion: vaultPersist.acknowledgedLegalTermsVersion ?? '2026.12',
      },
      settings: {
        ...s.settings,
        settings: save.settings,
        musicAudio: {
          ...musicPersist,
          playbackState: 'stopped',
        },
        currentTrackSec: 0,
      },
    }));

    get().settings.hydrateMusicAudio(musicPersist);

    // Hydrate sparse binary terrain deltas asynchronously for this world
    void loadWorldChunkDeltas(universe.activePortalCode).then((deltas) => {
      if (get().world.activePortalCode !== universe.activePortalCode) return;
      set((s) => ({
        world: {
          ...s.world,
          chunkDeltas: deltas,
          chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        },
      }));
      get().world.syncSurfaceContext();
      get().economy.recomputeRates();
      simBus.emit('scene:invalidate');
    });
  },

  resetColony: (newSeed) => {
    const currentSettings = get().settings.settings;
    const activeCode = newSeed && newSeed.startsWith('SIM-') ? newSeed : STARTER_PORTAL_CODE;
    const profile = resolvePlanetProfile(activeCode);
    const starterBuildings = createStarterBuildings(activeCode);
    const freshSprint = createDefaultSprintState(1);
    const freshRates = computeColonyRates(starterBuildings, {}, freshSprint, {
      activePortalCode: activeCode,
      modifiers: profile.archetype.modifiers,
      weatherState: 'clear',
      carvedCanalCount: 0,
    });
    const freshUniverse = {
      ...createDefaultUniverseState(),
      activePortalCode: activeCode,
    };

    setActiveSurfaceContext(profile, null);
    clearUndoStaging();

    set((s) => ({
      world: {
        ...s.world,
        seed: activeCode,
        activePortalCode: activeCode,
        colonyName: profile.planetName,
        originTileX: 0,
        originTileZ: 0,
        bookmarkedWorlds: freshUniverse.bookmarkedWorlds,
        weatherState: 'clear',
        weatherTimerSec: 180,
        stormWarningSec: 0,
        hazardIntensity: 0,
        weatherCycleCount: 0,
        survival: createDefaultSurvivalState(),
        cameraFocusWorld: { x: 0, z: 0 },
        buildings: starterBuildings,
        flattenedPads: [],
        chunkDeltas: new Map(),
        chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        carvedCanalCount: 0,
        undoStack: [],
        redoStack: [],
        placementType: null,
        placementCatalogId: null,
        activeStampId: null,
        movingBuildingId: null,
        activeHeatmap: 'none',
        savedDistrictStamps: [],
        flattenMode: false,
        selectedBuildingId: null,
      },
      economy: {
        ...s.economy,
        resources: { ...INITIAL_RESOURCES },
        totalHarvested: { ...INITIAL_RESOURCES },
        rates: freshRates,
        totalPlaySeconds: 0,
        offlineReceipt: null,
        ...createDefaultMacroEconomyState(),
        activeContracts: generateSeededContracts(activeCode, 1, starterBuildings.length, Date.now()),
        activeMarketEvent: rollSeededMarketEvent(activeCode, Date.now()),
        unlockedOfflineCapSec: BASE_OFFLINE_CAP_SEC,
        overheatTestBonusHeat: 0,
        bottleneckReasons: {},
        macroSnapshot: evaluateMacroEconomy({
          buildings: starterBuildings,
          activePortalCode: activeCode,
          materials: createStarterMaterialStock(),
          policies: createDefaultMacroEconomyState().policies,
          specialists: createDefaultMacroEconomyState().specialists,
          starportRoutes: [],
          starships: [createStarterStarship()],
          activeLoans: [],
          worldEconomyCache: {},
          metaUpgradeLevels: {},
          sprint: freshSprint,
          modifiers: profile.archetype.modifiers,
          weatherState: 'clear',
          carvedCanalCount: 0,
        }),
      },
      crafting: {
        ...s.crafting,
        craftQueue: [],
        craftedCounts: {
          smelt_alloy: 0,
          refine_cell: 0,
          brew_biogel: 0,
          forge_starcore: 0,
        },
        materials: createStarterMaterialStock(),
        refinerQueues: [],
        unlockedRecipes: [],
      },
      fleet: {
        ...s.fleet,
        drones: createStarterDrones(),
        multiTools: [createStarterMultiTool()],
        activeMultiToolId: 'mt-starter-pistol',
        activeToolMode: 'mining',
        starships: [createStarterStarship()],
        activeStarshipId: 'ship-starter-explorer',
        salvagedShipParts: {
          cockpit_core: 2,
          fuselage_frame: 2,
          wing_assembly: 2,
          thruster_pack: 2,
        },
        corvette: createStarterCorvette(),
        freighter: createStarterFreighter(),
        activeExocraft: 'roamer',
        exocraftPos: createDefaultExocraftPos(activeCode),
        exocraftDriving: false,
        lastPulseFinding: null,
      },
      sprint: {
        ...s.sprint,
        sprint: freshSprint,
        lastSprintSummary: null,
        combat: createIdleSprintCombatState(activeCode, 'architect', 0),
        sprintSpeed: 1,
        autoStartWaves: true,
        activeHeatLevel: 0,
        activeDoctrineId: 'architect',
        lastRunRecap: null,
        activeMidRunCheckpoint: null,
      },
      meta: {
        ...s.meta,
        metaUpgradeLevels: {
          orbital_blueprint: 0,
          cryo_capacitor: 0,
          swarm_coordination: 0,
          stellar_compass: 0,
        },
        sprintsCompleted: 0,
        unlockedTabs: ['build'],
        discoveredSpecies: [],
        completedPlanetFaunaBonus: [],
        customWorldNames: {},
        faunaCompleteBanner: null,
        ...(() => {
          const def = createDefaultRoguelitePersistState();
          const today = getLocalDateString();
          const ev = getActiveFrontierEvent();
          return {
            shipStars: def.shipStars,
            constellationNodes: def.constellationNodes,
            planetAscensionTiers: def.planetAscensionTiers,
            bossWavesClearedByWorld: def.bossWavesClearedByWorld,
            paragonRank: def.paragonRank,
            sprintBestWave: def.sprintBestWave,
            maxUnlockedHeat: def.maxUnlockedHeat,
            bannedRelicIds: def.bannedRelicIds,
            completedChecklistIds: def.completedChecklistIds,
            flagshipTuningStats: def.flagshipTuningStats,
            dailyBounties: generateDailyBounties(today),
            dailyBountiesDate: today,
            activeEventProgress: {
              cycleId: ev.cycleId,
              eventId: ev.eventId,
              score: 0,
              claimedTier: 0,
            },
            unlockedShowcaseBiomes: def.unlockedShowcaseBiomes,
            activeShowcaseOverride: def.activeShowcaseOverride,
            totalBossesDefeated: 0,
            totalCometsClicked: 0,
            totalBountiesClaimed: 0,
            highestEvoInRun: 0,
            vaultAssets: [],
            searchBookmarks: [],
            notes: [],
            vaultTuningRollCount: 0,
            lastManifestAuditAt: null,
            acknowledgedLegalTermsVersion: '2026.12',
          };
        })(),
      },
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'none',
        visorActive: false,
        activePreviewAssetId: null,
        pendingUndo: null,
      },
      settings: {
        ...s.settings,
        settings: {
          ...currentSettings,
          activeTerraformTool: 'none',
        },
        musicAudio: {
          ...s.settings.musicAudio,
          playbackState: 'stopped',
        },
        currentTrackSec: 0,
      },
    }));

    simBus.emit('scene:invalidate');
  },
}));
