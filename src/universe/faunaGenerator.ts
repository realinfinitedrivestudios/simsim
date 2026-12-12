import type {
  BioVoiceDna,
  BioVoiceNiche,
  PlacedBuilding,
  WeatherState,
} from '../types/simContract';
import { resolvePlanetProfile, type PlanetProfile } from './archetypes';
import { createSeededRng, cyrb128 } from './prng';
import { sampleWorldSurface } from './terrainGenerator';

export type FaunaNiche = BioVoiceNiche;

export interface FaunaSpeciesSpec {
  dnaHash: string;
  portalCode: string;
  archetypeId: string;
  category: 'fauna';
  niche: FaunaNiche;
  name: string;
  massKg: number;
  heightMeters: number;
  paletteHex: [string, string, string];
  morphologySeed: number;
  herdSize: number;
  moveSpeed: number;
  bioVoiceDna: BioVoiceDna;
}

export type AgentAiState = 'roam' | 'graze' | 'shelter' | 'glide' | 'swim' | 'stroll';

export interface LivingFaunaAgent {
  id: string;
  speciesDnaHash: string;
  niche: FaunaNiche;
  worldX: number;
  worldY: number;
  worldZ: number;
  headingRad: number;
  speed: number;
  scale: number;
  phaseOffset: number;
  homeX: number;
  homeZ: number;
  colorHex: string;
  aiState: AgentAiState;
}

export type CitizenMood = 'healthy' | 'overheated' | 'low_power' | 'sheltering';

export interface LivingCitizenAgent {
  id: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  targetX: number;
  targetZ: number;
  headingRad: number;
  speed: number;
  phaseOffset: number;
  carryingCrate: boolean;
  colorHex: string;
  aiState: 'stroll' | 'shelter';
  mood: CitizenMood;
}

export interface WorldFaunaRoster {
  portalCode: string;
  archetypeId: string;
  species: FaunaSpeciesSpec[];
}

const MEGAFAUNA_ARCHETYPES = new Set([
  'lush_meadow',
  'irradiated_crystal_wastes',
  'verdant_rainforest',
  'relic_ruin_world',
  'bioluminescent_twilight',
]);

const FAUNA_PREFIXES = [
  'Crested', 'Velvet', 'Lumen', 'Plains', 'Gilded', 'Spore', 'Cobalt', 'Tidal',
  'Drift', 'Aurelian', 'Striding', 'Ridge', 'Saffron', 'Dusk', 'Echo', 'Nimbus',
] as const;

const FAUNA_NOUNS: Record<FaunaNiche, readonly string[]> = {
  grazer: ['Staghorn', 'Grazer', 'Longneck', 'Trotter', 'Mossback', 'Brambler'],
  flyer: ['Skyglider', 'Sunwing', 'Mantaray', 'Aetherfin', 'Swallowtail', 'Windkite'],
  aquatic: ['Tidefin', 'Reefskimmer', 'Kelpdrifter', 'Deepglider', 'Pearlray', 'Siltwhale'],
  megafauna: ['Colossus', 'Strider Titan', 'Mesa Walker', 'Starback', 'Horizon Leviathan'],
};

/**
 * Pure allometric mass-to-pitch scaling formula:
 * f0 = 1150 * M^(-0.33) Hz
 */
export function computeAllometricPitch(massKg: number): number {
  const clampedMass = Math.max(0.2, massKg);
  return Number((1150 * Math.pow(clampedMass, -0.33)).toFixed(2));
}

function makeFaunaDnaHash(seedStr: string): string {
  const [a, b] = cyrb128(seedStr);
  return `FA-${a.toString(36).toUpperCase().padStart(6, '0').slice(0, 6)}-${b.toString(36).toUpperCase().padStart(4, '0').slice(0, 4)}`;
}

/**
 * Derives deterministic BioVoiceDna from mass, ecological niche, and dnaHash.
 */
export function createBioVoiceDna(
  dnaHash: string,
  massKg: number,
  niche: FaunaNiche,
): BioVoiceDna {
  const rng = createSeededRng(`simsim:voice:${dnaHash}`);
  const f0Hz = computeAllometricPitch(massKg);
  const mod1 = rng.range(0.82, 1.18); // ±18%
  const mod2 = rng.range(0.82, 1.18);

  const presets: Record<
    FaunaNiche,
    { f1: number; f2: number; q: number; warble: [number, number]; dur: [number, number]; wave: 'sawtooth' | 'triangle' }
  > = {
    flyer: { f1: 1450, f2: 2900, q: 6.5, warble: [8, 14], dur: [0.55, 0.95], wave: 'triangle' },
    grazer: { f1: 520, f2: 1380, q: 4.8, warble: [4, 8], dur: [0.75, 1.3], wave: 'sawtooth' },
    aquatic: { f1: 380, f2: 1100, q: 9.0, warble: [3, 6], dur: [0.9, 1.55], wave: 'triangle' },
    megafauna: { f1: 190, f2: 540, q: 3.5, warble: [2.2, 4.5], dur: [1.35, 1.95], wave: 'sawtooth' },
  };

  const p = presets[niche];
  return {
    dnaHash,
    massKg: Number(massKg.toFixed(1)),
    niche,
    f0Hz,
    formant1Hz: Number((p.f1 * mod1).toFixed(1)),
    formant2Hz: Number((p.f2 * mod2).toFixed(1)),
    filterQ: Number((p.q * rng.range(0.9, 1.12)).toFixed(2)),
    warbleHz: Number(rng.range(p.warble[0], p.warble[1]).toFixed(2)),
    durationSec: Number(rng.range(p.dur[0], p.dur[1]).toFixed(2)),
    waveType: p.wave,
  };
}

/**
 * Generates 5–10 deterministic native fauna species per world seed across
 * Grazers, Flyers, Aquatic life (when planet has water), and Megafauna Titans.
 */
export function generateWorldFaunaRoster(portalCode: string): WorldFaunaRoster {
  const profile = resolvePlanetProfile(portalCode);
  const arch = profile.archetype;
  const rng = createSeededRng(`simsim:fauna-roster:${profile.portalCode}:${arch.id}`);

  const niches: FaunaNiche[] = [];
  const grazerCount = rng.int(2, 4);
  for (let i = 0; i < grazerCount; i++) niches.push('grazer');

  const flyerCount = rng.int(1, 2);
  for (let i = 0; i < flyerCount; i++) niches.push('flyer');

  if (arch.seaLevel > -5.5) {
    const aquaticCount = rng.int(1, 2);
    for (let i = 0; i < aquaticCount; i++) niches.push('aquatic');
  }

  if (MEGAFAUNA_ARCHETYPES.has(arch.id)) {
    const titanCount = rng.int(1, 2);
    for (let i = 0; i < titanCount; i++) niches.push('megafauna');
  }

  // Clamp cleanly into 5..10 species
  while (niches.length < 5) niches.push('grazer');
  const trimmedNiches = niches.slice(0, 10);

  const usedNames = new Set<string>();
  const species: FaunaSpeciesSpec[] = [];

  for (let i = 0; i < trimmedNiches.length; i++) {
    const niche = trimmedNiches[i]!;
    const nouns = FAUNA_NOUNS[niche];
    let name = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = `${rng.pick(FAUNA_PREFIXES)} ${rng.pick(nouns)}`;
      if (!usedNames.has(candidate)) {
        name = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!name) name = `${FAUNA_PREFIXES[i % FAUNA_PREFIXES.length]} ${nouns[i % nouns.length]}`;

    const massKg =
      niche === 'grazer'
        ? rng.range(25, 650)
        : niche === 'flyer'
          ? rng.range(1.5, 18)
          : niche === 'aquatic'
            ? rng.range(40, 4500)
            : rng.range(6000, 22000);

    const heightMeters =
      niche === 'megafauna'
        ? rng.range(8.0, 15.5)
        : niche === 'grazer'
          ? rng.range(1.1, 2.3)
          : niche === 'aquatic'
            ? rng.range(0.9, 3.2)
            : rng.range(0.55, 1.15);

    const dnaHash = makeFaunaDnaHash(`${profile.portalCode}:${arch.id}:${niche}:${i}:${name}`);
    const morphologySeed = cyrb128(`${dnaHash}:morph`)[0];

    const primary =
      niche === 'megafauna'
        ? arch.atmosphere.strataColors[1]
        : niche === 'flyer'
          ? arch.atmosphere.sunColor
          : niche === 'aquatic'
            ? arch.atmosphere.companionSunColor
            : arch.atmosphere.floraColors[i % arch.atmosphere.floraColors.length]!;
    const secondary = arch.atmosphere.floraColors[(i + 1) % arch.atmosphere.floraColors.length]!;
    const accent = arch.atmosphere.companionSunColor;

    species.push({
      dnaHash,
      portalCode: profile.portalCode,
      archetypeId: arch.id,
      category: 'fauna',
      niche,
      name,
      massKg: Number(massKg.toFixed(1)),
      heightMeters: Number(heightMeters.toFixed(2)),
      paletteHex: [primary, secondary, accent],
      morphologySeed,
      herdSize:
        niche === 'megafauna'
          ? 2
          : niche === 'grazer'
            ? rng.int(4, 6)
            : niche === 'flyer'
              ? rng.int(5, 8)
              : rng.int(3, 5),
      moveSpeed:
        niche === 'flyer'
          ? rng.range(5.4, 7.6)
          : niche === 'grazer'
            ? rng.range(1.8, 2.9)
            : niche === 'aquatic'
              ? rng.range(2.2, 3.6)
              : rng.range(0.85, 1.35),
      bioVoiceDna: createBioVoiceDna(dnaHash, massKg, niche),
    });
  }

  return {
    portalCode: profile.portalCode,
    archetypeId: arch.id,
    species,
  };
}

/**
 * Spawns deterministic living fauna agents in 64-bit world coordinates.
 * Aquatic fauna are strictly verified to spawn inside waterDepth >= 0.8 m below seaLevelY - 0.6 m.
 */
export function spawnWorldFaunaAgents(
  profile: PlanetProfile,
  roster: WorldFaunaRoster,
): LivingFaunaAgent[] {
  const rng = createSeededRng(`simsim:fauna-agents:${profile.portalCode}`);
  const agents: LivingFaunaAgent[] = [];

  for (const sp of roster.species) {
    if (sp.niche === 'aquatic') {
      // Probe deterministic candidate water locations (including rivers and deeper basins)
      let spawned = 0;
      for (let attempt = 0; attempt < 96 && spawned < sp.herdSize; attempt++) {
        const angle = rng.range(0, Math.PI * 2);
        const radius = rng.range(16, 78);
        const wx = Math.cos(angle) * radius;
        const wz = Math.sin(angle) * radius;
        const sample = sampleWorldSurface(wx, wz, profile);
        if (sample.waterDepth >= 0.8) {
          const depthY = Math.min(profile.archetype.seaLevel - 0.65, sample.height + 0.35);
          agents.push({
            id: `${sp.dnaHash}-${spawned}`,
            speciesDnaHash: sp.dnaHash,
            niche: 'aquatic',
            worldX: wx,
            worldY: depthY,
            worldZ: wz,
            headingRad: rng.range(0, Math.PI * 2),
            speed: sp.moveSpeed,
            scale: Math.min(2.2, Math.max(0.75, sp.heightMeters * 0.55)),
            phaseOffset: rng.range(0, Math.PI * 2),
            homeX: wx,
            homeZ: wz,
            colorHex: sp.paletteHex[0],
            aiState: 'swim',
          });
          spawned += 1;
        }
      }
      continue;
    }

    const herdCenterAngle = rng.range(0, Math.PI * 2);
    const herdCenterDist =
      sp.niche === 'megafauna'
        ? rng.range(26, 46)
        : sp.niche === 'flyer'
          ? rng.range(10, 32)
          : rng.range(15, 36);
    const centerX = Math.cos(herdCenterAngle) * herdCenterDist;
    const centerZ = Math.sin(herdCenterAngle) * herdCenterDist;

    for (let j = 0; j < sp.herdSize; j++) {
      const ox = centerX + rng.range(-7, 7);
      const oz = centerZ + rng.range(-7, 7);
      const sample = sampleWorldSurface(ox, oz, profile);

      if ((sp.niche === 'grazer' || sp.niche === 'megafauna') && sample.waterDepth > 0.2) {
        continue;
      }

      const wy =
        sp.niche === 'flyer'
          ? Math.max(sample.height + 7.5, 9.5 + rng.range(0, 5.5))
          : sample.height;

      const scale =
        sp.niche === 'megafauna'
          ? sp.heightMeters / 6.5
          : sp.niche === 'flyer'
            ? sp.heightMeters * 0.85
            : sp.heightMeters * 0.62;

      agents.push({
        id: `${sp.dnaHash}-${j}`,
        speciesDnaHash: sp.dnaHash,
        niche: sp.niche,
        worldX: ox,
        worldY: wy,
        worldZ: oz,
        headingRad: rng.range(0, Math.PI * 2),
        speed: sp.moveSpeed,
        scale: Number(scale.toFixed(3)),
        phaseOffset: rng.range(0, Math.PI * 2),
        homeX: centerX,
        homeZ: centerZ,
        colorHex: sp.paletteHex[0],
        aiState: sp.niche === 'flyer' ? 'glide' : 'graze',
      });
    }
  }

  return agents;
}

/**
 * Spawns living settlement citizens & scouts whenever the active world has a
 * Command Spire (Base Core) or Bio-Dome (Habitat Dome).
 */
export function spawnSettlementCitizens(
  portalCode: string,
  buildings: readonly PlacedBuilding[],
  profile: PlanetProfile,
): LivingCitizenAgent[] {
  const localBuildings = buildings.filter((b) => b.worldCode === portalCode);
  const hubs = localBuildings.filter(
    (b) => b.type === 'command_spire' || b.type === 'bio_dome',
  );
  if (hubs.length === 0) return [];

  const count = Math.min(18, 4 + hubs.length * 3 + Math.floor(localBuildings.length * 0.75));
  const rng = createSeededRng(`simsim:citizens:${portalCode}:${count}`);
  const suitColors = ['#38bdf8', '#fbbf24', '#34d399', '#e2e8f0'];

  const citizens: LivingCitizenAgent[] = [];
  for (let i = 0; i < count; i++) {
    const anchor = localBuildings[i % localBuildings.length]!;
    const targetB = localBuildings[(i + 1) % localBuildings.length] ?? anchor;
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(2.8, 5.4);
    const wx = anchor.x + Math.cos(angle) * radius;
    const wz = anchor.z + Math.sin(angle) * radius;
    const sample = sampleWorldSurface(wx, wz, profile);

    citizens.push({
      id: `citizen-${i}`,
      worldX: wx,
      worldY: sample.height,
      worldZ: wz,
      targetX: targetB.x + rng.range(-3.2, 3.2),
      targetZ: targetB.z + rng.range(-3.2, 3.2),
      headingRad: angle,
      speed: rng.range(1.6, 2.5),
      phaseOffset: rng.range(0, Math.PI * 2),
      carryingCrate: i % 2 === 0,
      colorHex: suitColors[i % suitColors.length]!,
      aiState: 'stroll',
      mood: 'healthy',
    });
  }

  return citizens;
}

/**
 * Pure deterministic kinematics step for all wildlife agents and settlement citizens.
 * Enforces:
 * - Grazers & settlement citizens transition to 'shelter' during storms
 * - Aquatic fauna clamp strictly below seaLevelY - 0.6 m inside waterDepth >= 0.8 m
 * - Analytical O(1) terrain grounding (zero raycasts)
 */
export function stepFaunaAndCitizens(
  fauna: LivingFaunaAgent[],
  citizens: LivingCitizenAgent[],
  profile: PlanetProfile,
  buildings: readonly PlacedBuilding[],
  weatherState: WeatherState,
  powerEfficiency: number,
  coolingBonus: number,
  dt: number,
  elapsedSec: number,
): void {
  const isStorm = weatherState === 'storm';
  const localBuildings = buildings.filter((b) => b.worldCode === profile.portalCode);
  const shelters = localBuildings.filter(
    (b) => b.type === 'command_spire' || b.type === 'bio_dome',
  );

  // Step wildlife
  for (let i = 0; i < fauna.length; i++) {
    const a = fauna[i]!;
    if (a.niche === 'flyer') {
      a.aiState = 'glide';
      const orbitRate = 0.22 * (a.speed / 6.0);
      const orbitAngle = elapsedSec * orbitRate + a.phaseOffset;
      const orbitR = 12 + (i % 4) * 3.5;
      const nextX = a.homeX + Math.cos(orbitAngle) * orbitR;
      const nextZ = a.homeZ + Math.sin(orbitAngle) * orbitR;
      a.headingRad = Math.atan2(nextX - a.worldX, nextZ - a.worldZ);
      a.worldX = nextX;
      a.worldZ = nextZ;
      const ground = sampleWorldSurface(a.worldX, a.worldZ, profile).height;
      a.worldY = Math.max(ground + 6.5, ground + 8.5 + Math.sin(elapsedSec * 1.4 + a.phaseOffset) * 1.4);
      continue;
    }

    if (a.niche === 'aquatic') {
      a.aiState = 'swim';
      const turn = Math.sin(elapsedSec * 0.55 + a.phaseOffset) * 0.85;
      const tryHeading = a.headingRad + turn * dt;
      const candX = a.worldX + Math.sin(tryHeading) * a.speed * dt;
      const candZ = a.worldZ + Math.cos(tryHeading) * a.speed * dt;
      const candSample = sampleWorldSurface(candX, candZ, profile);
      if (candSample.waterDepth >= 0.8) {
        a.headingRad = tryHeading;
        a.worldX = candX;
        a.worldZ = candZ;
        a.worldY = Math.min(profile.archetype.seaLevel - 0.65, candSample.height + 0.35);
      } else {
        // Reverse gently back toward home deep-water pocket
        a.headingRad = Math.atan2(a.homeX - a.worldX, a.homeZ - a.worldZ);
        const curSample = sampleWorldSurface(a.worldX, a.worldZ, profile);
        a.worldY = Math.min(profile.archetype.seaLevel - 0.65, curSample.height + 0.35);
      }
      continue;
    }

    // Grazers & Megafauna
    if (isStorm && a.niche === 'grazer') {
      a.aiState = 'shelter';
      // Head toward sheltered rim/home cliff pocket and hunker down
      const dx = a.homeX - a.worldX;
      const dz = a.homeZ - a.worldZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.2) {
        a.headingRad = Math.atan2(dx, dz);
        const stepDist = Math.min(dist, a.speed * 1.15 * dt);
        const nx = a.worldX + Math.sin(a.headingRad) * stepDist;
        const nz = a.worldZ + Math.cos(a.headingRad) * stepDist;
        const sample = sampleWorldSurface(nx, nz, profile);
        if (sample.waterDepth < 0.25) {
          a.worldX = nx;
          a.worldZ = nz;
          a.worldY = sample.height;
        }
      }
      continue;
    }

    a.aiState = a.niche === 'megafauna' ? 'roam' : 'graze';
    const wanderTurn =
      Math.sin(elapsedSec * (a.niche === 'megafauna' ? 0.18 : 0.45) + a.phaseOffset) * 0.65;
    let nextHeading = a.headingRad + wanderTurn * dt;

    // Gentle leash back toward herd home area so wildlife remains observable
    const fromHomeX = a.homeX - a.worldX;
    const fromHomeZ = a.homeZ - a.worldZ;
    const maxRadius = a.niche === 'megafauna' ? 26 : 16;
    if (Math.hypot(fromHomeX, fromHomeZ) > maxRadius) {
      nextHeading = Math.atan2(fromHomeX, fromHomeZ);
    }

    const stepX = a.worldX + Math.sin(nextHeading) * a.speed * dt;
    const stepZ = a.worldZ + Math.cos(nextHeading) * a.speed * dt;
    const sample = sampleWorldSurface(stepX, stepZ, profile);

    if (sample.waterDepth < 0.2 && sample.slope < 0.58) {
      a.headingRad = nextHeading;
      a.worldX = stepX;
      a.worldZ = stepZ;
      a.worldY = sample.height;
    } else {
      a.headingRad = nextHeading + Math.PI * 0.65;
    }
  }

  // Step living settlement citizens
  for (let i = 0; i < citizens.length; i++) {
    const c = citizens[i]!;
    if (isStorm && shelters.length > 0) {
      c.aiState = 'shelter';
      c.mood = 'sheltering';
      // Hurry straight toward the nearest Base Core or Habitat Dome
      let nearest = shelters[0]!;
      let bestDist = Infinity;
      for (const s of shelters) {
        const d = Math.hypot(s.x - c.worldX, s.z - c.worldZ);
        if (d < bestDist) {
          bestDist = d;
          nearest = s;
        }
      }
      if (bestDist > 2.4) {
        c.headingRad = Math.atan2(nearest.x - c.worldX, nearest.z - c.worldZ);
        const step = Math.min(bestDist - 2.0, c.speed * 1.45 * dt);
        c.worldX += Math.sin(c.headingRad) * step;
        c.worldZ += Math.cos(c.headingRad) * step;
        c.worldY = sampleWorldSurface(c.worldX, c.worldZ, profile).height;
      }
      continue;
    }

    c.aiState = 'stroll';
    c.mood =
      powerEfficiency < 0.85
        ? 'low_power'
        : coolingBonus < -4
          ? 'overheated'
          : 'healthy';

    const dx = c.targetX - c.worldX;
    const dz = c.targetZ - c.worldZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.1 && localBuildings.length > 0) {
      const nextIdx = (i + Math.floor(elapsedSec * 0.25) + 1) % localBuildings.length;
      const nextB = localBuildings[nextIdx]!;
      const offsetAng = (i * 1.618 + elapsedSec * 0.3) % (Math.PI * 2);
      c.targetX = nextB.x + Math.cos(offsetAng) * 3.6;
      c.targetZ = nextB.z + Math.sin(offsetAng) * 3.6;
    } else if (dist >= 1.1) {
      c.headingRad = Math.atan2(dx, dz);
      const step = Math.min(dist, c.speed * dt);
      c.worldX += Math.sin(c.headingRad) * step;
      c.worldZ += Math.cos(c.headingRad) * step;
      c.worldY = sampleWorldSurface(c.worldX, c.worldZ, profile).height;
    }
  }
}
