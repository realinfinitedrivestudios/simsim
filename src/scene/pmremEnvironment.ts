import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { disposeRenderTarget } from '../engine/gpuDispose';

export interface PmremBundle {
  target: THREE.WebGLRenderTarget;
  texture: THREE.Texture;
}

let activePmremTarget: THREE.WebGLRenderTarget | null = null;
let hdrLoaderInstance: HDRLoader | null = null;

/**
 * Generates a procedural 1K-resolution studio PMREM cubemap on GPU cleanly with zero network requests.
 * Disposes any prior active target and disposes the PMREMGenerator immediately after baking.
 */
export function buildProceduralPmremEnv(
  renderer: THREE.WebGLRenderer,
  scene?: THREE.Scene,
): PmremBundle {
  const pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();

  const room = new RoomEnvironment();
  const nextTarget = pmremGen.fromScene(room, 0.04);
  room.dispose();
  pmremGen.dispose();

  if (activePmremTarget && activePmremTarget !== nextTarget) {
    disposeRenderTarget(activePmremTarget);
  }
  activePmremTarget = nextTarget;

  if (scene) {
    scene.environment = nextTarget.texture;
  }

  return {
    target: nextTarget,
    texture: nextTarget.texture,
  };
}

/**
 * Optional runtime loader for equirectangular .hdr environments via Three.js r187 HDRLoader.
 * Only called explicitly by user/asset action so boot incurs zero 404 requests.
 */
export async function loadOptionalHdriEnv(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  url = '/assets/hdri/studio_small_09_1k.hdr',
): Promise<PmremBundle | null> {
  try {
    if (!hdrLoaderInstance) {
      hdrLoaderInstance = new HDRLoader();
    }
    const hdrTex = await hdrLoaderInstance.loadAsync(url);
    hdrTex.mapping = THREE.EquirectangularReflectionMapping;

    const pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader();
    const nextTarget = pmremGen.fromEquirectangular(hdrTex);
    hdrTex.dispose();
    pmremGen.dispose();

    if (activePmremTarget && activePmremTarget !== nextTarget) {
      disposeRenderTarget(activePmremTarget);
    }
    activePmremTarget = nextTarget;
    scene.environment = nextTarget.texture;

    return {
      target: nextTarget,
      texture: nextTarget.texture,
    };
  } catch {
    return null;
  }
}

export function disposeActivePmremEnv(scene?: THREE.Scene): void {
  if (scene) {
    scene.environment = null;
  }
  if (activePmremTarget) {
    disposeRenderTarget(activePmremTarget);
    activePmremTarget = null;
  }
}
