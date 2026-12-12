import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  detectSoftwareGl,
  disposeObject3D,
  disposeRenderTarget,
} from '../../engine/gpuDispose';
import { buildTurntableSpecimenGroup } from '../../scene/proceduralOrganisms';
import { simBus } from '../../services/simBus';
import type { DiscoveryCategory } from '../../types/simContract';

export interface TurntableLifecycleStats {
  mountCount: number;
  unmountCount: number;
  forcedContextLosses: number;
  lastAssetId: string | null;
}

const lifecycleStats: TurntableLifecycleStats = {
  mountCount: 0,
  unmountCount: 0,
  forcedContextLosses: 0,
  lastAssetId: null,
};

export function getTurntableLifecycleStats(): TurntableLifecycleStats {
  return { ...lifecycleStats };
}

interface TurntableStageProps {
  assetId: string;
  category: DiscoveryCategory;
  niche?: string;
  paletteHex: [string, string, string];
  morphologySeed: number;
  isSoftwareGl: boolean;
}

function TurntableStage({
  assetId,
  category,
  niche,
  paletteHex,
  morphologySeed,
  isSoftwareGl,
}: TurntableStageProps) {
  const { gl, scene, invalidate } = useThree();
  const pivotRef = useRef<THREE.Group>(null);
  const timerRef = useRef<THREE.Timer | null>(null);

  const specimenGroup = useMemo(
    () => buildTurntableSpecimenGroup(category, niche, paletteHex, morphologySeed),
    [category, niche, paletteHex, morphologySeed],
  );

  // Studio PMREM reflections (skipped on CPU software WebGL to prevent modal open hitch)
  useEffect(() => {
    timerRef.current = new THREE.Timer();
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.15;
    gl.outputColorSpace = THREE.SRGBColorSpace;

    if (isSoftwareGl) {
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
  }, [gl, scene, invalidate, isSoftwareGl]);

  // Dispose specimen meshes cleanly on change/unmount
  useEffect(() => {
    invalidate();
    return () => {
      disposeObject3D(specimenGroup);
    };
  }, [specimenGroup, invalidate]);

  // Paced gentle orbit turntable (pauses on software WebGL after initial hero pose)
  useEffect(() => {
    if (isSoftwareGl) {
      invalidate();
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      timerRef.current?.update();
      invalidate();
    }, 66);
    return () => window.clearInterval(id);
  }, [isSoftwareGl, invalidate]);

  useFrame(() => {
    if (!pivotRef.current) return;
    if (isSoftwareGl) {
      pivotRef.current.rotation.y = 0.55;
      return;
    }
    const dt = timerRef.current ? Math.min(timerRef.current.getDelta(), 0.1) : 0.016;
    pivotRef.current.rotation.y += dt * 0.55;
  });

  // Track active assetId cleanly
  useEffect(() => {
    lifecycleStats.lastAssetId = assetId;
  }, [assetId]);

  return (
    <>
      <color attach="background" args={['#0c1626']} />
      <hemisphereLight args={['#bae6fd', '#1e293b', 0.9]} />
      <directionalLight position={[4, 6, 4]} intensity={2.1} color="#fff3d6" />
      <directionalLight position={[-4, 3, -3]} intensity={0.7} color="#38bdf8" />

      {/* Studio Plinth */}
      <mesh position={[0, -0.52, 0]}>
        <cylinderGeometry args={[1.55, 1.75, 0.28, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.42} metalness={0.55} />
      </mesh>
      <mesh position={[0, -0.37, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.22, 1.38, 32]} />
        <meshBasicMaterial color={paletteHex[2]} transparent opacity={0.7} />
      </mesh>

      <group ref={pivotRef} position={[0, -0.36, 0]}>
        <primitive object={specimenGroup} />
      </group>
    </>
  );
}

interface DiscoveryTurntableCanvasProps {
  assetId: string;
  category: DiscoveryCategory;
  niche?: string;
  paletteHex: [string, string, string];
  morphologySeed: number;
}

/**
 * Strict Singleton 3D Turntable for the Discovery Atlas selected specimen ONLY.
 * Emits PREVIEW_CARD_STATE { open: true } to pause the main 3D canvas while active,
 * and explicitly calls disposeObject3D(scene), gl.dispose(), and gl.forceContextLoss() on unmount.
 */
export function DiscoveryTurntableCanvas({
  assetId,
  category,
  niche,
  paletteHex,
  morphologySeed,
}: DiscoveryTurntableCanvasProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  useEffect(() => {
    lifecycleStats.mountCount += 1;
    return () => {
      lifecycleStats.unmountCount += 1;
      if (sceneRef.current) {
        disposeObject3D(sceneRef.current);
        sceneRef.current = null;
      }
      if (glRef.current) {
        try {
          glRef.current.dispose();
          glRef.current.forceContextLoss();
          lifecycleStats.forcedContextLosses += 1;
        } catch {
          // Ignore if context already lost
        }
        glRef.current = null;
      }
      simBus.emit('PREVIEW_CARD_STATE', { open: false, assetId: null });
    };
  }, []);

  useEffect(() => {
    simBus.emit('PREVIEW_CARD_STATE', { open: true, assetId });
  }, [assetId]);

  return (
    <div
      data-testid="atlas-turntable-canvas"
      className="relative h-48 w-full overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)]"
    >
      <Canvas
        frameloop="demand"
        dpr={isSoftwareGl ? 1 : [1, 1.5]}
        camera={{ fov: 38, position: [3.9, 2.65, 4.4], near: 0.1, far: 40 }}
        gl={{ antialias: !isSoftwareGl, powerPreference: 'high-performance' }}
        onCreated={({ gl, scene }) => {
          glRef.current = gl;
          sceneRef.current = scene;
        }}
      >
        <TurntableStage
          assetId={assetId}
          category={category}
          niche={niche}
          paletteHex={paletteHex}
          morphologySeed={morphologySeed}
          isSoftwareGl={isSoftwareGl}
        />
      </Canvas>
    </div>
  );
}
