import { useEffect, useMemo, useRef, useState } from 'react';
import { ContactShadows } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { computeBuildingVisualStage } from '../types/catalogTypes';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';
import { gameJuiceController } from './gameJuiceController';

const MAX_BUILDER_DRONES = 16;
const MAX_VFX_PARTICLES = 120;
const MAX_RARITY_BEAMS = 24;

const BEAM_VERTEX_SHADER = /* glsl */ `
precision mediump float;

varying vec2 vUv;
varying vec3 vColor;

void main() {
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(1.0);
  #endif
  mat4 modelMat = modelMatrix;
  #ifdef USE_INSTANCING
    modelMat = modelMatrix * instanceMatrix;
  #endif
  gl_Position = projectionMatrix * viewMatrix * modelMat * vec4(position, 1.0);
}
`;

const BEAM_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform float uTime;

varying vec2 vUv;
varying vec3 vColor;

void main() {
  float verticalFade = pow(1.0 - clamp(vUv.y, 0.0, 1.0), 1.45);
  float shimmer = 0.72 + 0.28 * sin(uTime * 3.1 + vUv.y * 8.0);
  float alpha = verticalFade * 0.42 * shimmer;
  gl_FragColor = vec4(vColor * (1.05 + (1.0 - vUv.y) * 0.5), alpha);
}
`;

const RARITY_COLORS = {
  common: '#E2E8F0',
  rare: '#38BDF8',
  epic: '#C084FC',
  legendary: '#FBBF24',
  mythic: '#67E8F9',
} as const;

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

let contactShadowBakeCount = 0;
export function getContactShadowBakeCount(): number {
  return contactShadowBakeCount;
}

interface WorldVfxAndDronesProps {
  isSoftwareGl: boolean;
}

/**
 * Combined Phase 10 VFX & Grounding layer constrained to <= 4 Draw Calls:
 *  1) Construction Drones (InstancedMesh, max 16)
 *  2) Pooled VFX Particles (InstancedMesh ring buffer, <= 120 Ultra / 80 Balanced / 40 Battery)
 *  3) Rarity Vertical Beams (InstancedMesh additive beacons, max 24)
 *  4) BakedGroundShadows (<ContactShadows frames={1} />, 180ms debounced ONLY on layout/terrain/warp mutations)
 */
export function WorldVfxAndDrones({ isSoftwareGl }: WorldVfxAndDronesProps) {
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const buildings = useSimStore((s) => s.world.buildings);
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);
  const comet = useSimStore((s) => s.sprint.combat.comet);

  const qualityPreset = useSimStore((s) => s.settings.settings.qualityPreset);
  const reducedMotion = useSimStore((s) => s.settings.settings.reducedMotion);
  const hitStopEnabled = useSimStore((s) => s.settings.settings.hitStopEnabled);
  const cameraShakeScale = useSimStore((s) => s.settings.settings.cameraShakeScale);
  const rarityBeamsEnabled = useSimStore((s) => s.settings.settings.rarityBeamsEnabled);
  const contactShadowsEnabled = useSimStore((s) => s.settings.settings.contactShadowsEnabled);

  const droneMeshRef = useRef<THREE.InstancedMesh>(null);
  const particleMeshRef = useRef<THREE.InstancedMesh>(null);
  const beamMeshRef = useRef<THREE.InstancedMesh>(null);
  const timeRef = useRef(0);

  const [shadowBakeVersion, setShadowBakeVersion] = useState(1);
  const bakeDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    gameJuiceController.ensureSubscribed();
  }, []);

  // Debounced 180ms shadow re-bake trigger ONLY on meaningful physical scene changes
  useEffect(() => {
    const scheduleBake = () => {
      if (typeof window === 'undefined') return;
      if (bakeDebounceRef.current !== null) {
        window.clearTimeout(bakeDebounceRef.current);
      }
      bakeDebounceRef.current = window.setTimeout(() => {
        bakeDebounceRef.current = null;
        contactShadowBakeCount += 1;
        setShadowBakeVersion((v) => v + 1);
        simBus.emit('scene:invalidate');
      }, 180);
    };

    // Initial boot bake
    contactShadowBakeCount = Math.max(1, contactShadowBakeCount);

    const u1 = simBus.on('BUILDING_PLACED', scheduleBake);
    const u2 = simBus.on('BUILDING_MOVED', scheduleBake);
    const u3 = simBus.on('BUILDING_REMOVED', scheduleBake);
    const u4 = simBus.on('TILE_TERRAFORMED', scheduleBake);
    const u5 = simBus.on('WORLD_WARPED', scheduleBake);
    const u6 = simBus.on('ORIGIN_REBASED', scheduleBake);
    const u7 = simBus.on('WEBGL_CONTEXT_EVENT', (evt) => {
      if (evt.phase === 'restored') scheduleBake();
    });

    return () => {
      if (bakeDebounceRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(bakeDebounceRef.current);
      }
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
    };
  }, []);

  const res = useMemo(() => {
    const droneGeo = new THREE.OctahedronGeometry(0.42, 0);
    const droneMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f59e0b',
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.55,
      flatShading: true,
    });

    const particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const particleMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    const beamGeo = new THREE.CylinderGeometry(0.14, 0.72, 13.5, 10, 1, true);
    beamGeo.translate(0, 6.75, 0);
    const beamMat = new THREE.ShaderMaterial({
      precision: 'mediump',
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    return { droneGeo, droneMat, particleGeo, particleMat, beamGeo, beamMat };
  }, []);

  useEffect(() => {
    return () => {
      res.droneGeo.dispose();
      disposeMaterial(res.droneMat);
      res.particleGeo.dispose();
      disposeMaterial(res.particleMat);
      res.beamGeo.dispose();
      disposeMaterial(res.beamMat);
    };
  }, [res]);

  const particleCap = qualityPreset === 'ultra' ? 120 : qualityPreset === 'balanced' ? 80 : 40;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    timeRef.current += dt;

    gameJuiceController.step(dt, {
      reducedMotion,
      hitStopEnabled,
      shakeScale: cameraShakeScale,
    });

    // 1) Construction Drones InstancedMesh (max 16)
    const droneMesh = droneMeshRef.current;
    if (droneMesh) {
      const drones = gameJuiceController.getDrones();
      let dCount = 0;
      for (let i = 0; i < drones.length && dCount < MAX_BUILDER_DRONES; i++) {
        const d = drones[i]!;
        if (!d.active) continue;
        const info = gameJuiceController.getDroneWorldPosition(d, originTileX, originTileZ, _pos);
        const weldPulse =
          d.progress >= 0.42 && d.progress <= 0.62
            ? 1.15 + Math.sin(timeRef.current * 24) * 0.22
            : 1.0;
        _euler.set(0.18, info.yaw, 0);
        _quat.setFromEuler(_euler);
        _scale.set(1.15 * weldPulse, 0.58 * weldPulse, 1.45 * weldPulse);
        _mat4.compose(_pos, _quat, _scale);
        droneMesh.setMatrixAt(dCount, _mat4);
        _color.set(d.colorHex);
        droneMesh.setColorAt(dCount, _color);
        dCount += 1;
      }
      droneMesh.count = dCount;
      droneMesh.visible = dCount > 0;
      if (dCount > 0) {
        droneMesh.instanceMatrix.needsUpdate = true;
        if (droneMesh.instanceColor) droneMesh.instanceColor.needsUpdate = true;
      }
    }

    // 2) Pooled VFX Particles InstancedMesh (<= 120 Ultra / 80 Balanced / 40 Battery)
    const pMesh = particleMeshRef.current;
    if (pMesh) {
      const particles = gameJuiceController.getParticles();
      let pCount = 0;
      const cap = Math.min(MAX_VFX_PARTICLES, particleCap);
      for (let i = 0; i < particles.length && pCount < cap; i++) {
        const p = particles[i]!;
        if (!p.active) continue;
        const lifeT = p.ageSec / p.lifeSec;
        const shrink = Math.max(0.05, 1 - lifeT * lifeT) * p.size;
        const loc = worldToLocal(p.worldX, p.worldZ, originTileX, originTileZ);
        _pos.set(loc.localX, p.y, loc.localZ);
        _euler.set(lifeT * 4.2, lifeT * 5.6, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(shrink * 4.0);
        _mat4.compose(_pos, _quat, _scale);
        pMesh.setMatrixAt(pCount, _mat4);
        _color.set(p.colorHex);
        pMesh.setColorAt(pCount, _color);
        pCount += 1;
      }
      pMesh.count = pCount;
      pMesh.visible = pCount > 0;
      if (pCount > 0) {
        pMesh.instanceMatrix.needsUpdate = true;
        if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      }
    }

    // 3) Rarity Vertical Beams InstancedMesh (max 24)
    const bMesh = beamMeshRef.current;
    if (bMesh) {
      if (!rarityBeamsEnabled) {
        bMesh.visible = false;
        bMesh.count = 0;
      } else {
        if (res.beamMat.uniforms.uTime) {
          res.beamMat.uniforms.uTime.value = timeRef.current;
        }
        let bCount = 0;

        // Golden Idea Comet beam
        if (comet.active && bCount < MAX_RARITY_BEAMS) {
          const loc = worldToLocal(comet.x, comet.z, originTileX, originTileZ);
          const y = sampleWorldSurface(comet.x, comet.z).height + 0.2;
          _pos.set(loc.localX, y, loc.localZ);
          _quat.identity();
          _scale.set(1.25, 1.35, 1.25);
          _mat4.compose(_pos, _quat, _scale);
          bMesh.setMatrixAt(bCount, _mat4);
          _color.set(RARITY_COLORS.legendary);
          bMesh.setColorAt(bCount, _color);
          bCount += 1;
        }

        // Reality Artifact landmarks on active world
        for (let i = 0; i < vaultAssets.length && bCount < MAX_RARITY_BEAMS; i++) {
          const asset = vaultAssets[i]!;
          if (
            !asset.placedAsLandmark ||
            asset.worldCode !== activePortalCode ||
            asset.tileX === null ||
            asset.tileZ === null
          ) {
            continue;
          }
          const wx = asset.tileX;
          const wz = asset.tileZ;
          const loc = worldToLocal(wx, wz, originTileX, originTileZ);
          const y = sampleWorldSurface(wx, wz).height + 0.1;
          _pos.set(loc.localX, y, loc.localZ);
          _quat.identity();
          _scale.set(0.9, 1.1, 0.9);
          _mat4.compose(_pos, _quat, _scale);
          bMesh.setMatrixAt(bCount, _mat4);
          const rHex =
            asset.rarity === 'Masterwork'
              ? RARITY_COLORS.legendary
              : asset.rarity === 'Epic'
                ? RARITY_COLORS.epic
                : asset.rarity === 'Rare'
                  ? RARITY_COLORS.rare
                  : asset.rarity === 'Uncommon'
                    ? RARITY_COLORS.mythic
                    : RARITY_COLORS.common;
          _color.set(rHex);
          bMesh.setColorAt(bCount, _color);
          bCount += 1;
        }

        // Sovereign Gold (Stage 4) & Paragon (Stage 5) colony structures on active world
        for (let i = 0; i < buildings.length && bCount < MAX_RARITY_BEAMS; i++) {
          const b = buildings[i]!;
          if (b.worldCode !== activePortalCode || b.isGhost) continue;
          const stage = computeBuildingVisualStage(b.level, b.paragonStage ?? 0);
          if (stage < 4 && b.type !== 'command_spire') continue;
          const loc = worldToLocal(b.x, b.z, originTileX, originTileZ);
          const y = sampleWorldSurface(b.x, b.z).height + 0.35;
          _pos.set(loc.localX, y, loc.localZ);
          _quat.identity();
          _scale.set(stage >= 5 ? 1.15 : 0.85, stage >= 5 ? 1.15 : 0.78, stage >= 5 ? 1.15 : 0.85);
          _mat4.compose(_pos, _quat, _scale);
          bMesh.setMatrixAt(bCount, _mat4);
          _color.set(
            stage >= 5
              ? RARITY_COLORS.mythic
              : stage >= 4
                ? RARITY_COLORS.legendary
                : RARITY_COLORS.rare,
          );
          bMesh.setColorAt(bCount, _color);
          bCount += 1;
        }

        bMesh.count = bCount;
        bMesh.visible = bCount > 0;
        if (bCount > 0) {
          bMesh.instanceMatrix.needsUpdate = true;
          if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
        }
      }
    }
  });

  const renderContactShadows =
    contactShadowsEnabled && qualityPreset !== 'battery' && !isSoftwareGl;
  const shadowRes = qualityPreset === 'ultra' ? 512 : 256;

  return (
    <group name="world-vfx-and-drones">
      {/* Pool 1: Construction Drones */}
      <instancedMesh
        ref={droneMeshRef}
        args={[res.droneGeo, res.droneMat, MAX_BUILDER_DRONES]}
        count={0}
        visible={false}
        frustumCulled={false}
      />

      {/* Pool 2: Pooled VFX Sparks & Burst Particles */}
      <instancedMesh
        ref={particleMeshRef}
        args={[res.particleGeo, res.particleMat, MAX_VFX_PARTICLES]}
        count={0}
        visible={false}
        frustumCulled={false}
      />

      {/* Pool 3: Rarity & Landmark Light Beams */}
      <instancedMesh
        ref={beamMeshRef}
        args={[res.beamGeo, res.beamMat, MAX_RARITY_BEAMS]}
        count={0}
        visible={false}
        frustumCulled={false}
      />

      {/* Pool 4: Baked Ground Contact Shadows (frames={1}, zero idle re-bakes) */}
      {renderContactShadows && (
        <ContactShadows
          key={`baked-ground-${shadowBakeVersion}-${shadowRes}`}
          position={[0, 0.05, 0]}
          opacity={0.4}
          scale={76}
          blur={2.1}
          far={18}
          frames={1}
          resolution={shadowRes}
          color="#090d16"
        />
      )}
    </group>
  );
}
