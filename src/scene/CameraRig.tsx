import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import type { CameraPreset } from '../types/simContract';
import { computeRebaseCheck, localToWorld } from '../universe/chunkManager';
import { gameJuiceController } from './gameJuiceController';

// Zero-GC scratch vectors
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _shakeVec = new THREE.Vector3();
const _presetGoalPos = new THREE.Vector3();

const BASE_FOV_DEG = 44;

const PRESET_OFFSETS: Record<CameraPreset, [number, number, number]> = {
  street: [9.2, 4.6, 10.6],
  diorama: [17.5, 13.5, 22.0],
  overview: [36.0, 62.0, 42.0],
};

interface CameraRigProps {
  isSoftwareGl: boolean;
}

export function CameraRig({ isSoftwareGl }: CameraRigProps) {
  const phase = useSimStore((s) => s.ui.phase);
  const photoMode = useSimStore((s) => s.ui.photoMode);
  const sensitivity = useSimStore((s) => s.settings.settings.cameraSensitivity);
  const cameraPreset = useSimStore((s) => s.settings.settings.cameraPreset);
  const photoFovDeg = useSimStore((s) => s.settings.settings.photoFovDeg);
  const reducedMotion = useSimStore((s) => s.settings.settings.reducedMotion);
  const cameraShakeScale = useSimStore((s) => s.settings.settings.cameraShakeScale);

  const controlsRef = useRef<OrbitControlsImpl>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const tourAngleRef = useRef(0.55);
  const transitionedToPlayRef = useRef(false);
  const lastFocusSyncRef = useRef(0);
  const lastShakeAppliedRef = useRef(new THREE.Vector3());
  const presetTransitionRef = useRef<CameraPreset | null>(null);
  const prevPresetRef = useRef<CameraPreset>(cameraPreset);
  const { camera, invalidate } = useThree();

  // Trigger smooth camera preset glide when user changes preset
  useEffect(() => {
    if (prevPresetRef.current !== cameraPreset) {
      prevPresetRef.current = cameraPreset;
      presetTransitionRef.current = cameraPreset;
      invalidate();
    }
  }, [cameraPreset, invalidate]);

  // Reset camera smoothly over landing pad whenever warping to a new world
  useEffect(() => {
    const unsubWarp = simBus.on('WORLD_WARPED', () => {
      lastShakeAppliedRef.current.set(0, 0, 0);
      presetTransitionRef.current = null;
      camera.position.set(17.5, 13.5, 22.0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 1.8, 0);
        controlsRef.current.update();
      }
      invalidate();
    });
    return () => unsubWarp();
  }, [camera, invalidate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        keysRef.current.add(key);
        invalidate();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const clearKeys = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [invalidate]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.08);
    const controls = controlsRef.current;

    // 0) Undo any previous trauma² shake offset cleanly BEFORE any motion so controls never drift
    if (lastShakeAppliedRef.current.lengthSq() > 0) {
      camera.position.sub(lastShakeAppliedRef.current);
      if (controls) {
        controls.target.sub(lastShakeAppliedRef.current);
      }
      lastShakeAppliedRef.current.set(0, 0, 0);
    }

    // Apply smooth FOV transitions in Photo Mode (or restore baseline FOV)
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = photoMode ? photoFovDeg : BASE_FOV_DEG;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        if (reducedMotion || isSoftwareGl) {
          camera.fov = targetFov;
        } else {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-8 * dt));
        }
        camera.updateProjectionMatrix();
      }
    }

    if (phase === 'title') {
      transitionedToPlayRef.current = false;
      if (!isSoftwareGl) {
        tourAngleRef.current += dt * 0.12;
      }
      const a = tourAngleRef.current;
      _desiredPos.set(Math.cos(a) * 24.5, 8.6 + Math.sin(a * 0.6) * 0.9, Math.sin(a) * 24.5);
      _desiredTarget.set(-2.2, 3.8, -1.5);
      if (isSoftwareGl) {
        camera.position.copy(_desiredPos);
        camera.lookAt(_desiredTarget);
      } else {
        const damp = 1 - Math.exp(-3.5 * dt);
        camera.position.lerp(_desiredPos, damp);
        camera.lookAt(_desiredTarget);
      }
      return;
    }

    if (!transitionedToPlayRef.current) {
      transitionedToPlayRef.current = true;
      camera.position.set(17.5, 13.5, 22.0);
      if (controls) {
        controls.target.set(0, 1.8, 0);
        controls.update();
      }
    }

    if (phase === 'playing' && controls) {
      // Optional camera preset glide (cancelled immediately if user grabs orbit)
      if (presetTransitionRef.current) {
        const off = PRESET_OFFSETS[presetTransitionRef.current];
        _presetGoalPos.set(
          controls.target.x + off[0],
          controls.target.y + off[1],
          controls.target.z + off[2],
        );
        if (reducedMotion || isSoftwareGl) {
          camera.position.copy(_presetGoalPos);
          controls.update();
          presetTransitionRef.current = null;
        } else {
          const damp = 1 - Math.exp(-6.5 * dt);
          camera.position.lerp(_presetGoalPos, damp);
          controls.update();
          if (camera.position.distanceToSquared(_presetGoalPos) < 0.08) {
            camera.position.copy(_presetGoalPos);
            controls.update();
            presetTransitionRef.current = null;
          }
        }
      }

      // Smooth infinite WASD / Arrow camera pan across floating-origin chunks
      const keys = keysRef.current;
      if (keys.size > 0) {
        presetTransitionRef.current = null;
        camera.getWorldDirection(_forward);
        _forward.y = 0;
        if (_forward.lengthSq() > 0.0001) _forward.normalize();
        _right.crossVectors(_forward, THREE.Object3D.DEFAULT_UP).normalize();

        _move.set(0, 0, 0);
        if (keys.has('w') || keys.has('arrowup')) _move.add(_forward);
        if (keys.has('s') || keys.has('arrowdown')) _move.sub(_forward);
        if (keys.has('d') || keys.has('arrowright')) _move.add(_right);
        if (keys.has('a') || keys.has('arrowleft')) _move.sub(_right);

        if (_move.lengthSq() > 0) {
          _move.normalize().multiplyScalar(22 * sensitivity * dt);
          controls.target.add(_move);
          camera.position.add(_move);
          controls.update();
        }
      }

      // Floating-Origin 64m Rebase check (keeps local GPU coords strictly inside [-64, +64])
      const store = useSimStore.getState();
      const rebase = computeRebaseCheck(
        controls.target.x,
        controls.target.z,
        store.world.originTileX,
        store.world.originTileZ,
      );

      if (rebase.shouldRebase) {
        controls.target.x -= rebase.shiftLocalX;
        controls.target.z -= rebase.shiftLocalZ;
        camera.position.x -= rebase.shiftLocalX;
        camera.position.z -= rebase.shiftLocalZ;
        controls.update();
        store.world.rebaseOrigin(
          rebase.nextOriginTileX,
          rebase.nextOriginTileZ,
          rebase.shiftLocalX,
          rebase.shiftLocalZ,
        );
      }

      // Report world focus position periodically for Safe Habitat survival aura checks
      const now = performance.now();
      if (now - lastFocusSyncRef.current > 180) {
        lastFocusSyncRef.current = now;
        const latestWorld = useSimStore.getState().world;
        const worldPos = localToWorld(
          controls.target.x,
          controls.target.z,
          latestWorld.originTileX,
          latestWorld.originTileZ,
        );
        latestWorld.setCameraFocusWorld(worldPos.worldX, worldPos.worldZ);
      }

      // Apply zero-drift trauma² camera shake last (cleanly reverted on next frame start)
      gameJuiceController.getShakeOffset(_shakeVec, reducedMotion, cameraShakeScale);
      if (_shakeVec.lengthSq() > 0) {
        camera.position.add(_shakeVec);
        controls.target.add(_shakeVec);
        lastShakeAppliedRef.current.copy(_shakeVec);
      }
    }
  });

  const maxDist = cameraPreset === 'overview' || photoMode ? 98 : 60;
  const minDist = cameraPreset === 'street' || photoMode ? 5 : 10;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={phase === 'playing'}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.08}
      rotateSpeed={0.65 * sensitivity}
      panSpeed={0.85 * sensitivity}
      zoomSpeed={0.85}
      minDistance={minDist}
      maxDistance={maxDist}
      maxPolarAngle={Math.PI * 0.46}
      minPolarAngle={0.16}
      onStart={() => {
        presetTransitionRef.current = null;
      }}
    />
  );
}
