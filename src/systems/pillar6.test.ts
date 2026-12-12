import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterMaterialStock } from '../data/materialMatrix';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createDefaultMacroEconomyState,
  createDefaultSprintState,
  createStarterStarship,
  migrateSave,
  type PlacedBuilding,
  type Specialist,
} from '../types/simContract';
import { computeColonyRates } from './economy';
import {
  BASE_OFFLINE_CAP_SEC,
  LIGHTHOUSE_OFFLINE_CAP_SEC,
  calculateMacroOfflineReceipt,
  computeBandwidthEfficiency,
  computeColonyResonanceLevel,
  computeEffectiveCopyCount,
  computeMilestoneSpeedMult,
  computePolicyMultipliers,
  computePowerEfficiency,
  computeThermalEfficiency,
  computeUnlockedOfflineCapSec,
  evaluateColonyAutomator,
  evaluateMacroEconomy,
  getEffectiveSpecialistLevel,
  stepMacroEconomyTick,
} from './economyEngine';
import {
  borrowFrontierLoan,
  computeCappedLoanService,
  computeMarketPrice,
  createTriggeredMarketEvent,
  decayMarketFlowRatios,
  deliverContractUnits,
  executeMarketBuy,
  executeMarketSell,
  generateSeededContracts,
  repayFrontierLoan,
} from './marketAndContracts';

function makeStarterBuildings(): PlacedBuilding[] {
  return [
    {
      id: 'spire-origin',
      type: 'command_spire',
      catalogId: 'base_core',
      x: 0,
      z: 0,
      rotationY: 0,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 2,
      footprintD: 2,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
    {
      id: 'starter-solar',
      type: 'solar_collector',
      catalogId: 'solar_array',
      x: 6,
      z: -3,
      rotationY: 0,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
    {
      id: 'starter-extractor',
      type: 'ore_extractor',
      catalogId: 'portable_refiner',
      x: -6,
      z: 3,
      rotationY: 0,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
  ];
}

test('P6 #45: Dynamic Market Elasticity clamps [0.45x..2.20x], tracks cost basis & decays 3%/10s', () => {
  assert.equal(computeMarketPrice(100, 0), 100);
  assert.equal(computeMarketPrice(100, -5), 220);
  assert.equal(computeMarketPrice(100, 5), 45);

  const buy1 = executeMarketBuy(
    'ferrite_dust',
    10,
    2000,
    {},
    {},
    {},
    createTriggeredMarketEvent('wholesale_dip', 1000),
  );
  assert.equal(buy1.ok, true);
  assert.equal(buy1.nextMaterials.ferrite_dust, 10);
  assert.ok((buy1.nextCostBasis.ferrite_dust ?? 0) > 0);
  assert.ok((buy1.nextFlowRatios.ferrite_dust ?? 0) < 0);

  const sell1 = executeMarketSell(
    'ferrite_dust',
    5,
    buy1.nextCredits,
    buy1.nextMaterials,
    buy1.nextFlowRatios,
    buy1.nextCostBasis,
    createTriggeredMarketEvent('shortage_surge', 2000),
    1.2,
  );
  assert.equal(sell1.ok, true);
  assert.equal(sell1.nextMaterials.ferrite_dust, 5);
  assert.ok(sell1.totalCredits > 0);

  const decayed = decayMarketFlowRatios({ ferrite_dust: 1.0, chromatic_metal: -0.5 });
  assert.ok(Math.abs((decayed.ferrite_dust ?? 0) - 0.97) < 0.0001);
  assert.ok(Math.abs((decayed.chromatic_metal ?? 0) - -0.485) < 0.0001);
});

test('P6 #46: Coupled Thermal, Power, Bandwidth & 3 Policy Sliders enforce exact curves', () => {
  assert.equal(computeThermalEfficiency(10, 15), 1.0);
  assert.equal(computeThermalEfficiency(25, 15), 0.65);
  assert.equal(computeThermalEfficiency(200, 10), 0.35);

  assert.equal(computePowerEfficiency(50, 40), 1.0);
  assert.equal(computePowerEfficiency(50, 100), 0.5);
  assert.equal(computePowerEfficiency(10, 100), 0.4);

  assert.equal(computeBandwidthEfficiency(80, 100).efficiency, 1.0);
  assert.equal(computeBandwidthEfficiency(200, 100).efficiency, 0.75);
  assert.equal(computeBandwidthEfficiency(500, 100).efficiency, 0.55);

  const maxPol = computePolicyMultipliers({
    overclockRatio: 1,
    rdReinvestPct: 0.5,
    qualityVsRush: 1,
  });
  assert.equal(maxPol.overclockSpeedMult, 1.4);
  assert.equal(maxPol.overclockHeatMult, 1.65);
  assert.equal(maxPol.rushOutputSpeedMult, 1.25);
  assert.equal(maxPol.happinessPolicyDelta, -10);

  const ecoPol = computePolicyMultipliers({
    overclockRatio: -1,
    rdReinvestPct: 0,
    qualityVsRush: -1,
  });
  assert.equal(ecoPol.overclockSpeedMult, 0.85);
  assert.equal(ecoPol.overclockHeatMult, 0.65);
  assert.equal(ecoPol.qualitySellMult, 1.2);
  assert.equal(ecoPol.happinessPolicyDelta, 10);
});

test('P6 #47: Colony Resonance Sync, Logarithmic Soft-Cap & Milestone Speed Breakpoints', () => {
  const roster: Specialist[] = [
    { id: '1', name: 'A', role: 'engineer', quirkId: 'fast_hands', level: 15, salaryCreditsPerMin: 14, assignedBuildingId: null, xp: 0 },
    { id: '2', name: 'B', role: 'trader', quirkId: 'shrewd', level: 11, salaryCreditsPerMin: 20, assignedBuildingId: null, xp: 0 },
    { id: '3', name: 'C', role: 'scientist', quirkId: 'perfectionist', level: 7, salaryCreditsPerMin: 22, assignedBuildingId: null, xp: 0 },
    { id: '4', name: 'D', role: 'civic_lead', quirkId: 'green_thumb', level: 1, salaryCreditsPerMin: 15, assignedBuildingId: null, xp: 0 },
  ];
  assert.equal(computeColonyResonanceLevel(roster), 7);
  assert.equal(getEffectiveSpecialistLevel(roster[3]!, roster), 7);
  assert.equal(getEffectiveSpecialistLevel(roster[0]!, roster), 15);

  assert.equal(computeEffectiveCopyCount(5), 5);
  const eff10 = computeEffectiveCopyCount(10);
  assert.ok(Math.abs(eff10 - (5 + 5 * Math.log(2))) < 0.0001);

  assert.equal(computeMilestoneSpeedMult(9), 1);
  assert.equal(computeMilestoneSpeedMult(10), 2);
  assert.equal(computeMilestoneSpeedMult(25), 4);
  assert.equal(computeMilestoneSpeedMult(50), 8);
  assert.equal(computeMilestoneSpeedMult(100), 16);
});

test('P6 #48: Multi-stage material I/O chain throttles to 25% without negative stock', () => {
  const buildings: PlacedBuilding[] = [
    ...makeStarterBuildings(),
    {
      id: 'fab-starved',
      type: 'alloy_foundry',
      catalogId: 'starter_alloy_kiln',
      x: 10,
      z: 10,
      rotationY: 0,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
  ];
  const macroInput = {
    buildings,
    activePortalCode: STARTER_PORTAL_CODE,
    materials: {},
    policies: createDefaultMacroEconomyState().policies,
    specialists: [],
    starportRoutes: [],
    starships: [createStarterStarship()],
    activeLoans: [],
    worldEconomyCache: {},
    metaUpgradeLevels: {},
    sprint: createDefaultSprintState(1),
  };
  const snap = evaluateMacroEconomy(macroInput);
  const fabStatus = snap.perBuildingStatus['fab-starved'];
  assert.ok(fabStatus);
  assert.equal(fabStatus.throttleFactor, 0.25);
  assert.ok(snap.bottleneckIds.includes('fab-starved'));

  const tick = stepMacroEconomyTick(macroInput, 100, 0, 2.0);
  for (const qty of Object.values(tick.nextMaterials)) {
    assert.ok(qty >= 0, 'Material stock must never go negative');
  }
  assert.ok(tick.nextCredits >= 0, 'Credits must never go negative');
});

test('P6 #49: Forgiving Tier 1-3 Frontier Loans enforce <=35% gross servicing cap & zero early payoff penalty', () => {
  const b1 = borrowFrontierLoan(1, [], 150);
  assert.equal(b1.ok, true);
  assert.equal(b1.nextCredits, 650);
  assert.equal(b1.nextLoans.length, 1);
  assert.equal(b1.loan?.remaining, 540); // 500 * 1.08

  const svc = computeCappedLoanService(b1.nextLoans, 100, 60);
  assert.ok(svc.serviceCreditsPerMin <= 35.0001);

  const svcZero = computeCappedLoanService(b1.nextLoans, 0, 60);
  assert.equal(svcZero.serviceCreditsPerMin, 0);

  const rep = repayFrontierLoan(b1.loan!.id, b1.nextLoans, 650);
  assert.equal(rep.ok, true);
  assert.equal(rep.paid, 540);
  assert.equal(rep.nextCredits, 110);
  assert.equal(rep.nextLoans.length, 0);
});

test('P6 #50: Multi-world cache aggregation & 24h Archive Lighthouse offline cap', () => {
  const starter = makeStarterBuildings();
  assert.equal(computeUnlockedOfflineCapSec(starter), BASE_OFFLINE_CAP_SEC);

  const withLighthouse: PlacedBuilding[] = [
    ...starter,
    {
      id: 'lh-1',
      type: 'command_spire',
      catalogId: 'wonder_archive_lighthouse',
      x: 15,
      z: 15,
      rotationY: 0,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 2,
      footprintD: 2,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
  ];
  assert.equal(computeUnlockedOfflineCapSec(withLighthouse), LIGHTHOUSE_OFFLINE_CAP_SEC);

  const snap = evaluateMacroEconomy({
    buildings: withLighthouse,
    activePortalCode: STARTER_PORTAL_CODE,
    materials: createStarterMaterialStock(),
    policies: createDefaultMacroEconomyState().policies,
    specialists: [],
    starportRoutes: [],
    starships: [createStarterStarship()],
    activeLoans: [],
    worldEconomyCache: {
      'SIM-1111-BETA-2222-TEST-3333': {
        creditsPerMin: 300,
        sparksPerSec: 20,
        blueprintsPerMin: 5,
        buildingCount: 10,
      },
    },
    metaUpgradeLevels: {},
    sprint: createDefaultSprintState(1),
  });
  assert.equal(snap.multiWorldCreditsPerMin, 300);

  const rates = computeColonyRates(withLighthouse, {}, createDefaultSprintState(1));
  const res = calculateMacroOfflineReceipt(
    100_000,
    rates,
    snap,
    [],
    LIGHTHOUSE_OFFLINE_CAP_SEC,
    2,
  );
  assert.ok(res.receipt);
  assert.equal(res.receipt.cappedSec, LIGHTHOUSE_OFFLINE_CAP_SEC);
  assert.equal(res.receipt.wasCapped, true);
  assert.ok(res.creditsGain > 0);
});

test('P6 #51: Contracts delivery, Colony Automator & lossless v1..v5 -> v6 migration', () => {
  const contracts = generateSeededContracts(STARTER_PORTAL_CODE, 1, 5, 10_000);
  assert.equal(contracts.length, 3);
  const target = contracts[0]!;
  const del = deliverContractUnits(
    target.id,
    contracts,
    { [target.materialId]: target.qtyRequired + 5 },
    1.0,
  );
  assert.equal(del.ok, true);
  assert.equal(del.creditsEarned, target.rewardCredits);
  assert.equal(del.sealsEarned, target.rewardLicenseSeals);

  const baseSnap = evaluateMacroEconomy({
    buildings: makeStarterBuildings(),
    activePortalCode: STARTER_PORTAL_CODE,
    materials: createStarterMaterialStock(),
    policies: { overclockRatio: 0.9, rdReinvestPct: 0.1, qualityVsRush: 0 },
    specialists: [],
    starportRoutes: [],
    starships: [createStarterStarship()],
    activeLoans: [],
    worldEconomyCache: {},
    metaUpgradeLevels: {},
    sprint: createDefaultSprintState(1),
  });
  const auto = evaluateColonyAutomator({
    enabled: true,
    rules: {
      auto_eco_cool: true,
      auto_claim_contracts: false,
      auto_buy_dips: false,
      auto_queue_bottlenecks: false,
    },
    snapshot: { ...baseSnap, thermalEfficiency: 0.55 },
    policies: { overclockRatio: 0.9, rdReinvestPct: 0.1, qualityVsRush: 0 },
    credits: 500,
    blueprints: 5,
    licenseSeals: 0,
    materials: createStarterMaterialStock(),
    contracts,
    flowRatios: {},
    costBasis: {},
    activeEvent: null,
    refinerQueues: [],
  });
  assert.ok(auto.nextPolicies.overclockRatio < 0.9);
  assert.ok(auto.actionsTaken.length >= 1);

  const migrated = migrateSave({
    schemaVersion: 4,
    slotId: 2,
    seed: STARTER_PORTAL_CODE,
    colonyName: 'Old V4 Save',
    savedAt: 1000,
    totalPlaySeconds: 300,
    resources: { regolith: '100', alloy: '20', energy: '30', biogel: '10', starlight: '5' },
    totalHarvested: { regolith: '100', alloy: '20', energy: '30', biogel: '10', starlight: '5' },
    buildings: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: {},
    sprintsCompleted: 0,
  });
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.ok(migrated.schemaVersion >= 6);
  assert.equal(migrated.macroEconomy.credits, 240);
  assert.equal(migrated.macroEconomy.specialists.length, 1);
});
