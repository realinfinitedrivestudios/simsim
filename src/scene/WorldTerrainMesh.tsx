import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDING_CATALOG } from '../data/catalog';
import { disposeMaterial } from '../engine/gpuDispose';
import { useSimStore } from '../store/useSimStore';
import { resolvePlanetProfile } from '../universe/archetypes';
import {
  CHUNK_TILES,
  CHUNK_WORLD_SIZE,
  ChunkGeometryCache,
  TILE_SIZE,
  buildChunkGeometry,
  chunkKey,
  localToWorld,
  worldToLocal,
  worldToTile,
} from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';
import { resolveLightingMoodConfig } from './atmosphereLighting';
import { createTerrainMicroReliefTexture } from './proceduralTextures';
import {
  createWaterShorelineMaterial,
  updateWaterShorelineUniforms,
} from './WaterShorelineShader';

export interface HoverGroundPoint {
  worldX: number;
  worldZ: number;
  localX: number;
  localZ: number;
  y: number;
}

interface WorldTerrainMeshProps {
  onHoverGround: (pt: HoverGroundPoint | null) => void;
  hoverGround: HoverGroundPoint | null;
}

/**
 * Streaming Floating-Origin Chunk Terrain Mesh (Single Terrain Mesh Replacement).
 * Streams a 3x3 chunk grid (9 draw calls) around the floating origin, with 6m LOD skirts,
 * LRU disposal cache, unified stylized water plane at y=0, and glowing terraform brush preview.
 */
export function WorldTerrainMesh({ onHoverGround, hoverGround }: WorldTerrainMeshProps) {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);
  const chunkDeltas = useSimStore((s) => s.world.chunkDeltas);
  const chunkDeltaVersion = useSimStore((s) => s.world.chunkDeltaVersion);
  const placementType = useSimStore((s) => s.world.placementType);
  const placementCatalogId = useSimStore((s) => s.world.placementCatalogId);
  const activeStampId = useSimStore((s) => s.world.activeStampId);
  const movingBuildingId = useSimStore((s) => s.world.movingBuildingId);
  const flattenMode = useSimStore((s) => s.world.flattenMode);
  const activeHeatmap = useSimStore((s) => s.world.activeHeatmap);
  const activeShowcase = useSimStore(
    (s) => s.meta.activeShowcaseOverride[s.world.activePortalCode] ?? 'none',
  );
  const buildings = useSimStore((s) => s.world.buildings);
  const weatherState = useSimStore((s) => s.world.weatherState);
  const hazardIntensity = useSimStore((s) => s.world.hazardIntensity);
  const lightingMood = useSimStore((s) => s.settings.settings.lightingMood);
  const activeTerraformTool = useSimStore((s) => s.settings.settings.activeTerraformTool);
  const terraformBrushRadius = useSimStore((s) => s.settings.settings.terraformBrushRadius);

  const placeBuildingAt = useSimStore((s) => s.world.placeBuildingAt);
  const placeCatalogBuildingAt = useSimStore((s) => s.world.placeCatalogBuildingAt);
  const placeActiveStampAt = useSimStore((s) => s.world.placeActiveStampAt);
  const moveBuildingTo = useSimStore((s) => s.world.moveBuildingTo);
  const applyTerraformStroke = useSimStore((s) => s.world.applyTerraformStroke);
  const selectBuilding = useSimStore((s) => s.world.selectBuilding);

  const profile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);
  const cacheRef = useRef<ChunkGeometryCache | null>(null);
  const frameCounterRef = useRef(1);
  const prevPortalRef = useRef(activePortalCode);

  if (!cacheRef.current) {
    cacheRef.current = new ChunkGeometryCache(25);
  }

  // Clear cached chunk geometries immediately when warping to a new planet
  if (prevPortalRef.current !== activePortalCode) {
    cacheRef.current.clearAll();
    prevPortalRef.current = activePortalCode;
  }

  const microTex = useMemo(() => createTerrainMicroReliefTexture(4), []);

  const terrainMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: microTex,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: false,
    });
  }, [microTex]);

  // 0-draw-call terrain X-Ray Heatmap & Showcase Planetary Theme surface tinting
  useEffect(() => {
    if (activeHeatmap === 'fertility') {
      terrainMaterial.color.set('#86efac');
    } else if (activeHeatmap === 'thermal') {
      terrainMaterial.color.set('#93c5fd');
    } else if (activeHeatmap === 'power') {
      terrainMaterial.color.set('#cbd5e1');
    } else if (activeHeatmap === 'logistics') {
      terrainMaterial.color.set('#fde68a');
    } else if (activeHeatmap === 'mood') {
      terrainMaterial.color.set('#a7f3d0');
    } else if (activeShowcase === 'blueprint_archipelago') {
      terrainMaterial.color.set('#7dd3fc');
    } else if (activeShowcase === 'zen_sakura') {
      terrainMaterial.color.set('#fbcfe8');
    } else if (activeShowcase === 'orbital_neon') {
      terrainMaterial.color.set('#c4b5fd');
    } else {
      terrainMaterial.color.set('#ffffff');
    }
    terrainMaterial.needsUpdate = false;
  }, [activeHeatmap, activeShowcase, terrainMaterial]);

  const waterTimeRef = useRef(0);

  const waterLighting = useMemo(
    () =>
      resolveLightingMoodConfig({
        requestedMood: lightingMood,
        archetype: profile.archetype,
        weatherState,
        hazardIntensity,
        activeShowcase,
      }),
    [lightingMood, profile.archetype, weatherState, hazardIntensity, activeShowcase],
  );

  const waterMaterial = useMemo(
    () => createWaterShorelineMaterial(waterLighting.waterHex),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    updateWaterShorelineUniforms(waterMaterial, {
      elapsedSec: waterTimeRef.current,
      baseHex: waterLighting.waterHex,
      sunHex: waterLighting.sunHex,
      sunDir: waterLighting.sunDir,
      foamDepth: 0.45,
    });
  }, [waterMaterial, waterLighting]);

  const waterGeometry = useMemo(() => {
    const size = CHUNK_WORLD_SIZE * 3.2;
    const segs = 40;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    geo.setAttribute('aTerrainY', new THREE.BufferAttribute(new Float32Array(posAttr.count), 1));
    return geo;
  }, []);

  useEffect(() => {
    const posAttr = waterGeometry.getAttribute('position') as THREE.BufferAttribute;
    const depthAttr = waterGeometry.getAttribute('aTerrainY') as THREE.BufferAttribute;
    const arr = depthAttr.array as Float32Array;
    for (let i = 0; i < posAttr.count; i++) {
      // Plane is rotated [-PI/2, 0, 0], so plane local +Y maps to -Z in world space
      const localX = posAttr.getX(i);
      const localZ = -posAttr.getY(i);
      const { worldX, worldZ } = localToWorld(localX, localZ, originTileX, originTileZ);
      const sample = sampleWorldSurface(worldX, worldZ, profile);
      arr[i] = sample.height;
    }
    depthAttr.needsUpdate = true;
  }, [waterGeometry, originTileX, originTileZ, profile, chunkDeltaVersion]);

  useFrame((_, delta) => {
    waterTimeRef.current += Math.min(delta, 0.1);
    updateWaterShorelineUniforms(waterMaterial, {
      elapsedSec: waterTimeRef.current,
    });
  });

  const brushValidMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [],
  );

  const brushBlockedMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#f87171',
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      cacheRef.current?.clearAll();
      disposeMaterial(terrainMaterial);
      disposeMaterial(brushValidMat);
      disposeMaterial(brushBlockedMat);
      microTex.dispose();
    };
  }, [terrainMaterial, brushValidMat, brushBlockedMat, microTex]);

  useEffect(() => {
    return () => {
      waterGeometry.dispose();
      disposeMaterial(waterMaterial);
    };
  }, [waterGeometry, waterMaterial]);

  const centerChunkX = Math.floor(originTileX / CHUNK_TILES);
  const centerChunkZ = Math.floor(originTileZ / CHUNK_TILES);

  // Build / fetch 3x3 streaming chunks (9 draw calls, <= 20,736 tris total)
  const visibleChunks = useMemo(() => {
    const cache = cacheRef.current!;
    const frame = ++frameCounterRef.current;
    const list: Array<{
      key: string;
      chunkX: number;
      chunkZ: number;
      localX: number;
      localZ: number;
      geometry: THREE.BufferGeometry;
    }> = [];

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = centerChunkX + dx;
        const cz = centerChunkZ + dz;
        const key = chunkKey(cx, cz);
        const deltas = chunkDeltas.get(key);
        const cacheKey = `${activePortalCode}:${key}`;
        const existing = cache.get(cacheKey, frame);

        let geometry: THREE.BufferGeometry;
        const expectedVersion = deltas ? chunkDeltaVersion : 0;

        if (existing && existing.deltaVersion === expectedVersion) {
          geometry = existing.geometry;
        } else {
          geometry = buildChunkGeometry(cx, cz, 32, profile, deltas);
          cache.set({
            key: cacheKey,
            chunkX: cx,
            chunkZ: cz,
            segments: 32,
            deltaVersion: expectedVersion,
            geometry,
            lastUsedFrame: frame,
          });
        }

        const localPos = worldToLocal(
          cx * CHUNK_WORLD_SIZE,
          cz * CHUNK_WORLD_SIZE,
          originTileX,
          originTileZ,
        );

        list.push({
          key: cacheKey,
          chunkX: cx,
          chunkZ: cz,
          localX: localPos.localX,
          localZ: localPos.localZ,
          geometry,
        });
      }
    }

    return list;
  }, [
    centerChunkX,
    centerChunkZ,
    activePortalCode,
    chunkDeltas,
    chunkDeltaVersion,
    profile,
    originTileX,
    originTileZ,
  ]);

  const isTerraforming = activeTerraformTool !== 'none' || flattenMode;

  const hoverBrushBlocked = useMemo(() => {
    if (!hoverGround || !isTerraforming) return false;
    const { tileX, tileZ } = worldToTile(hoverGround.worldX, hoverGround.worldZ);
    for (let dz = -terraformBrushRadius; dz <= terraformBrushRadius; dz++) {
      for (let dx = -terraformBrushRadius; dx <= terraformBrushRadius; dx++) {
        const wx = (tileX + dx) * TILE_SIZE;
        const wz = (tileZ + dz) * TILE_SIZE;
        for (const b of buildings) {
          if (b.worldCode !== activePortalCode) continue;
          const spec = BUILDING_CATALOG[b.type];
          if (Math.hypot(wx - b.x, wz - b.z) <= spec.footprintRadius + 1.1) {
            return true;
          }
        }
      }
    }
    return false;
  }, [hoverGround, isTerraforming, terraformBrushRadius, buildings, activePortalCode]);

  const hasPlacementHover =
    Boolean(placementType) ||
    Boolean(placementCatalogId) ||
    Boolean(activeStampId) ||
    Boolean(movingBuildingId);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!hasPlacementHover && !isTerraforming) return;
    e.stopPropagation();
    const { worldX, worldZ } = localToWorld(e.point.x, e.point.z, originTileX, originTileZ);
    const sample = sampleWorldSurface(worldX, worldZ, profile);
    onHoverGround({
      worldX,
      worldZ,
      localX: e.point.x,
      localZ: e.point.z,
      y: sample.height,
    });
  };

  const handlePointerOut = () => {
    onHoverGround(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const { worldX, worldZ } = localToWorld(e.point.x, e.point.z, originTileX, originTileZ);
    if (movingBuildingId) {
      moveBuildingTo(movingBuildingId, worldX, worldZ);
    } else if (activeStampId) {
      placeActiveStampAt(worldX, worldZ);
    } else if (placementCatalogId) {
      placeCatalogBuildingAt(worldX, worldZ);
    } else if (placementType) {
      placeBuildingAt(worldX, worldZ);
    } else if (isTerraforming) {
      applyTerraformStroke(worldX, worldZ);
    } else {
      selectBuilding(null);
    }
  };

  const brushOuterRadius = (terraformBrushRadius + 0.55) * TILE_SIZE;

  return (
    <group name="world-terrain-chunks">
      {visibleChunks.map((chunk) => (
        <mesh
          key={chunk.key}
          position={[chunk.localX, 0, chunk.localZ]}
          geometry={chunk.geometry}
          material={terrainMaterial}
          receiveShadow
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
        />
      ))}

      {/* Unified shoreline shader water plane at local y = 0 (Beer-Lambert absorption + 0.45m shoreline foam) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.02, 0]}
        geometry={waterGeometry}
        material={waterMaterial}
      />

      {/* Glowing 3D Terraform Brush Ring (Jade = valid, Coral = building guard) */}
      {hoverGround && isTerraforming && (
        <mesh
          position={[hoverGround.localX, hoverGround.y + 0.12, hoverGround.localZ]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={hoverBrushBlocked ? brushBlockedMat : brushValidMat}
        >
          <ringGeometry args={[Math.max(0.5, brushOuterRadius - 0.35), brushOuterRadius, 32]} />
        </mesh>
      )}
    </group>
  );
}
