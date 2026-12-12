import * as THREE from 'three';

const MATERIAL_TEXTURE_SLOTS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'sheenMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularMap',
  'specularColorMap',
  'specularIntensityMap',
  'thicknessMap',
  'transmissionMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap',
  'gradientMap',
  'matcap',
] as const;

export interface DisposeOptions {
  skipTextures?: ReadonlySet<THREE.Texture>;
}

export function disposeMaterial(
  material: THREE.Material | THREE.Material[],
  options?: DisposeOptions,
): void {
  const list = Array.isArray(material) ? material : [material];
  const skip = options?.skipTextures;
  for (const mat of list) {
    const record = mat as unknown as Record<string, unknown>;
    for (const slot of MATERIAL_TEXTURE_SLOTS) {
      const value = record[slot];
      if (value instanceof THREE.Texture && (!skip || !skip.has(value))) {
        value.dispose();
      }
    }
    mat.dispose();
  }
}

export function disposeObject3D(root: THREE.Object3D, options?: DisposeOptions): void {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.InstancedMesh ||
      obj instanceof THREE.BatchedMesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.Points
    ) {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        disposeMaterial(obj.material, options);
      }
    }
  });
}

export function disposeRenderTarget(target: THREE.WebGLRenderTarget | null | undefined): void {
  if (target) {
    target.texture.dispose();
    target.dispose();
  }
}

let cachedSoftwareGl: boolean | null = null;

/**
 * Detects CPU software WebGL renderers (SwiftShader, llvmpipe, WARP)
 * from the WebGL2 renderer string so rendering cost adapts without changing scene content.
 */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}
