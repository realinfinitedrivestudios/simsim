import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MICROCOPY } from '../data/microcopy';
import { detectSoftwareGl } from '../engine/gpuDispose';
import { hideNativeSplash } from '../services/nativeBridge';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { AtmosphereAndSky } from './AtmosphereAndSky';
import { CameraRig } from './CameraRig';
import { ContentDnaLandmarks } from './ContentDnaLandmarks';
import { DroneFleet3D } from './DroneFleet3D';
import { FleetAndExocraftRenderer } from './FleetAndExocraftRenderer';
import { FloatingPopsPool } from './FloatingPopsPool';
import { disposeGlbHotSwapCache } from './GlbHotSwapLoader';
import { KitbashBuildingRenderer } from './KitbashBuildingRenderer';
import { LivingEcosystem } from './LivingEcosystem';
import { LogisticsAndHeatmapLayer } from './LogisticsAndHeatmapLayer';
import {
  buildProceduralPmremEnv,
  disposeActivePmremEnv,
} from './pmremEnvironment';
import { SprintCombatLayer } from './SprintCombatLayer';
import { ecosystemBridge } from './visorTargetsBridge';
import { type HoverGroundPoint, WorldTerrainMesh } from './WorldTerrainMesh';
import { WorldVfxAndDrones } from './WorldVfxAndDrones';

export interface LiveWebGlStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  isSoftwareGl: boolean;
}

const liveStatsRef: LiveWebGlStats = {
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  isSoftwareGl: false,
};

export function getLiveWebGlStats(): LiveWebGlStats {
  return { ...liveStatsRef };
}

let ambientDriverPausedFlag = false;
export function isAmbientDriverPaused(): boolean {
  return ambientDriverPausedFlag;
}

let activeCanvasHandles: {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  invalidate: () => void;
} | null = null;

/**
 * Synchronous same-tick Photo Mode PNG snapshot compatible with preserveDrawingBuffer: false.
 */
export function capturePhotoDataUrl(): string | null {
  if (!activeCanvasHandles) return null;
  const { gl, scene, camera } = activeCanvasHandles;
  if (gl.getContext().isContextLost()) return null;
  gl.render(scene, camera);
  try {
    return gl.domElement.toDataURL('image/png');
  } catch {
    return null;
  }
}

interface SceneEnvironmentProps {
  isSoftwareGl: boolean;
  onContextLostChange: (lost: boolean) => void;
}

/**
 * Configures procedural studio PMREM reflections, ACESFilmic tone mapping,
 * THREE.PCFShadowMap, webglcontextlost recovery, visibility cache pruning,
 * live renderer.info sampling, and a single paced ambient demand-invalidation driver.
 */
function SceneLifecycle({ isSoftwareGl, onContextLostChange }: SceneEnvironmentProps) {
  const { gl, scene, camera, invalidate } = useThree();
  const activeDrawer = useSimStore((s) => s.ui.activeDrawer);
  const phase = useSimStore((s) => s.ui.phase);
  const reducedMotion = useSimStore((s) => s.settings.settings.reducedMotion);
  const ambientMotionEnabled = useSimStore((s) => s.settings.settings.ambientMotionEnabled);

  const timerRef = useRef<THREE.Timer | null>(null);
  const firstFrameSignaledRef = useRef(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    activeCanvasHandles = { gl, scene, camera, invalidate };
    return () => {
      if (activeCanvasHandles?.gl === gl) {
        activeCanvasHandles = null;
      }
    };
  }, [gl, scene, camera, invalidate]);

  useFrame(() => {
    if (gl.getContext().isContextLost()) return;
    if (!firstFrameSignaledRef.current) {
      firstFrameSignaledRef.current = true;
      hideNativeSplash();
    }
    liveStatsRef.calls = gl.info.render.calls;
    liveStatsRef.triangles = gl.info.render.triangles;
    liveStatsRef.geometries = gl.info.memory.geometries;
    liveStatsRef.textures = gl.info.memory.textures;
    liveStatsRef.isSoftwareGl = isSoftwareGl;
  });

  useEffect(() => {
    const el = gl.domElement;
    const onLost = (e: Event) => {
      e.preventDefault();
      onContextLostChange(true);
      simBus.emit('WEBGL_CONTEXT_EVENT', { phase: 'lost' });
    };
    const onRestored = () => {
      onContextLostChange(false);
      gl.shadowMap.enabled = !isSoftwareGl;
      gl.shadowMap.type = THREE.PCFShadowMap;
      gl.shadowMap.needsUpdate = true;
      buildProceduralPmremEnv(gl, scene);
      simBus.emit('WEBGL_CONTEXT_EVENT', { phase: 'restored' });
      invalidate();
    };

    el.addEventListener('webglcontextlost', onLost, false);
    el.addEventListener('webglcontextrestored', onRestored, false);
    return () => {
      el.removeEventListener('webglcontextlost', onLost, false);
      el.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }, [gl, scene, isSoftwareGl, invalidate, onContextLostChange]);

  // Free transient caches cleanly when tab goes hidden on Web / Android
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden) {
        ambientDriverPausedFlag = true;
        disposeGlbHotSwapCache();
      } else {
        if (!gl.getContext().isContextLost()) invalidate();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [gl, invalidate]);

  useEffect(() => {
    timerRef.current = new THREE.Timer();

    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.12;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.shadowMap.enabled = !isSoftwareGl;
    gl.shadowMap.type = THREE.PCFShadowMap;

    buildProceduralPmremEnv(gl, scene);
    invalidate();

    const unsubInvalidate = simBus.on('scene:invalidate', () => {
      if (!gl.getContext().isContextLost()) {
        invalidate();
      }
    });

    return () => {
      unsubInvalidate();
      disposeActivePmremEnv(scene);
    };
  }, [gl, scene, isSoftwareGl, invalidate]);

  useEffect(() => {
    const unsubPreview = simBus.on('PREVIEW_CARD_STATE', ({ open }) => {
      ecosystemBridge.previewCardOpen = open;
      setPreviewOpen(open);
      if (!open && !gl.getContext().isContextLost()) invalidate();
    });
    return () => unsubPreview();
  }, [gl, invalidate]);

  // Single paced ambient invalidation driver (pauses when full drawers, previews, or hidden cover viewport)
  useEffect(() => {
    const isCovered =
      previewOpen ||
      activeDrawer !== 'none' ||
      phase === 'paused' ||
      phase === 'sprint_summary' ||
      !ambientMotionEnabled;

    if (isCovered) {
      ambientDriverPausedFlag = true;
      return;
    }
    ambientDriverPausedFlag = typeof document !== 'undefined' ? document.hidden : false;

    if (isSoftwareGl) {
      let cancelled = false;
      let timerId = 0;

      const scheduleAfterDraw = () => {
        if (cancelled) return;
        const rawGl = gl.getContext() as WebGL2RenderingContext;
        if (rawGl.isContextLost()) return;
        const sync =
          typeof rawGl.fenceSync === 'function'
            ? rawGl.fenceSync(rawGl.SYNC_GPU_COMMANDS_COMPLETE, 0)
            : null;
        if (sync) rawGl.flush();

        const poll = () => {
          if (cancelled || rawGl.isContextLost()) {
            if (sync && !rawGl.isContextLost()) rawGl.deleteSync(sync);
            return;
          }
          const status = sync ? rawGl.getSyncParameter(sync, rawGl.SYNC_STATUS) : rawGl.SIGNALED;
          if (status === rawGl.UNSIGNALED) {
            timerId = window.setTimeout(poll, 16);
          } else {
            if (sync) rawGl.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!cancelled && !document.hidden && phase === 'playing' && !rawGl.isContextLost()) {
                timerRef.current?.update();
                invalidate();
                scheduleAfterDraw();
              }
            }, 650);
          }
        };

        timerId = window.setTimeout(poll, 16);
      };

      if (!gl.getContext().isContextLost()) {
        invalidate();
      }
      if (phase === 'playing') {
        scheduleAfterDraw();
      }

      return () => {
        cancelled = true;
        window.clearTimeout(timerId);
      };
    }

    const intervalMs = reducedMotion ? 220 : 66;
    const id = window.setInterval(() => {
      if (document.hidden || gl.getContext().isContextLost()) return;
      timerRef.current?.update();
      invalidate();
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [previewOpen, activeDrawer, phase, reducedMotion, ambientMotionEnabled, isSoftwareGl, gl, invalidate]);

  return null;
}

export function SimCanvas() {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const qualityPreset = useSimStore((s) => s.settings.settings.qualityPreset);
  const [contextLost, setContextLost] = useState(false);
  const [hoverGround, setHoverGround] = useState<HoverGroundPoint | null>(null);

  const canvasDpr: number | [number, number] = isSoftwareGl
    ? 1
    : qualityPreset === 'battery'
      ? 1
      : qualityPreset === 'balanced'
        ? [1, 1.5]
        : [1, 2];

  return (
    <div
      data-testid="sim-canvas-container"
      className="fixed inset-0 w-full h-full bg-[var(--color-void)]"
      style={{ touchAction: 'none' }}
    >
      <Canvas
        frameloop="demand"
        dpr={canvasDpr}
        shadows={isSoftwareGl || qualityPreset === 'battery' ? false : 'percentage'}
        camera={{ fov: 44, near: 0.4, far: 280, position: [22, 15, 22] }}
        gl={{
          preserveDrawingBuffer: false,
          antialias: false,
          powerPreference: 'high-performance',
          alpha: false,
        }}
        onCreated={({ gl }) => {
          gl.shadowMap.enabled = !isSoftwareGl && qualityPreset !== 'battery';
          gl.shadowMap.type = THREE.PCFShadowMap;
        }}
      >
        <AtmosphereAndSky isSoftwareGl={isSoftwareGl} />
        <SceneLifecycle
          isSoftwareGl={isSoftwareGl}
          onContextLostChange={setContextLost}
        />
        <CameraRig isSoftwareGl={isSoftwareGl} />
        <WorldTerrainMesh onHoverGround={setHoverGround} hoverGround={hoverGround} />
        <LivingEcosystem />
        <KitbashBuildingRenderer hoverGround={hoverGround} />
        <ContentDnaLandmarks />
        <LogisticsAndHeatmapLayer />
        <SprintCombatLayer />
        <DroneFleet3D />
        <FleetAndExocraftRenderer />
        <WorldVfxAndDrones isSoftwareGl={isSoftwareGl} />
        <FloatingPopsPool />
      </Canvas>

      {contextLost && (
        <div
          data-testid="webgl-context-lost-banner"
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-void)] p-6 text-center"
        >
          <div className="max-w-sm rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-6 shadow-2xl">
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink-primary)]">
              {MICROCOPY.photo.restoring3d}
            </h2>
            <p className="mt-2 text-sm text-[var(--color-ink-secondary)]">
              {MICROCOPY.photo.paused3dHelp}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
