import * as THREE from 'three';

const WATER_VERTEX_SHADER = /* glsl */ `
precision mediump float;

attribute float aTerrainY;

uniform float uTime;

varying vec3 vWorldPos;
varying float vTerrainY;
varying float vEdgeFade;

void main() {
  vTerrainY = aTerrainY;
  vec3 pos = position;
  float radial = length(pos.xy) / 96.0;
  vEdgeFade = 1.0 - smoothstep(0.68, 1.0, radial);

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  float swell = sin(worldPos.x * 0.42 + uTime * 1.45) * cos(worldPos.z * 0.37 - uTime * 1.15);
  worldPos.y += swell * 0.032 * smoothstep(0.0, 0.4, max(0.0, -aTerrainY));

  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

/**
 * Branchless mediump shoreline water shader:
 * - Zero divergent if/else or discard branches
 * - Beer-Lambert shallow-to-deep absorption
 * - Dual scrolling wave ripples
 * - Sun specular glint
 * - Crisp animated foam where terrain depth < uFoamDepth (0.45 m)
 */
const WATER_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform float uTime;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFoamColor;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uFoamDepth;
uniform float uWaterOpacity;

varying vec3 vWorldPos;
varying float vTerrainY;
varying float vEdgeFade;

void main() {
  float waterDepth = max(0.0, -vTerrainY);

  // Dual overlapping procedural wave ripples
  float waveA = sin(vWorldPos.x * 1.15 + vWorldPos.z * 0.65 + uTime * 1.85);
  float waveB = cos(vWorldPos.x * 0.72 - vWorldPos.z * 1.28 - uTime * 1.45);
  float ripple = (waveA + waveB) * 0.5;

  vec3 normalPerturb = normalize(vec3(
    (waveA * 0.14 - waveB * 0.10),
    1.0,
    (waveB * 0.14 + waveA * 0.08)
  ));

  // Beer-Lambert shallow-to-deep exponential color absorption
  float absorb = 1.0 - exp(-waterDepth * 0.78);
  vec3 waterBody = mix(uShallowColor, uDeepColor, clamp(absorb, 0.0, 1.0));
  waterBody += vec3(0.035, 0.055, 0.07) * ripple;

  // Stylized specular sun / moon glint
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
  float spec = pow(max(dot(normalPerturb, halfVec), 0.0), 42.0);
  float fresnel = pow(1.0 - max(dot(normalPerturb, viewDir), 0.0), 3.0);

  // Branchless shoreline foam band where waterDepth < uFoamDepth (0.45m)
  float submergedMask = smoothstep(-0.08, 0.04, waterDepth);
  float shoreBand = 1.0 - smoothstep(0.0, uFoamDepth, waterDepth);
  float crest = smoothstep(0.05, 0.65, 0.45 + 0.55 * sin(waterDepth * 14.0 - uTime * 2.6 + ripple * 1.8));
  float foamMask = clamp(shoreBand * (0.55 + 0.45 * crest) * submergedMask, 0.0, 1.0);

  vec3 finalColor = mix(waterBody, uFoamColor, foamMask * 0.85);
  finalColor += uSunColor * (spec * 0.62 + fresnel * 0.22);

  float alpha = clamp((uWaterOpacity + foamMask * 0.16 + absorb * 0.12) * submergedMask * vEdgeFade, 0.0, 0.94);
  gl_FragColor = vec4(finalColor, alpha);
}
`;

export function createWaterShorelineMaterial(baseHex: string): THREE.ShaderMaterial {
  const base = new THREE.Color(baseHex);
  const shallow = base.clone().offsetHSL(0.01, 0.08, 0.14);
  const deep = base.clone().offsetHSL(-0.02, 0.06, -0.18);

  return new THREE.ShaderMaterial({
    precision: 'mediump',
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: shallow },
      uDeepColor: { value: deep },
      uFoamColor: { value: new THREE.Color('#f0f9ff') },
      uSunColor: { value: new THREE.Color('#fde68a') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.45).normalize() },
      uFoamDepth: { value: 0.45 },
      uWaterOpacity: { value: 0.78 },
    },
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

export function updateWaterShorelineUniforms(
  mat: THREE.ShaderMaterial,
  params: {
    elapsedSec: number;
    baseHex?: string;
    sunHex?: string;
    sunDir?: THREE.Vector3;
    foamDepth?: number;
  },
): void {
  const uTime = mat.uniforms.uTime;
  if (uTime) uTime.value = params.elapsedSec;

  if (params.baseHex && mat.uniforms.uShallowColor && mat.uniforms.uDeepColor) {
    const base = new THREE.Color(params.baseHex);
    (mat.uniforms.uShallowColor.value as THREE.Color)
      .copy(base)
      .offsetHSL(0.01, 0.08, 0.14);
    (mat.uniforms.uDeepColor.value as THREE.Color)
      .copy(base)
      .offsetHSL(-0.02, 0.06, -0.18);
  }
  if (params.sunHex && mat.uniforms.uSunColor) {
    (mat.uniforms.uSunColor.value as THREE.Color).set(params.sunHex);
  }
  if (params.sunDir && mat.uniforms.uSunDir) {
    (mat.uniforms.uSunDir.value as THREE.Vector3).copy(params.sunDir).normalize();
  }
  if (typeof params.foamDepth === 'number' && mat.uniforms.uFoamDepth) {
    mat.uniforms.uFoamDepth.value = params.foamDepth;
  }
}

export const WATER_SHADER_SOURCE_STRINGS = {
  vertex: WATER_VERTEX_SHADER,
  fragment: WATER_FRAGMENT_SHADER,
};
