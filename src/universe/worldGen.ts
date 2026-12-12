import type { FlattenedPad } from '../types/simContract';
import { createSeededRng } from './prng';
import { getActivePlanetProfile, sampleWorldSurface } from './terrainGenerator';

export const WORLD_RADIUS = 58;
export const BUILDABLE_RADIUS = 29;

export interface WorldDeposit {
  id: number;
  x: number;
  z: number;
  kind: 'regolith' | 'crystal';
  scale: number;
  rotationY: number;
}

export interface WorldProp {
  x: number;
  z: number;
  scale: number;
  rotationY: number;
  tintIndex: number;
}

export interface GeneratedWorld {
  seed: string;
  phaseX: number;
  phaseZ: number;
  deposits: WorldDeposit[];
  flora: WorldProp[];
  rocks: WorldProp[];
  rimPillars: WorldProp[];
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Unified ground height wrapper delegating to Pillar 2's O(1) sampleWorldSurface()
 * while preserving Phase 1 FlattenedPad compatibility.
 */
export function groundHeightAt(
  x: number,
  z: number,
  _seed: string,
  flattenedPads: readonly FlattenedPad[] = [],
): number {
  const profile = getActivePlanetProfile();
  let y = sampleWorldSurface(x, z, profile).height;

  for (const pad of flattenedPads) {
    const d = Math.hypot(x - pad.x, z - pad.z);
    const outerR = pad.radius + 2.5;
    if (d < outerR) {
      if (d <= pad.radius) {
        y = pad.targetY;
      } else {
        const t = smoothstep((d - pad.radius) / 2.5);
        y = pad.targetY * (1 - t) + y * t;
      }
    }
  }

  return y;
}

export function generateWorldLayout(seed: string): GeneratedWorld {
  const rng = createSeededRng(`${seed}:world-layout`);
  const deposits: WorldDeposit[] = [];
  const flora: WorldProp[] = [];
  const rocks: WorldProp[] = [];
  const rimPillars: WorldProp[] = [];

  for (let i = 0; i < 14; i++) {
    const baseAngle = (i / 14) * Math.PI * 2 + rng.range(-0.18, 0.18);
    const radius = rng.range(12.5, 26.5);
    deposits.push({
      id: i,
      x: Math.cos(baseAngle) * radius,
      z: Math.sin(baseAngle) * radius,
      kind: i % 3 === 0 ? 'crystal' : 'regolith',
      scale: rng.range(0.85, 1.35),
      rotationY: rng.range(0, Math.PI * 2),
    });
  }

  for (let i = 0; i < 64; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(10.5, 42);
    flora.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      scale: rng.range(0.75, 1.3),
      rotationY: rng.range(0, Math.PI * 2),
      tintIndex: rng.int(0, 2),
    });
  }

  for (let i = 0; i < 72; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(14, 48);
    rocks.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      scale: rng.range(0.8, 2.0),
      rotationY: rng.range(0, Math.PI * 2),
      tintIndex: rng.int(0, 2),
    });
  }

  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2 + rng.range(-0.06, 0.06);
    const radius = rng.range(42, 56);
    rimPillars.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      scale: rng.range(1.4, 2.8),
      rotationY: rng.range(0, Math.PI * 2),
      tintIndex: rng.int(0, 2),
    });
  }

  return {
    seed,
    phaseX: rng.range(0, 100),
    phaseZ: rng.range(0, 100),
    deposits,
    flora,
    rocks,
    rimPillars,
  };
}
