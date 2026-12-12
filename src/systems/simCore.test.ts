import test from 'node:test';
import assert from 'node:assert/strict';
import { SimClock, FIXED_DT } from '../engine/simClock';
import { createSeededRng } from '../universe/prng';
import { groundHeightAt, generateWorldLayout } from '../universe/worldGen';
import {
  INITIAL_RESOURCES,
  calculateOfflineReceipt,
  canPlaceBuildingAt,
  computeColonyRates,
  findNearestClearSpot,
  formatDecimal,
  getBuildingCost,
  spendResources,
} from './economy';
import { advanceCraftQueue, createCraftJob } from './crafting';
import { advanceDroneFleet, createStarterDrones } from './fleet';
import {
  advanceLaunchSprint,
  applyAnomalyChoice,
  concludeLaunchSprint,
} from './launchSprint';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createDefaultSprintState,
  migrateSave,
  type PlacedBuilding,
} from '../types/simContract';
import { SPRINT_ANOMALIES } from '../data/catalog';

test('deterministic PRNG produces identical sequences for identical seeds', () => {
  const a = createSeededRng('KEPLER-418');
  const b = createSeededRng('KEPLER-418');
  for (let i = 0; i < 20; i++) {
    assert.equal(a.next(), b.next());
  }
  const c = createSeededRng('LYRA-902');
  assert.notEqual(createSeededRng('KEPLER-418').next(), c.next());
});

test('terrain heightfield flattens smoothly over graded pads', () => {
  const seed = 'KEPLER-418';
  const rawY = groundHeightAt(12, 10, seed, []);
  const padY = rawY + 0.4;
  const flattened = groundHeightAt(12, 10, seed, [
    { id: 'pad-1', x: 12, z: 10, radius: 4, targetY: padY },
  ]);
  assert.equal(flattened, padY);

  const layout = generateWorldLayout(seed);
  assert.equal(layout.deposits.length, 14);
  assert.ok(layout.rimPillars.length >= 30);
});

test('SimClock enforces 60Hz fixed timestep and 0.25s frame clamp', () => {
  const clock = new SimClock();
  clock.advance(1000, () => {});
  // Simulate a huge 2.0s stall -> clamped to 0.25s = 15 fixed steps
  let steps = 0;
  let totalDt = 0;
  clock.advance(3000, (dt) => {
    steps += 1;
    totalDt += dt;
  });
  assert.equal(steps, 15);
  assert.ok(Math.abs(totalDt - 15 * FIXED_DT) < 1e-6);
});

test('economy handles break_eternity scaling, synergies, and honest 8h offline cap', () => {
  const buildings: PlacedBuilding[] = [
    { id: 'spire', type: 'command_spire', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
    { id: 'sol1', type: 'solar_collector', x: 6, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
    { id: 'ext1', type: 'ore_extractor', x: -6, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
  ];
  const rates = computeColonyRates(buildings, {}, createDefaultSprintState(1));
  assert.ok(rates.powerOutput > rates.powerDraw);
  assert.equal(rates.powerEfficiency, 1);
  assert.ok(rates.synergyCount >= 1);

  const cost0 = getBuildingCost('solar_collector', 0);
  const cost2 = getBuildingCost('solar_collector', 2);
  assert.ok((cost2.regolith ?? 0) > (cost0.regolith ?? 0));

  const spent = spendResources(INITIAL_RESOURCES, { regolith: 25 });
  assert.ok(spent !== null);
  assert.equal(formatDecimal(spent!.regolith), '70');

  const receipt = calculateOfflineReceipt(12 * 3600, rates);
  assert.ok(receipt !== null);
  assert.equal(receipt!.wasCapped, true);
  assert.equal(receipt!.cappedSec, 8 * 3600);

  const spot = findNearestClearSpot('solar_collector', buildings);
  assert.ok(spot !== null);
  assert.equal(canPlaceBuildingAt('solar_collector', spot!.x, spot!.z, buildings).ok, true);
});

test('crafting queue completes recipes and yields resources accurately', () => {
  const job = createCraftJob('smelt_alloy', 1);
  const mid = advanceCraftQueue([job], 2);
  assert.equal(mid.nextQueue.length, 1);
  assert.equal(mid.completedRecipes.length, 0);

  const done = advanceCraftQueue(mid.nextQueue, 3);
  assert.equal(done.nextQueue.length, 0);
  assert.deepEqual(done.completedRecipes, ['smelt_alloy']);
  assert.equal(done.gainedResources.alloy, 8);
});

test('autonomous drone fleet completes mining cycles and delivers regolith', () => {
  let drones = createStarterDrones();
  let totalRegolith = 0;
  for (let i = 0; i < 40; i++) {
    const res = advanceDroneFleet(drones, [], {}, 1, 14, 1);
    drones = res.nextDrones;
    totalRegolith += res.deliveredRegolith;
  }
  assert.ok(totalRegolith > 0);
});

test('launch sprint triggers anomalies, resolves choices, and preserves meta upgrades', () => {
  const buildings: PlacedBuilding[] = [
    { id: 'spire', type: 'command_spire', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
  ];
  const metaLevels = { orbital_blueprint: 2, stellar_compass: 1 };
  let sprint: import('../types/simContract').ActiveSprintState = {
    ...createDefaultSprintState(1),
    active: true,
    inRunUpgradeLevels: {
      overclock_extractors: 2,
      solar_amplifiers: 0,
      drone_afterburners: 0,
      foundry_catalyst: 0,
    },
  };
  const rates = computeColonyRates(buildings, metaLevels, sprint);

  // Advance past 30% checkpoint (54s of 180s)
  const ticked = advanceLaunchSprint(sprint, rates, metaLevels, 60);
  assert.equal(ticked.anomalyTriggered, true);
  assert.ok(ticked.nextSprint.pendingAnomalyId !== null);

  const anomaly = SPRINT_ANOMALIES.find((a) => a.id === ticked.nextSprint.pendingAnomalyId)!;
  sprint = applyAnomalyChoice(ticked.nextSprint, anomaly.choices[0]);
  assert.equal(sprint.pendingAnomalyId, null);
  assert.equal(sprint.resolvedAnomalies, 1);

  const summary = concludeLaunchSprint(sprint, metaLevels);
  assert.ok(summary.starlightEarned >= 1);
  assert.equal(summary.upgradesPurchased, 2);
  // Permanent meta levels remain untouched
  assert.equal(metaLevels.orbital_blueprint, 2);
});

test('migrateSave upgrades v1 payloads cleanly to CURRENT_SCHEMA_VERSION', () => {
  const legacyV1 = {
    schemaVersion: 1,
    slotId: 1,
    colonyName: 'Legacy Base',
    seed: 'KEPLER-101',
    savedAt: 1700000000000,
    totalPlaySeconds: 120,
    resources: { regolith: '200', alloy: '20', energy: '50', biogel: '10', starlight: '2' },
    totalHarvested: { regolith: '500', alloy: '40', energy: '100', biogel: '15', starlight: '2' },
    buildings: [{ id: 'spire-origin', type: 'command_spire', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0 }],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: { orbital_blueprint: 1 },
    sprintsCompleted: 1,
  };
  const migrated = migrateSave(legacyV1);
  assert.ok(migrated !== null);
  assert.equal(migrated!.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated!.colonyName, 'Legacy Base');
  assert.equal(migrated!.metaUpgradeLevels.orbital_blueprint, 1);
});
