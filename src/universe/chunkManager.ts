import * as THREE from 'three';
import type { PlanetProfile } from './archetypes';
import { sampleWorldSurface } from './terrainGenerator';

export const TILE_SIZE = 2;
export const CHUNK_TILES = 32; // 64m x 64m per chunk
export const CHUNK_WORLD_SIZE = TILE_SIZE * CHUNK_TILES; // 64m
export const REBASE_THRESHOLD_M = 64;
export const LOD_SKIRT_DEPTH_M = 6;

export type TilePaintId = 0 | 1 | 2 | 3; // 0=natural, 1=flattened pad, 2=canal bed, 3=raised terrace

export interface TileDelta {
  deltaY_mm: number; // int16 (-32768..+32767)
  paintId: TilePaintId;
}

export function chunkKey(chunkX: number, chunkZ: number): string {
  return `${chunkX},${chunkZ}`;
}

export function tileToChunkLocal(tileX: number, tileZ: number): {
  chunkX: number;
  chunkZ: number;
  localX: number;
  localZ: number;
  localIdx: number;
} {
  const chunkX = Math.floor(tileX / CHUNK_TILES);
  const chunkZ = Math.floor(tileZ / CHUNK_TILES);
  const localX = ((tileX % CHUNK_TILES) + CHUNK_TILES) % CHUNK_TILES;
  const localZ = ((tileZ % CHUNK_TILES) + CHUNK_TILES) % CHUNK_TILES;
  return {
    chunkX,
    chunkZ,
    localX,
    localZ,
    localIdx: localZ * CHUNK_TILES + localX,
  };
}

export function worldToTile(worldX: number, worldZ: number): { tileX: number; tileZ: number } {
  return {
    tileX: Math.round(worldX / TILE_SIZE),
    tileZ: Math.round(worldZ / TILE_SIZE),
  };
}

/**
 * Unified Floating-Origin Coordinate Transform (World meters -> Local GPU meters).
 */
export function worldToLocal(
  worldX: number,
  worldZ: number,
  originTileX: number,
  originTileZ: number,
): { localX: number; localZ: number } {
  return {
    localX: worldX - originTileX * TILE_SIZE,
    localZ: worldZ - originTileZ * TILE_SIZE,
  };
}

/**
 * Inverse Floating-Origin Coordinate Transform (Local GPU meters -> World meters).
 */
export function localToWorld(
  localX: number,
  localZ: number,
  originTileX: number,
  originTileZ: number,
): { worldX: number; worldZ: number } {
  return {
    worldX: localX + originTileX * TILE_SIZE,
    worldZ: localZ + originTileZ * TILE_SIZE,
  };
}

export interface RebaseCheckResult {
  shouldRebase: boolean;
  nextOriginTileX: number;
  nextOriginTileZ: number;
  shiftLocalX: number;
  shiftLocalZ: number;
}

/**
 * Pure testable Floating-Origin rebase detector.
 * Whenever camera target drifts > 64m from local zero, shifts origin tile so local GPU
 * coordinates remain strictly inside [-64, +64] (float32 ULP <= 0.0076mm << 0.0153mm).
 */
export function computeRebaseCheck(
  localTargetX: number,
  localTargetZ: number,
  originTileX: number,
  originTileZ: number,
): RebaseCheckResult {
  if (
    Math.abs(localTargetX) <= REBASE_THRESHOLD_M &&
    Math.abs(localTargetZ) <= REBASE_THRESHOLD_M
  ) {
    return {
      shouldRebase: false,
      nextOriginTileX: originTileX,
      nextOriginTileZ: originTileZ,
      shiftLocalX: 0,
      shiftLocalZ: 0,
    };
  }

  const deltaTilesX = Math.trunc(localTargetX / TILE_SIZE);
  const deltaTilesZ = Math.trunc(localTargetZ / TILE_SIZE);
  const shiftLocalX = deltaTilesX * TILE_SIZE;
  const shiftLocalZ = deltaTilesZ * TILE_SIZE;

  return {
    shouldRebase: true,
    nextOriginTileX: originTileX + deltaTilesX,
    nextOriginTileZ: originTileZ + deltaTilesZ,
    shiftLocalX,
    shiftLocalZ,
  };
}

/**
 * 5-byte binary sparse terrain delta serializer:
 * Bytes 0..1: uint16 localIdx (little-endian)
 * Bytes 2..3: int16 deltaY_mm (little-endian)
 * Byte 4: uint8 paintId
 */
export function serializeChunkDeltas(map: ReadonlyMap<number, TileDelta>): Uint8Array {
  const entries = Array.from(map.entries()).filter(
    ([, d]) => d.deltaY_mm !== 0 || d.paintId !== 0,
  );
  const bytes = new Uint8Array(entries.length * 5);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < entries.length; i++) {
    const [localIdx, delta] = entries[i]!;
    const offset = i * 5;
    view.setUint16(offset, localIdx & 0xffff, true);
    const clampedMm = Math.max(-32768, Math.min(32767, Math.round(delta.deltaY_mm)));
    view.setInt16(offset + 2, clampedMm, true);
    view.setUint8(offset + 4, delta.paintId & 0xff);
  }
  return bytes;
}

export function deserializeChunkDeltas(bytes: Uint8Array): Map<number, TileDelta> {
  const map = new Map<number, TileDelta>();
  const count = Math.floor(bytes.byteLength / 5);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < count; i++) {
    const offset = i * 5;
    const localIdx = view.getUint16(offset, true);
    const deltaY_mm = view.getInt16(offset + 2, true);
    const paintId = Math.min(3, view.getUint8(offset + 4)) as TilePaintId;
    if (localIdx < CHUNK_TILES * CHUNK_TILES) {
      map.set(localIdx, { deltaY_mm, paintId });
    }
  }
  return map;
}

// Reusable scratch colors to keep chunk builds GC-light
const _cSilt = new THREE.Color();
const _cSand = new THREE.Color();
const _cTurf = new THREE.Color();
const _cCliff = new THREE.Color();
const _cPad = new THREE.Color('#8e8579');
const _cCanal = new THREE.Color('#274859');
const _cRaise = new THREE.Color('#7a6e5e');
const _cOut = new THREE.Color();

/**
 * Builds a single chunk BufferGeometry with resolution (32 or 16 segments per side)
 * PLUS 6m downward LOD skirts along all 4 outer edges so LOD seams never crack.
 * Vertices are stored in chunk-local coordinates [0..64] so the mesh simply translates
 * cleanly via worldToLocal(chunkX * 64, chunkZ * 64, originTileX, originTileZ).
 */
export function buildChunkGeometry(
  chunkX: number,
  chunkZ: number,
  segments: 16 | 32,
  profile: PlanetProfile,
  deltas?: ReadonlyMap<number, TileDelta>,
): THREE.BufferGeometry {
  const arch = profile.archetype;
  _cSilt.set(arch.atmosphere.strataColors[0]);
  _cSand.set(arch.atmosphere.strataColors[1]);
  _cTurf.set(arch.atmosphere.strataColors[2]);
  _cCliff.set(arch.atmosphere.strataColors[3]);

  const vertsPerSide = segments + 1;
  const gridVertCount = vertsPerSide * vertsPerSide;
  const skirtVertCount = vertsPerSide * 4;
  const totalVerts = gridVertCount + skirtVertCount;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  const stepWorld = CHUNK_WORLD_SIZE / segments;
  const baseWorldX = chunkX * CHUNK_WORLD_SIZE;
  const baseWorldZ = chunkZ * CHUNK_WORLD_SIZE;

  const lookupDelta = (lx: number, lz: number): TileDelta | undefined => {
    if (!deltas || deltas.size === 0) return undefined;
    const tx = Math.min(CHUNK_TILES - 1, Math.max(0, Math.floor(lx / TILE_SIZE)));
    const tz = Math.min(CHUNK_TILES - 1, Math.max(0, Math.floor(lz / TILE_SIZE)));
    return deltas.get(tz * CHUNK_TILES + tx);
  };

  const hasDeltas = Boolean(deltas && deltas.size > 0);

  // Fill top terrain grid with exact analytical normals (seam-free across chunks)
  for (let iz = 0; iz < vertsPerSide; iz++) {
    const lz = iz * stepWorld;
    const wz = baseWorldZ + lz;
    for (let ix = 0; ix < vertsPerSide; ix++) {
      const lx = ix * stepWorld;
      const wx = baseWorldX + lx;
      const idx = iz * vertsPerSide + ix;

      const delta = lookupDelta(lx, lz);
      const sample = sampleWorldSurface(wx, wz, profile, delta ? delta.deltaY_mm : 0);

      positions[idx * 3] = lx;
      positions[idx * 3 + 1] = sample.height;
      positions[idx * 3 + 2] = lz;

      normals[idx * 3] = sample.normal[0];
      normals[idx * 3 + 1] = sample.normal[1];
      normals[idx * 3 + 2] = sample.normal[2];

      uvs[idx * 2] = ix / segments;
      uvs[idx * 2 + 1] = iz / segments;

      if (sample.strataId === 0) _cOut.copy(_cSilt);
      else if (sample.strataId === 1) _cOut.copy(_cSand);
      else if (sample.strataId === 3) _cOut.copy(_cCliff);
      else _cOut.copy(_cTurf);

      if (delta?.paintId === 1) _cOut.lerp(_cPad, 0.58);
      else if (delta?.paintId === 2) _cOut.lerp(_cCanal, 0.62);
      else if (delta?.paintId === 3) _cOut.lerp(_cRaise, 0.42);

      colors[idx * 3] = _cOut.r;
      colors[idx * 3 + 1] = _cOut.g;
      colors[idx * 3 + 2] = _cOut.b;
    }
  }

  // Re-derive smooth top-grid normals around terraformed tiles without touching outer seam vertices
  if (hasDeltas) {
    for (let iz = 1; iz < vertsPerSide - 1; iz++) {
      for (let ix = 1; ix < vertsPerSide - 1; ix++) {
        const lx = ix * stepWorld;
        const lz = iz * stepWorld;
        if (
          !lookupDelta(lx, lz) &&
          !lookupDelta(lx - stepWorld, lz) &&
          !lookupDelta(lx + stepWorld, lz) &&
          !lookupDelta(lx, lz - stepWorld) &&
          !lookupDelta(lx, lz + stepWorld)
        ) {
          continue;
        }
        const idx = iz * vertsPerSide + ix;
        const hL = positions[(idx - 1) * 3 + 1]!;
        const hR = positions[(idx + 1) * 3 + 1]!;
        const hD = positions[(idx - vertsPerSide) * 3 + 1]!;
        const hU = positions[(idx + vertsPerSide) * 3 + 1]!;
        const nx = hL - hR;
        const ny = 2 * stepWorld;
        const nz = hD - hU;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        normals[idx * 3] = nx * invLen;
        normals[idx * 3 + 1] = ny * invLen;
        normals[idx * 3 + 2] = nz * invLen;
      }
    }
  }

  // Indices: top grid + 4 outer 6m LOD skirts
  const gridQuads = segments * segments;
  const skirtQuads = segments * 4;
  const indices = new Uint32Array((gridQuads + skirtQuads) * 6);
  let ptr = 0;

  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * vertsPerSide + ix;
      const b = a + 1;
      const c = a + vertsPerSide;
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  // Helper to append a 6m downward skirt along an ordered edge of grid vertex indices
  let skirtCursor = gridVertCount;
  const addSkirtEdge = (edgeIndices: number[], flipWinding: boolean) => {
    const startSkirt = skirtCursor;
    for (let i = 0; i < edgeIndices.length; i++) {
      const src = edgeIndices[i]!;
      const dst = skirtCursor++;
      positions[dst * 3] = positions[src * 3]!;
      positions[dst * 3 + 1] = positions[src * 3 + 1]! - LOD_SKIRT_DEPTH_M;
      positions[dst * 3 + 2] = positions[src * 3 + 2]!;
      normals[dst * 3] = normals[src * 3]!;
      normals[dst * 3 + 1] = normals[src * 3 + 1]!;
      normals[dst * 3 + 2] = normals[src * 3 + 2]!;
      colors[dst * 3] = colors[src * 3]! * 0.72;
      colors[dst * 3 + 1] = colors[src * 3 + 1]! * 0.72;
      colors[dst * 3 + 2] = colors[src * 3 + 2]! * 0.72;
      uvs[dst * 2] = uvs[src * 2]!;
      uvs[dst * 2 + 1] = uvs[src * 2 + 1]!;
    }
    for (let i = 0; i < edgeIndices.length - 1; i++) {
      const topA = edgeIndices[i]!;
      const topB = edgeIndices[i + 1]!;
      const botA = startSkirt + i;
      const botB = startSkirt + i + 1;
      if (flipWinding) {
        indices[ptr++] = topA;
        indices[ptr++] = topB;
        indices[ptr++] = botA;
        indices[ptr++] = topB;
        indices[ptr++] = botB;
        indices[ptr++] = botA;
      } else {
        indices[ptr++] = topA;
        indices[ptr++] = botA;
        indices[ptr++] = topB;
        indices[ptr++] = topB;
        indices[ptr++] = botA;
        indices[ptr++] = botB;
      }
    }
  };

  const north: number[] = [];
  const south: number[] = [];
  const west: number[] = [];
  const east: number[] = [];
  for (let i = 0; i < vertsPerSide; i++) {
    north.push(i);
    south.push((vertsPerSide - 1) * vertsPerSide + i);
    west.push(i * vertsPerSide);
    east.push(i * vertsPerSide + (vertsPerSide - 1));
  }
  addSkirtEdge(north, true);
  addSkirtEdge(south, false);
  addSkirtEdge(west, false);
  addSkirtEdge(east, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

export interface CachedChunkEntry {
  key: string;
  chunkX: number;
  chunkZ: number;
  segments: 16 | 32;
  deltaVersion: number;
  geometry: THREE.BufferGeometry;
  lastUsedFrame: number;
}

/**
 * Adaptive LRU chunk geometry cache with immediate GPU geometry.dispose() on eviction.
 */
export class ChunkGeometryCache {
  private entries = new Map<string, CachedChunkEntry>();
  private maxEntries: number;
  private disposedCount = 0;

  constructor(maxEntries: number) {
    this.maxEntries = maxEntries;
  }

  public get(key: string, frame: number): CachedChunkEntry | undefined {
    const entry = this.entries.get(key);
    if (entry) {
      entry.lastUsedFrame = frame;
    }
    return entry;
  }

  public set(entry: CachedChunkEntry): void {
    const existing = this.entries.get(entry.key);
    if (existing && existing.geometry !== entry.geometry) {
      existing.geometry.dispose();
      this.disposedCount += 1;
    }
    this.entries.set(entry.key, entry);
    this.evictIfNeeded();
  }

  public invalidate(key: string): void {
    const existing = this.entries.get(key);
    if (existing) {
      existing.geometry.dispose();
      this.disposedCount += 1;
      this.entries.delete(key);
    }
  }

  public clearAll(): void {
    for (const entry of this.entries.values()) {
      entry.geometry.dispose();
      this.disposedCount += 1;
    }
    this.entries.clear();
  }

  public getStats(): { cached: number; disposed: number } {
    return { cached: this.entries.size, disposed: this.disposedCount };
  }

  private evictIfNeeded(): void {
    while (this.entries.size > this.maxEntries) {
      let oldestKey: string | null = null;
      let oldestFrame = Infinity;
      for (const [k, v] of this.entries.entries()) {
        if (v.lastUsedFrame < oldestFrame) {
          oldestFrame = v.lastUsedFrame;
          oldestKey = k;
        }
      }
      if (!oldestKey) break;
      const evicted = this.entries.get(oldestKey);
      if (evicted) {
        evicted.geometry.dispose();
        this.disposedCount += 1;
      }
      this.entries.delete(oldestKey);
    }
  }
}
