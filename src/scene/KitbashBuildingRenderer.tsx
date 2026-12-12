import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCatalogEntry,
  resolveBuildingCatalogEntry,
} from '../data/catalogCompiler';
import { AURA_METADATA } from '../data/catalogDomains';
import { disposeMaterial } from '../engine/gpuDispose';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import {
  expandStampWorldPlacements,
  getAllDistrictStamps,
} from '../systems/districtStamps';
import {
  canPlaceCatalogBuildingAt,
  computeAdjacencyNetwork,
} from '../systems/economy';
import type { BuildingLiveStatus } from '../systems/economyEngine';
import {
  computeBuildingVisualStage,
  type CatalogEntry,
  type HeatmapMode,
} from '../types/catalogTypes';
import type { PlacedBuilding } from '../types/simContract';
import { resolvePlanetProfile } from '../universe/archetypes';
import { TILE_SIZE, worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';
import { createHologramMaterial, updateHologramUniforms } from './HologramShader';
import { gameJuiceController } from './gameJuiceController';
import {
  KITBASH_PART_COUNTS,
  getKitbashLibrary,
} from './kitbashGeometryLib';
import type { HoverGroundPoint } from './WorldTerrainMesh';

const MAX_BUILDING_SLOTS = 260;
const MAX_HOLOGRAM_SLOTS = 96;
const MAX_SYNERGY_SEGMENTS = 180;

// Module-scope zero-GC scratch math helpers (strictly zero allocations inside useFrame)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _white = new THREE.Color('#ffffff');
const _goldColor = new THREE.Color('#F5C451');
const _paragonCyan = new THREE.Color('#7CF7FF');
const _paragonLilac = new THREE.Color('#E0B0FF');
const _paragonStone = new THREE.Color('#D6C7B2');
const _paragonSteel = new THREE.Color('#CBD5E1');
const _paragonGlass = new THREE.Color('#38BDF8');

export interface KitbashRendererStats {
  drawCalls: number;
  triangles: number;
  partCount: number;
  renderedBuildings: number;
  ghostCount: number;
  stage4PlusCount: number;
  batchedPoolCount: number;
}

const kitbashStatsRef: KitbashRendererStats = {
  drawCalls: 5,
  triangles: 0,
  partCount: KITBASH_PART_COUNTS.total,
  renderedBuildings: 0,
  ghostCount: 0,
  stage4PlusCount: 0,
  batchedPoolCount: 5,
};

export function getKitbashRendererStats(): KitbashRendererStats {
  return { ...kitbashStatsRef };
}

interface PoolHandle {
  mesh: THREE.BatchedMesh;
  geoIds: number[];
  triCounts: number[];
}

function buildBatchedPool(
  geometries: THREE.BufferGeometry[],
  material: THREE.Material,
  maxInstances: number,
): PoolHandle {
  let maxVerts = 64;
  let maxIndices = 128;
  const triCounts: number[] = [];

  for (const g of geometries) {
    maxVerts += g.getAttribute('position').count;
    const idxCount = g.index ? g.index.count : g.getAttribute('position').count;
    maxIndices += idxCount;
    triCounts.push(Math.round(idxCount / 3));
  }

  const mesh = new THREE.BatchedMesh(maxInstances, maxVerts, maxIndices, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const geoIds: number[] = [];
  for (const g of geometries) {
    geoIds.push(mesh.addGeometry(g));
  }

  const defaultGeoId = geoIds[0] ?? 0;
  _mat4.identity();
  for (let i = 0; i < maxInstances; i++) {
    const id = mesh.addInstance(defaultGeoId);
    mesh.setMatrixAt(id, _mat4);
    mesh.setColorAt(id, _white);
    mesh.setVisibleAt(id, false);
  }

  return { mesh, geoIds, triCounts };
}

function resolveHeatmapHex(
  mode: HeatmapMode,
  entry: CatalogEntry,
  incomingCount: number,
  liveStatus: BuildingLiveStatus | undefined,
  cityHappiness: number,
): string | null {
  if (mode === 'none') return null;
  if (mode === 'thermal') {
    if (entry.coolingCap > 0) return '#38bdf8';
    if (liveStatus?.overheating || entry.heatDelta >= 12) return '#ef4444';
    if (entry.heatDelta > 0) return '#f97316';
    return '#64748b';
  }
  if (mode === 'power') {
    if (entry.powerDelta > 0) return '#fbbf24';
    if (liveStatus?.unpowered) return '#ef4444';
    if (entry.powerDelta < -8) return '#6366f1';
    if (entry.powerDelta < 0) return '#60a5fa';
    return '#94a3b8';
  }
  if (mode === 'logistics') {
    if (liveStatus?.starvedMaterialId) return '#ef4444';
    if (
      entry.domainId === 'logistics_transit' ||
      entry.domainId === 'starports_fleets' ||
      entry.auraType === 'speed_pulse'
    ) {
      return '#fb923c';
    }
    return incomingCount > 0 ? '#fde68a' : '#475569';
  }
  if (mode === 'mood') {
    if (entry.isDecorMorale || entry.auraType === 'morale_glow') return '#34d399';
    if (entry.domainId === 'housing_habitats') {
      return cityHappiness >= 60 ? '#2dd4bf' : '#fb7185';
    }
    if (liveStatus?.overheating) return '#f43f5e';
    return incomingCount >= 2 || cityHappiness >= 70 ? '#6ee7b7' : '#64748b';
  }
  // fertility
  if (
    entry.domainId === 'agriculture_bio' ||
    entry.domainId === 'aquatic_marine' ||
    entry.auraType === 'bio_regen'
  ) {
    return '#22c55e';
  }
  return '#78716c';
}

interface Stage5AnimEntry {
  slotIndex: number;
  x: number;
  y: number;
  z: number;
  scaleXZ: number;
  baseRotY: number;
  trimIdx: number;
}

interface KitbashBuildingRendererProps {
  hoverGround: HoverGroundPoint | null;
}

/**
 * Sole 3D Building Renderer for Sim Sim (replaces Phase 1-3 ColonyStructures.tsx).
 * - Renders ALL active-world built buildings from the 2,090 catalog in strictly 5 THREE.BatchedMesh pools
 *   (72 normalized parts: 12 bases + 16 mids + 16 roofs + 14 accents + 14 trims/paragon crowns).
 * - Renders Ghost Blueprints & live single/stamp placement previews via 1 HologramShader InstancedMesh.
 * - Renders live Adjacency Aura rings + synergy arcs in <= 2 overlay draw calls.
 * - Total draw calls: <= 8 (strictly <= 12 ceiling), triangles <= 24,000.
 */
export function KitbashBuildingRenderer({ hoverGround }: KitbashBuildingRendererProps) {
  const buildings = useSimStore((s) => s.world.buildings);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);
  const selectedBuildingId = useSimStore((s) => s.world.selectedBuildingId);
  const placementType = useSimStore((s) => s.world.placementType);
  const placementCatalogId = useSimStore((s) => s.world.placementCatalogId);
  const activeStampId = useSimStore((s) => s.world.activeStampId);
  const stampRotQuarter = useSimStore((s) => s.world.stampRotQuarter);
  const movingBuildingId = useSimStore((s) => s.world.movingBuildingId);
  const activeHeatmap = useSimStore((s) => s.world.activeHeatmap);
  const savedDistrictStamps = useSimStore((s) => s.world.savedDistrictStamps);
  const chunkDeltaVersion = useSimStore((s) => s.world.chunkDeltaVersion);
  const perBuildingStatus = useSimStore((s) => s.economy.macroSnapshot.perBuildingStatus);
  const cityHappiness = useSimStore((s) => s.economy.cityHappiness);

  const profile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);

  const activeWorldBuildings = useMemo(
    () => buildings.filter((b) => b.worldCode === activePortalCode),
    [buildings, activePortalCode],
  );

  const builtBuildings = useMemo(
    () => activeWorldBuildings.filter((b) => !b.isGhost),
    [activeWorldBuildings],
  );
  const ghostBuildings = useMemo(
    () => activeWorldBuildings.filter((b) => Boolean(b.isGhost)),
    [activeWorldBuildings],
  );

  const adjacencyNet = useMemo(
    () => computeAdjacencyNetwork(builtBuildings, activePortalCode),
    [builtBuildings, activePortalCode],
  );

  const renderedIdsRef = useRef<string[]>([]);
  const stage5AnimsRef = useRef<Stage5AnimEntry[]>([]);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const beatEnergyRef = useRef(0);
  const springSlotMapRef = useRef<
    Map<
      string,
      {
        slotIdx: number;
        localX: number;
        localZ: number;
        groundY: number;
        rotY: number;
        scaleX: number;
        scaleZ: number;
        midH: number;
        roofH: number;
        stage: number;
      }
    >
  >(new Map());
  const springLastActiveRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return simBus.on('PLAYLIST_BEAT_TICK', ({ bassEnergy01 }) => {
      beatEnergyRef.current = bassEnergy01;
    });
  }, []);

  const hologramMeshRef = useRef<THREE.InstancedMesh>(null);
  const auraRingRef = useRef<THREE.Mesh>(null);
  const synergyLineRef = useRef<THREE.LineSegments>(null);

  // Build 5 shared BatchedMesh pools + hologram + synergy resources ONCE
  const pools = useMemo(() => {
    const lib = getKitbashLibrary();

    const baseMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0.24,
      flatShading: true,
    });
    const midMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.56,
      metalness: 0.36,
      flatShading: true,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.48,
      flatShading: true,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.34,
      metalness: 0.58,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.78,
      flatShading: true,
    });

    const basePool = buildBatchedPool(lib.bases, baseMat, MAX_BUILDING_SLOTS);
    const midPool = buildBatchedPool(lib.mids, midMat, MAX_BUILDING_SLOTS);
    const roofPool = buildBatchedPool(lib.roofs, roofMat, MAX_BUILDING_SLOTS);
    const accentPool = buildBatchedPool(lib.accents, accentMat, MAX_BUILDING_SLOTS);
    const trimPool = buildBatchedPool(lib.trims, trimMat, MAX_BUILDING_SLOTS);
    trimPool.mesh.castShadow = false;

    const holoGeo = new THREE.BoxGeometry(1, 1, 1);
    holoGeo.translate(0, 0.5, 0);
    const holoMat = createHologramMaterial('#38bdf8', 0.46);

    const ringGeo = new THREE.RingGeometry(0.92, 1.0, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const linePositions = new Float32Array(MAX_SYNERGY_SEGMENTS * 2 * 3);
    const lineColors = new Float32Array(MAX_SYNERGY_SEGMENTS * 2 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    lineGeo.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));
    lineGeo.setDrawRange(0, 0);

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    return {
      basePool,
      midPool,
      roofPool,
      accentPool,
      trimPool,
      mats: [baseMat, midMat, roofMat, accentMat, trimMat],
      holoGeo,
      holoMat,
      ringGeo,
      ringMat,
      lineGeo,
      lineMat,
    };
  }, []);

  // Strict GPU disposal on unmount
  useEffect(() => {
    return () => {
      pools.basePool.mesh.dispose();
      pools.midPool.mesh.dispose();
      pools.roofPool.mesh.dispose();
      pools.accentPool.mesh.dispose();
      pools.trimPool.mesh.dispose();
      pools.mats.forEach((m) => disposeMaterial(m));
      pools.holoGeo.dispose();
      disposeMaterial(pools.holoMat);
      pools.ringGeo.dispose();
      disposeMaterial(pools.ringMat);
      pools.lineGeo.dispose();
      disposeMaterial(pools.lineMat);
    };
  }, [pools]);

  // Synchronize all 5 BatchedMesh pools whenever buildings, origin, heatmap, or terrain deltas change
  useEffect(() => {
    const count = Math.min(builtBuildings.length, MAX_BUILDING_SLOTS);
    const ids: string[] = [];
    const stage5List: Stage5AnimEntry[] = [];
    const nextSpringSlots = new Map<
      string,
      {
        slotIdx: number;
        localX: number;
        localZ: number;
        groundY: number;
        rotY: number;
        scaleX: number;
        scaleZ: number;
        midH: number;
        roofH: number;
        stage: number;
      }
    >();

    let totalTris = 0;
    let stage4PlusCount = 0;
    let accentVisibleCount = 0;
    let trimVisibleCount = 0;

    for (let i = 0; i < MAX_BUILDING_SLOTS; i++) {
      if (i >= count) {
        pools.basePool.mesh.setVisibleAt(i, false);
        pools.midPool.mesh.setVisibleAt(i, false);
        pools.roofPool.mesh.setVisibleAt(i, false);
        pools.accentPool.mesh.setVisibleAt(i, false);
        pools.trimPool.mesh.setVisibleAt(i, false);
        continue;
      }

      const b = builtBuildings[i]!;
      ids.push(b.id);
      const entry = resolveBuildingCatalogEntry(b);
      const stage = computeBuildingVisualStage(b.level, b.paragonStage ?? 0);
      if (stage >= 4) stage4PlusCount++;

      const { localX, localZ } = worldToLocal(b.x, b.z, originTileX, originTileZ);
      const groundY = sampleWorldSurface(b.x, b.z, profile).height;

      const fpW = b.footprintW ?? entry.footprintW;
      const fpD = b.footprintD ?? entry.footprintD;
      const scaleX = fpW * TILE_SIZE * 0.86;
      const scaleZ = fpD * TILE_SIZE * 0.86;
      const baseH = 1.0;
      const stageHeightBoost =
        stage === 5 ? 1.24 : stage === 4 ? 1.18 : stage === 3 ? 1.12 : 1.0;
      const midH = entry.kitbash.heightScale * 1.45 * stageHeightBoost;
      const roofH = entry.kitbash.heightScale * 1.05;

      const isSelected = b.id === selectedBuildingId;
      const incomingCount = adjacencyNet.perBuildingIncoming[b.id]?.length ?? 0;
      const heatmapHex = resolveHeatmapHex(
        activeHeatmap,
        entry,
        incomingCount,
        perBuildingStatus[b.id],
        cityHappiness,
      );

      _euler.set(0, b.rotationY, 0);
      _quat.setFromEuler(_euler);

      // 1) Base pool
      const baseIdx = entry.kitbash.baseIdx % pools.basePool.geoIds.length;
      pools.basePool.mesh.setGeometryIdAt(i, pools.basePool.geoIds[baseIdx]!);
      _pos.set(localX, groundY - 0.08, localZ);
      _scale.set(scaleX, baseH, scaleZ);
      _mat4.compose(_pos, _quat, _scale);
      pools.basePool.mesh.setMatrixAt(i, _mat4);
      _color.set(heatmapHex ?? '#334155');
      if (isSelected) _color.lerp(_white, 0.35);
      pools.basePool.mesh.setColorAt(i, _color);
      pools.basePool.mesh.setVisibleAt(i, true);
      totalTris += pools.basePool.triCounts[baseIdx] ?? 12;

      // 2) Mid-body pool
      const midIdx = entry.kitbash.midIdx % pools.midPool.geoIds.length;
      pools.midPool.mesh.setGeometryIdAt(i, pools.midPool.geoIds[midIdx]!);
      _pos.set(localX, groundY + 0.3, localZ);
      _scale.set(scaleX * 0.94, midH, scaleZ * 0.94);
      _mat4.compose(_pos, _quat, _scale);
      pools.midPool.mesh.setMatrixAt(i, _mat4);
      _color.set(heatmapHex ?? entry.kitbash.primaryHex);
      if (!heatmapHex) {
        const pStage = b.paragonStage ?? 0;
        if (pStage === 1) _color.lerp(_paragonStone, 0.24);
        else if (pStage === 2) _color.lerp(_paragonSteel, 0.28);
        else if (pStage === 3) _color.lerp(_paragonGlass, 0.26);
        else if (pStage === 4) _color.lerp(_goldColor, 0.34);
        else if (pStage >= 5) _color.lerp(_paragonCyan, 0.3);
      }
      if (isSelected) _color.lerp(_white, 0.25);
      pools.midPool.mesh.setColorAt(i, _color);
      pools.midPool.mesh.setVisibleAt(i, true);
      totalTris += pools.midPool.triCounts[midIdx] ?? 16;

      // 3) Roof pool
      const roofIdx = entry.kitbash.roofIdx % pools.roofPool.geoIds.length;
      const roofY = groundY + 0.3 + midH * 0.96;
      pools.roofPool.mesh.setGeometryIdAt(i, pools.roofPool.geoIds[roofIdx]!);
      _pos.set(localX, roofY, localZ);
      _scale.set(scaleX * 0.92, roofH, scaleZ * 0.92);
      _mat4.compose(_pos, _quat, _scale);
      pools.roofPool.mesh.setMatrixAt(i, _mat4);
      _color.set(heatmapHex ?? entry.kitbash.accentHex);
      if (stage >= 4 && !heatmapHex) _color.lerp(_goldColor, 0.4);
      pools.roofPool.mesh.setColorAt(i, _color);
      pools.roofPool.mesh.setVisibleAt(i, true);
      totalTris += pools.roofPool.triCounts[roofIdx] ?? 16;

      // 4) Accent pool (Stage 2+)
      if (stage >= 2) {
        const accentIdx = entry.kitbash.accentIdx % pools.accentPool.geoIds.length;
        pools.accentPool.mesh.setGeometryIdAt(i, pools.accentPool.geoIds[accentIdx]!);
        _pos.set(localX, groundY + 0.32, localZ);
        _scale.set(scaleX * 0.96, midH * 0.95, scaleZ * 0.96);
        _mat4.compose(_pos, _quat, _scale);
        pools.accentPool.mesh.setMatrixAt(i, _mat4);
        _color.set(
          heatmapHex ??
            (stage >= 4 ? '#F5C451' : entry.kitbash.accentHex),
        );
        pools.accentPool.mesh.setColorAt(i, _color);
        pools.accentPool.mesh.setVisibleAt(i, true);
        accentVisibleCount++;
        totalTris += pools.accentPool.triCounts[accentIdx] ?? 16;
      } else {
        pools.accentPool.mesh.setVisibleAt(i, false);
      }

      // 5) Trim / Sovereign Gold / Iridescent Paragon Crown pool (Stage 3+)
      if (stage >= 3) {
        const trimIdx = entry.kitbash.trimIdx % pools.trimPool.geoIds.length;
        const crownY = roofY + roofH * 0.62 + (stage === 5 ? 0.55 : 0.12);
        const crownScale = Math.min(scaleX, scaleZ) * (stage === 5 ? 1.15 : 0.88);
        pools.trimPool.mesh.setGeometryIdAt(i, pools.trimPool.geoIds[trimIdx]!);
        _pos.set(localX, crownY, localZ);
        _scale.set(crownScale, crownScale, crownScale);
        _mat4.compose(_pos, _quat, _scale);
        pools.trimPool.mesh.setMatrixAt(i, _mat4);
        if (stage === 5) {
          pools.trimPool.mesh.setColorAt(i, _paragonCyan);
          stage5List.push({
            slotIndex: i,
            x: localX,
            y: crownY,
            z: localZ,
            scaleXZ: crownScale,
            baseRotY: b.rotationY,
            trimIdx,
          });
        } else if (stage === 4) {
          pools.trimPool.mesh.setColorAt(i, _goldColor);
        } else {
          _color.set(entry.kitbash.accentHex);
          pools.trimPool.mesh.setColorAt(i, _color);
        }
        pools.trimPool.mesh.setVisibleAt(i, true);
        trimVisibleCount++;
        totalTris += pools.trimPool.triCounts[trimIdx] ?? 14;
      } else {
        pools.trimPool.mesh.setVisibleAt(i, false);
      }
      // Cache rest transforms for O(activeSprings) squash-and-stretch animations
      nextSpringSlots.set(b.id, {
        slotIdx: i,
        localX,
        localZ,
        groundY,
        rotY: b.rotationY,
        scaleX,
        scaleZ,
        midH,
        roofH,
        stage,
      });
    }

    pools.basePool.mesh.visible = count > 0;
    pools.midPool.mesh.visible = count > 0;
    pools.roofPool.mesh.visible = count > 0;
    pools.accentPool.mesh.visible = accentVisibleCount > 0;
    pools.trimPool.mesh.visible = trimVisibleCount > 0;

    renderedIdsRef.current = ids;
    stage5AnimsRef.current = stage5List;
    springSlotMapRef.current = nextSpringSlots;

    // Update Adjacency Synergy LineSegments (1 draw call)
    const buildingById = new Map<string, PlacedBuilding>();
    for (const b of builtBuildings) buildingById.set(b.id, b);

    const posAttr = pools.lineGeo.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = pools.lineGeo.getAttribute('color') as THREE.BufferAttribute;

    const relevantLinks = selectedBuildingId
      ? adjacencyNet.links.filter(
          (l) => l.sourceId === selectedBuildingId || l.targetId === selectedBuildingId,
        )
      : adjacencyNet.links.slice(0, 28);

    const segCount = Math.min(relevantLinks.length, MAX_SYNERGY_SEGMENTS);
    for (let i = 0; i < segCount; i++) {
      const link = relevantLinks[i]!;
      const src = buildingById.get(link.sourceId);
      const dst = buildingById.get(link.targetId);
      if (!src || !dst) continue;

      const sLoc = worldToLocal(src.x, src.z, originTileX, originTileZ);
      const dLoc = worldToLocal(dst.x, dst.z, originTileX, originTileZ);
      const sY = sampleWorldSurface(src.x, src.z, profile).height + 1.4;
      const dY = sampleWorldSurface(dst.x, dst.z, profile).height + 1.4;

      posAttr.setXYZ(i * 2, sLoc.localX, sY, sLoc.localZ);
      posAttr.setXYZ(i * 2 + 1, dLoc.localX, dY, dLoc.localZ);

      _color.set(AURA_METADATA[link.auraType].colorHex);
      colAttr.setXYZ(i * 2, _color.r, _color.g, _color.b);
      colAttr.setXYZ(i * 2 + 1, _color.r, _color.g, _color.b);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    pools.lineGeo.setDrawRange(0, segCount * 2);
    if (synergyLineRef.current) {
      synergyLineRef.current.visible = segCount > 0;
    }

    // Update live stats snapshot
    const hasHolo =
      ghostBuildings.length > 0 ||
      Boolean(placementCatalogId) ||
      Boolean(placementType) ||
      Boolean(activeStampId) ||
      Boolean(movingBuildingId);
    const hasAuraRing =
      Boolean(selectedBuildingId) ||
      Boolean(placementCatalogId) ||
      Boolean(activeStampId) ||
      Boolean(movingBuildingId);
    const drawCalls =
      5 + (hasHolo ? 1 : 0) + (hasAuraRing ? 1 : 0) + (segCount > 0 ? 1 : 0);

    kitbashStatsRef.drawCalls = drawCalls;
    kitbashStatsRef.triangles = totalTris;
    kitbashStatsRef.partCount = KITBASH_PART_COUNTS.total;
    kitbashStatsRef.renderedBuildings = count;
    kitbashStatsRef.ghostCount = ghostBuildings.length;
    kitbashStatsRef.stage4PlusCount = stage4PlusCount;
    kitbashStatsRef.batchedPoolCount = 5;

    simBus.emit('scene:invalidate');
  }, [
    builtBuildings,
    ghostBuildings.length,
    originTileX,
    originTileZ,
    profile,
    selectedBuildingId,
    activeHeatmap,
    adjacencyNet,
    placementCatalogId,
    placementType,
    activeStampId,
    movingBuildingId,
    chunkDeltaVersion,
    perBuildingStatus,
    cityHappiness,
    pools,
  ]);

  // Animate Stage 5 Paragon Crowns, Hologram scanline pulse, squash springs, and hover placement/stamp previews
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    updateHologramUniforms(pools.holoMat, t);

    const settingsSnap = useSimStore.getState().settings;
    const reducedMotion = settingsSnap.settings.reducedMotion;
    const beatActive = !reducedMotion && settingsSnap.musicAudio.beatPulseEnabled;
    const trimMat = pools.mats[4];
    if (trimMat) {
      trimMat.emissiveIntensity = beatActive ? 0.28 + beatEnergyRef.current * 0.42 : 0.28;
    }

    // 0) Volume-preserving Squash-and-Stretch Springs on recently placed/upgraded buildings
    if (gameJuiceController.hasActiveSprings() || springLastActiveRef.current.size > 0) {
      const nextActive = new Set<string>();
      for (const [id, slot] of springSlotMapRef.current) {
        const sample = gameJuiceController.sampleSquashSpring(id, reducedMotion);
        const wasActive = springLastActiveRef.current.has(id);
        if (!sample.active && !wasActive) continue;

        if (sample.active) nextActive.add(id);

        const sXZ = sample.scaleX;
        const sY = sample.scaleY;
        _euler.set(0, slot.rotY, 0);
        _quat.setFromEuler(_euler);

        const midH = slot.midH * sY;
        _pos.set(slot.localX, slot.groundY + 0.3, slot.localZ);
        _scale.set(slot.scaleX * 0.94 * sXZ, midH, slot.scaleZ * 0.94 * sXZ);
        _mat4.compose(_pos, _quat, _scale);
        pools.midPool.mesh.setMatrixAt(slot.slotIdx, _mat4);

        const roofY = slot.groundY + 0.3 + midH * 0.96;
        _pos.set(slot.localX, roofY, slot.localZ);
        _scale.set(slot.scaleX * 0.92 * sXZ, slot.roofH * sY, slot.scaleZ * 0.92 * sXZ);
        _mat4.compose(_pos, _quat, _scale);
        pools.roofPool.mesh.setMatrixAt(slot.slotIdx, _mat4);

        if (slot.stage >= 2) {
          _pos.set(slot.localX, slot.groundY + 0.32, slot.localZ);
          _scale.set(slot.scaleX * 0.96 * sXZ, midH * 0.95, slot.scaleZ * 0.96 * sXZ);
          _mat4.compose(_pos, _quat, _scale);
          pools.accentPool.mesh.setMatrixAt(slot.slotIdx, _mat4);
        }
      }
      springLastActiveRef.current = nextActive;
    }

    // 1) Gentle rotation & hover on Stage 5 Iridescent Paragon Crowns
    const s5List = stage5AnimsRef.current;
    if (s5List.length > 0) {
      const shimmer = 0.5 + 0.5 * Math.sin(t * 2.2);
      _color.copy(_paragonCyan).lerp(_paragonLilac, shimmer);
      for (let i = 0; i < s5List.length; i++) {
        const item = s5List[i]!;
        const hoverY = item.y + Math.sin(t * 2.4 + item.slotIndex) * 0.14;
        _pos.set(item.x, hoverY, item.z);
        _euler.set(0, item.baseRotY + t * 0.9, 0);
        _quat.setFromEuler(_euler);
        _scale.set(item.scaleXZ, item.scaleXZ, item.scaleXZ);
        _mat4.compose(_pos, _quat, _scale);
        pools.trimPool.mesh.setMatrixAt(item.slotIndex, _mat4);
        pools.trimPool.mesh.setColorAt(item.slotIndex, _color);
      }
    }

    // 2) Update Hologram InstancedMesh (placed Ghost Blueprints + active hover cursor preview)
    const holoMesh = hologramMeshRef.current;
    if (holoMesh) {
      let idx = 0;
      let validPlacement = true;

      // Placed Ghost Blueprints on active world
      for (let i = 0; i < ghostBuildings.length && idx < MAX_HOLOGRAM_SLOTS; i++) {
        const g = ghostBuildings[i]!;
        const entry = resolveBuildingCatalogEntry(g);
        const loc = worldToLocal(g.x, g.z, originTileX, originTileZ);
        const y = sampleWorldSurface(g.x, g.z, profile).height;
        const w = (g.footprintW ?? entry.footprintW) * TILE_SIZE * 0.86;
        const d = (g.footprintD ?? entry.footprintD) * TILE_SIZE * 0.86;
        const h = entry.kitbash.heightScale * 1.9;
        _pos.set(loc.localX, y, loc.localZ);
        _euler.set(0, g.rotationY, 0);
        _quat.setFromEuler(_euler);
        _scale.set(w, h, d);
        _mat4.compose(_pos, _quat, _scale);
        holoMesh.setMatrixAt(idx++, _mat4);
      }

      // Live hover preview for Active Stamp, Moving Building, or Single Catalog Blueprint
      let ringWorldX: number | null = null;
      let ringWorldZ: number | null = null;
      let ringRadiusM = 6;
      let ringHex = '#38bdf8';

      if (hoverGround && activeStampId) {
        const allStamps = getAllDistrictStamps(savedDistrictStamps);
        const stamp = allStamps.find((st) => st.id === activeStampId);
        if (stamp) {
          const placements = expandStampWorldPlacements(
            stamp,
            hoverGround.worldX,
            hoverGround.worldZ,
            stampRotQuarter,
          );
          ringWorldX = hoverGround.worldX;
          ringWorldZ = hoverGround.worldZ;
          ringRadiusM = 9;
          for (const p of placements) {
            if (idx >= MAX_HOLOGRAM_SLOTS) break;
            const entry = getCatalogEntry(p.catalogId);
            if (!entry) continue;
            const check = canPlaceCatalogBuildingAt(
              entry,
              p.worldX,
              p.worldZ,
              activeWorldBuildings,
              activePortalCode,
              true,
            );
            if (!check.ok) validPlacement = false;
            const loc = worldToLocal(p.worldX, p.worldZ, originTileX, originTileZ);
            const y = sampleWorldSurface(p.worldX, p.worldZ, profile).height;
            _pos.set(loc.localX, y, loc.localZ);
            _euler.set(0, p.rotation, 0);
            _quat.setFromEuler(_euler);
            _scale.set(
              entry.footprintW * TILE_SIZE * 0.86,
              entry.kitbash.heightScale * 1.9,
              entry.footprintD * TILE_SIZE * 0.86,
            );
            _mat4.compose(_pos, _quat, _scale);
            holoMesh.setMatrixAt(idx++, _mat4);
          }
        }
      } else if (hoverGround && (placementCatalogId || placementType || movingBuildingId)) {
        const movingB = movingBuildingId
          ? activeWorldBuildings.find((b) => b.id === movingBuildingId)
          : undefined;
        const entry = movingB
          ? resolveBuildingCatalogEntry(movingB)
          : placementCatalogId
            ? getCatalogEntry(placementCatalogId)
            : placementType
              ? resolveBuildingCatalogEntry({ type: placementType })
              : undefined;

        if (entry && idx < MAX_HOLOGRAM_SLOTS) {
          const check = canPlaceCatalogBuildingAt(
            entry,
            hoverGround.worldX,
            hoverGround.worldZ,
            activeWorldBuildings,
            activePortalCode,
            Math.hypot(hoverGround.worldX, hoverGround.worldZ) > 12,
            movingBuildingId ?? undefined,
          );
          validPlacement = check.ok;
          const loc = worldToLocal(hoverGround.worldX, hoverGround.worldZ, originTileX, originTileZ);
          const y = sampleWorldSurface(hoverGround.worldX, hoverGround.worldZ, profile).height;
          _pos.set(loc.localX, y, loc.localZ);
          _euler.set(0, stampRotQuarter * (Math.PI / 2), 0);
          _quat.setFromEuler(_euler);
          _scale.set(
            entry.footprintW * TILE_SIZE * 0.86,
            entry.kitbash.heightScale * 2.0,
            entry.footprintD * TILE_SIZE * 0.86,
          );
          _mat4.compose(_pos, _quat, _scale);
          holoMesh.setMatrixAt(idx++, _mat4);

          ringWorldX = hoverGround.worldX;
          ringWorldZ = hoverGround.worldZ;
          ringRadiusM = Math.max(5, entry.auraRadius * TILE_SIZE);
          ringHex = validPlacement ? AURA_METADATA[entry.auraType].colorHex : '#ef4444';
        }
      } else if (selectedBuildingId) {
        const sel = activeWorldBuildings.find((b) => b.id === selectedBuildingId);
        if (sel) {
          const entry = resolveBuildingCatalogEntry(sel);
          ringWorldX = sel.x;
          ringWorldZ = sel.z;
          ringRadiusM = Math.max(5, entry.auraRadius * TILE_SIZE);
          ringHex = AURA_METADATA[entry.auraType].colorHex;
        }
      }

      holoMesh.count = idx;
      holoMesh.visible = idx > 0;
      if (idx > 0) {
        holoMesh.instanceMatrix.needsUpdate = true;
      }
      const holoColor = pools.holoMat.uniforms.uColor!.value as THREE.Color;
      if (hoverGround && (activeStampId || placementCatalogId || placementType || movingBuildingId)) {
        holoColor.set(validPlacement ? '#22c55e' : '#ef4444');
      } else {
        holoColor.set('#38bdf8');
      }

      // 3) Position Adjacency Aura Radius Ring
      const ringMesh = auraRingRef.current;
      if (ringMesh) {
        if (ringWorldX !== null && ringWorldZ !== null) {
          const loc = worldToLocal(ringWorldX, ringWorldZ, originTileX, originTileZ);
          const y = sampleWorldSurface(ringWorldX, ringWorldZ, profile).height + 0.14;
          ringMesh.visible = true;
          ringMesh.position.set(loc.localX, y, loc.localZ);
          ringMesh.scale.set(ringRadiusM, 1, ringRadiusM);
          pools.ringMat.color.set(ringHex);
        } else {
          ringMesh.visible = false;
        }
      }
    }
  });

  // Click-to-select building via BatchedMesh raycasting with <8px camera-drag guard
  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleBatchClick = (e: ThreeEvent<MouseEvent>) => {
    const state = useSimStore.getState();
    if (state.ui.phase !== 'playing') return;
    if (
      state.world.placementType !== null ||
      state.world.placementCatalogId !== null ||
      state.world.activeStampId !== null ||
      state.world.movingBuildingId !== null
    ) {
      return;
    }
    if (state.settings.settings.activeTerraformTool !== 'none') return;

    if (pointerDownPosRef.current) {
      const travel = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      if (travel > 8) return;
    }

    const batchId = (e as unknown as { batchId?: number }).batchId;
    if (batchId === undefined) return;
    const buildingId = renderedIdsRef.current[batchId];
    if (!buildingId) return;

    e.stopPropagation();
    state.world.selectBuilding(buildingId);
    simBus.emit('scene:invalidate');
  };

  return (
    <group name="kitbash-batched-buildings">
      <primitive
        object={pools.basePool.mesh}
        onPointerDown={handlePointerDown}
        onClick={handleBatchClick}
      />
      <primitive
        object={pools.midPool.mesh}
        onPointerDown={handlePointerDown}
        onClick={handleBatchClick}
      />
      <primitive
        object={pools.roofPool.mesh}
        onPointerDown={handlePointerDown}
        onClick={handleBatchClick}
      />
      <primitive object={pools.accentPool.mesh} />
      <primitive object={pools.trimPool.mesh} />

      {/* Ghost Blueprints & Live Placement / District Stamp Holograms (1 draw call) */}
      <instancedMesh
        ref={hologramMeshRef}
        args={[pools.holoGeo, pools.holoMat, MAX_HOLOGRAM_SLOTS]}
        count={0}
        visible={false}
        frustumCulled={false}
      />

      {/* Adjacency Aura Radius Ring (1 draw call) */}
      <mesh
        ref={auraRingRef}
        geometry={pools.ringGeo}
        material={pools.ringMat}
        visible={false}
        frustumCulled={false}
      />

      {/* Active Adjacency Synergy Beams (1 draw call) */}
      <lineSegments
        ref={synergyLineRef}
        geometry={pools.lineGeo}
        material={pools.lineMat}
        visible={false}
        frustumCulled={false}
      />
    </group>
  );
}
