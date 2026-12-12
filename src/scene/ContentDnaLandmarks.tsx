import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import type { AssetClass, VaultAssetRecord } from '../types/simContract';
import { TILE_SIZE, worldToLocal } from '../universe/chunkManager';
import { groundHeightAt } from '../universe/worldGen';

const MAX_LANDMARKS = 20;

export interface ContentDnaLandmarkStats {
  activeLandmarks: number;
  drawCalls: number;
  triangles: number;
}

const landmarkStatsRef: ContentDnaLandmarkStats = {
  activeLandmarks: 0,
  drawCalls: 0,
  triangles: 0,
};

export function getContentDnaLandmarkStats(): ContentDnaLandmarkStats {
  return { ...landmarkStatsRef };
}

// Pre-allocated scratch math outside useFrame (zero per-frame GC churn)
const scratchMat = new THREE.Matrix4();
const scratchPos = new THREE.Vector3();
const scratchQuat = new THREE.Quaternion();
const scratchScale = new THREE.Vector3();
const scratchEuler = new THREE.Euler();
const scratchColor = new THREE.Color();

const CLASS_HEX: Record<AssetClass, string> = {
  model3d: '#fbbf24',
  texture: '#38bdf8',
  image: '#a78bfa',
  audio: '#34d399',
  font: '#f472b6',
  svg: '#22d3ee',
  animation: '#fb7185',
  code: '#60a5fa',
};

function ActiveLandmarkMeshes({
  landmarks,
  activePortalCode,
  originTileX,
  originTileZ,
}: {
  landmarks: VaultAssetRecord[];
  activePortalCode: string;
  originTileX: number;
  originTileZ: number;
}) {
  const baseRef = useRef<THREE.InstancedMesh>(null);
  const coreRef = useRef<THREE.InstancedMesh>(null);
  const haloRef = useRef<THREE.InstancedMesh>(null);
  const pillarRef = useRef<THREE.InstancedMesh>(null);

  const openPreviewCard = useSimStore((s) => s.ui.openPreviewCard);
  const landmarksRef = useRef(landmarks);
  landmarksRef.current = landmarks;

  const hoverTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pointerDownXYRef = useRef<{ x: number; y: number } | null>(null);
  const elapsedRef = useRef(0);
  const beatEnergyRef = useRef({ bass: 0, treble: 0 });

  const geos = useMemo(() => {
    const base = new THREE.CylinderGeometry(1.15, 1.35, 0.26, 8);
    const core = new THREE.OctahedronGeometry(0.66, 0);
    const halo = new THREE.TorusGeometry(0.92, 0.05, 4, 12);
    const pillar = new THREE.BoxGeometry(0.16, 1.85, 0.16);
    return { base, core, halo, pillar };
  }, []);

  const mats = useMemo(() => {
    const base = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.48,
      metalness: 0.65,
    });
    const core = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.25,
      metalness: 0.72,
      emissive: '#38bdf8',
      emissiveIntensity: 0.45,
    });
    const halo = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
    });
    const pillar = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.4,
      metalness: 0.75,
    });
    return { base, core, halo, pillar };
  }, []);

  useEffect(() => {
    return () => {
      geos.base.dispose();
      geos.core.dispose();
      geos.halo.dispose();
      geos.pillar.dispose();
      disposeMaterial(mats.base);
      disposeMaterial(mats.core);
      disposeMaterial(mats.halo);
      disposeMaterial(mats.pillar);
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
      if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
      landmarkStatsRef.activeLandmarks = 0;
      landmarkStatsRef.drawCalls = 0;
      landmarkStatsRef.triangles = 0;
    };
  }, [geos, mats]);

  useEffect(() => {
    return simBus.on('PLAYLIST_BEAT_TICK', ({ bassEnergy01, trebleEnergy01 }) => {
      beatEnergyRef.current.bass = bassEnergy01;
      beatEnergyRef.current.treble = trebleEnergy01;
    });
  }, []);

  // Precompute ground coordinates cleanly whenever landmarks or floating origin shift
  const placedCoords = useMemo(() => {
    return landmarks.slice(0, MAX_LANDMARKS).map((asset, i) => {
      const worldX = (asset.tileX ?? 0) * TILE_SIZE;
      const worldZ = (asset.tileZ ?? 0) * TILE_SIZE;
      const local = worldToLocal(worldX, worldZ, originTileX, originTileZ);
      const y = groundHeightAt(worldX, worldZ, activePortalCode);
      const hex = CLASS_HEX[asset.assetClass] ?? '#38bdf8';
      return {
        asset,
        index: i,
        x: local.localX,
        y,
        z: local.localZ,
        hex,
      };
    });
  }, [landmarks, activePortalCode, originTileX, originTileZ]);

  useEffect(() => {
    const count = placedCoords.length;
    if (baseRef.current) baseRef.current.count = count;
    if (coreRef.current) coreRef.current.count = count;
    if (haloRef.current) haloRef.current.count = count;
    if (pillarRef.current) pillarRef.current.count = count;

    for (let i = 0; i < count; i++) {
      const p = placedCoords[i]!;
      scratchColor.set(p.hex);
      baseRef.current?.setColorAt(i, scratchColor);
      coreRef.current?.setColorAt(i, scratchColor);
      haloRef.current?.setColorAt(i, scratchColor);
      pillarRef.current?.setColorAt(i, scratchColor);

      scratchPos.set(p.x, p.y + 0.14, p.z);
      scratchQuat.identity();
      scratchScale.set(1, 1, 1);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      baseRef.current?.setMatrixAt(i, scratchMat);

      scratchPos.set(p.x, p.y + 1.05, p.z);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      pillarRef.current?.setMatrixAt(i, scratchMat);
    }

    if (baseRef.current) {
      baseRef.current.instanceMatrix.needsUpdate = true;
      if (baseRef.current.instanceColor) baseRef.current.instanceColor.needsUpdate = true;
    }
    if (coreRef.current?.instanceColor) coreRef.current.instanceColor.needsUpdate = true;
    if (haloRef.current?.instanceColor) haloRef.current.instanceColor.needsUpdate = true;
    if (pillarRef.current) {
      pillarRef.current.instanceMatrix.needsUpdate = true;
      if (pillarRef.current.instanceColor) pillarRef.current.instanceColor.needsUpdate = true;
    }

    landmarkStatsRef.activeLandmarks = count;
    landmarkStatsRef.drawCalls = count > 0 ? 4 : 0;
    // 8*4 + 8 + 4*12*2 + 12 = 148 tris per landmark across 4 InstancedMeshes
    landmarkStatsRef.triangles = count * 148;
  }, [placedCoords]);

  useFrame((_, delta) => {
    const count = placedCoords.length;
    if (count === 0) return;
    elapsedRef.current += Math.min(delta, 0.1);
    const t = elapsedRef.current;

    for (let i = 0; i < count; i++) {
      const p = placedCoords[i]!;
      const bob = Math.sin(t * 1.8 + i * 1.1) * 0.14;
      scratchPos.set(p.x, p.y + 1.78 + bob, p.z);
      scratchEuler.set(0.25, t * 0.85 + i * 0.7, 0);
      scratchQuat.setFromEuler(scratchEuler);
      scratchScale.set(1, 1, 1);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      coreRef.current?.setMatrixAt(i, scratchMat);

      scratchPos.set(p.x, p.y + 1.78 + bob, p.z);
      scratchEuler.set(Math.PI / 2 + Math.sin(t + i) * 0.22, t * 0.6, 0);
      scratchQuat.setFromEuler(scratchEuler);
      scratchMat.compose(scratchPos, scratchQuat, scratchScale);
      haloRef.current?.setMatrixAt(i, scratchMat);
    }

    if (coreRef.current) coreRef.current.instanceMatrix.needsUpdate = true;
    if (haloRef.current) haloRef.current.instanceMatrix.needsUpdate = true;

    const { reducedMotion, beatEnabled } = {
      reducedMotion: useSimStore.getState().settings.settings.reducedMotion,
      beatEnabled: useSimStore.getState().settings.musicAudio.beatPulseEnabled,
    };
    const bass = !reducedMotion && beatEnabled ? beatEnergyRef.current.bass : 0;
    const treble = !reducedMotion && beatEnabled ? beatEnergyRef.current.treble : 0;
    mats.core.emissiveIntensity = 0.45 + bass * 0.45;
    mats.halo.opacity = Math.min(0.98, 0.8 + treble * 0.18);
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.nativeEvent.pointerType === 'touch') return;
    const idx = e.instanceId;
    if (idx === undefined) return;
    const asset = landmarksRef.current[idx];
    if (!asset) return;
    if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      openPreviewCard(asset.id);
    }, 220);
  };

  const handlePointerOut = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent.pointerType !== 'touch') return;
    const idx = e.instanceId;
    if (idx === undefined) return;
    const asset = landmarksRef.current[idx];
    if (!asset) return;
    pointerDownXYRef.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      openPreviewCard(asset.id);
      pointerDownXYRef.current = null;
    }, 400);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const start = pointerDownXYRef.current;
    if (!start) return;
    if (Math.hypot(e.nativeEvent.clientX - start.x, e.nativeEvent.clientY - start.y) > 8) {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      pointerDownXYRef.current = null;
    }
  };

  const handlePointerUp = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pointerDownXYRef.current = null;
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const idx = e.instanceId;
    if (idx === undefined) return;
    const asset = landmarksRef.current[idx];
    if (asset) {
      openPreviewCard(asset.id);
    }
  };

  return (
    <group>
      <instancedMesh
        ref={baseRef}
        args={[geos.base, mats.base, MAX_LANDMARKS]}
        frustumCulled={false}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
      />
      <instancedMesh
        ref={pillarRef}
        args={[geos.pillar, mats.pillar, MAX_LANDMARKS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={coreRef}
        args={[geos.core, mats.core, MAX_LANDMARKS]}
        frustumCulled={false}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
      />
      <instancedMesh
        ref={haloRef}
        args={[geos.halo, mats.halo, MAX_LANDMARKS]}
        frustumCulled={false}
      />
    </group>
  );
}

/**
 * Renders 0 draw calls & 0 geometries when no Content-DNA landmarks are placed on the active world.
 * When active, renders at most 4 InstancedMesh draw calls and <= 3,200 triangles total.
 */
export function ContentDnaLandmarks() {
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);

  const activeLandmarks = useMemo(
    () =>
      vaultAssets.filter(
        (a) =>
          a.placedAsLandmark &&
          a.worldCode === activePortalCode &&
          a.rarity !== 'Clone' &&
          a.legalTrust !== 'red_flag_blocked',
      ),
    [vaultAssets, activePortalCode],
  );

  if (activeLandmarks.length === 0) {
    landmarkStatsRef.activeLandmarks = 0;
    landmarkStatsRef.drawCalls = 0;
    landmarkStatsRef.triangles = 0;
    return null;
  }

  return (
    <ActiveLandmarkMeshes
      landmarks={activeLandmarks}
      activePortalCode={activePortalCode}
      originTileX={originTileX}
      originTileZ={originTileZ}
    />
  );
}
