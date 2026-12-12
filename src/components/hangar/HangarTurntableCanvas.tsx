import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  detectSoftwareGl,
  disposeObject3D,
  disposeRenderTarget,
} from '../../engine/gpuDispose';
import { simBus } from '../../services/simBus';
import { EXOCRAFT_SPECS, STARSHIP_PALETTES } from '../../systems/fleetEngine';
import { MULTI_TOOL_ARCHETYPES } from '../../systems/multiToolEngine';
import type {
  CorvetteBuild,
  ExocraftId,
  FreighterState,
  MultiToolInstance,
  StarshipInstance,
} from '../../types/simContract';

export interface HangarTurntableStats {
  mountCount: number;
  unmountCount: number;
  forcedContextLosses: number;
  lastAssetId: string | null;
}

const hangarStats: HangarTurntableStats = {
  mountCount: 0,
  unmountCount: 0,
  forcedContextLosses: 0,
  lastAssetId: null,
};

export function getHangarTurntableStats(): HangarTurntableStats {
  return { ...hangarStats };
}

export type HangarPreviewMode = 'starship' | 'corvette' | 'freighter' | 'exocraft' | 'multitool';

interface HangarTurntableProps {
  mode: HangarPreviewMode;
  assetId: string;
  starship?: StarshipInstance;
  corvette?: CorvetteBuild;
  freighter?: FreighterState;
  exocraftId?: ExocraftId | null;
  multiTool?: MultiToolInstance;
}

function makeMat(hex: string, roughness = 0.35, metalness = 0.55, emissiveHex?: string) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness,
    metalness,
    ...(emissiveHex ? { emissive: new THREE.Color(emissiveHex), emissiveIntensity: 0.65 } : {}),
  });
}

function buildHangarModelGroup(props: HangarTurntableProps): THREE.Group {
  const root = new THREE.Group();

  if (props.mode === 'starship' && props.starship) {
    const { dna } = props.starship;
    const palette = STARSHIP_PALETTES[dna.paletteIdx % STARSHIP_PALETTES.length]!;
    const hullMat = makeMat(palette[0], 0.32, 0.62);
    const wingMat = makeMat(palette[1], 0.42, 0.48);
    const accentMat = makeMat(palette[2], 0.25, 0.5, palette[2]);
    const glassMat = makeMat('#7dd3fc', 0.12, 0.25, '#38bdf8');

    // Fuselage by class
    let hullGeo: THREE.BufferGeometry;
    if (dna.shipClass === 'fighter') {
      hullGeo = new THREE.ConeGeometry(0.65, 3.0, 6).rotateX(Math.PI / 2);
    } else if (dna.shipClass === 'hauler') {
      hullGeo = new THREE.BoxGeometry(1.4, 0.9, 2.6);
    } else if (dna.shipClass === 'explorer') {
      hullGeo = new THREE.CapsuleGeometry(0.62, 1.3, 4, 10).rotateX(Math.PI / 2);
    } else if (dna.shipClass === 'solar_sail') {
      hullGeo = new THREE.CylinderGeometry(0.24, 0.55, 3.1, 8).rotateX(Math.PI / 2);
    } else if (dna.shipClass === 'exotic_living') {
      hullGeo = new THREE.IcosahedronGeometry(0.95, 1);
    } else {
      hullGeo = new THREE.BoxGeometry(1.15, 0.68, 2.25);
    }
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.set(0, 0.72, 0);
    root.add(hull);

    // Wings scaled by wingIdx
    const wingSpan = 2.6 + (dna.wingIdx % 5) * 0.32;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingSpan, 0.14, 1.05), wingMat);
    wing.position.set(0, 0.66, -0.15);
    root.add(wing);

    // Solar sails if solar_sail
    if (dna.shipClass === 'solar_sail') {
      const sailGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.06, 6).rotateZ(Math.PI / 2);
      const sailL = new THREE.Mesh(sailGeo, accentMat);
      sailL.position.set(-1.75, 0.78, -0.1);
      const sailR = new THREE.Mesh(sailGeo, accentMat);
      sailR.position.set(1.75, 0.78, -0.1);
      root.add(sailL, sailR);
    }

    // Fin
    const finH = 0.75 + (dna.finIdx % 4) * 0.18;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, finH, 0.85), accentMat);
    fin.position.set(0, 0.72 + finH * 0.5, -0.8);
    root.add(fin);

    // Cockpit canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), glassMat);
    canopy.scale.set(0.9, 0.65, 1.35);
    canopy.position.set(0, 1.02, 0.45);
    root.add(canopy);

    // Twin or single thruster
    const thrusterCount = (dna.thrusterIdx % 2) + 1;
    for (let i = 0; i < thrusterCount; i++) {
      const tx = thrusterCount === 2 ? (i === 0 ? -0.35 : 0.35) : 0;
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.28, 0.42, 8).rotateX(Math.PI / 2),
        accentMat,
      );
      nozzle.position.set(tx, 0.7, -1.35);
      root.add(nozzle);
    }
    return root;
  }

  if (props.mode === 'corvette' && props.corvette) {
    const slotLayouts: Record<string, [number, number, number, number, number, number]> = {
      cockpit: [0, 0.78, 1.45, 0.9, 0.6, 0.95],
      hab_bay: [0, 0.8, 0.25, 1.25, 0.75, 1.25],
      reactor: [0, 0.78, -0.95, 1.05, 0.68, 1.0],
      shield_core: [0, 1.32, 0.2, 0.7, 0.36, 0.7],
      cargo_pod: [0, 0.48, -0.35, 1.45, 0.42, 1.15],
      wing_left: [-1.35, 0.74, -0.2, 1.35, 0.14, 1.25],
      wing_right: [1.35, 0.74, -0.2, 1.35, 0.14, 1.25],
      thruster: [0, 0.74, -1.68, 0.95, 0.45, 0.55],
    };
    for (const mod of props.corvette.modules) {
      const cfg = slotLayouts[mod.slotType];
      if (!cfg) continue;
      const [x, y, z, sx, sy, sz] = cfg;
      const isGlow = mod.slotType === 'thruster' || mod.slotType === 'shield_core' || mod.slotType === 'reactor';
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx * (1 + mod.variantIdx * 0.06), sy, sz),
        makeMat(mod.tintHex, 0.32, 0.56, isGlow ? mod.tintHex : undefined),
      );
      mesh.position.set(x, y, z);
      root.add(mesh);
    }
    return root;
  }

  if (props.mode === 'freighter' && props.freighter) {
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.52, 3.6),
      makeMat('#cbd5e1', 0.34, 0.64),
    );
    spine.position.set(0, 0.85, 0);
    const wings = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.2, 1.4),
      makeMat('#475569', 0.45, 0.52),
    );
    wings.position.set(0, 0.8, -0.2);
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.38, 0.7),
      makeMat('#38bdf8', 0.2, 0.35, '#38bdf8'),
    );
    bridge.position.set(0, 1.25, -0.95);
    root.add(spine, wings, bridge);

    const escortCount = Math.min(4, props.freighter.frigates.length);
    for (let i = 0; i < escortCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const zOff = i < 2 ? 0.7 : -0.7;
      const frig = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.85, 5).rotateX(Math.PI / 2),
        makeMat('#93c5fd', 0.35, 0.55),
      );
      frig.position.set(side * 1.45, 0.62 + (i % 2) * 0.25, zOff);
      root.add(frig);
    }
    return root;
  }

  if (props.mode === 'exocraft') {
    const id: ExocraftId = props.exocraftId ?? 'roamer';
    const spec = EXOCRAFT_SPECS[id];
    const bodyMat = makeMat(spec.accentHex, 0.34, 0.52);
    const darkMat = makeMat('#1e293b', 0.55, 0.38);
    const glassMat = makeMat('#bae6fd', 0.14, 0.25, '#38bdf8');

    if (id === 'nautilon') {
      const sub = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.55, 1.35, 6, 12).rotateX(Math.PI / 2),
        bodyMat,
      );
      sub.position.set(0, 0.78, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), glassMat);
      dome.position.set(0, 0.82, 0.72);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.55), darkMat);
      fin.position.set(0, 0.78, -0.2);
      root.add(sub, dome, fin);
    } else if (id === 'nomad') {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.45, 2.0), bodyMat);
      hull.position.set(0, 0.78, 0);
      const skirt = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.2, 8, 16).rotateX(Math.PI / 2),
        darkMat,
      );
      skirt.scale.set(0.95, 1.25, 1);
      skirt.position.set(0, 0.48, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), glassMat);
      dome.position.set(0, 1.04, 0.2);
      root.add(hull, skirt, dome);
    } else {
      const heavy = id === 'colossus';
      const bike = id === 'pilgrim';
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(heavy ? 1.55 : bike ? 0.65 : 1.15, heavy ? 0.85 : 0.52, heavy ? 2.4 : 1.95),
        bodyMat,
      );
      body.position.set(0, heavy ? 0.88 : 0.68, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), glassMat);
      dome.scale.set(0.9, 0.65, 1.1);
      dome.position.set(0, heavy ? 1.35 : 1.0, 0.25);
      root.add(body, dome);

      const wheelGeo = new THREE.CylinderGeometry(heavy ? 0.45 : 0.34, heavy ? 0.45 : 0.34, 0.28, 12).rotateZ(Math.PI / 2);
      const coords: [number, number][] = bike
        ? [
            [0, 0.82],
            [0, -0.82],
          ]
        : heavy
          ? [
              [-0.92, 0.88],
              [0.92, 0.88],
              [-0.92, 0],
              [0.92, 0],
              [-0.92, -0.88],
              [0.92, -0.88],
            ]
          : [
              [-0.74, 0.72],
              [0.74, 0.72],
              [-0.74, -0.72],
              [0.74, -0.72],
            ];
      for (const [wx, wz] of coords) {
        const w = new THREE.Mesh(wheelGeo, darkMat);
        w.position.set(wx, heavy ? 0.46 : 0.35, wz);
        root.add(w);
      }
    }
    return root;
  }

  // Multi-Tool archetype preview
  const arch = props.multiTool
    ? MULTI_TOOL_ARCHETYPES[props.multiTool.archetype]
    : MULTI_TOOL_ARCHETYPES.pistol;
  const bodyMat = makeMat('#e2e8f0', 0.28, 0.6);
  const accentMat = makeMat(arch.accentHex, 0.22, 0.45, arch.accentHex);
  const gripMat = makeMat('#334155', 0.5, 0.4);

  if (arch.id === 'royal_staff') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.1, 10).rotateZ(Math.PI / 2), gripMat);
    shaft.position.set(0, 0.85, 0);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), accentMat);
    head.position.set(1.45, 0.85, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.07, 8, 18), bodyMat);
    ring.position.set(1.45, 0.85, 0);
    root.add(shaft, head, ring);
  } else {
    const barrelLen = arch.id === 'pistol' ? 1.5 : 2.55;
    const barrel = new THREE.Mesh(
      new THREE.BoxGeometry(barrelLen, arch.id === 'experimental' ? 0.56 : 0.42, 0.42),
      bodyMat,
    );
    barrel.position.set(0.15, 0.95, 0);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.3), gripMat);
    grip.position.set(-0.55, 0.55, 0);
    grip.rotation.z = 0.22;
    const emitter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 0.45, 8).rotateZ(Math.PI / 2),
      accentMat,
    );
    emitter.position.set(barrelLen * 0.5 + 0.3, 0.95, 0);
    const crystal = new THREE.Mesh(
      arch.id === 'alien' ? new THREE.IcosahedronGeometry(0.36, 0) : new THREE.BoxGeometry(0.75, 0.16, 0.48),
      accentMat,
    );
    crystal.position.set(0.25, 1.24, 0);
    root.add(barrel, grip, emitter, crystal);
  }

  return root;
}

function HangarStage(props: HangarTurntableProps & { isSoftwareGl: boolean }) {
  const { gl, scene, invalidate } = useThree();
  const pivotRef = useRef<THREE.Group>(null);
  const timerRef = useRef<THREE.Timer | null>(null);

  const modelGroup = useMemo(
    () => buildHangarModelGroup(props),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.mode, props.assetId, props.starship, props.corvette, props.freighter, props.exocraftId, props.multiTool],
  );

  useEffect(() => {
    timerRef.current = new THREE.Timer();
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.16;
    gl.outputColorSpace = THREE.SRGBColorSpace;

    if (props.isSoftwareGl) {
      invalidate();
      return;
    }

    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();
    invalidate();

    return () => {
      scene.environment = null;
      disposeRenderTarget(envTarget);
    };
  }, [gl, scene, invalidate, props.isSoftwareGl]);

  useEffect(() => {
    invalidate();
    return () => {
      disposeObject3D(modelGroup);
    };
  }, [modelGroup, invalidate]);

  useEffect(() => {
    if (props.isSoftwareGl) {
      invalidate();
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      timerRef.current?.update();
      invalidate();
    }, 66);
    return () => window.clearInterval(id);
  }, [props.isSoftwareGl, invalidate]);

  useFrame(() => {
    if (!pivotRef.current) return;
    if (props.isSoftwareGl) {
      pivotRef.current.rotation.y = 0.62;
      return;
    }
    const dt = timerRef.current ? Math.min(timerRef.current.getDelta(), 0.1) : 0.016;
    pivotRef.current.rotation.y += dt * 0.52;
  });

  useEffect(() => {
    hangarStats.lastAssetId = props.assetId;
  }, [props.assetId]);

  return (
    <>
      <color attach="background" args={['#0b1424']} />
      <hemisphereLight args={['#bae6fd', '#1e293b', 0.95]} />
      <directionalLight position={[4.5, 6.5, 4.5]} intensity={2.15} color="#fff4dc" />
      <directionalLight position={[-4, 3, -3]} intensity={0.75} color="#38bdf8" />

      <mesh position={[0, -0.45, 0]}>
        <cylinderGeometry args={[1.95, 2.15, 0.24, 28]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.58} />
      </mesh>
      <mesh position={[0, -0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.52, 1.72, 32]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.68} />
      </mesh>

      <group ref={pivotRef} position={[0, -0.3, 0]}>
        <primitive object={modelGroup} />
      </group>
    </>
  );
}

/**
 * Strict Singleton 3D Turntable for the Hangar Workshop & Multi-Tool Bench.
 * Pauses main canvas via PREVIEW_CARD_STATE and explicitly disposes + forces context loss on unmount.
 */
export function HangarTurntableCanvas(props: HangarTurntableProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  useEffect(() => {
    hangarStats.mountCount += 1;
    return () => {
      hangarStats.unmountCount += 1;
      if (sceneRef.current) {
        disposeObject3D(sceneRef.current);
        sceneRef.current = null;
      }
      if (glRef.current) {
        try {
          const ctx = glRef.current.getContext();
          glRef.current.dispose();
          if (!ctx.isContextLost()) {
            glRef.current.forceContextLoss();
          }
          hangarStats.forcedContextLosses += 1;
        } catch {
          // Ignore if already lost
        }
        glRef.current = null;
      }
      simBus.emit('PREVIEW_CARD_STATE', { open: false, assetId: null });
    };
  }, []);

  useEffect(() => {
    simBus.emit('PREVIEW_CARD_STATE', { open: true, assetId: props.assetId });
  }, [props.assetId]);

  return (
    <div
      data-testid="hangar-turntable-canvas"
      className="relative h-44 w-full overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)]"
    >
      <Canvas
        frameloop="demand"
        dpr={isSoftwareGl ? 1 : [1, 1.5]}
        camera={{ fov: 38, position: [4.2, 2.75, 4.6], near: 0.1, far: 45 }}
        gl={{ antialias: !isSoftwareGl, powerPreference: 'high-performance' }}
        onCreated={({ gl, scene }) => {
          glRef.current = gl;
          sceneRef.current = scene;
        }}
      >
        <HangarStage {...props} isSoftwareGl={isSoftwareGl} />
      </Canvas>
    </div>
  );
}
