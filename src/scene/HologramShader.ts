import * as THREE from 'three';

const HOLOGRAM_VERTEX_SHADER = /* glsl */ `
precision mediump float;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  mat4 modelMat = modelMatrix;
  #ifdef USE_INSTANCING
    modelMat = modelMatrix * instanceMatrix;
  #endif
  vec4 worldPos = modelMat * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMat) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

/**
 * Branchless mediump hologram / construction weld-reveal shader:
 * - Zero divergent if/else or discard branches
 * - Fresnel edge rim, rising scanlines, and upward uRevealY weld sweep
 * - Additive glow with depthWrite: false
 */
const HOLOGRAM_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uRevealY;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  // Branchless upward reveal mask + bright leading weld band
  float revealMask = 1.0 - smoothstep(uRevealY - 0.14, uRevealY + 0.02, vLocalPos.y);
  float weldBand = smoothstep(uRevealY - 0.36, uRevealY - 0.04, vLocalPos.y) * revealMask;

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - abs(dot(normalize(vNormalWorld), viewDir)), 2.4);
  float scan = 0.54 + 0.46 * sin(vWorldPos.y * 15.0 - uTime * 4.6);
  float pulse = 0.88 + 0.12 * sin(uTime * 2.5);

  vec3 baseColor = uColor * (0.70 + fresnel * 1.25 + weldBand * 1.45) * pulse;
  float alpha = clamp((uOpacity * (0.46 + 0.54 * scan) + fresnel * 0.36 + weldBand * 0.32) * revealMask, 0.0, 0.92);
  gl_FragColor = vec4(baseColor, alpha);
}
`;

export function createHologramMaterial(
  hexColor = '#38bdf8',
  opacity = 0.48,
  revealY = 20.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    precision: 'mediump',
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
      uRevealY: { value: revealY },
    },
    vertexShader: HOLOGRAM_VERTEX_SHADER,
    fragmentShader: HOLOGRAM_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function updateHologramUniforms(
  mat: THREE.ShaderMaterial,
  elapsedSec: number,
  revealY?: number,
): void {
  if (mat.uniforms.uTime) {
    mat.uniforms.uTime.value = elapsedSec;
  }
  if (typeof revealY === 'number' && mat.uniforms.uRevealY) {
    mat.uniforms.uRevealY.value = revealY;
  }
}

export const HOLOGRAM_SHADER_SOURCE_STRINGS = {
  vertex: HOLOGRAM_VERTEX_SHADER,
  fragment: HOLOGRAM_FRAGMENT_SHADER,
};
