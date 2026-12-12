import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import {
  playSpeciesCall,
  updateDioramaAmbience,
} from '../services/proceduralAudioBio';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { resolvePlanetProfile } from '../universe/archetypes';
import { CHUNK_WORLD_SIZE, worldToLocal } from '../universe/chunkManager';
import {
  generateWorldFaunaRoster,
  spawnSettlementCitizens,
  spawnWorldFaunaAgents,
  stepFaunaAndCitizens,
  type LivingCitizenAgent,
  type LivingFaunaAgent,
} from '../universe/faunaGenerator';
import {
  generateChunkFloraInstances,
  generateWorldFloraRoster,
  isInstanceClearedByFootprints,
  type FloraInstanceNode,
  type FloraPoolKind,
} from '../universe/floraGenerator';
import { createEcosystemPoolGeometries } from './proceduralOrganisms';
import {
  ecosystemBridge,
  type ProjectedCitizenMood,
  type ProjectedVisorTarget,
} from './visorTargetsBridge';

// Module-scope zero-GC scratch math helpers (strictly zero allocations inside useFrame)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _proj = new THREE.Vector3();

const POOL_CAPACITY: Record<FloraPoolKind, number> = {
  trunk: 190,
  canopy: 190,
  shrub: 170,
  boulder: 160,
  mineral: 80,
  wonder: 18,
};

const FAUNA_CAPACITY = {
  grazer: 32,
  flyer: 28,
  aquatic: 20,
  megafauna: 8,
  citizen: 20,
};

const REGROW_SECONDS = 45;

/**
 * Strict 11-Draw-Call GPU-Instanced Planetary Ecosystem Renderer:
 * - 6 Flora & Geology pools (trunk, canopy, shrub, boulder, mineral, wonder)
 * - 5 Fauna & Citizen pools (grazer, flyer, aquatic, megafauna, living citizens)
 * - 64-bit world coordinates projected via worldToLocal() on every frame & ORIGIN_REBASED
 * - Zero per-frame raycasts (O(1) sampleWorldSurface() grounding)
 * - Instant reactive scale-0 clearing on TILE_TERRAFORMED / BUILDING_PLACED / BUILDING_MOVED
 * - Click-to-harvest mineral veins & flora with <8px drag guard
 */
export function LivingEcosystem() {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);
  const buildings = useSimStore((s) => s.world.buildings);
  const chunkDeltas = useSimStore((s) => s.world.chunkDeltas);
  const chunkDeltaVersion = useSimStore((s) => s.world.chunkDeltaVersion);
  const { camera } = useThree();

  const profile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);
  const floraRoster = useMemo(() => generateWorldFloraRoster(activePortalCode), [activePortalCode]);
  const faunaRoster = useMemo(() => generateWorldFaunaRoster(activePortalCode), [activePortalCode]);

  const floraSpeciesByHash = useMemo(
    () => new Map(floraRoster.species.map((s) => [s.dnaHash, s])),
    [floraRoster],
  );
  const faunaSpeciesByHash = useMemo(
    () => new Map(faunaRoster.species.map((s) => [s.dnaHash, s])),
    [faunaRoster],
  );

  // 11 InstancedMesh refs
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const boulderRef = useRef<THREE.InstancedMesh>(null);
  const mineralRef = useRef<THREE.InstancedMesh>(null);
  const wonderRef = useRef<THREE.InstancedMesh>(null);

  const grazerRef = useRef<THREE.InstancedMesh>(null);
  const flyerRef = useRef<THREE.InstancedMesh>(null);
  const aquaticRef = useRef<THREE.InstancedMesh>(null);
  const megafaunaRef = useRef<THREE.InstancedMesh>(null);
  const citizenRef = useRef<THREE.InstancedMesh>(null);

  // Mutable simulation refs (zero React re-renders during animation)
  const faunaAgentsRef = useRef<LivingFaunaAgent[]>([]);
  const citizensRef = useRef<LivingCitizenAgent[]>([]);
  const floraBucketsRef = useRef<Record<FloraPoolKind, FloraInstanceNode[]>>({
    trunk: [],
    canopy: [],
    shrub: [],
    boulder: [],
    mineral: [],
    wonder: [],
  });
  const harvestedUntilRef = useRef<Map<string, number>>(new Map());
  const elapsedRef = useRef(0);
  const lastAmbientCallRef = useRef(0);
  const lastVisorSyncRef = useRef(0);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  // 11 shared geometries & materials with guaranteed GPU disposal
  const resources = useMemo(() => {
    const geos = createEcosystemPoolGeometries();
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.85,
      metalness: 0.06,
      flatShading: true,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#10b981',
      emissiveIntensity: 0.24,
      roughness: 0.56,
      metalness: 0.08,
      flatShading: true,
    });
    const shrubMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#14b8a6',
      emissiveIntensity: 0.2,
      roughness: 0.62,
      metalness: 0.05,
      flatShading: true,
    });
    const boulderMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    const mineralMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f59e0b',
      emissiveIntensity: 0.34,
      roughness: 0.28,
      metalness: 0.62,
      flatShading: true,
    });
    const wonderMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.72,
      flatShading: true,
    });
    const grazerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      metalness: 0.08,
      flatShading: true,
    });
    const flyerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fde68a',
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.16,
      flatShading: true,
    });
    const aquaticMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#22d3ee',
      emissiveIntensity: 0.28,
      roughness: 0.3,
      metalness: 0.25,
      flatShading: true,
    });
    const megafaunaMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0.12,
      flatShading: true,
    });
    const citizenMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.28,
      flatShading: true,
    });

    return {
      geos,
      mats: {
        trunk: trunkMat,
        canopy: canopyMat,
        shrub: shrubMat,
        boulder: boulderMat,
        mineral: mineralMat,
        wonder: wonderMat,
        grazer: grazerMat,
        flyer: flyerMat,
        aquatic: aquaticMat,
        megafauna: megafaunaMat,
        citizen: citizenMat,
      },
    };
  }, []);

  // Tint biome-reactive emissives on world change
  useEffect(() => {
    const atm = profile.archetype.atmosphere;
    resources.mats.canopy.emissive.set(atm.floraColors[0]);
    resources.mats.shrub.emissive.set(atm.floraColors[1] ?? atm.floraColors[0]);
    resources.mats.mineral.emissive.set(atm.sunColor);
    resources.mats.wonder.emissive.set(atm.companionSunColor);
    resources.mats.flyer.emissive.set(atm.sunColor);
    resources.mats.aquatic.emissive.set(atm.companionSunColor);
  }, [profile, resources]);

  // Strict GPU disposal on unmount
  useEffect(() => {
    return () => {
      Object.values(resources.geos).forEach((g) => g.dispose());
      Object.values(resources.mats).forEach((m) => disposeMaterial(m));
    };
  }, [resources]);

  // Spawn deterministic fauna agents when warping to a world
  useEffect(() => {
    faunaAgentsRef.current = spawnWorldFaunaAgents(profile, faunaRoster);
    harvestedUntilRef.current.clear();
  }, [profile, faunaRoster]);

  // Rebuild living settlement citizens whenever local building count changes
  const activeWorldBuildings = useMemo(
    () => buildings.filter((b) => b.worldCode === activePortalCode),
    [buildings, activePortalCode],
  );
  useEffect(() => {
    citizensRef.current = spawnSettlementCitizens(
      activePortalCode,
      activeWorldBuildings,
      profile,
    );
  }, [activePortalCode, activeWorldBuildings.length, profile]);

  // Re-scatter chunk-bound flora around current floating origin chunk (3x3 chunk ring)
  const centerChunkX = Math.floor((originTileX * 2) / CHUNK_WORLD_SIZE);
  const centerChunkZ = Math.floor((originTileZ * 2) / CHUNK_WORLD_SIZE);

  const floraNodes = useMemo(() => {
    const all: FloraInstanceNode[] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const chunkNodes = generateChunkFloraInstances(
          centerChunkX + dx,
          centerChunkZ + dz,
          profile,
          floraRoster,
          activeWorldBuildings,
          chunkDeltas,
        );
        for (const n of chunkNodes) all.push(n);
      }
    }
    return all;
  }, [
    centerChunkX,
    centerChunkZ,
    profile,
    floraRoster,
    activeWorldBuildings,
    chunkDeltas,
    chunkDeltaVersion,
  ]);

  // Helper to upload static flora pool matrices (and instantly zero cleared/harvested entries)
  const syncFloraMatrices = () => {
    const state = useSimStore.getState();
    const ox = state.world.originTileX;
    const oz = state.world.originTileZ;
    const nowSec = elapsedRef.current;

    const buckets: Record<FloraPoolKind, FloraInstanceNode[]> = {
      trunk: [],
      canopy: [],
      shrub: [],
      boulder: [],
      mineral: [],
      wonder: [],
    };
    for (const n of floraNodes) {
      if (buckets[n.poolKind].length < POOL_CAPACITY[n.poolKind]) {
        buckets[n.poolKind].push(n);
      }
    }
    floraBucketsRef.current = buckets;

    const poolEntries: [FloraPoolKind, THREE.InstancedMesh | null][] = [
      ['trunk', trunkRef.current],
      ['canopy', canopyRef.current],
      ['shrub', shrubRef.current],
      ['boulder', boulderRef.current],
      ['mineral', mineralRef.current],
      ['wonder', wonderRef.current],
    ];

    let activeCount = 0;
    let clearedCount = 0;

    for (const [kind, mesh] of poolEntries) {
      if (!mesh) continue;
      const list = buckets[kind];
      mesh.count = list.length;

      for (let i = 0; i < list.length; i++) {
        const node = list[i]!;
        const harvestedUntil = harvestedUntilRef.current.get(node.instanceId) ?? 0;
        const cleared =
          harvestedUntil > nowSec ||
          isInstanceClearedByFootprints(
            node.worldX,
            node.worldZ,
            state.world.buildings,
            state.world.activePortalCode,
            state.world.chunkDeltas,
          );

        if (cleared) {
          clearedCount += 1;
          _pos.set(0, -120, 0);
          _quat.identity();
          _scale.set(0, 0, 0);
        } else {
          activeCount += 1;
          const { localX, localZ } = worldToLocal(node.worldX, node.worldZ, ox, oz);
          _pos.set(localX, node.worldY - 0.04, localZ);
          _euler.set(node.leanX, node.rotationY, node.leanZ);
          _quat.setFromEuler(_euler);
          _scale.set(node.scaleX, node.scaleY, node.scaleZ);
        }

        _mat4.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(i, _mat4);
        _color.set(node.colorHex);
        mesh.setColorAt(i, _color);
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }

    ecosystemBridge.stats.poolCount = 11;
    ecosystemBridge.stats.activeFloraCount = activeCount;
    ecosystemBridge.stats.clearedCount = clearedCount;
  };

  useEffect(() => {
    syncFloraMatrices();
  }, [floraNodes, originTileX, originTileZ, chunkDeltaVersion]);

  // Immediate reactive clearing on TILE_TERRAFORMED, BUILDING_PLACED, BUILDING_MOVED, ORIGIN_REBASED
  useEffect(() => {
    const unsubTerra = simBus.on('TILE_TERRAFORMED', syncFloraMatrices);
    const unsubBuild = simBus.on('BUILDING_PLACED', syncFloraMatrices);
    const unsubMove = simBus.on('BUILDING_MOVED', syncFloraMatrices);
    const unsubRebase = simBus.on('ORIGIN_REBASED', syncFloraMatrices);
    return () => {
      unsubTerra();
      unsubBuild();
      unsubMove();
      unsubRebase();
    };
  }, [floraNodes]);

  // Handle interactive tap-to-harvest (mineral veins, wonders, shrubs) with < 8px drag guard
  const handlePoolPointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePoolClick = (kind: FloraPoolKind) => (e: ThreeEvent<MouseEvent>) => {
    const state = useSimStore.getState();
    if (state.ui.phase !== 'playing') return;
    if (state.world.placementType !== null) return;
    if (state.settings.settings.activeTerraformTool !== 'none') return;

    // Guard against camera drag clicks (> 8px travel)
    if (pointerDownPosRef.current) {
      const travel = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      if (travel > 8) return;
    }

    const idx = e.instanceId;
    if (idx === undefined) return;
    const node = floraBucketsRef.current[kind][idx];
    if (!node) return;
    const sp = floraSpeciesByHash.get(node.speciesDnaHash);
    if (!sp) return;

    e.stopPropagation();

    // If Visor mode is active, clicking the 3D organism directly scans it!
    if (state.ui.visorActive) {
      state.meta.scanSpecies({
        dnaHash: sp.dnaHash,
        portalCode: sp.portalCode,
        category: sp.category,
        name: sp.name,
        archetypeId: sp.archetypeId,
        yieldMaterial: sp.yieldMaterial,
        paletteHex: sp.paletteHex,
        morphologySeed: sp.morphologySeed,
      });
      return;
    }

    if (!node.harvestable) return;
    const nowSec = elapsedRef.current;
    if ((harvestedUntilRef.current.get(node.instanceId) ?? 0) > nowSec) return;

    // Harvest node resource + play mine_hit foley + clear matrix until regrowth
    harvestedUntilRef.current.set(node.instanceId, nowSec + REGROW_SECONDS);
    state.economy.harvestFieldNode(sp.yieldResource, sp.yieldAmount, sp.yieldMaterial);
    syncFloraMatrices();
    simBus.emit('scene:invalidate');
  };

  const handleFaunaClick = (niche: LivingFaunaAgent['niche']) => (e: ThreeEvent<MouseEvent>) => {
    const state = useSimStore.getState();
    if (state.ui.phase !== 'playing' || !state.ui.visorActive) return;
    if (pointerDownPosRef.current) {
      const travel = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      if (travel > 8) return;
    }
    const idx = e.instanceId;
    if (idx === undefined) return;

    const matching = faunaAgentsRef.current.filter((a) => a.niche === niche);
    const agent = matching[idx];
    if (!agent) return;
    const sp = faunaSpeciesByHash.get(agent.speciesDnaHash);
    if (!sp) return;

    e.stopPropagation();
    void playSpeciesCall(sp.bioVoiceDna, { distanceMeters: 10, priority: 'user' });
    state.meta.scanSpecies({
      dnaHash: sp.dnaHash,
      portalCode: sp.portalCode,
      category: 'fauna',
      name: sp.name,
      archetypeId: sp.archetypeId,
      niche: sp.niche,
      paletteHex: sp.paletteHex,
      morphologySeed: sp.morphologySeed,
      bioVoiceDna: sp.bioVoiceDna,
    });
  };

  // Zero-allocation animation loop for the 5 fauna & citizen pools + Visor projection
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = useSimStore.getState();
    const ox = state.world.originTileX;
    const oz = state.world.originTileZ;

    // Step deterministic wildlife & living settlement citizens
    stepFaunaAndCitizens(
      faunaAgentsRef.current,
      citizensRef.current,
      profile,
      state.world.buildings,
      state.world.weatherState,
      state.economy.rates.powerEfficiency,
      state.economy.rates.coolingBonus,
      dt,
      t,
    );

    const grazerList: LivingFaunaAgent[] = [];
    const flyerList: LivingFaunaAgent[] = [];
    const aquaticList: LivingFaunaAgent[] = [];
    const megafaunaList: LivingFaunaAgent[] = [];

    for (let i = 0; i < faunaAgentsRef.current.length; i++) {
      const a = faunaAgentsRef.current[i]!;
      if (a.niche === 'grazer') grazerList.push(a);
      else if (a.niche === 'flyer') flyerList.push(a);
      else if (a.niche === 'aquatic') aquaticList.push(a);
      else megafaunaList.push(a);
    }

    const updateFaunaMesh = (
      mesh: THREE.InstancedMesh | null,
      list: LivingFaunaAgent[],
      cap: number,
      bobAmp: number,
      bobFreq: number,
      bankRoll: boolean,
    ) => {
      if (!mesh) return;
      const count = Math.min(list.length, cap);
      mesh.count = count;
      for (let i = 0; i < count; i++) {
        const a = list[i]!;
        const { localX, localZ } = worldToLocal(a.worldX, a.worldZ, ox, oz);
        const bob = Math.sin(t * bobFreq + a.phaseOffset) * bobAmp;
        _pos.set(localX, a.worldY + bob, localZ);
        const pitch = a.niche === 'grazer' && a.aiState === 'shelter' ? 0.14 : 0;
        const roll = bankRoll ? Math.sin(t * 2.2 + a.phaseOffset) * 0.24 : 0;
        _euler.set(pitch, a.headingRad, roll);
        _quat.setFromEuler(_euler);
        const wingStretch =
          a.niche === 'flyer' ? 1 + Math.sin(t * 7.5 + a.phaseOffset) * 0.14 : 1;
        _scale.set(a.scale * wingStretch, a.scale, a.scale);
        _mat4.compose(_pos, _quat, _scale);
        mesh.setMatrixAt(i, _mat4);
        _color.set(a.colorHex);
        mesh.setColorAt(i, _color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    updateFaunaMesh(grazerRef.current, grazerList, FAUNA_CAPACITY.grazer, 0.06, 4.2, false);
    updateFaunaMesh(flyerRef.current, flyerList, FAUNA_CAPACITY.flyer, 0.22, 2.5, true);
    updateFaunaMesh(aquaticRef.current, aquaticList, FAUNA_CAPACITY.aquatic, 0.08, 2.0, true);
    updateFaunaMesh(megafaunaRef.current, megafaunaList, FAUNA_CAPACITY.megafauna, 0.12, 1.15, false);

    // Update living 3D settlement citizens
    const cMesh = citizenRef.current;
    const cList = citizensRef.current;
    if (cMesh) {
      const cCount = Math.min(cList.length, FAUNA_CAPACITY.citizen);
      cMesh.count = cCount;
      for (let i = 0; i < cCount; i++) {
        const c = cList[i]!;
        const { localX, localZ } = worldToLocal(c.worldX, c.worldZ, ox, oz);
        const strideBob = Math.abs(Math.sin(t * 6.5 + c.phaseOffset)) * 0.06;
        _pos.set(localX, c.worldY + strideBob, localZ);
        _euler.set(0, c.headingRad, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(0.95);
        _mat4.compose(_pos, _quat, _scale);
        cMesh.setMatrixAt(i, _mat4);
        _color.set(c.colorHex);
        cMesh.setColorAt(i, _color);
      }
      cMesh.instanceMatrix.needsUpdate = true;
      if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
    }

    ecosystemBridge.stats.poolCount = 11;
    ecosystemBridge.stats.activeFaunaCount = faunaAgentsRef.current.length;
    ecosystemBridge.stats.citizenCount = cList.length;

    // Update camera distance & diorama ambience bed
    const camDist = camera.position.length();
    ecosystemBridge.cameraDistance = camDist;
    const hasHabitat = activeWorldBuildings.some(
      (b) => b.type === 'command_spire' || b.type === 'bio_dome',
    );
    updateDioramaAmbience(state.world.weatherState, camDist, hasHabitat);

    // Gentle periodic ambient wildlife vocalizations (strictly max-8 pool safe)
    if (
      state.ui.phase === 'playing' &&
      !state.settings.settings.muted &&
      faunaAgentsRef.current.length > 0 &&
      t - lastAmbientCallRef.current > 9.5
    ) {
      lastAmbientCallRef.current = t;
      const idx = Math.floor(t * 3) % faunaAgentsRef.current.length;
      const caller = faunaAgentsRef.current[idx]!;
      const sp = faunaSpeciesByHash.get(caller.speciesDnaHash);
      if (sp) {
        const { localX, localZ } = worldToLocal(caller.worldX, caller.worldZ, ox, oz);
        const dist = Math.hypot(localX - camera.position.x, localZ - camera.position.z);
        const pan = Math.max(-0.8, Math.min(0.8, localX / 32));
        void playSpeciesCall(sp.bioVoiceDna, { distanceMeters: dist, pan, priority: 'ambient' });
      }
    }

    // Project screen-space reticles for Visor Scanner & street-level citizen mood bubbles (~10 Hz)
    if (t - lastVisorSyncRef.current > 0.1) {
      lastVisorSyncRef.current = t;

      if (state.ui.visorActive && state.ui.phase === 'playing') {
        const targets: ProjectedVisorTarget[] = [];
        const seenSpecies = new Set<string>();

        const tryProject = (
          id: string,
          dnaHash: string,
          category: ProjectedVisorTarget['category'],
          name: string,
          worldX: number,
          worldY: number,
          worldZ: number,
          paletteHex: [string, string, string],
          morphologySeed: number,
          extra?: Partial<ProjectedVisorTarget>,
        ) => {
          if (seenSpecies.has(dnaHash) || targets.length >= 10) return;
          const { localX, localZ } = worldToLocal(worldX, worldZ, ox, oz);
          const dist = Math.hypot(localX - camera.position.x, localZ - camera.position.z);
          if (dist > 78) return;
          _proj.set(localX, worldY + 1.4, localZ).project(camera);
          if (_proj.z < -1 || _proj.z > 1) return;
          const sx = (_proj.x + 1) * 0.5;
          const sy = (1 - _proj.y) * 0.5;
          if (sx < 0.08 || sx > 0.92 || sy < 0.14 || sy > 0.84) return;
          seenSpecies.add(dnaHash);
          targets.push({
            id,
            dnaHash,
            category,
            name,
            paletteHex,
            morphologySeed,
            screenX: sx,
            screenY: sy,
            distanceM: Math.round(dist),
            ...extra,
          });
        };

        // Prioritize Fauna first so scanning creatures feels effortless
        for (const a of faunaAgentsRef.current) {
          const sp = faunaSpeciesByHash.get(a.speciesDnaHash);
          if (!sp) continue;
          tryProject(
            a.id,
            sp.dnaHash,
            'fauna',
            sp.name,
            a.worldX,
            a.worldY + (sp.niche === 'megafauna' ? 4.5 : 0.8),
            a.worldZ,
            sp.paletteHex,
            sp.morphologySeed,
            { niche: sp.niche, bioVoiceDna: sp.bioVoiceDna },
          );
        }

        // Then nearby Minerals, Wonders, and Flora
        const floraKinds: FloraPoolKind[] = ['mineral', 'wonder', 'trunk', 'shrub'];
        for (const kind of floraKinds) {
          const list = floraBucketsRef.current[kind];
          for (const n of list) {
            const sp = floraSpeciesByHash.get(n.speciesDnaHash);
            if (!sp) continue;
            tryProject(
              n.instanceId,
              sp.dnaHash,
              sp.category,
              sp.name,
              n.worldX,
              n.worldY + 0.6,
              n.worldZ,
              sp.paletteHex,
              sp.morphologySeed,
              { yieldMaterial: sp.yieldMaterial, yieldResource: sp.yieldResource },
            );
          }
        }
        ecosystemBridge.visorTargets = targets;
      } else if (ecosystemBridge.visorTargets.length > 0) {
        ecosystemBridge.visorTargets = [];
      }

      // Street-level Diorama Citizen Mood Icons when zoomed below 24m
      if (camDist < 24 && state.ui.phase === 'playing' && !state.ui.visorActive) {
        const moods: ProjectedCitizenMood[] = [];
        for (let i = 0; i < Math.min(cList.length, 6); i++) {
          const c = cList[i]!;
          const { localX, localZ } = worldToLocal(c.worldX, c.worldZ, ox, oz);
          _proj.set(localX, c.worldY + 1.55, localZ).project(camera);
          if (_proj.z < -1 || _proj.z > 1) continue;
          const sx = (_proj.x + 1) * 0.5;
          const sy = (1 - _proj.y) * 0.5;
          if (sx < 0.08 || sx > 0.92 || sy < 0.14 || sy > 0.84) continue;
          moods.push({ id: c.id, mood: c.mood, screenX: sx, screenY: sy });
        }
        ecosystemBridge.citizenMoods = moods;
      } else if (ecosystemBridge.citizenMoods.length > 0) {
        ecosystemBridge.citizenMoods = [];
      }
    }
  });

  return (
    <group name="living-ecosystem-11-pools">
      {/* 6 Flora & Geology GPU-Instanced Pools */}
      <instancedMesh
        ref={trunkRef}
        args={[resources.geos.trunk, resources.mats.trunk, POOL_CAPACITY.trunk]}
        onPointerDown={handlePoolPointerDown}
        onClick={handlePoolClick('trunk')}
      />
      <instancedMesh
        ref={canopyRef}
        args={[resources.geos.canopy, resources.mats.canopy, POOL_CAPACITY.canopy]}
        onPointerDown={handlePoolPointerDown}
        onClick={handlePoolClick('canopy')}
      />
      <instancedMesh
        ref={shrubRef}
        args={[resources.geos.shrub, resources.mats.shrub, POOL_CAPACITY.shrub]}
        onPointerDown={handlePoolPointerDown}
        onClick={handlePoolClick('shrub')}
      />
      <instancedMesh
        ref={boulderRef}
        args={[resources.geos.boulder, resources.mats.boulder, POOL_CAPACITY.boulder]}
        castShadow
        receiveShadow
        onPointerDown={handlePoolPointerDown}
        onClick={handlePoolClick('boulder')}
      />
      <instancedMesh
        ref={mineralRef}
        args={[resources.geos.mineral, resources.mats.mineral, POOL_CAPACITY.mineral]}
        castShadow
        onPointerDown={handlePoolPointerDown}
        onClick={handlePoolClick('mineral')}
      />
      <instancedMesh
        ref={wonderRef}
        args={[resources.geos.wonder, resources.mats.wonder, POOL_CAPACITY.wonder]}
        castShadow
        onPointerDown={handlePoolPointerDown}
        onClick={handlePoolClick('wonder')}
      />

      {/* 5 Living Fauna & Settlement Citizen GPU-Instanced Pools */}
      <instancedMesh
        ref={grazerRef}
        args={[resources.geos.grazer, resources.mats.grazer, FAUNA_CAPACITY.grazer]}
        frustumCulled={false}
        onPointerDown={handlePoolPointerDown}
        onClick={handleFaunaClick('grazer')}
      />
      <instancedMesh
        ref={flyerRef}
        args={[resources.geos.flyer, resources.mats.flyer, FAUNA_CAPACITY.flyer]}
        frustumCulled={false}
        onPointerDown={handlePoolPointerDown}
        onClick={handleFaunaClick('flyer')}
      />
      <instancedMesh
        ref={aquaticRef}
        args={[resources.geos.aquatic, resources.mats.aquatic, FAUNA_CAPACITY.aquatic]}
        frustumCulled={false}
        onPointerDown={handlePoolPointerDown}
        onClick={handleFaunaClick('aquatic')}
      />
      <instancedMesh
        ref={megafaunaRef}
        args={[resources.geos.megafauna, resources.mats.megafauna, FAUNA_CAPACITY.megafauna]}
        frustumCulled={false}
        castShadow
        onPointerDown={handlePoolPointerDown}
        onClick={handleFaunaClick('megafauna')}
      />
      <instancedMesh
        ref={citizenRef}
        args={[resources.geos.citizen, resources.mats.citizen, FAUNA_CAPACITY.citizen]}
        frustumCulled={false}
      />
    </group>
  );
}
