import { STARTER_PORTAL_CODE } from '../types/simContract';
import {
  resolvePlanetProfile,
  type PlanetProfile,
} from './archetypes';
import { cyrb128 } from './prng';

export interface WorldSurfaceSample {
  height: number;
  normal: [number, number, number];
  slope: number;
  waterDepth: number;
  strataId: 0 | 1 | 2 | 3; // 0=underwater silt, 1=shoreline sand, 2=flat plateau turf, 3=steep cliff rock
  fertility: number;
  mineralVeinIndex: number;
  buildable: boolean;
}

let activePlanetProfileCache: PlanetProfile = resolvePlanetProfile(STARTER_PORTAL_CODE);
let activeDeltaLookup: ((worldX: number, worldZ: number) => number) | null = null;

export function setActiveSurfaceContext(
  profile: PlanetProfile,
  deltaLookup: ((worldX: number, worldZ: number) => number) | null = null,
): void {
  activePlanetProfileCache = profile;
  activeDeltaLookup = deltaLookup;
}

export function getActivePlanetProfile(): PlanetProfile {
  return activePlanetProfileCache;
}

// Fast deterministic 2D Simplex Noise (zero allocations, zero Math.random)
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

const GRAD2: readonly [number, number][] = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.9239, 0.3827], [-0.9239, 0.3827], [0.3827, 0.9239], [-0.3827, -0.9239],
];

function hashCorner(i: number, j: number, seedInt: number): number {
  let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seedInt, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (n ^ (n >>> 16)) >>> 0;
}

export function simplex2D(xin: number, yin: number, seedInt: number): number {
  const s = (xin + yin) * F2;
  const i = Math.floor(xin + s);
  const j = Math.floor(yin + s);
  const t = (i + j) * G2;
  const x0 = xin - (i - t);
  const y0 = yin - (j - t);

  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;

  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2;
  const y2 = y0 - 1 + 2 * G2;

  let n0 = 0;
  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 >= 0) {
    t0 *= t0;
    const g = GRAD2[hashCorner(i, j, seedInt) % GRAD2.length]!;
    n0 = t0 * t0 * (g[0] * x0 + g[1] * y0);
  }

  let n1 = 0;
  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 >= 0) {
    t1 *= t1;
    const g = GRAD2[hashCorner(i + i1, j + j1, seedInt) % GRAD2.length]!;
    n1 = t1 * t1 * (g[0] * x1 + g[1] * y1);
  }

  let n2 = 0;
  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 >= 0) {
    t2 *= t2;
    const g = GRAD2[hashCorner(i + 1, j + 1, seedInt) % GRAD2.length]!;
    n2 = t2 * t2 * (g[0] * x2 + g[1] * y2);
  }

  return 70 * (n0 + n1 + n2);
}

function fbm3(x: number, z: number, seedInt: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let norm = 0;
  for (let o = 0; o < 3; o++) {
    sum += simplex2D(x * freq, z * freq, seedInt + o * 131) * amp;
    norm += amp;
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum / norm;
}

function ridged3(x: number, z: number, seedInt: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let norm = 0;
  for (let o = 0; o < 3; o++) {
    const n = 1 - Math.abs(simplex2D(x * freq, z * freq, seedInt + 509 + o * 173));
    sum += n * n * amp;
    norm += amp;
    freq *= 2.08;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * Hermite Terrace Plateau Filter:
 * f = h*S - floor(h*S)
 * t = clamp((f - 0.5*phi) / (1 - phi), 0, 1)
 * h_terraced = (floor(h*S) + t^2 * (3 - 2*t)) / S
 */
export function applyHermiteTerraceFilter(
  hNormalized: number,
  flatnessPhi: number,
  stepsS: number,
): number {
  const clampedH = Math.max(0, Math.min(0.9999, hNormalized));
  const scaled = clampedH * stepsS;
  const floorStep = Math.floor(scaled);
  const f = scaled - floorStep;
  const denom = Math.max(0.05, 1 - flatnessPhi);
  const t = Math.max(0, Math.min(1, (f - 0.5 * flatnessPhi) / denom));
  const smooth = t * t * (3 - 2 * t);
  return (floorStep + smooth) / stepsS;
}

function sampleRawElevationMeters(
  worldX: number,
  worldZ: number,
  profile: PlanetProfile,
): { height: number; seaY: number; ridge: number } {
  const [seedInt] = cyrb128(profile.terrainSeed);
  const arch = profile.archetype;

  // Stage 1: 3-Octave 2D Simplex Domain Warping (warpScale = 1.4)
  const scale = 0.0115;
  const warpScale = 1.4;
  const wx = fbm3(worldX * scale + 11.3, worldZ * scale - 4.7, seedInt + 17) * warpScale;
  const wz = fbm3(worldX * scale - 7.1, worldZ * scale + 15.9, seedInt + 41) * warpScale;

  const baseNoise = fbm3(worldX * scale + wx * 0.28, worldZ * scale + wz * 0.28, seedInt);
  let hNorm = Math.max(0, Math.min(1, baseNoise * 0.52 + 0.54));

  // Stage 2: Inverted 3-Octave Ridged-Multifractal River Carving (ridge > 0.88)
  const ridge = ridged3(worldX * 0.0085, worldZ * 0.0085, seedInt + 997);
  if (ridge > 0.88) {
    const carveT = Math.min(1, (ridge - 0.88) / 0.12);
    const riverTarget = Math.max(0.04, arch.seaLevel - 0.11);
    hNorm = hNorm * (1 - carveT) + riverTarget * carveT;
  }

  // Stage 3: Hermite Terrace Plateau Filter
  let terraced = applyHermiteTerraceFilter(hNorm, arch.flatness, arch.terraceSteps);

  // Curated flat welcoming plateau around landing origin (0, 0) on starter world
  // so Phase 1 starter buildings sit cleanly above sea level
  const originDist = Math.hypot(worldX, worldZ);
  if (profile.isStarterWorld && originDist < 34) {
    const landingLevel = Math.max(arch.seaLevel + 0.17, 0.48);
    if (originDist <= 18) {
      terraced = landingLevel;
    } else {
      const blend = (originDist - 18) / 16;
      const smooth = blend * blend * (3 - 2 * blend);
      terraced = landingLevel * (1 - smooth) + terraced * smooth;
    }
  } else if (originDist < 12) {
    // Gentle landing pad safety above sea level on warped worlds
    const safeLevel = Math.max(terraced, arch.seaLevel + 0.08);
    const blend = originDist / 12;
    const smooth = blend * blend * (3 - 2 * blend);
    terraced = safeLevel * (1 - smooth) + terraced * smooth;
  }

  const seaY = arch.seaLevel * arch.reliefMeters;
  const height = (terraced - arch.seaLevel) * arch.reliefMeters;

  return { height, seaY, ridge };
}

/**
 * Pure O(1) unified surface sampler for terrain, flora, buildings, drones, and raycasting.
 * Keeps Phase 1's 2-argument signature working cleanly by defaulting to active planet + delta map.
 */
export function sampleWorldSurface(
  worldX: number,
  worldZ: number,
  planetProfile: PlanetProfile = activePlanetProfileCache,
  deltaMmOverride?: number,
): WorldSurfaceSample {
  const arch = planetProfile.archetype;
  const center = sampleRawElevationMeters(worldX, worldZ, planetProfile);

  const deltaMeters =
    deltaMmOverride !== undefined
      ? deltaMmOverride / 1000
      : activeDeltaLookup
        ? activeDeltaLookup(worldX, worldZ)
        : 0;

  const height = center.height + deltaMeters;

  // Finite-difference normal & slope
  const eps = 1.0;
  const hX =
    sampleRawElevationMeters(worldX + eps, worldZ, planetProfile).height +
    (deltaMmOverride !== undefined
      ? deltaMmOverride / 1000
      : activeDeltaLookup
        ? activeDeltaLookup(worldX + eps, worldZ)
        : 0);
  const hZ =
    sampleRawElevationMeters(worldX, worldZ + eps, planetProfile).height +
    (deltaMmOverride !== undefined
      ? deltaMmOverride / 1000
      : activeDeltaLookup
        ? activeDeltaLookup(worldX, worldZ + eps)
        : 0);

  const dx = (hX - height) / eps;
  const dz = (hZ - height) / eps;
  const invLen = 1 / Math.hypot(dx, 1, dz);
  const normal: [number, number, number] = [-dx * invLen, invLen, -dz * invLen];
  const slope = Math.hypot(dx, dz);

  // Water plane sits cleanly at y = 0 in local height space (relative to seaLevel)
  const waterDepth = Math.max(0, -height);

  let strataId: 0 | 1 | 2 | 3 = 2;
  if (waterDepth > 0.08) {
    strataId = 0; // underwater silt
  } else if (height < 0.72) {
    strataId = 1; // shoreline sand
  } else if (slope > 0.34) {
    strataId = 3; // steep cliff rock
  } else {
    strataId = 2; // flat plateau turf
  }

  const [seedInt] = cyrb128(planetProfile.terrainSeed);
  const fertNoise = simplex2D(worldX * 0.025, worldZ * 0.025, seedInt + 701) * 0.5 + 0.5;
  const fertility = waterDepth > 0 ? 0.15 : Math.max(0, Math.min(1, fertNoise * (1 - slope * 0.5)));

  const veinHash = hashCorner(Math.floor(worldX / 12), Math.floor(worldZ / 12), seedInt + 881);
  const mineralVeinIndex = veinHash % 4;
  const buildable = waterDepth <= 0.02 && slope < 0.26;

  return {
    height,
    normal,
    slope,
    waterDepth,
    strataId,
    fertility,
    mineralVeinIndex,
    buildable,
  };
}
