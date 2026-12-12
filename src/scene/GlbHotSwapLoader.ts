import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { disposeObject3D } from '../engine/gpuDispose';
import type { CatalogEntry } from '../types/catalogTypes';
import { TILE_SIZE } from '../universe/chunkManager';

const glbCache = new Map<string, THREE.Object3D>();
const pendingLoads = new Map<string, Promise<THREE.Object3D | null>>();

let loaderInstance: GLTFLoader | null = null;
let ktx2LoaderInstance: KTX2Loader | null = null;

function getLoader(): GLTFLoader {
  if (!loaderInstance) {
    loaderInstance = new GLTFLoader();
    loaderInstance.setMeshoptDecoder(MeshoptDecoder);
    if (ktx2LoaderInstance) {
      loaderInstance.setKTX2Loader(ktx2LoaderInstance);
    }
  }
  return loaderInstance;
}

/**
 * Lazily configures KTX2 / Basis Universal texture transcoding only when called.
 * Zero network fetches happen at boot unless bespoke KTX2 assets are requested.
 */
export function configureOptionalKtx2(
  renderer: THREE.WebGLRenderer,
  transcoderPath = '/assets/basis/',
): KTX2Loader {
  if (!ktx2LoaderInstance) {
    ktx2LoaderInstance = new KTX2Loader().setTranscoderPath(transcoderPath);
  }
  ktx2LoaderInstance.detectSupport(renderer);
  if (loaderInstance) {
    loaderInstance.setKTX2Loader(ktx2LoaderInstance);
  }
  return ktx2LoaderInstance;
}

/**
 * Computes exact THREE.Box3, centers X/Z at (0, 0), uniformly scales to fit
 * (footprintW * TILE_SIZE * 0.92, footprintD * TILE_SIZE * 0.92), and grounds min.y === 0.
 */
export function normalizeGlbToFootprint(
  root: THREE.Object3D,
  footprintW: number,
  footprintD: number,
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(root);
  wrapper.updateMatrixWorld(true);

  const initialBox = new THREE.Box3().setFromObject(root);
  if (initialBox.isEmpty()) {
    return wrapper;
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  initialBox.getSize(size);
  initialBox.getCenter(center);

  const targetW = Math.max(1, footprintW) * TILE_SIZE * 0.92;
  const targetD = Math.max(1, footprintD) * TILE_SIZE * 0.92;
  const scaleX = size.x > 1e-5 ? targetW / size.x : 1;
  const scaleZ = size.z > 1e-5 ? targetD / size.z : 1;
  const uniformScale = Math.min(scaleX, scaleZ);

  root.scale.multiplyScalar(uniformScale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  scaledBox.getCenter(center);
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  return wrapper;
}

/**
 * Lazily loads a bespoke .glb ONLY when entry.visualStatus === 'bespoke_glb'.
 * Zero network fetches or 404s when all 2,090 blueprints start as 'kitbash'.
 */
export async function loadBespokeGlbIfReady(
  entry: CatalogEntry,
): Promise<THREE.Object3D | null> {
  if (entry.visualStatus !== 'bespoke_glb') {
    return null;
  }

  const cached = glbCache.get(entry.modelPath);
  if (cached) {
    return cached.clone(true);
  }

  const existingPromise = pendingLoads.get(entry.modelPath);
  if (existingPromise) {
    const res = await existingPromise;
    return res ? res.clone(true) : null;
  }

  const promise = (async (): Promise<THREE.Object3D | null> => {
    try {
      const gltf = await getLoader().loadAsync(entry.modelPath);
      const normalized = normalizeGlbToFootprint(
        gltf.scene,
        entry.footprintW,
        entry.footprintD,
      );
      glbCache.set(entry.modelPath, normalized);
      return normalized;
    } catch {
      // Fall back cleanly to 72-part BatchedMesh kitbash without crashing
      return null;
    } finally {
      pendingLoads.delete(entry.modelPath);
    }
  })();

  pendingLoads.set(entry.modelPath, promise);
  const loaded = await promise;
  return loaded ? loaded.clone(true) : null;
}

export function disposeGlbHotSwapCache(): void {
  for (const obj of glbCache.values()) {
    disposeObject3D(obj);
  }
  glbCache.clear();
  pendingLoads.clear();
  if (ktx2LoaderInstance) {
    ktx2LoaderInstance.dispose();
    ktx2LoaderInstance = null;
  }
}
