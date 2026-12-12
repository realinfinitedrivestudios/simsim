import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import { useSimStore } from '../store/useSimStore';
import { resolvePlanetProfile } from '../universe/archetypes';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';
import { generateWorldLayout } from '../universe/worldGen';

// Module-scope zero-GC scratch math
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

const MAX_RENDERED_DRONES = 8;

export function DroneFleet3D() {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);

  const profile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);
  const world = useMemo(() => generateWorldLayout(activePortalCode), [activePortalCode]);
  const hullRef = useRef<THREE.InstancedMesh>(null);
  const beaconRef = useRef<THREE.InstancedMesh>(null);
  const beamRef = useRef<THREE.InstancedMesh>(null);

  const assets = useMemo(() => {
    const hullGeo = new THREE.OctahedronGeometry(0.42, 0);
    hullGeo.scale(1.35, 0.55, 1.0);
    const hullMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.34,
      metalness: 0.72,
    });

    const beaconGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });

    const beamGeo = new THREE.CylinderGeometry(0.05, 0.24, 1.9, 8);
    beamGeo.translate(0, -0.95, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    return { hullGeo, hullMat, beaconGeo, beaconMat, beamGeo, beamMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.hullGeo.dispose();
      disposeMaterial(assets.hullMat);
      assets.beaconGeo.dispose();
      disposeMaterial(assets.beaconMat);
      assets.beamGeo.dispose();
      disposeMaterial(assets.beamMat);
    };
  }, [assets]);

  useFrame(() => {
    const hullMesh = hullRef.current;
    const beaconMesh = beaconRef.current;
    const beamMesh = beamRef.current;
    if (!hullMesh || !beaconMesh || !beamMesh) return;

    const state = useSimStore.getState();
    const drones = state.fleet.drones;
    const { originTileX, originTileZ, buildings } = state.world;
    const hasHomeBase = buildings.some((b) => b.worldCode === activePortalCode);

    const spireY = sampleWorldSurface(0, 0, profile).height + 3.4;
    const nowSec = performance.now() * 0.001;

    for (let i = 0; i < MAX_RENDERED_DRONES; i++) {
      const drone = hasHomeBase ? drones[i] : undefined;
      if (!drone) {
        _scale.set(0, 0, 0);
        _pos.set(0, -50, 0);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        hullMesh.setMatrixAt(i, _mat4);
        beaconMesh.setMatrixAt(i, _mat4);
        beamMesh.setMatrixAt(i, _mat4);
        continue;
      }

      const dep = world.deposits[drone.targetDepositIndex % world.deposits.length] ?? {
        x: 14,
        z: 6,
      };
      const depY = Math.max(0.2, sampleWorldSurface(dep.x, dep.z, profile).height) + 2.1;

      let wx = 0;
      let y = spireY;
      let wz = 0;
      let yaw = 0;
      let showBeam = false;

      if (drone.phase === 'outbound') {
        const t = drone.progress;
        wx = dep.x * t;
        wz = dep.z * t;
        y = THREE.MathUtils.lerp(spireY, depY, t) + Math.sin(t * Math.PI) * 1.9;
        yaw = Math.atan2(dep.x, dep.z);
      } else if (drone.phase === 'mining') {
        const orbit = nowSec * 1.8 + i;
        wx = dep.x + Math.cos(orbit) * 0.45;
        wz = dep.z + Math.sin(orbit) * 0.45;
        y = depY + Math.sin(nowSec * 3.2 + i) * 0.16;
        yaw = orbit;
        showBeam = true;
      } else {
        const t = drone.progress;
        wx = dep.x * (1 - t);
        wz = dep.z * (1 - t);
        y = THREE.MathUtils.lerp(depY, spireY, t) + Math.sin(t * Math.PI) * 2.1;
        yaw = Math.atan2(-dep.x, -dep.z);
      }

      const { localX, localZ } = worldToLocal(wx, wz, originTileX, originTileZ);

      _pos.set(localX, y, localZ);
      _euler.set(0, yaw, Math.sin(nowSec * 2 + i) * 0.08);
      _quat.setFromEuler(_euler);
      _scale.setScalar(1);
      _mat4.compose(_pos, _quat, _scale);
      hullMesh.setMatrixAt(i, _mat4);

      _pos.set(localX, y + 0.28, localZ);
      _mat4.compose(_pos, _quat, _scale);
      beaconMesh.setMatrixAt(i, _mat4);

      if (showBeam) {
        _pos.set(localX, y - 0.15, localZ);
        _quat.identity();
        _scale.set(1, 1, 1);
      } else {
        _pos.set(0, -50, 0);
        _scale.set(0, 0, 0);
      }
      _mat4.compose(_pos, _quat, _scale);
      beamMesh.setMatrixAt(i, _mat4);
    }

    hullMesh.instanceMatrix.needsUpdate = true;
    beaconMesh.instanceMatrix.needsUpdate = true;
    beamMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="drone-fleet">
      <instancedMesh
        ref={hullRef}
        args={[assets.hullGeo, assets.hullMat, MAX_RENDERED_DRONES]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={beaconRef}
        args={[assets.beaconGeo, assets.beaconMat, MAX_RENDERED_DRONES]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={beamRef}
        args={[assets.beamGeo, assets.beamMat, MAX_RENDERED_DRONES]}
        frustumCulled={false}
      />
    </group>
  );
}
