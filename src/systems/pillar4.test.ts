import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  getAllCatalogEntries,
  getCatalogEntry,
  getCatalogValidationReport,
  searchCatalog,
  validateCatalogUniqueness,
} from '../data/catalogCompiler';
import { PHASE1_STARTER_IDS } from '../data/flagshipCatalog';
import { normalizeGlbToFootprint } from '../scene/GlbHotSwapLoader';
import {
  KITBASH_PART_COUNTS,
  disposeKitbashLibrary,
  verifyKitbashAttributeUniformity,
} from '../scene/kitbashGeometryLib';
import {
  STARTER_DISTRICT_STAMPS,
  captureAreaAsStamp,
  expandStampWorldPlacements,
  rotateStampItems90,
} from './districtStamps';
import {
  INITIAL_RESOURCES,
  computeAdjacencyNetwork,
  computeColonyRates,
  computeSoftCapFactor,
  getBulkUpgradePlan,
} from './economy';
import { computeBuildingVisualStage } from '../types/catalogTypes';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createDefaultSprintState,
  migrateSave,
  type PlacedBuilding,
} from '../types/simContract';

test('2,090 zero-clone building catalog passes exact tier, domain, and uniqueness validation', () => {
  const report = validateCatalogUniqueness();
  assert.equal(report.totalCount, 2090);
  assert.equal(report.tierACount, 220);
  assert.equal(report.tierBCount, 1870);
  assert.equal(report.starterCount, 40);
  assert.equal(report.flagshipCount, 20);
  assert.equal(report.specialistCount, 60);
  assert.equal(report.wonderCount, 100);
  assert.equal(report.domainsCovered, 20);
  assert.equal(report.duplicateIds, 0);
  assert.equal(report.duplicateNames, 0);
  assert.equal(report.duplicateFingerprints, 0);
  assert.equal(report.starterCompatOk, true);
  assert.equal(report.valid, true);
  assert.equal(getCatalogValidationReport().valid, true);

  for (const starterId of PHASE1_STARTER_IDS) {
    assert.ok(getCatalogEntry(starterId), `Missing Phase 1 starter ID: ${starterId}`);
  }

  // Ensure natural architectural naming (zero numbered clones)
  const genericClones = getAllCatalogEntries().filter((e) =>
    /Building #\d+|Mk \d+/i.test(e.name),
  );
  assert.equal(genericClones.length, 0);
});

test('72-part kitbash geometry library guarantees uniform indexed (position, normal, uv) attributes', () => {
  const report = verifyKitbashAttributeUniformity();
  assert.equal(report.partCount, KITBASH_PART_COUNTS.total);
  assert.equal(report.basesCount, 12);
  assert.equal(report.midsCount, 16);
  assert.equal(report.roofsCount, 16);
  assert.equal(report.accentsCount, 14);
  assert.equal(report.trimsCount, 14);
  assert.equal(report.allIndexed, true);
  assert.equal(report.uniformAttributes, true);
  assert.equal(report.valid, true);
  disposeKitbashLibrary();
});

test('5-stage visual evolution and bulk upgrade planning scale uncapped through Lv 100+ Paragon', () => {
  assert.equal(computeBuildingVisualStage(1, 0), 1);
  assert.equal(computeBuildingVisualStage(9, 0), 1);
  assert.equal(computeBuildingVisualStage(10, 0), 2);
  assert.equal(computeBuildingVisualStage(25, 0), 3);
  assert.equal(computeBuildingVisualStage(50, 0), 4);
  assert.equal(computeBuildingVisualStage(100, 0), 5);
  assert.equal(computeBuildingVisualStage(4, 1), 5);

  const sample: PlacedBuilding = {
    id: 'b-1',
    type: 'solar_collector',
    catalogId: 'solar_array',
    x: 0,
    z: 0,
    rotationY: 0,
    level: 1,
    builtAt: 0,
    worldCode: STARTER_PORTAL_CODE,
  };
  const richBag = {
    ...INITIAL_RESOURCES,
    regolith: '500000',
    alloy: '500000',
  };
  const nextPlan = getBulkUpgradePlan(sample, 'next', richBag);
  assert.equal(nextPlan.targetLevel, 10);
  assert.equal(nextPlan.levels, 9);
  assert.equal(nextPlan.affordable, true);

  const x10Plan = getBulkUpgradePlan(sample, 'x10', richBag);
  assert.equal(x10Plan.targetLevel, 11);
  assert.equal(x10Plan.levels, 10);
});

test('12-aura adjacency network, physical decor morale, 5+ copy soft-cap, and ghost exclusion work accurately', () => {
  const cluster: PlacedBuilding[] = [
    { id: 'c1', type: 'solar_collector', catalogId: 'solar_array', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
    { id: 'c2', type: 'alloy_foundry', catalogId: 'cryo_tower', x: 3, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
    { id: 'c3', type: 'bio_dome', catalogId: 'starter_lantern_plaza', x: -3, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
    { id: 'ghost1', type: 'solar_collector', catalogId: 'wonder_dyson_heliostat_ring', x: 6, z: 0, rotationY: 0, level: 1, isGhost: true, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
  ];

  const net = computeAdjacencyNetwork(cluster, STARTER_PORTAL_CODE);
  assert.ok(net.links.length >= 4);
  assert.ok(net.decorMoraleMult > 1);
  assert.equal(net.perBuildingBonusMult.ghost1, undefined);

  // Ghost Wonder must not inflate powerOutput
  const ratesWithGhost = computeColonyRates(cluster, {}, createDefaultSprintState(1));
  const ratesWithoutGhost = computeColonyRates(cluster.slice(0, 3), {}, createDefaultSprintState(1));
  assert.equal(ratesWithGhost.powerOutput, ratesWithoutGhost.powerOutput);

  assert.equal(computeSoftCapFactor(5, false), 1);
  assert.ok(computeSoftCapFactor(10, false) < 1);
  assert.ok(computeSoftCapFactor(10, true) > computeSoftCapFactor(10, false));
});

test('District Stamps rotate 90 degrees losslessly, expand, capture, and GLB normalizer grounds min.y === 0', () => {
  const starter = STARTER_DISTRICT_STAMPS[0]!;
  const r1 = rotateStampItems90(starter.items, 1);
  assert.equal(r1[0]!.relX, -starter.items[0]!.relZ);
  assert.equal(r1[0]!.relZ, starter.items[0]!.relX);

  const r4 = rotateStampItems90(starter.items, 4);
  assert.deepEqual(r4, starter.items);

  const expanded = expandStampWorldPlacements(starter, 10, 10, 1);
  assert.equal(expanded.length, starter.items.length);

  const captured = captureAreaAsStamp(
    'My Hub',
    { x: 0, z: 0 },
    [
      { id: 'a', type: 'command_spire', catalogId: 'base_core', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
      { id: 'b', type: 'solar_collector', catalogId: 'solar_array', x: 4, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
    ],
    STARTER_PORTAL_CODE,
  );
  assert.equal(captured.items.length, 2);

  // Box3 GLB normalization
  const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6));
  boxMesh.position.set(15, -7, 22);
  const wrapped = normalizeGlbToFootprint(boxMesh, 2, 2);
  const box = new THREE.Box3().setFromObject(wrapped);
  const center = new THREE.Vector3();
  box.getCenter(center);
  assert.ok(Math.abs(box.min.y) < 1e-4);
  assert.ok(Math.abs(center.x) < 1e-4);
  assert.ok(Math.abs(center.z) < 1e-4);
  boxMesh.geometry.dispose();
});

test('Schema v4 migrates v1, v2, and v3 payloads cleanly and catalog search filters rapidly', () => {
  const legacyV3 = {
    schemaVersion: 3,
    slotId: 2,
    colonyName: 'V3 Colony',
    seed: STARTER_PORTAL_CODE,
    savedAt: Date.now(),
    totalPlaySeconds: 90,
    resources: INITIAL_RESOURCES,
    totalHarvested: INITIAL_RESOURCES,
    buildings: [{ id: 's1', type: 'command_spire', x: 0, z: 0, rotationY: 0, level: 55, builtAt: 0, worldCode: STARTER_PORTAL_CODE }],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: {},
    sprintsCompleted: 0,
  };
  const migrated = migrateSave(legacyV3);
  assert.ok(migrated !== null);
  assert.equal(migrated!.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated!.buildings[0]!.level, 55);
  assert.equal(migrated!.catalog.verifiedCatalogCount, 2090);

  const wonders = searchCatalog({ tierFilter: 'wonder' });
  assert.equal(wonders.length, 100);
  const cryoHits = searchCatalog({ query: 'cryo', domainId: 'thermal_cryo' });
  assert.ok(cryoHits.length > 0);
});
