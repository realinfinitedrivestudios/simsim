import assert from 'node:assert/strict';
import test from 'node:test';
import { generateSeedPostcardPng } from '../services/postcardExporter';
import {
  MAX_BIO_CACHE,
  clearBioCache,
  getBioCacheSize,
  synthesizeSpeciesBuffer,
} from '../services/proceduralAudioBio';
import { planetDiscoveryBonusMult } from './economy';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  migrateSave,
  sanitizeCustomName,
} from '../types/simContract';
import { resolvePlanetProfile } from '../universe/archetypes';
import {
  computeAllometricPitch,
  createBioVoiceDna,
  generateWorldFaunaRoster,
  spawnSettlementCitizens,
  spawnWorldFaunaAgents,
  stepFaunaAndCitizens,
} from '../universe/faunaGenerator';
import {
  generateChunkFloraInstances,
  generateWorldFloraRoster,
  isInstanceClearedByFootprints,
} from '../universe/floraGenerator';
import { createSeededRng } from '../universe/prng';
import { generateRandomPortalCode } from '../universe/seedEngine';
import { sampleWorldSurface } from '../universe/terrainGenerator';

test('Pillar 3: deterministic flora & fauna rosters with contrasting seeds', () => {
  const f1 = generateWorldFloraRoster(STARTER_PORTAL_CODE);
  const f2 = generateWorldFloraRoster(STARTER_PORTAL_CODE);
  assert.ok(f1.species.length >= 8 && f1.species.length <= 14);
  assert.deepEqual(
    f1.species.map((s) => s.dnaHash),
    f2.species.map((s) => s.dnaHash),
  );

  const a1 = generateWorldFaunaRoster(STARTER_PORTAL_CODE);
  const a2 = generateWorldFaunaRoster(STARTER_PORTAL_CODE);
  assert.ok(a1.species.length >= 5 && a1.species.length <= 10);
  assert.deepEqual(
    a1.species.map((s) => s.dnaHash),
    a2.species.map((s) => s.dnaHash),
  );

  const altCode = generateRandomPortalCode(createSeededRng('p3-unit-alt-world'));
  const altFlora = generateWorldFloraRoster(altCode);
  const altFauna = generateWorldFaunaRoster(altCode);
  assert.notEqual(altFlora.species[0]?.dnaHash, f1.species[0]?.dnaHash);
  assert.notEqual(altFauna.species[0]?.dnaHash, a1.species[0]?.dnaHash);
});

test('Pillar 3: allometric formant pitch scaling & 24-slot LRU cache cap', async () => {
  assert.ok(Math.abs(computeAllometricPitch(3) - 800.34) < 0.1);
  assert.ok(Math.abs(computeAllometricPitch(180) - 207.25) < 0.1);
  assert.ok(Math.abs(computeAllometricPitch(14000) - 49.3) < 0.1);

  clearBioCache();
  for (let i = 0; i < 32; i++) {
    const dna = createBioVoiceDna(`FA-LRU-${i}`, 50 + i * 20, i % 2 === 0 ? 'grazer' : 'flyer');
    await synthesizeSpeciesBuffer(dna);
  }
  assert.equal(getBioCacheSize(), MAX_BIO_CACHE);
  clearBioCache();
});

test('Pillar 3: reactive flora clearing on building footprint & starter Copper Outcrop', () => {
  const profile = resolvePlanetProfile(STARTER_PORTAL_CODE);
  const roster = generateWorldFloraRoster(STARTER_PORTAL_CODE);
  const negChunk = generateChunkFloraInstances(-1, -1, profile, roster, []);
  const outcrop = negChunk.find((n) => n.isStarterOutcrop);
  assert.ok(outcrop, 'Guaranteed starter Copper Outcrop must exist in chunk (-1, -1)');
  assert.equal(outcrop.worldX, -9.5);
  assert.equal(outcrop.worldZ, -5.5);

  const posChunk = generateChunkFloraInstances(0, 0, profile, roster, []);
  assert.ok(posChunk.length > 0);
  const target = posChunk[0]!;
  const cleared = isInstanceClearedByFootprints(
    target.worldX,
    target.worldZ,
    [
      {
        id: 'b-test',
        type: 'solar_collector',
        x: target.worldX,
        z: target.worldZ,
        rotationY: 0,
        level: 1,
        builtAt: 0,
        worldCode: STARTER_PORTAL_CODE,
      },
    ],
    STARTER_PORTAL_CODE,
  );
  assert.equal(cleared, true);
});

test('Pillar 3: aquatic depth clamp & storm sheltering AI for grazers and citizens', () => {
  const profile = resolvePlanetProfile(STARTER_PORTAL_CODE);
  const roster = generateWorldFaunaRoster(STARTER_PORTAL_CODE);
  const fauna = spawnWorldFaunaAgents(profile, roster);
  const buildings = [
    {
      id: 'core-1',
      type: 'command_spire' as const,
      x: 0,
      z: 0,
      rotationY: 0,
      level: 1,
      builtAt: 0,
      worldCode: STARTER_PORTAL_CODE,
    },
  ];
  const citizens = spawnSettlementCitizens(STARTER_PORTAL_CODE, buildings, profile);
  assert.ok(citizens.length >= 6);

  stepFaunaAndCitizens(fauna, citizens, profile, buildings, 'storm', 1, 0, 0.5, 10);

  for (const a of fauna) {
    if (a.niche === 'aquatic') {
      const surf = sampleWorldSurface(a.worldX, a.worldZ, profile);
      assert.ok(surf.waterDepth >= 0.8, 'Aquatic fauna must stay in waterDepth >= 0.8m');
      assert.ok(
        a.worldY <= profile.archetype.seaLevel - 0.6,
        'Aquatic fauna must stay below seaLevel - 0.6m',
      );
    }
    if (a.niche === 'grazer') {
      assert.equal(a.aiState, 'shelter');
    }
  }
  for (const c of citizens) {
    assert.equal(c.aiState, 'shelter');
    assert.equal(c.mood, 'sheltering');
  }
});

test('Pillar 3: v2 -> v3 save migration, +5% fauna bonus, rename sanitization & postcard data URL', () => {
  const v2Save = {
    schemaVersion: 2,
    slotId: 1,
    colonyName: 'Solstice',
    seed: STARTER_PORTAL_CODE,
    savedAt: Date.now(),
    totalPlaySeconds: 120,
    resources: { regolith: '200', alloy: '50', energy: '50', biogel: '10', starlight: '2' },
    totalHarvested: { regolith: '200', alloy: '50', energy: '50', biogel: '10', starlight: '2' },
    buildings: [
      {
        id: 'b1',
        type: 'command_spire',
        x: 0,
        z: 0,
        rotationY: 0,
        level: 1,
        builtAt: 0,
        worldCode: STARTER_PORTAL_CODE,
      },
    ],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    metaUpgradeLevels: {},
    sprintsCompleted: 1,
  };
  const migrated = migrateSave(v2Save);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(Object.keys(migrated.ecosystem.discoveredSpecies).length, 0);

  assert.equal(planetDiscoveryBonusMult(0), 1);
  assert.equal(planetDiscoveryBonusMult(1), 1.05);
  assert.equal(planetDiscoveryBonusMult(4), 1.2);

  const sanitized = sanitizeCustomName('<b>Hello</b>   <script>x</script> World ' + 'Z'.repeat(60));
  assert.ok(!sanitized.includes('<') && !sanitized.includes('>'));
  assert.ok(sanitized.length <= 40);

  const png = generateSeedPostcardPng({ portalCode: STARTER_PORTAL_CODE });
  assert.ok(png.startsWith('data:image/png;base64,'));
});
