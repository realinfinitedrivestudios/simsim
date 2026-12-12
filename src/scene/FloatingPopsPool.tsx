import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { disposeMaterial } from '../engine/gpuDispose';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';

const MAX_POP_SLOTS = 32;
const ATLAS_COLS = 4;
const ATLAS_ROWS = 8;

const POP_VERTEX_SHADER = /* glsl */ `
precision mediump float;

attribute vec4 aUvRect;
attribute vec3 aColor;
attribute float aAlpha;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vUv = aUvRect.xy + uv * aUvRect.zw;
  vColor = aColor;
  vAlpha = aAlpha;

  mat4 modelMat = modelMatrix;
  #ifdef USE_INSTANCING
    modelMat = modelMatrix * instanceMatrix;
  #endif

  // Extract world center & quad scale from instance matrix and billboard toward camera
  vec3 worldCenter = vec3(modelMat[3][0], modelMat[3][1], modelMat[3][2]);
  float sx = length(vec3(modelMat[0][0], modelMat[0][1], modelMat[0][2]));
  float sy = length(vec3(modelMat[1][0], modelMat[1][1], modelMat[1][2]));

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  vec3 vertexWorld = worldCenter + camRight * (position.x * sx) + camUp * (position.y * sy);
  gl_Position = projectionMatrix * viewMatrix * vec4(vertexWorld, 1.0);
}
`;

const POP_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform sampler2D uAtlas;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 texel = texture2D(uAtlas, vUv);
  float alpha = texel.a * vAlpha;
  vec3 color = mix(texel.rgb, texel.rgb * vColor, 0.45);
  gl_FragColor = vec4(color, alpha);
}
`;

const ATLAS_TILES: ReadonlyArray<{ label: string; badge: string; accent: string }> = [
  { label: '+10', badge: 'REG', accent: '#cbd5e1' },
  { label: '+12', badge: 'REG', accent: '#cbd5e1' },
  { label: '+25', badge: 'REG', accent: '#cbd5e1' },
  { label: '+50', badge: 'ALLOY', accent: '#fbbf24' },
  { label: '+100', badge: 'ENR', accent: '#38bdf8' },
  { label: '+250', badge: 'CR', accent: '#34d399' },
  { label: 'CRIT!', badge: 'HIT', accent: '#fbbf24' },
  { label: 'EVO!', badge: 'FUSE', accent: '#c084fc' },
  { label: 'SURGE', badge: 'UPG', accent: '#38bdf8' },
  { label: '3x FRENZY', badge: 'COMET', accent: '#fbbf24' },
  { label: 'PARAGON', badge: 'TIER', accent: '#67e8f9' },
  { label: 'BOSS DOWN', badge: 'CLEAR', accent: '#f472b6' },
  { label: '+1 STAR', badge: 'META', accent: '#fde047' },
  { label: '+2 BIO', badge: 'LIFE', accent: '#4ade80' },
  { label: '+4 ENR', badge: 'GRID', accent: '#38bdf8' },
  { label: 'BUILT', badge: 'PAD', accent: '#67e8f9' },
  { label: 'Lv+1', badge: 'UPG', accent: '#38bdf8' },
  { label: 'HARVEST', badge: 'ORE', accent: '#fbbf24' },
  { label: 'SCAN+', badge: 'ATLAS', accent: '#34d399' },
  { label: 'CACHE', badge: 'PULSE', accent: '#c084fc' },
  { label: '+5', badge: 'REG', accent: '#e2e8f0' },
  { label: '+15', badge: 'REG', accent: '#e2e8f0' },
  { label: '+20', badge: 'ALLOY', accent: '#fbbf24' },
  { label: '+40', badge: 'CR', accent: '#34d399' },
  { label: '+80', badge: 'CR', accent: '#34d399' },
  { label: '+150', badge: 'STAR', accent: '#fde047' },
  { label: '+500', badge: 'BOSS', accent: '#f472b6' },
  { label: 'BOOST', badge: 'AURA', accent: '#38bdf8' },
  { label: 'SHIELD', badge: 'SAFE', accent: '#67e8f9' },
  { label: 'COMET', badge: 'LUCK', accent: '#fbbf24' },
  { label: 'WARP', badge: 'GATE', accent: '#c084fc' },
  { label: 'MAX!', badge: 'TOP', accent: '#67e8f9' },
];

function createPopAtlasTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const cellW = width / ATLAS_COLS;
  const cellH = height / ATLAS_ROWS;

  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex as unknown as THREE.CanvasTexture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < Math.min(ATLAS_TILES.length, ATLAS_COLS * ATLAS_ROWS); i++) {
      const tile = ATLAS_TILES[i]!;
      const col = i % ATLAS_COLS;
      const row = Math.floor(i / ATLAS_COLS);
      const x = col * cellW;
      const y = row * cellH;

      // Pill card plate with dark outline for sharp contrast on any biome
      ctx.fillStyle = 'rgba(11, 18, 32, 0.86)';
      ctx.beginPath();
      ctx.roundRect(x + 6, y + 6, cellW - 12, cellH - 12, 16);
      ctx.fill();

      ctx.strokeStyle = tile.accent;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(tile.label, x + cellW * 0.5, y + cellH * 0.56);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function resolveTileIndex(
  kind: 'regolith' | 'alloy' | 'energy' | 'biogel' | 'starlight' | 'credits' | 'crit' | 'evo' | 'surge',
  amountText?: string,
): number {
  if (kind === 'crit') return 6;
  if (kind === 'evo') return 7;
  if (kind === 'surge') {
    return amountText?.startsWith('Lv') ? 16 : 8;
  }
  if (amountText) {
    const matchIdx = ATLAS_TILES.findIndex((t) => t.label === amountText);
    if (matchIdx >= 0) return matchIdx;
  }
  if (kind === 'alloy') return 3;
  if (kind === 'energy') return 4;
  if (kind === 'biogel') return 13;
  if (kind === 'starlight') return 12;
  if (kind === 'credits') return 5;
  return 1;
}

function resolvePopColor(
  kind: 'regolith' | 'alloy' | 'energy' | 'biogel' | 'starlight' | 'credits' | 'crit' | 'evo' | 'surge',
): string {
  switch (kind) {
    case 'alloy':
      return '#fbbf24';
    case 'energy':
      return '#38bdf8';
    case 'biogel':
      return '#4ade80';
    case 'starlight':
      return '#fde047';
    case 'credits':
      return '#34d399';
    case 'crit':
      return '#fbbf24';
    case 'evo':
      return '#c084fc';
    case 'surge':
      return '#67e8f9';
    default:
      return '#e2e8f0';
  }
}

interface PopInstance {
  active: boolean;
  worldX: number;
  baseY: number;
  worldZ: number;
  ageSec: number;
  lifeSec: number;
  tileIdx: number;
  colorHex: string;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

let floatingPopsDrawCalls = 0;
export function getFloatingPopsDiagnostics(): { drawCalls: number; maxSlots: number } {
  return { drawCalls: floatingPopsDrawCalls, maxSlots: MAX_POP_SLOTS };
}

/**
 * 1-draw-call InstancedMesh billboarded floating pops over one 512x512 4x8 UV atlas.
 * Strictly zero React <Html> overlays.
 */
export function FloatingPopsPool() {
  const showFloatingNumbers = useSimStore((s) => s.settings.settings.showFloatingNumbers);
  const photoMode = useSimStore((s) => s.ui.photoMode);
  const originTileX = useSimStore((s) => s.world.originTileX);
  const originTileZ = useSimStore((s) => s.world.originTileZ);

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const cursorRef = useRef(0);
  const popsRef = useRef<PopInstance[]>(
    Array.from({ length: MAX_POP_SLOTS }, () => ({
      active: false,
      worldX: 0,
      baseY: 2,
      worldZ: 0,
      ageSec: 0,
      lifeSec: 1.05,
      tileIdx: 0,
      colorHex: '#ffffff',
    })),
  );

  const res = useMemo(() => {
    const atlas = createPopAtlasTexture();
    const geo = new THREE.PlaneGeometry(2.6, 1.3);
    const uvRects = new Float32Array(MAX_POP_SLOTS * 4);
    const colors = new Float32Array(MAX_POP_SLOTS * 3);
    const alphas = new Float32Array(MAX_POP_SLOTS);

    const uvAttr = new THREE.InstancedBufferAttribute(uvRects, 4);
    const colorAttr = new THREE.InstancedBufferAttribute(colors, 3);
    const alphaAttr = new THREE.InstancedBufferAttribute(alphas, 1);
    uvAttr.setUsage(THREE.DynamicDrawUsage);
    colorAttr.setUsage(THREE.DynamicDrawUsage);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('aUvRect', uvAttr);
    geo.setAttribute('aColor', colorAttr);
    geo.setAttribute('aAlpha', alphaAttr);

    const mat = new THREE.ShaderMaterial({
      precision: 'mediump',
      uniforms: {
        uAtlas: { value: atlas },
      },
      vertexShader: POP_VERTEX_SHADER,
      fragmentShader: POP_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });

    return { atlas, geo, mat, uvAttr, colorAttr, alphaAttr };
  }, []);

  useEffect(() => {
    return () => {
      res.geo.dispose();
      disposeMaterial(res.mat);
      res.atlas.dispose();
      floatingPopsDrawCalls = 0;
    };
  }, [res]);

  useEffect(() => {
    const spawn = (
      kind: 'regolith' | 'alloy' | 'energy' | 'biogel' | 'starlight' | 'credits' | 'crit' | 'evo' | 'surge',
      worldX: number,
      y: number,
      worldZ: number,
      amountText?: string,
    ) => {
      if (!useSimStore.getState().settings.settings.showFloatingNumbers) return;
      const idx = cursorRef.current;
      cursorRef.current = (idx + 1) % MAX_POP_SLOTS;
      const slot = popsRef.current[idx]!;
      const surfaceY = sampleWorldSurface(worldX, worldZ).height;
      slot.active = true;
      slot.worldX = worldX;
      slot.baseY = Math.max(y, surfaceY + 1.4);
      slot.worldZ = worldZ;
      slot.ageSec = 0;
      slot.lifeSec = 1.05;
      slot.tileIdx = resolveTileIndex(kind, amountText);
      slot.colorHex = resolvePopColor(kind);
      simBus.emit('scene:invalidate');
    };

    const unsubPop = simBus.on('FLOATING_POP', (p) => {
      spawn(p.kind, p.x, p.y, p.z, p.amountText);
    });
    const unsubComet = simBus.on('COMET_CLAIMED', () => {
      spawn('crit', 0, 4.2, 0, '3x FRENZY');
    });
    const unsubBoss = simBus.on('BOSS_DEFEATED', () => {
      spawn('evo', 0, 4.8, 0, 'BOSS DOWN');
    });

    return () => {
      unsubPop();
      unsubComet();
      unsubBoss();
    };
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!showFloatingNumbers || photoMode) {
      mesh.visible = false;
      mesh.count = 0;
      floatingPopsDrawCalls = 0;
      return;
    }

    const dt = Math.min(delta, 0.08);
    const list = popsRef.current;
    let activeCount = 0;

    for (let i = 0; i < list.length; i++) {
      const p = list[i]!;
      if (!p.active) continue;
      p.ageSec += dt;
      if (p.ageSec >= p.lifeSec) {
        p.active = false;
        continue;
      }

      const u = p.ageSec / p.lifeSec;
      const rise = THREE.MathUtils.smoothstep(u, 0, 1) * 2.25;
      const popScale = u < 0.16 ? 0.65 + (u / 0.16) * 0.45 : 1.1 - u * 0.22;
      const alpha = u < 0.12 ? u / 0.12 : 1 - THREE.MathUtils.smoothstep(u, 0.55, 1.0);

      const loc = worldToLocal(p.worldX, p.worldZ, originTileX, originTileZ);
      _pos.set(loc.localX, p.baseY + rise, loc.localZ);
      _quat.identity();
      _scale.set(popScale, popScale, 1);
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(activeCount, _mat4);

      const colIdx = p.tileIdx % ATLAS_COLS;
      const rowIdx = Math.floor(p.tileIdx / ATLAS_COLS) % ATLAS_ROWS;
      const tileW = 1 / ATLAS_COLS;
      const tileH = 1 / ATLAS_ROWS;
      // CanvasTexture flips Y by default, so top row corresponds to V near 1 - tileH
      const vBottom = 1 - (rowIdx + 1) * tileH;
      res.uvAttr.setXYZW(activeCount, colIdx * tileW, vBottom, tileW, tileH);

      _color.set(p.colorHex);
      res.colorAttr.setXYZ(activeCount, _color.r, _color.g, _color.b);
      res.alphaAttr.setX(activeCount, alpha);

      activeCount += 1;
    }

    mesh.count = activeCount;
    mesh.visible = activeCount > 0;
    floatingPopsDrawCalls = activeCount > 0 ? 1 : 0;
    if (activeCount > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      res.uvAttr.needsUpdate = true;
      res.colorAttr.needsUpdate = true;
      res.alphaAttr.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      name="floating-pops-pool"
      renderOrder={12}
      args={[res.geo, res.mat, MAX_POP_SLOTS]}
      count={0}
      visible={false}
      frustumCulled={false}
    />
  );
}
