import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import { useSimStore } from '../store/useSimStore';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';

const MAX_ENEMIES = 40;
const MAX_BEAMS = 28;
const MAX_RINGS = 8;

// Module-scope zero-GC scratch objects (strictly zero allocations inside useFrame)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _posA = new THREE.Vector3();
const _posB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _zeroScale = new THREE.Vector3(0, 0, 0);

export interface SprintCombatRenderStats {
  active: boolean;
  bossActive: boolean;
  drawCalls: number;
  triangles: number;
  enemyCount: number;
  beamCount: number;
  cometActive: boolean;
}

const sprintCombatStatsRef: SprintCombatRenderStats = {
  active: false,
  bossActive: false,
  drawCalls: 0,
  triangles: 0,
  enemyCount: 0,
  beamCount: 0,
  cometActive: false,
};

export function getSprintCombatStats(): SprintCombatRenderStats {
  return { ...sprintCombatStatsRef };
}

/**
 * Strict <= 6 Draw-Call 3D Semi-Idle Sprint Combat & Multi-Phase Boss Renderer.
 * - Idle: 0 draw calls (all combat meshes hidden cleanly).
 * - Active Boss Wave: <= 6 draw calls, <= 4,800 triangles:
 *   1. Instanced Enemies Pool (40 slots, 4 silhouettes + hit-flash + frost tint)
 *   2. Instanced Bastion & EVO Beams Pool (28 slots)
 *   3. Instanced Telegraph / Cryo / Overdrive / Hotfix Shield Rings (8 slots)
 *   4. Clickable Golden Idea Comet (only visible when streaking overhead)
 *   5-6. Active Multi-Phase 3D Boss Shell + Phase 2 Rotating Core (only visible on Boss waves)
 */
export function SprintCombatLayer() {
  const combatActive = useSimStore((s) => s.sprint.combat.active);
  const cometActive = useSimStore((s) => s.sprint.combat.comet.active);
  const claimGoldenComet = useSimStore((s) => s.sprint.claimGoldenComet);

  const enemiesRef = useRef<THREE.InstancedMesh>(null);
  const beamsRef = useRef<THREE.InstancedMesh>(null);
  const ringsRef = useRef<THREE.InstancedMesh>(null);
  const cometMeshRef = useRef<THREE.Mesh>(null);
  const bossGroupRef = useRef<THREE.Group>(null);
  const bossBodyRef = useRef<THREE.Mesh>(null);
  const bossCoreRef = useRef<THREE.Mesh>(null);
  const animTimeRef = useRef(0);

  const resources = useMemo(() => {
    const enemyGeo = new THREE.OctahedronGeometry(0.68, 0);
    const enemyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.38,
      flatShading: true,
    });

    const beamGeo = new THREE.BoxGeometry(0.16, 0.16, 1);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const cometGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const cometMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.65,
    });

    const bossBodyGeo = new THREE.IcosahedronGeometry(2.35, 1);
    const bossBodyMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#7c2d12',
      emissiveIntensity: 0.5,
      roughness: 0.34,
      metalness: 0.58,
      flatShading: true,
    });

    const bossCoreGeo = new THREE.TorusKnotGeometry(1.15, 0.24, 32, 6);
    const bossCoreMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
      roughness: 0.22,
      metalness: 0.72,
    });

    return {
      enemyGeo,
      enemyMat,
      beamGeo,
      beamMat,
      ringGeo,
      ringMat,
      cometGeo,
      cometMat,
      bossBodyGeo,
      bossBodyMat,
      bossCoreGeo,
      bossCoreMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.enemyGeo.dispose();
      disposeMaterial(resources.enemyMat);
      resources.beamGeo.dispose();
      disposeMaterial(resources.beamMat);
      resources.ringGeo.dispose();
      disposeMaterial(resources.ringMat);
      resources.cometGeo.dispose();
      disposeMaterial(resources.cometMat);
      resources.bossBodyGeo.dispose();
      disposeMaterial(resources.bossBodyMat);
      resources.bossCoreGeo.dispose();
      disposeMaterial(resources.bossCoreMat);
    };
  }, [resources]);

  useFrame((_, delta) => {
    animTimeRef.current += Math.min(delta, 0.1);
    const t = animTimeRef.current;

    const store = useSimStore.getState();
    const combat = store.sprint.combat;
    const originTileX = store.world.originTileX;
    const originTileZ = store.world.originTileZ;

    let liveDraws = 0;
    let liveTris = 0;

    // 1) Golden Idea Comet (visible whenever streaking overhead, even outside combat if QA spawned)
    if (cometMeshRef.current) {
      if (combat.comet.active) {
        const local = worldToLocal(combat.comet.x, combat.comet.z, originTileX, originTileZ);
        cometMeshRef.current.visible = true;
        cometMeshRef.current.position.set(
          local.localX,
          combat.comet.y + Math.sin(t * 4) * 0.45,
          local.localZ,
        );
        cometMeshRef.current.rotation.set(t * 2.2, t * 3.1, 0);
        liveDraws += 1;
        liveTris += 80;
      } else {
        cometMeshRef.current.visible = false;
      }
    }

    if (!combat.active) {
      if (enemiesRef.current) enemiesRef.current.visible = false;
      if (beamsRef.current) beamsRef.current.visible = false;
      if (ringsRef.current) ringsRef.current.visible = false;
      if (bossGroupRef.current) bossGroupRef.current.visible = false;
      sprintCombatStatsRef.active = false;
      sprintCombatStatsRef.bossActive = false;
      sprintCombatStatsRef.drawCalls = liveDraws;
      sprintCombatStatsRef.triangles = liveTris;
      sprintCombatStatsRef.enemyCount = 0;
      sprintCombatStatsRef.beamCount = 0;
      sprintCombatStatsRef.cometActive = combat.comet.active;
      return;
    }

    // 2) Instanced Enemies Pool (1 draw call)
    if (enemiesRef.current) {
      const count = Math.min(MAX_ENEMIES, combat.enemies.length);
      enemiesRef.current.visible = count > 0;
      if (count > 0) {
        liveDraws += 1;
        liveTris += count * 8;
      }
      for (let i = 0; i < MAX_ENEMIES; i++) {
        if (i >= count) {
          _mat4.compose(_pos.set(0, -100, 0), _quat.identity(), _zeroScale);
          enemiesRef.current.setMatrixAt(i, _mat4);
          continue;
        }
        const en = combat.enemies[i]!;
        const local = worldToLocal(en.x, en.z, originTileX, originTileZ);
        const surf = sampleWorldSurface(en.x, en.z);
        const hoverY = Math.max(0.4, surf.height) + 0.95 + Math.sin(t * 5 + i) * 0.2;
        _pos.set(local.localX, hoverY, local.localZ);
        _euler.set(t * 1.4 + i, en.angleRad, t * 0.9);
        _quat.setFromEuler(_euler);

        if (en.kind === 'hulk') {
          _scale.set(1.45, 1.3, 1.45);
          _color.set(en.hitFlashSec > 0 ? '#ffffff' : en.chilledSec > 0 ? '#38bdf8' : '#ef4444');
        } else if (en.kind === 'drainer') {
          _scale.set(0.95, 1.55, 0.95);
          _color.set(en.hitFlashSec > 0 ? '#ffffff' : en.chilledSec > 0 ? '#7dd3fc' : '#a855f7');
        } else if (en.kind === 'splitter') {
          _scale.set(1.15, 0.72, 1.15);
          _color.set(en.hitFlashSec > 0 ? '#ffffff' : en.chilledSec > 0 ? '#67e8f9' : '#f59e0b');
        } else {
          _scale.set(0.75, 0.75, 0.95);
          _color.set(en.hitFlashSec > 0 ? '#ffffff' : en.chilledSec > 0 ? '#93c5fd' : '#fb7185');
        }

        _mat4.compose(_pos, _quat, _scale);
        enemiesRef.current.setMatrixAt(i, _mat4);
        enemiesRef.current.setColorAt(i, _color);
      }
      enemiesRef.current.instanceMatrix.needsUpdate = true;
      if (enemiesRef.current.instanceColor) {
        enemiesRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 3) Instanced Bastion & EVO Beams Pool (1 draw call)
    if (beamsRef.current) {
      const bCount = Math.min(MAX_BEAMS, combat.beams.length);
      beamsRef.current.visible = bCount > 0;
      if (bCount > 0) {
        liveDraws += 1;
        liveTris += bCount * 12;
      }
      for (let i = 0; i < MAX_BEAMS; i++) {
        if (i >= bCount) {
          _mat4.compose(_pos.set(0, -100, 0), _quat.identity(), _zeroScale);
          beamsRef.current.setMatrixAt(i, _mat4);
          continue;
        }
        const bm = combat.beams[i]!;
        const localA = worldToLocal(bm.fromX, bm.fromZ, originTileX, originTileZ);
        const localB = worldToLocal(bm.toX, bm.toZ, originTileX, originTileZ);
        const yA = Math.max(0.6, sampleWorldSurface(bm.fromX, bm.fromZ).height) + 2.2;
        const yB = Math.max(0.6, sampleWorldSurface(bm.toX, bm.toZ).height) + 1.4;
        _posA.set(localA.localX, yA, localA.localZ);
        _posB.set(localB.localX, yB, localB.localZ);
        _dir.subVectors(_posB, _posA);
        const len = Math.max(0.2, _dir.length());
        _pos.addVectors(_posA, _posB).multiplyScalar(0.5);
        _dir.normalize();
        _quat.setFromUnitVectors(_zAxis, _dir);
        const thickness = bm.isEvo ? 1.85 : 0.95;
        _scale.set(thickness, thickness, len);
        _mat4.compose(_pos, _quat, _scale);
        beamsRef.current.setMatrixAt(i, _mat4);
        _color.set(bm.colorHex);
        beamsRef.current.setColorAt(i, _color);
      }
      beamsRef.current.instanceMatrix.needsUpdate = true;
      if (beamsRef.current.instanceColor) {
        beamsRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 4) Instanced Telegraph / Cryo / Overdrive / Hotfix Shield Rings (1 draw call)
    if (ringsRef.current) {
      let ringIdx = 0;
      const pushRing = (wx: number, wz: number, radius: number, colorHex: string, yOff = 0.25) => {
        if (ringIdx >= MAX_RINGS || !ringsRef.current) return;
        const local = worldToLocal(wx, wz, originTileX, originTileZ);
        const y = Math.max(0.2, sampleWorldSurface(wx, wz).height) + yOff;
        _pos.set(local.localX, y, local.localZ);
        _quat.setFromAxisAngle(_up, t * 0.7 + ringIdx);
        _scale.set(radius, 1, radius);
        _mat4.compose(_pos, _quat, _scale);
        ringsRef.current.setMatrixAt(ringIdx, _mat4);
        _color.set(colorHex);
        ringsRef.current.setColorAt(ringIdx, _color);
        ringIdx += 1;
      };

      // Perimeter ring around Colony Core
      pushRing(0, 0, 5.2, combat.invulnSec > 0 ? '#34d399' : '#38bdf8', 0.18);
      if (combat.overdriveActiveSec > 0) {
        pushRing(0, 0, 8.8 + Math.sin(t * 8) * 0.6, '#fbbf24', 0.24);
      }
      if (combat.cryoLockdownActiveSec > 0) {
        pushRing(0, 0, 18.0 + Math.sin(t * 5) * 0.8, '#38bdf8', 0.28);
      }
      if (combat.boss && combat.boss.telegraphSec > 0) {
        pushRing(
          combat.boss.x,
          combat.boss.z,
          4.2 + (1 - Math.min(1, combat.boss.telegraphSec)) * 4.5,
          '#ef4444',
          0.32,
        );
      }

      ringsRef.current.visible = ringIdx > 0;
      if (ringIdx > 0) {
        liveDraws += 1;
        liveTris += ringIdx * 56;
      }
      for (let i = ringIdx; i < MAX_RINGS; i++) {
        _mat4.compose(_pos.set(0, -100, 0), _quat.identity(), _zeroScale);
        ringsRef.current.setMatrixAt(i, _mat4);
      }
      ringsRef.current.instanceMatrix.needsUpdate = true;
      if (ringsRef.current.instanceColor) {
        ringsRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 5-6) Active Multi-Phase 3D Boss (2 draw calls ONLY when Boss is alive)
    if (bossGroupRef.current && bossBodyRef.current && bossCoreRef.current) {
      const boss = combat.boss;
      if (boss) {
        const local = worldToLocal(boss.x, boss.z, originTileX, originTileZ);
        const surfY = Math.max(0.6, sampleWorldSurface(boss.x, boss.z).height);
        bossGroupRef.current.visible = true;
        bossGroupRef.current.position.set(
          local.localX,
          surfY + 4.4 + Math.sin(t * 2.4) * 0.65,
          local.localZ,
        );

        // Distinct 3D silhouette proportions per Boss template
        const s = boss.silhouette;
        if (s === 'monolith') {
          bossBodyRef.current.scale.set(0.75, 1.95, 0.75);
        } else if (s === 'hydra') {
          bossBodyRef.current.scale.set(1.45, 0.9, 1.15);
        } else if (s === 'leviathan') {
          bossBodyRef.current.scale.set(1.65, 0.72, 1.55);
        } else if (s === 'gatekeeper') {
          bossBodyRef.current.scale.set(1.25, 1.35, 1.25);
        } else if (s === 'core') {
          bossBodyRef.current.scale.set(1.15, 1.15, 1.15);
        } else {
          bossBodyRef.current.scale.set(1.25, 1.15, 1.25);
        }

        const spinSpeed = boss.phase === 2 ? 2.4 : 0.75;
        bossBodyRef.current.rotation.set(t * 0.35, t * spinSpeed, 0);
        bossCoreRef.current.rotation.set(-t * spinSpeed * 1.4, t * spinSpeed * 1.8, t * 0.9);
        const coreScale = boss.phase === 2 ? 1.45 + Math.sin(t * 9) * 0.16 : 0.92;
        bossCoreRef.current.scale.setScalar(coreScale);

        resources.bossBodyMat.color.set(
          boss.hitFlashSec > 0 ? '#ffffff' : boss.primaryColorHex,
        );
        resources.bossBodyMat.emissive.set(
          boss.phase === 2 ? '#ef4444' : boss.accentColorHex,
        );
        resources.bossBodyMat.emissiveIntensity = boss.phase === 2 ? 0.95 : 0.35;
        resources.bossCoreMat.color.set(boss.phase === 2 ? '#fef08a' : boss.accentColorHex);

        liveDraws += 2;
        liveTris += 80 + 384; // Icosahedron(1) = 80 tris, TorusKnot(32,6) = 384 tris
      } else {
        bossGroupRef.current.visible = false;
      }
    }

    sprintCombatStatsRef.active = combat.active;
    sprintCombatStatsRef.bossActive = Boolean(combat.boss);
    sprintCombatStatsRef.drawCalls = liveDraws;
    sprintCombatStatsRef.triangles = liveTris;
    sprintCombatStatsRef.enemyCount = combat.enemies.length;
    sprintCombatStatsRef.beamCount = combat.beams.length;
    sprintCombatStatsRef.cometActive = combat.comet.active;
  });

  const handleCometClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    claimGoldenComet();
  };

  // Render zero scene objects when neither Sprint nor Golden Comet is active
  if (!combatActive && !cometActive) {
    sprintCombatStatsRef.active = false;
    sprintCombatStatsRef.bossActive = false;
    sprintCombatStatsRef.drawCalls = 0;
    sprintCombatStatsRef.triangles = 0;
    sprintCombatStatsRef.enemyCount = 0;
    sprintCombatStatsRef.beamCount = 0;
    sprintCombatStatsRef.cometActive = false;
    return null;
  }

  return (
    <group name="sprint-combat-layer">
      <instancedMesh
        ref={enemiesRef}
        args={[resources.enemyGeo, resources.enemyMat, MAX_ENEMIES]}
        frustumCulled={false}
        visible={false}
      />
      <instancedMesh
        ref={beamsRef}
        args={[resources.beamGeo, resources.beamMat, MAX_BEAMS]}
        frustumCulled={false}
        visible={false}
      />
      <instancedMesh
        ref={ringsRef}
        args={[resources.ringGeo, resources.ringMat, MAX_RINGS]}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={cometMeshRef}
        geometry={resources.cometGeo}
        material={resources.cometMat}
        visible={false}
        onClick={handleCometClick}
      />
      <group ref={bossGroupRef} visible={false}>
        <mesh
          ref={bossBodyRef}
          geometry={resources.bossBodyGeo}
          material={resources.bossBodyMat}
        />
        <mesh
          ref={bossCoreRef}
          geometry={resources.bossCoreGeo}
          material={resources.bossCoreMat}
        />
      </group>
    </group>
  );
}
