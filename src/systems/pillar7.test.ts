import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMMANDER_DOCTRINES,
  EVO_TURRET_RECIPES,
  UNLOCK_CHECKLIST,
  checkActiveEvoTurrets,
  getAllRelics,
  getStarterRelics,
  getUnlockedRelicPool,
} from '../data/relicCatalog';
import { generateBuildSummaryPng } from '../services/buildCardExporter';
import {
  CONSTELLATION_NODES,
  canAscendWorld,
  canPurchaseConstellationNode,
  computeConstellationBonuses,
  computeWorldParagonOutputMult,
  executeWorldAscension,
  generateDailyBounties,
  getActiveFrontierEvent,
  rerollTuningSubStats,
} from './metaConstellation';
import {
  SPRINT_BOSS_ROSTER,
  applyDraftedRelic,
  buildSprintRecap,
  computeBossHp,
  computeBossShipStars,
  computeInRunUpgradeCost,
  hydrateRunFromCheckpoint,
  purchaseInRunCombatUpgrade,
  rollHotfixDefy,
  rollRelicDraftChoices,
  serializeRunCheckpoint,
  skipToNextWave,
  spawnGoldenIdeaComet,
  startSprintCombatRun,
  stepSprintCombatTick,
  triggerGoldenCometReward,
} from './sprintEngine';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  migrateSave,
  type PlacedBuilding,
} from '../types/simContract';
import { createSeededRng } from '../universe/prng';

test('P7-1: 64 unique Relics, 24 starters, 40 unlockable across 16 Checklist items, 4 EVO recipes, 5 Doctrines, 6 Bosses, 24 Constellation nodes', () => {
  const all = getAllRelics();
  const starters = getStarterRelics();
  assert.equal(all.length, 64);
  assert.equal(starters.length, 24);
  assert.equal(new Set(all.map((r) => r.id)).size, 64);
  assert.equal(new Set(all.map((r) => r.name)).size, 64);
  assert.equal(UNLOCK_CHECKLIST.length, 16);
  assert.equal(EVO_TURRET_RECIPES.length, 4);
  assert.equal(COMMANDER_DOCTRINES.length, 5);
  assert.equal(SPRINT_BOSS_ROSTER.length, 6);
  assert.equal(CONSTELLATION_NODES.length, 24);

  const checklistUnlocked = UNLOCK_CHECKLIST.flatMap((c) => c.unlocksRelicIds);
  assert.equal(new Set(checklistUnlocked).size, 40);
  const fullPool = getUnlockedRelicPool(
    UNLOCK_CHECKLIST.map((c) => c.id),
    [],
  );
  assert.equal(fullPool.length, 64);
});

test('P7-2: Choice-of-3 Relic Draft pauses Sprint combat ticks cleanly & resumes after pick + EVO Turret fusion', () => {
  const starters = getStarterRelics();
  const run0 = startSprintCombatRun({
    worldCode: STARTER_PORTAL_CODE,
    runSeed: 'P7-DRAFT-TEST',
    doctrineId: 'architect',
    heatLevel: 0,
  });
  const choices = rollRelicDraftChoices('P7-DRAFT-TEST', 2, 0, starters, []);
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices).size, 3);

  const paused = { ...run0, pendingDraftChoices: choices };
  const stepWhilePaused = stepSprintCombatTick(paused, 1.0, starters);
  assert.equal(stepWhilePaused.pausedForDraft, true);
  assert.equal(stepWhilePaused.nextState.elapsedSec, paused.elapsedSec);

  const picked = applyDraftedRelic(stepWhilePaused.nextState, choices[0]!);
  assert.equal(picked.nextState.pendingDraftChoices.length, 0);
  assert.ok(picked.nextState.draftedRelicIds.includes(choices[0]!));

  const resumed = stepSprintCombatTick(picked.nextState, 0.5, starters);
  assert.equal(resumed.pausedForDraft, false);
  assert.ok(resumed.nextState.elapsedSec > paused.elapsedSec);

  // EVO Turret Fusion check (Lv 3 weapon + matching catalyst relic)
  const evos = checkActiveEvoTurrets({ bastion_damage: 3 }, ['cat_helios_prism']);
  assert.deepEqual(evos, ['solar_lance_beam']);
});

test('P7-3: Exact Boss HP, Boss Ship Stars (3,4,5,7,10,13 at Heat 0), & Decoupled Shard Upgrade Costs', () => {
  const heat0Stars = [5, 10, 15, 20, 25, 30].map((w) => computeBossShipStars(w, 0));
  assert.deepEqual(heat0Stars, [3, 4, 5, 7, 10, 13]);

  assert.equal(computeBossHp(5, 0), Math.round(1500 * Math.pow(1.42, 4)));
  assert.equal(computeBossHp(10, 4), Math.round(1500 * Math.pow(1.42, 9) * (1 + 0.35 * 4)));

  assert.equal(computeInRunUpgradeCost(0), 25);
  assert.equal(computeInRunUpgradeCost(1), Math.round(25 * 1.38));
  assert.equal(computeInRunUpgradeCost(4), Math.round(25 * Math.pow(1.38, 4)));

  const run = startSprintCombatRun({
    worldCode: STARTER_PORTAL_CODE,
    runSeed: 'P7-SHARD-BUY',
    doctrineId: 'merchant',
    heatLevel: 0,
  });
  const buy = purchaseInRunCombatUpgrade({ ...run, inRunShards: 100 }, 'bastion_damage');
  assert.equal(buy.ok, true);
  assert.equal(buy.cost, 25);
  assert.equal(buy.nextState.inRunShards, 75);
  assert.equal(buy.nextState.inRunUpgradeLevels.bastion_damage, 1);
});

test('P7-4: Hotfix Defy decaying geometric survival rescue (p_k = min(0.65, base) * 0.72^k, exact mean <= 1.09) + Comet & Skip Wave', () => {
  // Exact analytical expectation E[K] = sum_{m>=1} prod_{k=0}^{m-1} (0.65 * 0.72^k) ≈ 1.0864 <= 1.09
  let exactMean = 0;
  let survivalProd = 1;
  for (let k = 0; k < 20; k++) {
    survivalProd *= 0.65 * Math.pow(0.72, k);
    exactMean += survivalProd;
  }
  assert.ok(exactMean <= 1.09, `Expected analytical mean <= 1.09, got ${exactMean}`);

  const rng = createSeededRng('P7-HOTFIX-MONTE-CARLO');
  const trials = 5000;
  let totalTriggers = 0;
  for (let i = 0; i < trials; i++) {
    let k = 0;
    while (k < 20) {
      const res = rollHotfixDefy(0.65, k, rng);
      if (!res.triggered) break;
      assert.equal(res.restoredHp, 30);
      assert.equal(res.invulnSec, 2.5);
      k += 1;
    }
    totalTriggers += k;
  }
  const empiricalMean = totalTriggers / trials;
  assert.ok(
    Math.abs(empiricalMean - exactMean) < 0.05,
    `Expected empirical mean near ${exactMean.toFixed(4)}, got ${empiricalMean.toFixed(4)}`,
  );

  const capped = rollHotfixDefy(0.95, 0, createSeededRng('P7-CAP'));
  assert.ok(Math.abs(capped.chance - 0.65) < 1e-6);

  const run = startSprintCombatRun({
    worldCode: STARTER_PORTAL_CODE,
    runSeed: 'P7-COMET-SKIP',
    doctrineId: 'architect',
    heatLevel: 0,
  });
  const withComet = spawnGoldenIdeaComet(run, createSeededRng('P7-COMET'));
  assert.equal(withComet.comet.active, true);
  const claimed = triggerGoldenCometReward(withComet);
  assert.equal(claimed.claimed, true);
  assert.equal(claimed.nextState.comet.active, false);
  assert.ok(claimed.nextState.cometFrenzySec >= 25);

  const skipped = skipToNextWave(run, getStarterRelics());
  assert.equal(skipped.nextState.wave, 2);
  assert.equal(skipped.bonusMult, 1.65);
});

test('P7-5: Nested Per-Planet Paragon Ascension resets ONLY active world non-Wonders & preserves Wonders + other worlds', () => {
  const otherWorld = 'SIM-8888-OTHR-0001-TEST-0001';
  const buildings: PlacedBuilding[] = [
    ...Array.from({ length: 7 }, (_, i) => ({
      id: `b-${i}`,
      type: 'solar_collector' as const,
      catalogId: 'solar_array',
      x: i * 4,
      z: 0,
      rotationY: 0,
      level: 18,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    })),
    {
      id: 'b-wonder',
      type: 'command_spire',
      catalogId: 'wonder_archive_lighthouse',
      x: -8,
      z: 0,
      rotationY: 0,
      level: 40,
      paragonStage: 0,
      isGhost: false,
      footprintW: 2,
      footprintD: 2,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
    {
      id: 'b-remote',
      type: 'alloy_foundry',
      catalogId: 'starter_alloy_kiln',
      x: 0,
      z: 0,
      rotationY: 0,
      level: 33,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode: otherWorld,
    },
  ];

  const locked = canAscendWorld(STARTER_PORTAL_CODE, buildings, {}, {});
  assert.equal(locked.eligible, false);

  const ready = canAscendWorld(STARTER_PORTAL_CODE, buildings, { [STARTER_PORTAL_CODE]: 5 }, {});
  assert.equal(ready.eligible, true);

  const asc = executeWorldAscension(STARTER_PORTAL_CODE, buildings, {}, 0);
  assert.equal(asc.newTier, 1);
  assert.equal(asc.nextParagonRank, 1);
  assert.equal(computeWorldParagonOutputMult(asc.newTier), 1.75);

  const regular = asc.nextBuildings.find((b) => b.id === 'b-0')!;
  const wonder = asc.nextBuildings.find((b) => b.id === 'b-wonder')!;
  const remote = asc.nextBuildings.find((b) => b.id === 'b-remote')!;

  assert.equal(regular.level, 1);
  assert.equal(regular.paragonStage, 1);
  assert.equal(wonder.level, 40);
  assert.equal(remote.level, 33);
  assert.equal(remote.paragonStage, 0);
});

test('P7-6: Constellation prerequisites, Offline Daily Bounties, 4-Day Rotating Events, & Flagship Sub-Stat Locking', () => {
  const lockedPrereq = canPurchaseConstellationNode('arc_solar_lattice', {}, 50);
  assert.equal(lockedPrereq.ok, false);

  const rootOk = canPurchaseConstellationNode('arc_foundations', {}, 5);
  assert.equal(rootOk.ok, true);

  const bonuses = computeConstellationBonuses({
    arc_foundations: 2,
    wld_sakura_biome: 1,
    spr_hotfix_relay: 1,
  });
  assert.ok(bonuses.colonyOutputMult > 1.3);
  assert.ok(bonuses.unlockedShowcaseBiomes.includes('zen_sakura'));
  assert.ok(bonuses.hotfixDefyBonus >= 0.06);

  const b1 = generateDailyBounties('2026-12-11');
  const b2 = generateDailyBounties('2026-12-11');
  assert.equal(b1.length, 3);
  assert.deepEqual(b1, b2);

  const ev = getActiveFrontierEvent(Date.UTC(2026, 11, 11));
  assert.equal(ev.tierTargets.length, 3);
  assert.ok(ev.remainingHours >= 1);

  const initialTuning = [
    { id: 'slot-1', stat: 'crit_pct' as const, label: 'Bastion Crit Rate', value: 14, locked: true },
    { id: 'slot-2', stat: 'output_pct' as const, label: 'Colony Output', value: 6, locked: false },
    { id: 'slot-3', stat: 'power_pct' as const, label: 'Solar Grid Yield', value: 6, locked: false },
  ];
  const rerolled = rerollTuningSubStats(initialTuning, 3, createSeededRng('P7-TUNE'));
  assert.deepEqual(rerolled[0], initialTuning[0]);
  assert.equal(rerolled.length, 3);
});

test('P7-7: Mid-Run Checkpoint round-trip, Offline Build Card PNG fallback, & lossless v6 -> v7 migration', () => {
  const run = startSprintCombatRun({
    worldCode: STARTER_PORTAL_CODE,
    runSeed: 'P7-CHECKPOINT',
    doctrineId: 'shieldwright',
    heatLevel: 2,
    startWave: 5,
  });
  const cp = serializeRunCheckpoint({ ...run, inRunShards: 185, bossesDefeated: 1 });
  const hydrated = hydrateRunFromCheckpoint(cp);
  assert.equal(hydrated.wave, 5);
  assert.equal(hydrated.inRunShards, 185);
  assert.equal(hydrated.heatLevel, 2);
  assert.equal(hydrated.doctrineId, 'shieldwright');
  assert.ok(hydrated.boss !== null);

  const recap = buildSprintRecap(hydrated, 'victory');
  const pngUrl = generateBuildSummaryPng(recap, 'Veridia Prime');
  assert.ok(pngUrl.startsWith('data:image/png;base64,'));

  const migrated = migrateSave({
    schemaVersion: 6,
    slotId: 1,
    colonyName: 'V6 Colony',
    seed: STARTER_PORTAL_CODE,
    savedAt: Date.now(),
    totalPlaySeconds: 300,
    resources: { regolith: '500', alloy: '50', energy: '80', biogel: '20', starlight: '12' },
    totalHarvested: { regolith: '500', alloy: '50', energy: '80', biogel: '20', starlight: '12' },
    buildings: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: {},
    sprintsCompleted: 2,
  });
  assert.ok(migrated !== null);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.roguelite.shipStars, 0);
  assert.equal(migrated.roguelite.flagshipTuningStats.length, 3);
});
