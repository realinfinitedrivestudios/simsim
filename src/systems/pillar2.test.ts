import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_PORTAL_CODE,
  createDefaultSprintState,
  createDefaultSurvivalState,
  migrateSave,
  type PlacedBuilding,
} from '../types/simContract';
import {
  ARCHETYPE_IDS,
  resolvePlanetProfile,
} from '../universe/archetypes';
import {
  CHUNK_TILES,
  buildChunkGeometry,
  computeRebaseCheck,
  deserializeChunkDeltas,
  localToWorld,
  serializeChunkDeltas,
  worldToLocal,
  type TileDelta,
} from '../universe/chunkManager';
import { createSeededRng } from '../universe/prng';
import {
  decodePortalCode,
  encodePortalCode,
  generateRandomPortalCode,
  getGalaxyType,
  getSystemInfo,
  portalCodeToGlyphIndices,
} from '../universe/seedEngine';
import {
  applyHermiteTerraceFilter,
  sampleWorldSurface,
} from '../universe/terrainGenerator';
import { computeColonyRates } from './economy';
import {
  advanceWeatherAndSurvival,
  advanceWeatherState,
  isPositionInSafeHabitat,
} from './weatherAndSurvival';

test('Pillar 2 #13: 100-bit Crockford Portal Codec validates starter code, CRC-10, and typo normalization', () => {
  const starter = decodePortalCode(STARTER_PORTAL_CODE);
  assert.equal(starter.ok, true);
  if (!starter.ok) return;

  assert.equal(typeof starter.coords.galaxy, 'number');
  assert.doesNotThrow(() => JSON.stringify(starter.coords));

  const reEncoded = encodePortalCode(starter.coords);
  assert.equal(reEncoded, STARTER_PORTAL_CODE);

  // Crockford normalization: O->0, I/L->1, lowercase, hyphens stripped
  const typo = decodePortalCode('sim-o2o2-mzwr-oxmo-lqh2-2ox7');
  assert.equal(typo.ok, true);
  if (typo.ok) {
    assert.equal(typo.canonicalCode, STARTER_PORTAL_CODE);
  }

  // Single-character mutation must fail CRC-10 checksum
  const corrupted = decodePortalCode('SIM-0202-MZWR-0XM0-1QH2-20X8');
  assert.equal(corrupted.ok, false);

  const profile = resolvePlanetProfile(STARTER_PORTAL_CODE);
  assert.equal(profile.archetype.id, 'lush_meadow');

  const glyphs = portalCodeToGlyphIndices(STARTER_PORTAL_CODE);
  assert.equal(glyphs.length, 20);
});

test('Pillar 2 #14: 14 planetary archetypes and 256 galaxies distribute deterministically', () => {
  assert.equal(ARCHETYPE_IDS.length, 14);
  assert.equal(getGalaxyType(0), 'normal');

  const seenArchetypes = new Set<string>();
  const seenGalaxyTypes = new Set<string>();
  for (let g = 0; g < 64; g++) {
    seenGalaxyTypes.add(getGalaxyType(g));
  }
  assert.ok(seenGalaxyTypes.size >= 5);

  for (let i = 0; i < 400; i++) {
    const code = generateRandomPortalCode(createSeededRng(`dist-check-${i}`));
    const dec = decodePortalCode(code);
    assert.equal(dec.ok, true);
    const profile = resolvePlanetProfile(code);
    seenArchetypes.add(profile.archetype.id);
    assert.equal(profile.archetype.veins.length, 4);
  }
  assert.equal(seenArchetypes.size, 14);

  const sys = getSystemInfo(0, 0, 0, 0, 0);
  assert.ok(sys.planetCount >= 2 && sys.planetCount <= 8);
});

test('Pillar 2 #15: Floating-Origin 64m rebase maintains float32 precision at 150km+', () => {
  const farWorldX = 150_000;
  const farWorldZ = -150_000;
  const originTileX = Math.trunc(farWorldX / 2);
  const originTileZ = Math.trunc(farWorldZ / 2);

  const local = worldToLocal(farWorldX + 1.25, farWorldZ - 0.75, originTileX, originTileZ);
  assert.ok(Math.abs(local.localX) <= 64);
  assert.ok(Math.abs(local.localZ) <= 64);

  const back = localToWorld(local.localX, local.localZ, originTileX, originTileZ);
  assert.ok(Math.abs(back.worldX - (farWorldX + 1.25)) < 1e-6);
  assert.ok(Math.abs(back.worldZ - (farWorldZ - 0.75)) < 1e-6);

  const rebase = computeRebaseCheck(88.5, -72.0, originTileX, originTileZ);
  assert.equal(rebase.shouldRebase, true);
  const residualX = 88.5 - rebase.shiftLocalX;
  const residualZ = -72.0 - rebase.shiftLocalZ;
  assert.ok(Math.abs(residualX) < 2 && Math.abs(residualZ) < 2);
});

test('Pillar 2 #16: 5-byte binary sparse chunk deltas round-trip cleanly with 0-byte untouched guarantee', () => {
  const emptyBytes = serializeChunkDeltas(new Map());
  assert.equal(emptyBytes.byteLength, 0);

  const map = new Map<number, TileDelta>([
    [0, { deltaY_mm: 2450, paintId: 1 }],
    [CHUNK_TILES * CHUNK_TILES - 1, { deltaY_mm: -1800, paintId: 2 }],
    [137, { deltaY_mm: 0, paintId: 0 }],
  ]);
  const bytes = serializeChunkDeltas(map);
  assert.equal(bytes.byteLength, 10);

  const decoded = deserializeChunkDeltas(bytes);
  assert.equal(decoded.size, 2);
  assert.deepEqual(decoded.get(0), { deltaY_mm: 2450, paintId: 1 });
  assert.deepEqual(decoded.get(CHUNK_TILES * CHUNK_TILES - 1), { deltaY_mm: -1800, paintId: 2 });
});

test('Pillar 2 #17: Hermite terrace filter and 6m LOD chunk skirts build valid geometry', () => {
  const flatA = applyHermiteTerraceFilter(0.35, 0.72, 6);
  const flatB = applyHermiteTerraceFilter(0.36, 0.72, 6);
  assert.ok(Math.abs(flatA - flatB) < 0.02);

  const starterProfile = resolvePlanetProfile(STARTER_PORTAL_CODE);
  const originSample = sampleWorldSurface(0, 0, starterProfile);
  assert.equal(originSample.buildable, true);
  assert.equal(originSample.waterDepth, 0);

  const geo = buildChunkGeometry(0, 0, 16, starterProfile);
  const posAttr = geo.attributes.position;
  assert.ok(posAttr !== undefined);
  assert.equal(posAttr.count, 17 * 17 + 17 * 4);
  geo.dispose();
});

test('Pillar 2 #18: Deterministic 4-state Markov weather cycle and calm 40% survival recall', () => {
  const profile = resolvePlanetProfile(
    generateRandomPortalCode(createSeededRng('storm-test-world')),
  );
  const weather = {
    weatherState: 'clear' as const,
    weatherTimerSec: 1,
    stormWarningSec: 0,
    hazardIntensity: 0,
    weatherCycleCount: 0,
  };

  const step1 = advanceWeatherState(weather, profile, 1.5);
  assert.equal(step1.changed, true);
  assert.equal(step1.next.weatherState, 'gathering');
  assert.ok(step1.next.stormWarningSec > 0);

  const step2 = advanceWeatherState(
    { ...step1.next, weatherTimerSec: 0.2 },
    profile,
    0.5,
  );
  assert.equal(step2.next.weatherState, 'storm');
  assert.ok(step2.next.hazardIntensity > 0.2);

  const homeBuildings: PlacedBuilding[] = [
    {
      id: 'spire',
      type: 'command_spire',
      x: 0,
      z: 0,
      rotationY: 0,
      level: 1,
      builtAt: 0,
      worldCode: profile.portalCode,
    },
  ];
  assert.equal(isPositionInSafeHabitat(4, 4, homeBuildings, profile.portalCode, 1, 1), true);
  assert.equal(isPositionInSafeHabitat(40, 40, homeBuildings, profile.portalCode, 1, 1), false);

  const recall = advanceWeatherAndSurvival(
    step2.next,
    { ...createDefaultSurvivalState(), hazardShield: 0.1, inSafeHabitat: false },
    profile,
    homeBuildings,
    40,
    40,
    1,
    1.0,
  );
  assert.equal(recall.emergencyRecalled, true);
  assert.equal(recall.nextSurvival.hazardShield, 40);
});

test('Pillar 2 #19: Multi-world biome modifiers and v1 -> v2 migration keep worlds isolated', () => {
  const worldA = STARTER_PORTAL_CODE;
  const worldB = generateRandomPortalCode(createSeededRng('desert-world-check'));
  const profA = resolvePlanetProfile(worldA);

  const buildings: PlacedBuilding[] = [
    { id: 's1', type: 'solar_collector', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: worldA },
    { id: 'e1', type: 'ore_extractor', x: 4, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: worldB },
  ];

  const ratesClear = computeColonyRates(buildings, {}, createDefaultSprintState(1), {
    activePortalCode: worldA,
    modifiers: profA.archetype.modifiers,
    weatherState: 'clear',
    carvedCanalCount: 0,
  });
  assert.equal(ratesClear.synergyCount, 0);

  const ratesCanal = computeColonyRates(buildings, {}, createDefaultSprintState(1), {
    activePortalCode: worldA,
    modifiers: profA.archetype.modifiers,
    weatherState: 'clear',
    carvedCanalCount: 1,
  });
  assert.equal(ratesCanal.coolingBonus, ratesClear.coolingBonus + 8);
  assert.ok(ratesCanal.perSec.regolith > ratesClear.perSec.regolith);

  const upgraded = migrateSave({
    schemaVersion: 1,
    slotId: 1,
    colonyName: 'Old Colony',
    seed: 'KEPLER-418',
    savedAt: 1700000000000,
    totalPlaySeconds: 90,
    resources: { regolith: '100', alloy: '20', energy: '50', biogel: '5', starlight: '0' },
    totalHarvested: { regolith: '100', alloy: '20', energy: '50', biogel: '5', starlight: '0' },
    buildings: [{ id: 'b1', type: 'command_spire', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0 }],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: {},
    sprintsCompleted: 0,
  });
  assert.ok(upgraded !== null);
  assert.ok(upgraded!.schemaVersion >= 2);
  assert.equal(upgraded!.universe.activePortalCode, STARTER_PORTAL_CODE);
  assert.equal(upgraded!.buildings[0]?.worldCode, STARTER_PORTAL_CODE);
});
