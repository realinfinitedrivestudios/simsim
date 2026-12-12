import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAllMaterials,
  getMaterialsByTier,
  mergeMaterialRecord,
  normalizeMaterialId,
} from '../data/materialMatrix';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createStarterCorvette,
  createStarterFreighter,
  migrateSave,
} from '../types/simContract';
import {
  EXOCRAFT_LIST,
  MAX_FRIGATES,
  assembleCustomStarship,
  clampExocraftPosition,
  computeStarshipCombinatorialCount,
  createRecruitedFrigate,
  debriefFrigateExpedition,
  dispatchFrigateExpedition,
  generateDeterministicStarship,
  isExpeditionReady,
  salvageStarshipToParts,
  validateAndScoreCorvette,
} from './fleetEngine';
import {
  MULTI_TOOL_ARCHETYPE_LIST,
  TECH_MODULES,
  computeActiveMultiToolBonuses,
  computeTechGridStats,
  createMultiToolInstance,
  runSignalExtractorPulse,
} from './multiToolEngine';
import {
  advanceRefinerQueues,
  executeCraftPlanOnStock,
  getAllRefinerRecipes,
  getRefinerRecipesByTier,
  planMissingCraftChain,
} from './refinerEngine';

test('Pillar 5.1: 120-material 6-tier matrix and canonical ferrite alias migration', () => {
  const all = getAllMaterials();
  assert.equal(all.length, 120);
  assert.equal(getMaterialsByTier(1).length, 24);
  assert.equal(getMaterialsByTier(2).length, 24);
  assert.equal(getMaterialsByTier(3).length, 24);
  assert.equal(getMaterialsByTier(4).length, 24);
  assert.equal(getMaterialsByTier(5).length, 12);
  assert.equal(getMaterialsByTier(6).length, 12);

  const uniqueIds = new Set(all.map((m) => m.id));
  assert.equal(uniqueIds.size, 120);
  assert.equal(normalizeMaterialId('ferrite'), 'ferrite_dust');

  const merged = mergeMaterialRecord({ ferrite: 14, ferrite_dust: 11, carbon: 8 });
  assert.equal(merged.ferrite_dust, 25);
  assert.equal(merged.ferrite, undefined);
  assert.equal(merged.carbon, 8);

  // Save migration v1..v4 -> v5 merges ferrite alias cleanly
  const migrated = migrateSave({
    schemaVersion: 4,
    slotId: 1,
    colonyName: 'Alias Test',
    seed: STARTER_PORTAL_CODE,
    savedAt: Date.now() - 2000,
    totalPlaySeconds: 120,
    resources: { regolith: '100', alloy: '20', energy: '30', biogel: '10', starlight: '5' },
    totalHarvested: { regolith: '100', alloy: '20', energy: '30', biogel: '10', starlight: '5' },
    buildings: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: {},
    sprintsCompleted: 0,
    catalog: {
      verifiedCatalogCount: 2090,
      catalogZeroCloneVerified: true,
      favoriteCatalogIds: [],
      savedDistrictStamps: [],
      materials: { ferrite: 30, ferrite_dust: 12 },
    },
  });
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.catalog.materials.ferrite_dust, 42);
  assert.equal(migrated.catalog.materials.ferrite, undefined);
});

test('Pillar 5.2: 188-recipe 1/2/3-input Refiner engine & cycle-safe Craft missing DAG', () => {
  assert.equal(getAllRefinerRecipes().length, 188);
  assert.equal(getRefinerRecipesByTier(1).length, 60);
  assert.equal(getRefinerRecipesByTier(2).length, 72);
  assert.equal(getRefinerRecipesByTier(3).length, 56);

  // Plan multi-step synthesis for microprocessor from raw planetary stock (silicate + pure_quartz + copper)
  const stock = { silicate: 20, pure_quartz: 10, copper: 20 };
  const plan = planMissingCraftChain('microprocessor', 1, stock);
  assert.equal(plan.canCraftNow, true);
  assert.ok(plan.steps.length >= 3);

  const exec = executeCraftPlanOnStock(plan, stock);
  assert.equal(exec.ok, true);
  assert.equal(exec.nextStock.microprocessor, 1);

  // Verify cycle safety even for materials with reclamation loops (ferrite_dust <-> pure_ferrite)
  const missingPlan = planMissingCraftChain('pure_ferrite', 1, {});
  assert.equal(missingPlan.canCraftNow, false);
  assert.equal(missingPlan.missingRawMaterials.ferrite_dust, 2);

  // Offline Refiner queue advancement
  const adv = advanceRefinerQueues(
    [
      {
        jobId: 'j1',
        tier: 1,
        recipeId: 'r1_pure_ferrite',
        batchesTotal: 3,
        batchesDone: 0,
        progressSec: 0,
        secPerBatch: 3,
      },
    ],
    10,
  );
  assert.equal(adv.nextQueues.length, 0);
  assert.equal(adv.producedMaterials.pure_ferrite, 3);
});

test('Pillar 5.3: 6 Multi-Tools, 18 modules, exact Adjacency Supercharging & Signal Pulse', () => {
  assert.equal(MULTI_TOOL_ARCHETYPE_LIST.length, 6);
  assert.equal(TECH_MODULES.length, 18);

  // Test +15%/neighbor capped at +45% (4 orthogonal neighbors) and 1.25x supercharged multiplier
  const stats = computeTechGridStats(3, 3, [
    { slotIdx: 1, supercharged: false, moduleId: 'mining_beam_mk1' }, // top
    { slotIdx: 3, supercharged: false, moduleId: 'mining_beam_mk1' }, // left
    { slotIdx: 4, supercharged: true, moduleId: 'mining_focus_lens' }, // center (4 neighbors -> capped 45%)
    { slotIdx: 5, supercharged: false, moduleId: 'mining_cryo_core' }, // right
    { slotIdx: 7, supercharged: false, moduleId: 'mining_beam_mk1' }, // bottom
  ]);
  const center = stats.slots[4]!;
  assert.equal(center.adjacentMatches, 4);
  assert.equal(center.adjacencyBonusPct, 45);
  assert.equal(center.superchargedMult, 1.25);
  assert.ok(Math.abs(center.effectivePower - 24 * 1.45 * 1.25) < 1e-6);

  const staff = createMultiToolInstance('royal_staff', 'S', 'TEST-STAFF');
  const bonuses = computeActiveMultiToolBonuses(staff);
  assert.ok(bonuses.miningMult > 1.4);

  const pulseA = runSignalExtractorPulse(STARTER_PORTAL_CODE, 0, 0, 5, 1.35);
  const pulseB = runSignalExtractorPulse(STARTER_PORTAL_CODE, 0, 0, 5, 1.35);
  assert.deepEqual(pulseA, pulseB);
});

test('Pillar 5.4: 6 Starship classes (>10M combinatorial DNA), salvage & custom assembly', () => {
  const totalCombos = computeStarshipCombinatorialCount();
  assert.equal(totalCombos, 23_224_320);
  assert.ok(totalCombos > 10_000_000);

  const shipA = generateDeterministicStarship('SEED-ALPHA', 'S', 'exotic_living');
  const shipB = generateDeterministicStarship('SEED-ALPHA', 'S', 'exotic_living');
  assert.deepEqual(shipA, shipB);

  const salvage = salvageStarshipToParts(shipA);
  const custom = assembleCustomStarship(shipA.dna, 'Sovereign Blade', 'A', salvage.parts);
  assert.equal(custom.ok, true);
  assert.equal(custom.ship?.name, 'Sovereign Blade');
});

test('Pillar 5.5: 8-Slot Modular Corvette validator, Capital Freighter 30-frigate cap & 5 Exocraft', () => {
  const corv = createStarterCorvette();
  const valid = validateAndScoreCorvette(corv);
  assert.equal(valid.flightReady, true);
  assert.equal(valid.missingRequired.length, 0);
  assert.equal(valid.habitatRadiusM, 5);

  const invalid = validateAndScoreCorvette({
    ...corv,
    modules: corv.modules.filter((m) => m.slotType !== 'thruster'),
  });
  assert.equal(invalid.flightReady, false);
  assert.deepEqual(invalid.missingRequired, ['thruster']);

  // Freighter & 30-frigate cap + offline timed expedition
  assert.equal(MAX_FRIGATES, 30);
  assert.equal(createRecruitedFrigate(30, 'trade', STARTER_PORTAL_CODE), null);
  const freighter = createStarterFreighter();
  const t0 = 1_700_000_000_000;
  const dispatch = dispatchFrigateExpedition(
    freighter,
    'exp_frontier_survey',
    [freighter.frigates[0]!.id],
    t0,
  );
  assert.equal(dispatch.ok, true);
  assert.ok(dispatch.expedition);
  assert.equal(isExpeditionReady(dispatch.expedition, t0 + 100_000), false);
  assert.equal(isExpeditionReady(dispatch.expedition, t0 + 1_000_000), true);
  const debrief = debriefFrigateExpedition(
    dispatch.nextFreighter,
    dispatch.expedition.id,
    t0 + 1_000_000,
  );
  assert.equal(debrief.ok, true);
  assert.ok(debrief.rewardCredits > 0);
  assert.equal(debrief.nextFreighter.frigates[0]!.missionId, null);

  // 5 Exocraft & Nautilon underwater clamp
  assert.equal(EXOCRAFT_LIST.length, 5);
  const nomad = clampExocraftPosition('nomad', STARTER_PORTAL_CODE, 0, 0);
  assert.ok(nomad.worldY > 0);
  const nautilon = clampExocraftPosition('nautilon', STARTER_PORTAL_CODE, 0, 0);
  assert.ok(nautilon.worldY < 0);
});
