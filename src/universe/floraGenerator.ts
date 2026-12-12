import type {
  DiscoveryCategory,
  PlacedBuilding,
  ResourceId,
} from '../types/simContract';
import { STARTER_PORTAL_CODE } from '../types/simContract';
import { resolvePlanetProfile, type PlanetProfile } from './archetypes';
import {
  CHUNK_WORLD_SIZE,
  TILE_SIZE,
  chunkKey,
  tileToChunkLocal,
  worldToTile,
  type TileDelta,
} from './chunkManager';
import { createSeededRng, cyrb128 } from './prng';
import { sampleWorldSurface } from './terrainGenerator';

export type FloraPoolKind =
  | 'trunk'
  | 'canopy'
  | 'shrub'
  | 'boulder'
  | 'mineral'
  | 'wonder';

export interface FloraSpeciesSpec {
  dnaHash: string;
  portalCode: string;
  archetypeId: string;
  category: Exclude<DiscoveryCategory, 'fauna'>;
  poolKind: FloraPoolKind;
  name: string;
  paletteHex: [string, string, string];
  morphologySeed: number;
  heightRange: [number, number];
  radiusRange: [number, number];
  maxLeanRad: number;
  minElevation: number;
  maxElevation: number;
  maxSlope: number;
  aquaticOnly: boolean;
  waterAffinity: number;
  yieldMaterial: string;
  yieldResource: ResourceId;
  yieldAmount: number;
}

export interface FloraInstanceNode {
  instanceId: string;
  speciesDnaHash: string;
  poolKind: FloraPoolKind;
  worldX: number;
  worldY: number;
  worldZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotationY: number;
  leanX: number;
  leanZ: number;
  colorHex: string;
  secondaryColorHex: string;
  harvestable: boolean;
  isStarterOutcrop?: boolean;
}

export interface WorldFloraRoster {
  portalCode: string;
  archetypeId: string;
  species: FloraSpeciesSpec[];
}

const ADJECTIVES = [
  'Amber', 'Vesper', 'Cinder', 'Lumen', 'Frost', 'Solstice', 'Cobalt', 'Basalt',
  'Verdant', 'Aurelian', 'Gilded', 'Spore', 'Obsidian', 'Tidal', 'Saffron', 'Aether',
  'Mica', 'Opal', 'Dune', 'Helios', 'Sylvan', 'Prism', 'Chalk', 'Velvet',
] as const;

const NOUNS_BY_POOL: Record<FloraPoolKind, readonly string[]> = {
  trunk: ['Ridgepine', 'Spirebark', 'Bambooreed', 'Mycelstalk', 'Mangrove', 'Crystalloom'],
  canopy: ['Crownfrond', 'Sporecap', 'Halocrest', 'Umbrellabough', 'Fanbloom', 'Starcanopy'],
  shrub: ['Glowfern', 'Frosttuft', 'Siltbulb', 'Dunesucculent', 'Velvetmoss', 'Coralreed'],
  boulder: ['Monobasalt', 'Granitecrag', 'Shardslate', 'Riftstone', 'Gneisspill', 'Slagrock'],
  mineral: ['Veincluster', 'Oreoutcrop', 'Geodespire', 'Seamcrystal', 'Nuggetlode', 'Fluxnode'],
  wonder: ['Relic Capsule', 'Echo Monolith', 'Starlight Obelisk', 'Vault Beacon', 'Glyph Stele'],
};

function makeDnaHash(seedStr: string): string {
  const [a, b] = cyrb128(seedStr);
  return `FL-${a.toString(36).toUpperCase().padStart(6, '0').slice(0, 6)}-${b.toString(36).toUpperCase().padStart(4, '0').slice(0, 4)}`;
}

function mapVeinToResource(veinName: string): ResourceId {
  const lower = veinName.toLowerCase();
  if (lower.includes('bio') || lower.includes('spore') || lower.includes('coral') || lower.includes('amber')) {
    return 'biogel';
  }
  if (lower.includes('solar') || lower.includes('plasma') || lower.includes('quartz') || lower.includes('crystal')) {
    return 'energy';
  }
  if (lower.includes('titanium') || lower.includes('iridium') || lower.includes('cobalt') || lower.includes('alloy')) {
    return 'alloy';
  }
  return 'regolith';
}

/**
 * Generates 8–14 deterministic native Flora, Geology, Mineral, and Wonder species
 * strictly from the planet's 100-bit Portal Code and active planetary archetype.
 */
export function generateWorldFloraRoster(portalCode: string): WorldFloraRoster {
  const profile = resolvePlanetProfile(portalCode);
  const arch = profile.archetype;
  const rng = createSeededRng(`simsim:flora-roster:${profile.portalCode}:${arch.id}`);

  const speciesCount = rng.int(9, 14); // strictly within 8..14
  const poolCycle: FloraPoolKind[] = [
    'trunk',
    'canopy',
    'shrub',
    'boulder',
    'mineral',
    'wonder',
    'trunk',
    'shrub',
    'mineral',
    'boulder',
    'canopy',
    'mineral',
    'shrub',
    'mineral',
  ];

  const usedNames = new Set<string>();
  const species: FloraSpeciesSpec[] = [];
  const veins = arch.veins;

  for (let i = 0; i < speciesCount; i++) {
    const poolKind = poolCycle[i % poolCycle.length]!;
    const nouns = NOUNS_BY_POOL[poolKind];
    let name = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      const adj = rng.pick(ADJECTIVES);
      const noun = rng.pick(nouns);
      const candidate = `${adj} ${noun}`;
      if (!usedNames.has(candidate)) {
        name = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!name) name = `${ADJECTIVES[i % ADJECTIVES.length]} ${nouns[i % nouns.length]}`;

    const category: Exclude<DiscoveryCategory, 'fauna'> =
      poolKind === 'mineral' || poolKind === 'boulder'
        ? 'mineral'
        : poolKind === 'wonder'
          ? 'wonder'
          : 'flora';

    const veinMaterial =
      poolKind === 'mineral'
        ? veins[i % veins.length] ?? 'Copper Ore'
        : poolKind === 'wonder'
          ? 'Ancient Blueprint Core'
          : poolKind === 'boulder'
            ? 'Silicate Regolith'
            : 'Organic Carbon';

    const yieldResource: ResourceId =
      poolKind === 'wonder'
        ? 'starlight'
        : poolKind === 'mineral'
          ? mapVeinToResource(veinMaterial)
          : poolKind === 'boulder'
            ? 'regolith'
            : 'biogel';

    const primaryHex =
      poolKind === 'trunk'
        ? arch.atmosphere.strataColors[3]
        : poolKind === 'canopy'
          ? arch.atmosphere.floraColors[i % arch.atmosphere.floraColors.length]!
          : poolKind === 'shrub'
            ? arch.atmosphere.floraColors[(i + 1) % arch.atmosphere.floraColors.length]!
            : poolKind === 'boulder'
              ? arch.atmosphere.strataColors[i % 2 === 0 ? 3 : 1]
              : poolKind === 'mineral'
                ? i % 2 === 0
                  ? arch.atmosphere.sunColor
                  : arch.atmosphere.companionSunColor
                : arch.atmosphere.companionSunColor;

    const secondaryHex =
      arch.atmosphere.floraColors[(i + 2) % arch.atmosphere.floraColors.length] ??
      arch.atmosphere.sunColor;
    const accentHex = arch.atmosphere.sunColor;

    const aquaticOnly =
      arch.seaLevel > -5.5 &&
      poolKind === 'shrub' &&
      i === 8;

    const dnaHash = makeDnaHash(`${profile.portalCode}:${arch.id}:${poolKind}:${i}:${name}`);
    const morphologySeed = cyrb128(`${dnaHash}:morph`)[0];

    species.push({
      dnaHash,
      portalCode: profile.portalCode,
      archetypeId: arch.id,
      category,
      poolKind,
      name,
      paletteHex: [primaryHex, secondaryHex, accentHex],
      morphologySeed,
      heightRange:
        poolKind === 'trunk' || poolKind === 'canopy'
          ? [rng.range(1.1, 1.5), rng.range(2.1, 3.0)]
          : poolKind === 'wonder'
            ? [1.8, 2.5]
            : poolKind === 'boulder'
              ? [0.7, 1.85]
              : poolKind === 'mineral'
                ? [0.95, 1.65]
                : [0.55, 1.15],
      radiusRange:
        poolKind === 'boulder' ? [0.85, 1.75] : poolKind === 'shrub' ? [0.65, 1.2] : [0.75, 1.4],
      maxLeanRad: poolKind === 'trunk' ? 0.14 : poolKind === 'mineral' ? 0.22 : 0.08,
      minElevation: aquaticOnly ? -4.5 : arch.seaLevel + 0.12,
      maxElevation: poolKind === 'boulder' || poolKind === 'mineral' ? 18 : 11,
      maxSlope: poolKind === 'boulder' ? 0.85 : 0.52,
      aquaticOnly,
      waterAffinity: aquaticOnly ? 1 : rng.range(0, 0.45),
      yieldMaterial: veinMaterial,
      yieldResource,
      yieldAmount: poolKind === 'wonder' ? 2 : poolKind === 'mineral' ? 18 : poolKind === 'boulder' ? 12 : 8,
    });
  }

  return {
    portalCode: profile.portalCode,
    archetypeId: arch.id,
    species,
  };
}

/**
 * Checks whether a world coordinate overlaps any placed building footprint or terraformed tile.
 * Used both during chunk scatter and for instant reactive clearing on BUILDING_PLACED / TILE_TERRAFORMED.
 */
export function isInstanceClearedByFootprints(
  worldX: number,
  worldZ: number,
  buildings: readonly PlacedBuilding[],
  activePortalCode: string,
  chunkDeltas?: ReadonlyMap<string, ReadonlyMap<number, TileDelta>>,
): boolean {
  for (const b of buildings) {
    if (b.worldCode !== activePortalCode) continue;
    const fpMax = Math.max(b.footprintW ?? 1, b.footprintD ?? 1);
    const clearRadius =
      b.type === 'command_spire'
        ? Math.max(5.6, fpMax * TILE_SIZE * 0.72 + 1.8)
        : Math.max(4.0, fpMax * TILE_SIZE * 0.65 + 1.6);
    if (Math.hypot(worldX - b.x, worldZ - b.z) < clearRadius) {
      return true;
    }
  }

  if (chunkDeltas && chunkDeltas.size > 0) {
    const { tileX, tileZ } = worldToTile(worldX, worldZ);
    const loc = tileToChunkLocal(tileX, tileZ);
    const cMap = chunkDeltas.get(chunkKey(loc.chunkX, loc.chunkZ));
    const delta = cMap?.get(loc.localIdx);
    if (delta && delta.paintId !== 0) {
      return true;
    }
  }

  return false;
}

/**
 * Generates deterministic chunk-bound flora, boulder, mineral, and wonder instances
 * around the active origin chunk grid via O(1) sampleWorldSurface().
 */
export function generateChunkFloraInstances(
  chunkX: number,
  chunkZ: number,
  profile: PlanetProfile,
  roster: WorldFloraRoster,
  buildings: readonly PlacedBuilding[],
  chunkDeltas?: ReadonlyMap<string, ReadonlyMap<number, TileDelta>>,
): FloraInstanceNode[] {
  const rng = createSeededRng(`simsim:chunk-flora:${profile.portalCode}:${chunkX},${chunkZ}`);
  const nodes: FloraInstanceNode[] = [];
  const baseWorldX = chunkX * CHUNK_WORLD_SIZE;
  const baseWorldZ = chunkZ * CHUNK_WORLD_SIZE;

  const trunks = roster.species.filter((s) => s.poolKind === 'trunk');
  const canopies = roster.species.filter((s) => s.poolKind === 'canopy');
  const shrubs = roster.species.filter((s) => s.poolKind === 'shrub');
  const boulders = roster.species.filter((s) => s.poolKind === 'boulder');
  const minerals = roster.species.filter((s) => s.poolKind === 'mineral');
  const wonders = roster.species.filter((s) => s.poolKind === 'wonder');

  // Guaranteed clickable FTUE Starter Copper Outcrop near (0, 0) on the starter world
  if (
    profile.portalCode === STARTER_PORTAL_CODE &&
    chunkX === -1 &&
    chunkZ === -1 &&
    minerals.length > 0
  ) {
    const sx = -9.5;
    const sz = -5.5;
    const sample = sampleWorldSurface(sx, sz, profile);
    const sp = minerals[0]!;
    nodes.push({
      instanceId: 'starter-copper-outcrop',
      speciesDnaHash: sp.dnaHash,
      poolKind: 'mineral',
      worldX: sx,
      worldY: sample.height,
      worldZ: sz,
      scaleX: 1.35,
      scaleY: 1.45,
      scaleZ: 1.3,
      rotationY: 0.45,
      leanX: 0.08,
      leanZ: -0.06,
      colorHex: '#f59e0b',
      secondaryColorHex: '#fbbf24',
      harvestable: true,
      isStarterOutcrop: true,
    });
  }

  const attemptScatter = (
    pool: FloraSpeciesSpec[],
    count: number,
    pairedCanopy?: FloraSpeciesSpec[],
  ) => {
    if (pool.length === 0) return;
    for (let i = 0; i < count; i++) {
      const lx = rng.range(2.5, CHUNK_WORLD_SIZE - 2.5);
      const lz = rng.range(2.5, CHUNK_WORLD_SIZE - 2.5);
      const wx = baseWorldX + lx;
      const wz = baseWorldZ + lz;

      // Keep landing pad immediate core open around (0, 0)
      if (Math.hypot(wx, wz) < 8.5) continue;

      const sp = pool[i % pool.length]!;
      const sample = sampleWorldSurface(wx, wz, profile);

      if (sp.aquaticOnly) {
        if (sample.waterDepth < 0.7) continue;
      } else {
        if (sample.waterDepth > 0.15) continue;
        if (sample.slope > sp.maxSlope) continue;
      }

      if (isInstanceClearedByFootprints(wx, wz, buildings, profile.portalCode, chunkDeltas)) {
        continue;
      }

      const hScale = rng.range(sp.heightRange[0], sp.heightRange[1]);
      const rScale = rng.range(sp.radiusRange[0], sp.radiusRange[1]);
      const rotY = rng.range(0, Math.PI * 2);
      const leanX = rng.range(-sp.maxLeanRad, sp.maxLeanRad);
      const leanZ = rng.range(-sp.maxLeanRad, sp.maxLeanRad);

      nodes.push({
        instanceId: `${chunkX},${chunkZ}:${sp.poolKind}:${i}`,
        speciesDnaHash: sp.dnaHash,
        poolKind: sp.poolKind,
        worldX: Number(wx.toFixed(2)),
        worldY: Number(sample.height.toFixed(3)),
        worldZ: Number(wz.toFixed(2)),
        scaleX: Number(rScale.toFixed(3)),
        scaleY: Number(hScale.toFixed(3)),
        scaleZ: Number((rScale * rng.range(0.88, 1.12)).toFixed(3)),
        rotationY: Number(rotY.toFixed(3)),
        leanX: Number(leanX.toFixed(3)),
        leanZ: Number(leanZ.toFixed(3)),
        colorHex: sp.paletteHex[0],
        secondaryColorHex: sp.paletteHex[1],
        harvestable: sp.poolKind === 'mineral' || sp.poolKind === 'wonder' || sp.poolKind === 'shrub',
      });

      // Pair every tree trunk with a matching canopy cap perched directly atop its crown
      if (sp.poolKind === 'trunk' && pairedCanopy && pairedCanopy.length > 0) {
        const cap = pairedCanopy[i % pairedCanopy.length]!;
        nodes.push({
          instanceId: `${chunkX},${chunkZ}:canopy:${i}`,
          speciesDnaHash: cap.dnaHash,
          poolKind: 'canopy',
          worldX: Number(wx.toFixed(2)),
          worldY: Number((sample.height + hScale * 1.18).toFixed(3)),
          worldZ: Number(wz.toFixed(2)),
          scaleX: Number((rScale * 1.18).toFixed(3)),
          scaleY: Number((hScale * 0.72).toFixed(3)),
          scaleZ: Number((rScale * 1.18).toFixed(3)),
          rotationY: Number((rotY + 0.5).toFixed(3)),
          leanX: Number((leanX * 0.5).toFixed(3)),
          leanZ: Number((leanZ * 0.5).toFixed(3)),
          colorHex: cap.paletteHex[0],
          secondaryColorHex: cap.paletteHex[1],
          harvestable: false,
        });
      }
    }
  };

  // Balanced density keeping total ecosystem draw calls <= 11 and triangles <= 14,500
  const isNearOrigin = Math.abs(chunkX) <= 1 && Math.abs(chunkZ) <= 1;
  attemptScatter(trunks, isNearOrigin ? 14 : 9, canopies);
  attemptScatter(shrubs, isNearOrigin ? 12 : 7);
  attemptScatter(boulders, isNearOrigin ? 11 : 7);
  attemptScatter(minerals, isNearOrigin ? 5 : 3);
  if (wonders.length > 0 && ((chunkX + chunkZ) & 1) === 0 && rng.next() < 0.75) {
    attemptScatter(wonders, 1);
  }

  return nodes;
}

export { TILE_SIZE };
