import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeObject3D } from '../engine/gpuDispose';
import { useSimStore } from '../store/useSimStore';
import {
  EXOCRAFT_SPECS,
  STARSHIP_PALETTES,
  clampExocraftPosition,
} from '../systems/fleetEngine';
import type { StarshipClass } from '../types/simContract';
import { resolvePlanetProfile } from '../universe/archetypes';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';
import { normalizeForBatchedMesh } from './kitbashGeometryLib';

export interface FleetRendererStats {
  drawCalls: number;
  triangles: number;
  renderedCrafts: number;
}

const fleetStatsRef: FleetRendererStats = {
  drawCalls: 3,
  triangles: 0,
  renderedCrafts: 0,
};

export function getFleetRendererStats(): FleetRendererStats {
  return { ...fleetStatsRef };
}

// Pre-allocated scratch math (zero per-frame GC churn)
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

interface FleetBatchSet {
  hullBatch: THREE.BatchedMesh;
  wingBatch: THREE.BatchedMesh;
  glowBatch: THREE.BatchedMesh;
  hullGeos: Record<string, number>;
  wingGeos: Record<string, number>;
  glowGeos: Record<string, number>;
  geoTris: Record<string, number>;
  geometriesToDispose: THREE.BufferGeometry[];
}

function triCount(g: THREE.BufferGeometry): number {
  return g.index ? Math.floor(g.index.count / 3) : Math.floor(g.getAttribute('position').count / 3);
}

function createFleetBatches(): FleetBatchSet {
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const geoTris: Record<string, number> = {};

  const reg = (key: string, raw: THREE.BufferGeometry) => {
    const g = normalizeForBatchedMesh(raw);
    geometriesToDispose.push(g);
    geoTris[key] = triCount(g);
    return g;
  };

  // Hull geometries (strictly low-poly, crisp cosmic silhouettes)
  const hullDefs: Record<string, THREE.BufferGeometry> = {
    ship_fighter: reg('ship_fighter', new THREE.ConeGeometry(0.95, 4.2, 6).rotateX(Math.PI / 2)),
    ship_hauler: reg('ship_hauler', new THREE.BoxGeometry(2.1, 1.35, 3.8)),
    ship_explorer: reg('ship_explorer', new THREE.CapsuleGeometry(0.95, 1.8, 4, 8).rotateX(Math.PI / 2)),
    ship_shuttle: reg('ship_shuttle', new THREE.BoxGeometry(1.7, 1.0, 3.1)),
    ship_solar: reg('ship_solar', new THREE.CylinderGeometry(0.32, 0.72, 4.4, 8).rotateX(Math.PI / 2)),
    ship_living: reg('ship_living', new THREE.IcosahedronGeometry(1.35, 1)),
    corv_module: reg('corv_module', new THREE.BoxGeometry(1.6, 0.95, 1.8)),
    exo_chassis: reg('exo_chassis', new THREE.BoxGeometry(1.45, 0.65, 2.2)),
    exo_sub: reg('exo_sub', new THREE.CapsuleGeometry(0.65, 1.5, 4, 10).rotateX(Math.PI / 2)),
    freighter_spine: reg('freighter_spine', new THREE.BoxGeometry(4.4, 2.2, 16.5)),
    frigate_hull: reg('frigate_hull', new THREE.ConeGeometry(1.1, 4.5, 5).rotateX(Math.PI / 2)),
  };

  // Wing / Wheel / Pod geometries
  const wingDefs: Record<string, THREE.BufferGeometry> = {
    delta_wing: reg('delta_wing', new THREE.BoxGeometry(4.4, 0.16, 1.65)),
    hauler_pod: reg('hauler_pod', new THREE.CylinderGeometry(0.62, 0.62, 2.4, 8).rotateX(Math.PI / 2)),
    tail_fin: reg('tail_fin', new THREE.BoxGeometry(0.16, 1.35, 1.25)),
    solar_sail: reg('solar_sail', new THREE.CylinderGeometry(1.15, 1.15, 0.08, 6).rotateZ(Math.PI / 2)),
    exo_wheel: reg('exo_wheel', new THREE.CylinderGeometry(0.42, 0.42, 0.34, 10).rotateZ(Math.PI / 2)),
    hover_skirt: reg('hover_skirt', new THREE.TorusGeometry(0.95, 0.22, 6, 12).rotateX(Math.PI / 2)),
    freighter_wing: reg('freighter_wing', new THREE.BoxGeometry(11.5, 0.75, 5.2)),
  };

  // Cockpit glass / Thruster / Glow accent geometries
  const glowDefs: Record<string, THREE.BufferGeometry> = {
    canopy: reg('canopy', new THREE.SphereGeometry(0.68, 10, 8)),
    thruster: reg('thruster', new THREE.CylinderGeometry(0.32, 0.42, 0.65, 8).rotateX(Math.PI / 2)),
    beacon: reg('beacon', new THREE.OctahedronGeometry(0.45, 0)),
  };

  const countVertsIndices = (defs: Record<string, THREE.BufferGeometry>) => {
    let v = 0;
    let i = 0;
    for (const g of Object.values(defs)) {
      v += g.getAttribute('position').count;
      i += g.index!.count;
    }
    return { v: v + 32, i: i + 64 };
  };

  const hullBudget = countVertsIndices(hullDefs);
  const wingBudget = countVertsIndices(wingDefs);
  const glowBudget = countVertsIndices(glowDefs);

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.58,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.48,
    metalness: 0.45,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.18,
    metalness: 0.25,
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.55,
  });

  const hullBatch = new THREE.BatchedMesh(48, hullBudget.v, hullBudget.i, hullMat);
  const wingBatch = new THREE.BatchedMesh(64, wingBudget.v, wingBudget.i, wingMat);
  const glowBatch = new THREE.BatchedMesh(48, glowBudget.v, glowBudget.i, glowMat);

  hullBatch.frustumCulled = false;
  wingBatch.frustumCulled = false;
  glowBatch.frustumCulled = false;
  hullBatch.castShadow = false;
  hullBatch.receiveShadow = true;

  const hullGeos: Record<string, number> = {};
  for (const [k, g] of Object.entries(hullDefs)) {
    hullGeos[k] = hullBatch.addGeometry(g);
  }
  const wingGeos: Record<string, number> = {};
  for (const [k, g] of Object.entries(wingDefs)) {
    wingGeos[k] = wingBatch.addGeometry(g);
  }
  const glowGeos: Record<string, number> = {};
  for (const [k, g] of Object.entries(glowDefs)) {
    glowGeos[k] = glowBatch.addGeometry(g);
  }

  return {
    hullBatch,
    wingBatch,
    glowBatch,
    hullGeos,
    wingGeos,
    glowGeos,
    geoTris,
    geometriesToDispose,
  };
}

function shipHullKey(shipClass: StarshipClass): string {
  switch (shipClass) {
    case 'fighter':
      return 'ship_fighter';
    case 'hauler':
      return 'ship_hauler';
    case 'explorer':
      return 'ship_explorer';
    case 'shuttle':
      return 'ship_shuttle';
    case 'solar_sail':
      return 'ship_solar';
    case 'exotic_living':
      return 'ship_living';
  }
}

/**
 * Renders active Starship, 8-slot Modular Corvette, orbiting Capital Freighter + escort Frigates,
 * active Planetary Exocraft (with interactive WASD/Arrow driving), and Signal Extractor Pulse Ring
 * in strictly <= 5 draw calls and <= 7,800 triangles.
 */
export function FleetAndExocraftRenderer() {
  const starships = useSimStore((s) => s.fleet.starships);
  const activeStarshipId = useSimStore((s) => s.fleet.activeStarshipId);
  const corvette = useSimStore((s) => s.fleet.corvette);
  const freighter = useSimStore((s) => s.fleet.freighter);
  const activeExocraft = useSimStore((s) => s.fleet.activeExocraft);
  const exocraftPos = useSimStore((s) => s.fleet.exocraftPos);
  const exocraftDriving = useSimStore((s) => s.fleet.exocraftDriving);
  const pulseFxAtMs = useSimStore((s) => s.fleet.pulseFxAtMs);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);
  const cameraFocusWorld = useSimStore((s) => s.world.cameraFocusWorld);
  const driveExocraftStep = useSimStore((s) => s.fleet.driveExocraftStep);

  const batches = useMemo(() => createFleetBatches(), []);
  const pulseRef = useRef<THREE.Mesh>(null);
  const timerRef = useRef<THREE.Timer | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const driveAccumRef = useRef(0);

  // Dispose BatchedMeshes & source geometries strictly on unmount
  useEffect(() => {
    timerRef.current = new THREE.Timer();
    return () => {
      for (const g of batches.geometriesToDispose) {
        g.dispose();
      }
      disposeObject3D(batches.hullBatch);
      disposeObject3D(batches.wingBatch);
      disposeObject3D(batches.glowBatch);
    };
  }, [batches]);

  // Listen to WASD / Arrow keys when actively driving an Exocraft
  useEffect(() => {
    if (!exocraftDriving) {
      keysRef.current.clear();
      return;
    }
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysRef.current.clear();
    };
  }, [exocraftDriving]);

  const activeShip = useMemo(
    () => starships.find((sh) => sh.id === activeStarshipId) ?? starships[0],
    [starships, activeStarshipId],
  );

  // Allocate a fixed reusable pool of instance IDs per geometry key on mount so updates are O(1) zero-allocation
  const poolRef = useRef<{
    // Starship (1 active + 1 NPC)
    shipHullIds: Record<string, number>;
    shipWingId: number;
    shipFinId: number;
    shipSailLId: number;
    shipSailRId: number;
    shipCanopyId: number;
    shipThrustId: number;
    // Corvette (up to 6 hull slots, 2 wing slots, 2 glow slots)
    corvHullIds: number[];
    corvWingIds: number[];
    corvGlowIds: number[];
    // Freighter + 3 escort frigates
    freighterSpineId: number;
    freighterWingId: number;
    freighterGlowId: number;
    frigateIds: number[];
    // Exocraft (chassis or sub + 4 wheels or hover skirt + canopy)
    exoChassisId: number;
    exoSubId: number;
    exoWheelIds: number[];
    exoSkirtId: number;
    exoCanopyId: number;
    // Visiting NPC ship
    npcHullId: number;
    npcWingId: number;
    npcGlowId: number;
  } | null>(null);

  useEffect(() => {
    const { hullBatch, wingBatch, glowBatch, hullGeos, wingGeos, glowGeos } = batches;
    const shipHullIds: Record<string, number> = {};
    for (const k of ['ship_fighter', 'ship_hauler', 'ship_explorer', 'ship_shuttle', 'ship_solar', 'ship_living']) {
      shipHullIds[k] = hullBatch.addInstance(hullGeos[k]!);
    }

    const corvHullIds = Array.from({ length: 5 }, () => hullBatch.addInstance(hullGeos['corv_module']!));
    const corvWingIds = Array.from({ length: 2 }, () => wingBatch.addInstance(wingGeos['delta_wing']!));
    const corvGlowIds = Array.from({ length: 2 }, () => glowBatch.addInstance(glowGeos['thruster']!));

    const freighterSpineId = hullBatch.addInstance(hullGeos['freighter_spine']!);
    const freighterWingId = wingBatch.addInstance(wingGeos['freighter_wing']!);
    const freighterGlowId = glowBatch.addInstance(glowGeos['beacon']!);
    const frigateIds = Array.from({ length: 3 }, () => hullBatch.addInstance(hullGeos['frigate_hull']!));

    const exoChassisId = hullBatch.addInstance(hullGeos['exo_chassis']!);
    const exoSubId = hullBatch.addInstance(hullGeos['exo_sub']!);
    const exoWheelIds = Array.from({ length: 4 }, () => wingBatch.addInstance(wingGeos['exo_wheel']!));
    const exoSkirtId = wingBatch.addInstance(wingGeos['hover_skirt']!);
    const exoCanopyId = glowBatch.addInstance(glowGeos['canopy']!);

    const npcHullId = hullBatch.addInstance(hullGeos['ship_fighter']!);
    const npcWingId = wingBatch.addInstance(wingGeos['delta_wing']!);
    const npcGlowId = glowBatch.addInstance(glowGeos['thruster']!);

    poolRef.current = {
      shipHullIds,
      shipWingId: wingBatch.addInstance(wingGeos['delta_wing']!),
      shipFinId: wingBatch.addInstance(wingGeos['tail_fin']!),
      shipSailLId: wingBatch.addInstance(wingGeos['solar_sail']!),
      shipSailRId: wingBatch.addInstance(wingGeos['solar_sail']!),
      shipCanopyId: glowBatch.addInstance(glowGeos['canopy']!),
      shipThrustId: glowBatch.addInstance(glowGeos['thruster']!),
      corvHullIds,
      corvWingIds,
      corvGlowIds,
      freighterSpineId,
      freighterWingId,
      freighterGlowId,
      frigateIds,
      exoChassisId,
      exoSubId,
      exoWheelIds,
      exoSkirtId,
      exoCanopyId,
      npcHullId,
      npcWingId,
      npcGlowId,
    };
  }, [batches]);

  const setInst = (
    batch: THREE.BatchedMesh,
    id: number,
    visible: boolean,
    x: number,
    y: number,
    z: number,
    rotY: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
    rotX = 0,
    rotZ = 0,
  ) => {
    batch.setVisibleAt(id, visible);
    if (!visible) return;
    _pos.set(x, y, z);
    _euler.set(rotX, rotY, rotZ);
    _quat.setFromEuler(_euler);
    _scale.set(sx, sy, sz);
    _mat.compose(_pos, _quat, _scale);
    batch.setMatrixAt(id, _mat);
    _color.set(hex);
    batch.setColorAt(id, _color);
  };

  useFrame(() => {
    const pool = poolRef.current;
    if (!pool) return;

    timerRef.current?.update();
    const dt = timerRef.current ? Math.min(timerRef.current.getDelta(), 0.1) : 0.016;
    const elapsed = timerRef.current ? timerRef.current.getElapsed() : 0;

    // Interactive Exocraft drive when exocraftDriving === true
    if (exocraftDriving && activeExocraft) {
      const keys = keysRef.current;
      let fwd = 0;
      let turn = 0;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 0.7;
      if (keys.has('a') || keys.has('arrowleft')) turn += 1;
      if (keys.has('d') || keys.has('arrowright')) turn -= 1;
      if (fwd !== 0 || turn !== 0) {
        driveAccumRef.current += dt;
        if (driveAccumRef.current >= 0.06) {
          const stepDt = driveAccumRef.current;
          driveAccumRef.current = 0;
          driveExocraftStep(fwd, turn, stepDt);
        }
      }
    }

    const { hullBatch, wingBatch, glowBatch, geoTris } = batches;
    const profile = resolvePlanetProfile(activePortalCode);
    let visibleTris = 0;
    let renderedCrafts = 0;

    // 1. Active Starship landed on Colony Landing Apron (world: 12, -10)
    const shipWorldX = 12;
    const shipWorldZ = -10;
    const shipGround = sampleWorldSurface(shipWorldX, shipWorldZ, profile).height;
    const shipLoc = worldToLocal(shipWorldX, shipWorldZ, originTileX, originTileZ);
    const shipY = Math.max(0.25, shipGround) + 0.95;

    if (activeShip) {
      renderedCrafts += 1;
      const palette = STARSHIP_PALETTES[activeShip.dna.paletteIdx % STARSHIP_PALETTES.length]!;
      const activeKey = shipHullKey(activeShip.dna.shipClass);
      const shipRotY = -0.65;

      for (const [k, id] of Object.entries(pool.shipHullIds)) {
        const show = k === activeKey;
        setInst(hullBatch, id, show, shipLoc.localX, shipY, shipLoc.localZ, shipRotY, 1, 1, 1, palette[0]);
        if (show) visibleTris += geoTris[k] ?? 0;
      }

      const wingSpread = 0.85 + (activeShip.dna.wingIdx % 5) * 0.14;
      setInst(
        wingBatch,
        pool.shipWingId,
        true,
        shipLoc.localX,
        shipY - 0.08,
        shipLoc.localZ,
        shipRotY,
        wingSpread,
        1,
        1,
        palette[1],
      );
      visibleTris += geoTris['delta_wing'] ?? 0;

      setInst(
        wingBatch,
        pool.shipFinId,
        activeShip.dna.finIdx % 3 !== 0,
        shipLoc.localX - Math.sin(shipRotY) * 1.1,
        shipY + 0.65,
        shipLoc.localZ - Math.cos(shipRotY) * 1.1,
        shipRotY,
        1,
        0.9 + (activeShip.dna.finIdx % 4) * 0.15,
        1,
        palette[2],
      );
      if (activeShip.dna.finIdx % 3 !== 0) visibleTris += geoTris['tail_fin'] ?? 0;

      const isSolar = activeShip.dna.shipClass === 'solar_sail';
      setInst(
        wingBatch,
        pool.shipSailLId,
        isSolar,
        shipLoc.localX + Math.cos(shipRotY) * 2.5,
        shipY + 0.1,
        shipLoc.localZ - Math.sin(shipRotY) * 2.5,
        shipRotY,
        1,
        1,
        1,
        palette[2],
      );
      setInst(
        wingBatch,
        pool.shipSailRId,
        isSolar,
        shipLoc.localX - Math.cos(shipRotY) * 2.5,
        shipY + 0.1,
        shipLoc.localZ + Math.sin(shipRotY) * 2.5,
        shipRotY,
        1,
        1,
        1,
        palette[2],
      );
      if (isSolar) visibleTris += (geoTris['solar_sail'] ?? 0) * 2;

      setInst(
        glowBatch,
        pool.shipCanopyId,
        true,
        shipLoc.localX + Math.sin(shipRotY) * 0.6,
        shipY + 0.45,
        shipLoc.localZ + Math.cos(shipRotY) * 0.6,
        shipRotY,
        0.85,
        0.65,
        1.15,
        '#7dd3fc',
      );
      setInst(
        glowBatch,
        pool.shipThrustId,
        true,
        shipLoc.localX - Math.sin(shipRotY) * 1.8,
        shipY,
        shipLoc.localZ - Math.cos(shipRotY) * 1.8,
        shipRotY,
        1,
        1,
        1,
        palette[2],
      );
      visibleTris += (geoTris['canopy'] ?? 0) + (geoTris['thruster'] ?? 0);
    }

    // 2. 8-Slot Modular Corvette parked at Auxiliary Pad (world: -14, -12)
    const corvWorldX = -14;
    const corvWorldZ = -12;
    const corvGround = sampleWorldSurface(corvWorldX, corvWorldZ, profile).height;
    const corvLoc = worldToLocal(corvWorldX, corvWorldZ, originTileX, originTileZ);
    const corvY = Math.max(0.25, corvGround) + 1.1;
    renderedCrafts += 1;

    const corvHullSlots: { slotType: string; dz: number; dy: number; sx: number }[] = [
      { slotType: 'cockpit', dz: 2.2, dy: 0.1, sx: 0.85 },
      { slotType: 'hab_bay', dz: 0.4, dy: 0.15, sx: 1.15 },
      { slotType: 'reactor', dz: -1.4, dy: 0.1, sx: 1.0 },
      { slotType: 'shield_core', dz: 0.4, dy: 0.85, sx: 0.72 },
      { slotType: 'cargo_pod', dz: -0.5, dy: -0.25, sx: 1.25 },
    ];
    for (let i = 0; i < corvHullSlots.length; i++) {
      const cfg = corvHullSlots[i]!;
      const mod = corvette.modules.find((m) => m.slotType === cfg.slotType);
      setInst(
        hullBatch,
        pool.corvHullIds[i]!,
        Boolean(mod),
        corvLoc.localX,
        corvY + cfg.dy,
        corvLoc.localZ + cfg.dz,
        0.35,
        cfg.sx * (1 + (mod?.variantIdx ?? 0) * 0.08),
        1,
        1,
        mod?.tintHex ?? '#e2e8f0',
      );
      if (mod) visibleTris += geoTris['corv_module'] ?? 0;
    }

    const wingL = corvette.modules.find((m) => m.slotType === 'wing_left');
    const wingR = corvette.modules.find((m) => m.slotType === 'wing_right');
    setInst(
      wingBatch,
      pool.corvWingIds[0]!,
      Boolean(wingL),
      corvLoc.localX - 2.0,
      corvY,
      corvLoc.localZ - 0.3,
      0.35,
      0.65,
      1.2,
      1.2,
      wingL?.tintHex ?? '#38bdf8',
    );
    setInst(
      wingBatch,
      pool.corvWingIds[1]!,
      Boolean(wingR),
      corvLoc.localX + 2.0,
      corvY,
      corvLoc.localZ - 0.3,
      0.35,
      0.65,
      1.2,
      1.2,
      wingR?.tintHex ?? '#38bdf8',
    );
    if (wingL) visibleTris += geoTris['delta_wing'] ?? 0;
    if (wingR) visibleTris += geoTris['delta_wing'] ?? 0;

    const corvThruster = corvette.modules.find((m) => m.slotType === 'thruster');
    setInst(
      glowBatch,
      pool.corvGlowIds[0]!,
      Boolean(corvThruster),
      corvLoc.localX - 0.45,
      corvY,
      corvLoc.localZ - 2.5,
      0.35,
      1.1,
      1.1,
      1.2,
      corvThruster?.tintHex ?? '#fb923c',
    );
    setInst(
      glowBatch,
      pool.corvGlowIds[1]!,
      Boolean(corvThruster),
      corvLoc.localX + 0.45,
      corvY,
      corvLoc.localZ - 2.5,
      0.35,
      1.1,
      1.1,
      1.2,
      corvThruster?.tintHex ?? '#fb923c',
    );
    if (corvThruster) visibleTris += (geoTris['thruster'] ?? 0) * 2;

    // 3. Orbiting Capital Freighter & up to 3 Escort Frigates high overhead
    const orbitAng = elapsed * 0.06;
    const fX = Math.cos(orbitAng) * 32;
    const fZ = Math.sin(orbitAng) * 32;
    const fY = 36;
    const fHeading = -orbitAng;
    const showFreighter = freighter.owned;
    if (showFreighter) renderedCrafts += 1;

    setInst(hullBatch, pool.freighterSpineId, showFreighter, fX, fY, fZ, fHeading, 1, 1, 1, '#cbd5e1');
    setInst(wingBatch, pool.freighterWingId, showFreighter, fX, fY - 0.3, fZ, fHeading, 1, 1, 1, '#475569');
    setInst(glowBatch, pool.freighterGlowId, showFreighter, fX, fY + 1.4, fZ, fHeading, 1.8, 0.9, 2.4, '#38bdf8');
    if (showFreighter) {
      visibleTris +=
        (geoTris['freighter_spine'] ?? 0) +
        (geoTris['freighter_wing'] ?? 0) +
        (geoTris['beacon'] ?? 0);
    }

    const visibleFrigates = Math.min(3, freighter.frigates.length);
    for (let i = 0; i < 3; i++) {
      const show = showFreighter && i < visibleFrigates;
      const offsetAng = orbitAng + (i - 1) * 0.28;
      const rad = 32 + (i === 1 ? 8 : -7);
      setInst(
        hullBatch,
        pool.frigateIds[i]!,
        show,
        Math.cos(offsetAng) * rad,
        fY - 2.5 + i * 1.1,
        Math.sin(offsetAng) * rad,
        -offsetAng,
        1,
        1,
        1,
        i === 0 ? '#93c5fd' : i === 1 ? '#fde68a' : '#86efac',
      );
      if (show) {
        renderedCrafts += 1;
        visibleTris += geoTris['frigate_hull'] ?? 0;
      }
    }

    // 4. Active Planetary Exocraft (grounded via clampExocraftPosition + worldToLocal)
    if (activeExocraft) {
      renderedCrafts += 1;
      const spec = EXOCRAFT_SPECS[activeExocraft];
      const clamped = clampExocraftPosition(
        activeExocraft,
        activePortalCode,
        exocraftPos.worldX,
        exocraftPos.worldZ,
      );
      const exoLoc = worldToLocal(clamped.worldX, clamped.worldZ, originTileX, originTileZ);
      const h = exocraftPos.headingRad;
      const isSub = activeExocraft === 'nautilon';
      const isHover = activeExocraft === 'nomad';
      const isHeavy = activeExocraft === 'colossus';
      const isBike = activeExocraft === 'pilgrim';
      const chassisScaleX = isHeavy ? 1.45 : isBike ? 0.62 : 1.0;
      const chassisScaleZ = isHeavy ? 1.35 : isBike ? 1.15 : 1.0;
      const bodyY = clamped.worldY + (isSub ? 0.1 : isHover ? 0.32 : 0.56);

      setInst(
        hullBatch,
        pool.exoChassisId,
        !isSub,
        exoLoc.localX,
        bodyY,
        exoLoc.localZ,
        h,
        chassisScaleX,
        isHeavy ? 1.35 : 1.0,
        chassisScaleZ,
        spec.accentHex,
      );
      setInst(
        hullBatch,
        pool.exoSubId,
        isSub,
        exoLoc.localX,
        bodyY,
        exoLoc.localZ,
        h,
        1,
        1,
        1,
        spec.accentHex,
      );
      visibleTris += isSub ? (geoTris['exo_sub'] ?? 0) : (geoTris['exo_chassis'] ?? 0);

      // Wheels (Roamer/Colossus/Pilgrim) or Hover Skirt (Nomad)
      const showWheels = !isSub && !isHover;
      const wheelOffsets: [number, number][] = isBike
        ? [
            [0, 0.85],
            [0, -0.85],
            [0, 0.85],
            [0, -0.85],
          ]
        : [
            [-0.85 * chassisScaleX, 0.78 * chassisScaleZ],
            [0.85 * chassisScaleX, 0.78 * chassisScaleZ],
            [-0.85 * chassisScaleX, -0.78 * chassisScaleZ],
            [0.85 * chassisScaleX, -0.78 * chassisScaleZ],
          ];
      for (let i = 0; i < 4; i++) {
        const showW = showWheels && (!isBike || i < 2);
        const [ox, oz] = wheelOffsets[i]!;
        const wx = exoLoc.localX + ox * Math.cos(h) + oz * Math.sin(h);
        const wz = exoLoc.localZ - ox * Math.sin(h) + oz * Math.cos(h);
        setInst(
          wingBatch,
          pool.exoWheelIds[i]!,
          showW,
          wx,
          clamped.worldY + 0.36,
          wz,
          h,
          isHeavy ? 1.3 : 1,
          isHeavy ? 1.3 : 1,
          isHeavy ? 1.3 : 1,
          '#1e293b',
        );
        if (showW) visibleTris += geoTris['exo_wheel'] ?? 0;
      }

      setInst(
        wingBatch,
        pool.exoSkirtId,
        isHover,
        exoLoc.localX,
        bodyY - 0.25,
        exoLoc.localZ,
        h,
        1.1,
        1,
        1.35,
        '#0f172a',
      );
      if (isHover) visibleTris += geoTris['hover_skirt'] ?? 0;

      setInst(
        glowBatch,
        pool.exoCanopyId,
        true,
        exoLoc.localX + Math.sin(h) * 0.25,
        bodyY + (isSub ? 0.15 : 0.42),
        exoLoc.localZ + Math.cos(h) * 0.25,
        h,
        0.72,
        0.55,
        0.92,
        '#bae6fd',
      );
      visibleTris += geoTris['canopy'] ?? 0;
    } else {
      setInst(hullBatch, pool.exoChassisId, false, 0, 0, 0, 0, 1, 1, 1, '#fff');
      setInst(hullBatch, pool.exoSubId, false, 0, 0, 0, 0, 1, 1, 1, '#fff');
      for (const wid of pool.exoWheelIds) setInst(wingBatch, wid, false, 0, 0, 0, 0, 1, 1, 1, '#fff');
      setInst(wingBatch, pool.exoSkirtId, false, 0, 0, 0, 0, 1, 1, 1, '#fff');
      setInst(glowBatch, pool.exoCanopyId, false, 0, 0, 0, 0, 1, 1, 1, '#fff');
    }

    // 5. Visiting NPC trader ship cruising gracefully overhead
    const npcAng = elapsed * 0.22 + 1.4;
    const npcX = Math.cos(npcAng) * 26;
    const npcZ = Math.sin(npcAng) * 26;
    const npcY = 14 + Math.sin(elapsed * 0.8) * 1.2;
    setInst(hullBatch, pool.npcHullId, true, npcX, npcY, npcZ, -npcAng, 0.72, 0.72, 0.72, '#fbbf24');
    setInst(wingBatch, pool.npcWingId, true, npcX, npcY, npcZ, -npcAng, 0.72, 0.72, 0.72, '#0ea5e9');
    setInst(glowBatch, pool.npcGlowId, true, npcX, npcY, npcZ, -npcAng, 0.65, 0.65, 0.65, '#38bdf8');
    renderedCrafts += 1;
    visibleTris +=
      (geoTris['ship_fighter'] ?? 0) +
      (geoTris['delta_wing'] ?? 0) +
      (geoTris['thruster'] ?? 0);

    // 6. Signal Extractor Pulse Ring (expanding radial wave for 2.2s after firing pulse)
    let pulseVisible = false;
    if (pulseRef.current) {
      const ageSec = (Date.now() - pulseFxAtMs) / 1000;
      if (pulseFxAtMs > 0 && ageSec >= 0 && ageSec < 2.2) {
        pulseVisible = true;
        const t = ageSec / 2.2;
        const focusLoc = worldToLocal(
          cameraFocusWorld.x,
          cameraFocusWorld.z,
          originTileX,
          originTileZ,
        );
        const groundY = sampleWorldSurface(cameraFocusWorld.x, cameraFocusWorld.z, profile).height;
        pulseRef.current.visible = true;
        pulseRef.current.position.set(focusLoc.localX, Math.max(0.25, groundY) + 0.45, focusLoc.localZ);
        const rad = 1.5 + t * 24;
        pulseRef.current.scale.set(rad, rad, 1);
        const mat = pulseRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * 0.85;
        visibleTris += 48;
      } else {
        pulseRef.current.visible = false;
      }
    }

    fleetStatsRef.drawCalls = 3 + (pulseVisible ? 1 : 0);
    fleetStatsRef.triangles = visibleTris;
    fleetStatsRef.renderedCrafts = renderedCrafts;
  });

  return (
    <group name="fleet-and-exocraft-renderer">
      <primitive object={batches.hullBatch} />
      <primitive object={batches.wingBatch} />
      <primitive object={batches.glowBatch} />
      <mesh ref={pulseRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.88, 1.0, 24]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
