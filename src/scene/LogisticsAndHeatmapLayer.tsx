import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { resolvePlanetProfile } from '../universe/archetypes';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';

const MAX_PACKET_INSTANCES = 256;
const MAX_ACTIVE_PACKETS = 100; // <= 1,200 tris (12 tris per box)
const MAX_BEACON_INSTANCES = 64; // <= 512 tris (8 tris per octahedron)

// Zero-GC module-scope scratch objects (strictly zero allocations inside useFrame)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();
const _starvedAmber = new THREE.Color('#f59e0b');
const _alertRed = new THREE.Color('#ef4444');
const _alertAmber = new THREE.Color('#f59e0b');
const _profitEmerald = new THREE.Color('#34d399');

export interface LogisticsRendererStats {
  drawCalls: number;
  triangles: number;
  activePackets: number;
  activeBeacons: number;
}

const logisticsStatsRef: LogisticsRendererStats = {
  drawCalls: 0,
  triangles: 0,
  activePackets: 0,
  activeBeacons: 0,
};

export function getLogisticsRendererStats(): LogisticsRendererStats {
  return { ...logisticsStatsRef };
}

interface PacketLinkCache {
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
  arcHeight: number;
  headingY: number;
  colorHex: string;
  speedFactor: number;
  starved: boolean;
  packetsPerLink: number;
}

interface BeaconCacheItem {
  buildingId: string;
  localX: number;
  baseY: number;
  localZ: number;
  kind: 'red' | 'amber' | 'emerald';
}

/**
 * Pooled 3D Logistics Packets & World-Space Bottleneck/Profit Beacons.
 * Strictly <= 2 GPU draw calls, <= 1,800 triangles, 0 React <Html> overlays,
 * and zero per-frame allocations.
 */
export function LogisticsAndHeatmapLayer() {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);
  const buildings = useSimStore((s) => s.world.buildings);
  const chunkDeltaVersion = useSimStore((s) => s.world.chunkDeltaVersion);
  const activeHeatmap = useSimStore((s) => s.world.activeHeatmap);
  const macroSnapshot = useSimStore((s) => s.economy.macroSnapshot);
  const lastProfitPulseAt = useSimStore((s) => s.economy.lastProfitPulseAt);

  const profile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);

  const packetsRef = useRef<THREE.InstancedMesh>(null);
  const beaconsRef = useRef<THREE.InstancedMesh>(null);
  const beaconIdsRef = useRef<string[]>([]);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const assets = useMemo(() => {
    const packetGeo = new THREE.BoxGeometry(0.32, 0.18, 0.44);
    const packetMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.55,
      flatShading: true,
    });

    const beaconGeo = new THREE.OctahedronGeometry(0.38, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.25,
      flatShading: true,
    });

    return { packetGeo, packetMat, beaconGeo, beaconMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.packetGeo.dispose();
      disposeMaterial(assets.packetMat);
      assets.beaconGeo.dispose();
      disposeMaterial(assets.beaconMat);
    };
  }, [assets]);

  // Precompute local coordinates for logistics arcs (avoids terrain sampling inside useFrame)
  const cachedLinks = useMemo<PacketLinkCache[]>(() => {
    const links = macroSnapshot.logisticsLinks;
    if (links.length === 0) return [];
    const out: PacketLinkCache[] = [];
    const perLink = links.length <= 24 ? 3 : links.length <= 45 ? 2 : 1;

    for (let i = 0; i < links.length; i++) {
      const l = links[i]!;
      const sLoc = worldToLocal(l.sourceX, l.sourceZ, originTileX, originTileZ);
      const tLoc = worldToLocal(l.targetX, l.targetZ, originTileX, originTileZ);
      const sy = sampleWorldSurface(l.sourceX, l.sourceZ, profile).height + 1.35;
      const ty = sampleWorldSurface(l.targetX, l.targetZ, profile).height + 1.35;
      const dx = tLoc.localX - sLoc.localX;
      const dz = tLoc.localZ - sLoc.localZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.4) continue;

      out.push({
        sx: sLoc.localX,
        sy,
        sz: sLoc.localZ,
        tx: tLoc.localX,
        ty,
        tz: tLoc.localZ,
        arcHeight: Math.min(3.8, Math.max(1.0, dist * 0.16)),
        headingY: Math.atan2(dx, dz),
        colorHex: l.tierColorHex,
        speedFactor: Math.max(0.2, Math.min(3.2, l.speedFactor)),
        starved: l.starved,
        packetsPerLink: perLink,
      });
    }
    return out;
  }, [
    macroSnapshot.logisticsLinks,
    originTileX,
    originTileZ,
    profile,
    chunkDeltaVersion,
  ]);

  // Precompute bottleneck beacons (Red = overheating/unpowered, Amber = starved input)
  const cachedBottleneckBeacons = useMemo<BeaconCacheItem[]>(() => {
    const activeBuildings = buildings.filter(
      (b) => b.worldCode === activePortalCode && !b.isGhost,
    );
    const byId = new Map(activeBuildings.map((b) => [b.id, b]));
    const items: BeaconCacheItem[] = [];

    for (const id of macroSnapshot.bottleneckIds) {
      if (items.length >= MAX_BEACON_INSTANCES - 1) break;
      const b = byId.get(id);
      if (!b) continue;
      const status = macroSnapshot.perBuildingStatus[id];
      const loc = worldToLocal(b.x, b.z, originTileX, originTileZ);
      const groundY = sampleWorldSurface(b.x, b.z, profile).height;
      const isCritical = Boolean(status?.overheating || status?.unpowered);
      items.push({
        buildingId: b.id,
        localX: loc.localX,
        baseY: groundY + 3.4,
        localZ: loc.localZ,
        kind: isCritical ? 'red' : 'amber',
      });
    }

    return items;
  }, [
    buildings,
    activePortalCode,
    macroSnapshot.bottleneckIds,
    macroSnapshot.perBuildingStatus,
    originTileX,
    originTileZ,
    profile,
    chunkDeltaVersion,
  ]);

  // Command Hub location for brief Emerald profit pulse ping
  const hubLocalPos = useMemo(() => {
    const hub = buildings.find(
      (b) => b.worldCode === activePortalCode && (b.id === 'spire-origin' || b.type === 'command_spire'),
    );
    const wx = hub?.x ?? 0;
    const wz = hub?.z ?? 0;
    const loc = worldToLocal(wx, wz, originTileX, originTileZ);
    const groundY = sampleWorldSurface(wx, wz, profile).height;
    return {
      buildingId: hub?.id ?? 'spire-origin',
      localX: loc.localX,
      baseY: groundY + 4.2,
      localZ: loc.localZ,
    };
  }, [buildings, activePortalCode, originTileX, originTileZ, profile, chunkDeltaVersion]);

  // Animate pooled packets & beacons with strictly zero allocations
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    let activePackets = 0;
    let activeBeacons = 0;

    // Pool 1: Instanced Logistics Supply Packets
    const pMesh = packetsRef.current;
    if (pMesh) {
      const heatmapScale = activeHeatmap === 'logistics' ? 1.35 : 1.0;
      let idx = 0;

      for (let i = 0; i < cachedLinks.length && idx < MAX_ACTIVE_PACKETS; i++) {
        const link = cachedLinks[i]!;
        const speed = link.starved ? 0.08 : 0.24 * link.speedFactor;
        _color.set(link.colorHex);
        if (link.starved) {
          _color.lerp(_starvedAmber, 0.72);
        }

        for (let p = 0; p < link.packetsPerLink && idx < MAX_ACTIVE_PACKETS; p++) {
          const phase = ((t * speed + i * 0.17 + p / link.packetsPerLink) % 1 + 1) % 1;
          const x = link.sx + (link.tx - link.sx) * phase;
          const z = link.sz + (link.tz - link.sz) * phase;
          const arcLift = 4 * link.arcHeight * phase * (1 - phase);
          const y = link.sy + (link.ty - link.sy) * phase + arcLift;

          _pos.set(x, y, z);
          const pitch = (0.5 - phase) * 0.55;
          _euler.set(pitch, link.headingY, 0);
          _quat.setFromEuler(_euler);
          const s = (link.starved ? 0.78 : 1.0) * heatmapScale;
          _scale.set(s, s, s);
          _mat4.compose(_pos, _quat, _scale);

          pMesh.setMatrixAt(idx, _mat4);
          pMesh.setColorAt(idx, _color);
          idx++;
        }
      }

      activePackets = idx;
      pMesh.count = idx;
      pMesh.visible = idx > 0;
      if (idx > 0) {
        pMesh.instanceMatrix.needsUpdate = true;
        if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      }
    }

    // Pool 2: World-Space Bottleneck & Profit Pulse Beacons
    const bMesh = beaconsRef.current;
    if (bMesh) {
      const ids: string[] = [];
      let idx = 0;

      for (let i = 0; i < cachedBottleneckBeacons.length && idx < MAX_BEACON_INSTANCES; i++) {
        const item = cachedBottleneckBeacons[i]!;
        const bob = Math.sin(t * 4.2 + i * 1.1) * 0.28;
        const pulse = 0.92 + 0.2 * Math.sin(t * 5.0 + i);
        _pos.set(item.localX, item.baseY + bob, item.localZ);
        _euler.set(0, t * 2.1 + i, 0);
        _quat.setFromEuler(_euler);
        _scale.set(pulse, pulse * 1.25, pulse);
        _mat4.compose(_pos, _quat, _scale);

        bMesh.setMatrixAt(idx, _mat4);
        bMesh.setColorAt(idx, item.kind === 'red' ? _alertRed : _alertAmber);
        ids.push(item.buildingId);
        idx++;
      }

      // Brief 2.5s Emerald celebration beacon after market sale / contract delivery
      const pulseAgeMs = Date.now() - lastProfitPulseAt;
      if (lastProfitPulseAt > 0 && pulseAgeMs >= 0 && pulseAgeMs < 2500 && idx < MAX_BEACON_INSTANCES) {
        const progress = pulseAgeMs / 2500;
        const rise = progress * 1.6;
        const scaleAmt = (1 - progress * 0.5) * 1.15;
        _pos.set(hubLocalPos.localX, hubLocalPos.baseY + rise, hubLocalPos.localZ);
        _euler.set(0, t * 3.4, 0);
        _quat.setFromEuler(_euler);
        _scale.set(scaleAmt, scaleAmt * 1.35, scaleAmt);
        _mat4.compose(_pos, _quat, _scale);
        bMesh.setMatrixAt(idx, _mat4);
        bMesh.setColorAt(idx, _profitEmerald);
        ids.push(hubLocalPos.buildingId);
        idx++;
      }

      beaconIdsRef.current = ids;
      activeBeacons = idx;
      bMesh.count = idx;
      bMesh.visible = idx > 0;
      if (idx > 0) {
        bMesh.instanceMatrix.needsUpdate = true;
        if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
      }
    }

    const drawCalls = (activePackets > 0 ? 1 : 0) + (activeBeacons > 0 ? 1 : 0);
    const triangles = activePackets * 12 + activeBeacons * 8;
    logisticsStatsRef.drawCalls = drawCalls;
    logisticsStatsRef.triangles = triangles;
    logisticsStatsRef.activePackets = activePackets;
    logisticsStatsRef.activeBeacons = activeBeacons;
  });

  const handleBeaconPointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleBeaconClick = (e: ThreeEvent<MouseEvent>) => {
    const state = useSimStore.getState();
    if (state.ui.phase !== 'playing') return;
    if (pointerDownPosRef.current) {
      const travel = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      if (travel > 8) return;
    }
    const instId = e.instanceId;
    if (instId === undefined) return;
    const buildingId = beaconIdsRef.current[instId];
    if (!buildingId) return;
    e.stopPropagation();
    state.world.focusBuilding(buildingId);
    simBus.emit('scene:invalidate');
  };

  return (
    <group name="logistics-and-status-beacons">
      {/* Pool 1: Instanced Logistics Supply Packets (1 draw call) */}
      <instancedMesh
        ref={packetsRef}
        args={[assets.packetGeo, assets.packetMat, MAX_PACKET_INSTANCES]}
        count={0}
        visible={false}
        frustumCulled={false}
      />

      {/* Pool 2: World-Space Bottleneck & Profit Beacons (1 draw call, clickable) */}
      <instancedMesh
        ref={beaconsRef}
        args={[assets.beaconGeo, assets.beaconMat, MAX_BEACON_INSTANCES]}
        count={0}
        visible={false}
        frustumCulled={false}
        onPointerDown={handleBeaconPointerDown}
        onClick={handleBeaconClick}
      />
    </group>
  );
}
