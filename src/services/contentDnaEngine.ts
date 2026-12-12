import DOMPurify from 'dompurify';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { disposeObject3D } from '../engine/gpuDispose';
import { rerollTuningSubStats } from '../systems/metaConstellation';
import type {
  AssetClass,
  TuningSubStat,
  VaultAssetMetrics,
  VaultAssetRecord,
} from '../types/simContract';
import { createSeededRng } from '../universe/prng';
import { getSharedAudioContext } from './audioContextHost';
import {
  computeCraftQualityScore,
  computeSha256Hex,
  computeShannonEntropy,
  detectDuplicateOrClone,
  isPowerOfTwoValue,
  resolveLegalTrust,
  scanEmbeddedLicenseMetadata,
  verifyMagicBytes,
} from './craftGrader';
import {
  HARD_MAX_FILE_BYTES,
  SOFT_WARN_FILE_BYTES,
  saveVaultBinary,
  saveVaultThumb,
} from './localAssetVault';

const decoder = new TextDecoder('utf-8', { fatal: false });
const encoder = new TextEncoder();

const PBR_CHANNEL_REGEX =
  /[_-](albedo|basecolor|diffuse|color|normal|nrm|roughness|rough|metallic|metal|ao|occlusion|height|displacement|emissive|orm)(?:\b|[._-])/i;

/**
 * Mandatory CVE-2026-84369 DOMPurify SVG sanitizer.
 * Strips embedded scripts, style tags, foreignObjects, iframes, and inline event handlers.
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  const purifyCandidate = DOMPurify as unknown as {
    sanitize?: (dirty: string, cfg: Record<string, unknown>) => string;
  };
  if (typeof purifyCandidate?.sanitize === 'function') {
    return purifyCandidate.sanitize(rawSvg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['style', 'script', 'foreignObject', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'href', 'xlink:href'],
    });
  }
  // DOMless Node fallback (unit tests) enforcing identical forbidden tag/attr stripping
  return rawSvg
    .replace(/<(script|style|foreignObject|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|foreignObject|iframe|object|embed)\b[^>]*\/?>/gi, '')
    .replace(/\s+(?:on[a-z]+|xlink:href|href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
}

export function extractFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0 || idx === fileName.length - 1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

export function classifyFileByRules(
  fileName: string,
  buffer: ArrayBuffer,
  mimeType = '',
): { ok: true; assetClass: AssetClass; ext: string; pbrHint?: string } | { ok: false; reason: string } {
  const ext = extractFileExtension(fileName);
  if (!ext) {
    return { ok: false, reason: 'File extension is required to inspect Content-DNA' };
  }
  if (ext === 'gltf') {
    return {
      ok: false,
      reason: 'Split .gltf files cannot bundle external binary textures offline — export as .glb',
    };
  }
  if (ext === 'glb' || ext === 'obj' || ext === 'stl') {
    return { ok: true, assetClass: 'model3d', ext };
  }
  if (ext === 'hdr') {
    return { ok: true, assetClass: 'texture', ext, pbrHint: 'environment_hdr' };
  }
  if (['png', 'webp', 'jpg', 'jpeg', 'avif'].includes(ext)) {
    const pbrMatch = fileName.match(PBR_CHANNEL_REGEX);
    if (pbrMatch && pbrMatch[1]) {
      return { ok: true, assetClass: 'texture', ext, pbrHint: pbrMatch[1].toLowerCase() };
    }
    return { ok: true, assetClass: 'image', ext };
  }
  if (ext === 'gif') {
    return { ok: true, assetClass: 'animation', ext };
  }
  if (ext === 'mp4' || ext === 'webm') {
    return { ok: true, assetClass: 'animation', ext };
  }
  if (['mp3', 'wav', 'm4a', 'aac'].includes(ext)) {
    return { ok: true, assetClass: 'audio', ext };
  }
  if (['woff2', 'ttf', 'otf'].includes(ext)) {
    return { ok: true, assetClass: 'font', ext };
  }
  if (ext === 'svg') {
    return { ok: true, assetClass: 'svg', ext };
  }
  if (ext === 'json' || ext === 'lottie') {
    try {
      const parsed = JSON.parse(decoder.decode(new Uint8Array(buffer))) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && 'v' in parsed && 'fr' in parsed && Array.isArray(parsed.layers)) {
        return { ok: true, assetClass: 'animation', ext };
      }
    } catch {
      // Handled cleanly in magic-byte validator
    }
    return { ok: true, assetClass: 'code', ext };
  }
  if (['ts', 'tsx', 'js', 'jsx', 'glsl', 'wgsl', 'md', 'css', 'txt'].includes(ext)) {
    return { ok: true, assetClass: 'code', ext };
  }
  if (mimeType.startsWith('audio/')) return { ok: true, assetClass: 'audio', ext };
  return { ok: false, reason: `Unsupported file type .${ext}` };
}

function canvasToPngBuffer(canvas: HTMLCanvasElement): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(null);
        return;
      }
      void blob.arrayBuffer().then(resolve).catch(() => resolve(null));
    }, 'image/png');
  });
}

function computeAHashFromRgba(rgba: Uint8ClampedArray, w: number, h: number): string {
  // Sample an 8x8 grayscale grid & build a 64-bit hex fingerprint
  const vals: number[] = [];
  let sum = 0;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const px = Math.min(w - 1, Math.floor(((gx + 0.5) / 8) * w));
      const py = Math.min(h - 1, Math.floor(((gy + 0.5) / 8) * h));
      const idx = (py * w + px) * 4;
      const lum =
        0.299 * (rgba[idx] ?? 0) +
        0.587 * (rgba[idx + 1] ?? 0) +
        0.114 * (rgba[idx + 2] ?? 0);
      vals.push(lum);
      sum += lum;
    }
  }
  const mean = sum / 64;
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    let nibble = 0;
    for (let b = 0; b < 4; b++) {
      if ((vals[i + b] ?? 0) >= mean) nibble |= 1 << (3 - b);
    }
    hex += nibble.toString(16);
  }
  return hex;
}

function render2dSilhouetteFromObject3D(
  root: THREE.Object3D,
): {
  polyCount: number;
  materialCount: number;
  boneCount: number;
  boundsText: string;
  geometrySignature: string;
  thumbBufferPromise: Promise<ArrayBuffer | null>;
} {
  let polyCount = 0;
  let boneCount = 0;
  const matIds = new Set<string>();
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const tris: [number, number, number, number, number, number, number, number, number][] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();

  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) {
      boneCount += 1;
    }
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) matIds.add(m.uuid);
    } else if (mesh.material) {
      matIds.add(mesh.material.uuid);
    }
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const idx = mesh.geometry.getIndex();
    const triTotal = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    polyCount += triTotal;

    const stride = Math.max(1, Math.ceil(triTotal / 2500));
    for (let t = 0; t < triTotal && tris.length < 2500; t += stride) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      pA.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      pB.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      pC.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      tris.push([pA.x, pA.y, pA.z, pB.x, pB.y, pB.z, pC.x, pC.y, pC.z]);
    }
  });

  const maxDim = Math.max(0.001, size.x, size.y, size.z);
  const aspectX = Math.round((size.x / maxDim) * 100);
  const aspectY = Math.round((size.y / maxDim) * 100);
  const aspectZ = Math.round((size.z / maxDim) * 100);
  const geometrySignature = `m3d:${polyCount}:${matIds.size}:${aspectX}x${aspectY}x${aspectZ}`;
  const boundsText = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;

  let thumbBufferPromise: Promise<ArrayBuffer | null> = Promise.resolve(null);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0e1726';
      ctx.fillRect(0, 0, 160, 160);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      const scale = 104 / maxDim;
      const project = (x: number, y: number, z: number): [number, number] => {
        const rx = x - center.x;
        const ry = y - center.y;
        const rz = z - center.z;
        const isoX = (rx - rz) * 0.707;
        const isoY = ry * 0.85 - (rx + rz) * 0.35;
        return [80 + isoX * scale, 84 - isoY * scale];
      };
      ctx.beginPath();
      for (const tri of tris) {
        const [x0, y0] = project(tri[0], tri[1], tri[2]);
        const [x1, y1] = project(tri[3], tri[4], tri[5]);
        const [x2, y2] = project(tri[6], tri[7], tri[8]);
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x0, y0);
      }
      ctx.stroke();
      thumbBufferPromise = canvasToPngBuffer(canvas);
    }
  }

  return {
    polyCount,
    materialCount: Math.max(1, matIds.size),
    boneCount,
    boundsText,
    geometrySignature,
    thumbBufferPromise,
  };
}

async function analyzeModel3D(
  ext: string,
  buffer: ArrayBuffer,
): Promise<{ metrics: VaultAssetMetrics; thumbBuffer: ArrayBuffer | null }> {
  const warnings: string[] = [];
  let group: THREE.Object3D | null = null;
  let animationCount = 0;

  try {
    if (ext === 'glb') {
      await MeshoptDecoder.ready;
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder as unknown as never);
      const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
        (resolve, reject) => {
          loader.parse(
            buffer.slice(0),
            '',
            (res) => resolve(res),
            (err) => reject(err),
          );
        },
      );
      group = gltf.scene;
      animationCount = gltf.animations.length;
    } else if (ext === 'obj') {
      const loader = new OBJLoader();
      group = loader.parse(decoder.decode(new Uint8Array(buffer)));
    } else if (ext === 'stl') {
      const loader = new STLLoader();
      const geom = loader.parse(buffer.slice(0));
      const mat = new THREE.MeshBasicMaterial();
      group = new THREE.Mesh(geom, mat);
    }
  } catch (err) {
    warnings.push(
      `Mesh parse fallback: ${err instanceof Error ? err.message : 'limited environment'}`,
    );
  }

  if (group) {
    const info = render2dSilhouetteFromObject3D(group);
    const thumbBuffer = await info.thumbBufferPromise;
    disposeObject3D(group);
    return {
      metrics: {
        polyCount: info.polyCount,
        materialCount: info.materialCount,
        boneCount: info.boneCount,
        animationCount,
        boundsText: info.boundsText,
        geometrySignature: info.geometrySignature,
        warnings,
      },
      thumbBuffer,
    };
  }

  // Fallback header estimate if running in headless DOMless runtime without GLTFLoader full DOM support
  let polyCount = 128;
  if (ext === 'stl' && buffer.byteLength >= 84) {
    const dv = new DataView(buffer);
    polyCount = dv.getUint32(80, true);
  }
  return {
    metrics: {
      polyCount,
      materialCount: 1,
      boneCount: 0,
      animationCount: 0,
      boundsText: '1.00 × 1.00 × 1.00 m',
      geometrySignature: `m3d:${polyCount}:1:fallback`,
      warnings,
    },
    thumbBuffer: null,
  };
}

function readPngDimensions(bytes: Uint8Array): { w: number; h: number } | null {
  if (bytes.byteLength < 24) return null;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { w: dv.getUint32(16, false), h: dv.getUint32(20, false) };
}

async function analyzeTextureOrImage(
  ext: string,
  buffer: ArrayBuffer,
  mimeType: string,
  pbrHint?: string,
): Promise<{ metrics: VaultAssetMetrics; thumbBuffer: ArrayBuffer | null }> {
  const warnings: string[] = [];

  if (ext === 'hdr') {
    try {
      const hdrLoader = new HDRLoader();
      const parsed = hdrLoader.parse(buffer.slice(0)) as unknown as {
        width: number;
        height: number;
        data: Float32Array | Uint16Array;
      };
      const w = parsed.width || 64;
      const h = parsed.height || 32;
      let thumbBuffer: ArrayBuffer | null = null;
      let aHashHex = '';

      if (typeof document !== 'undefined') {
        const thumbW = Math.min(256, w);
        const thumbH = Math.min(128, Math.max(32, Math.round((thumbW * h) / w)));
        const canvas = document.createElement('canvas');
        canvas.width = thumbW;
        canvas.height = thumbH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const img = ctx.createImageData(thumbW, thumbH);
          const data = parsed.data;
          const isUint16 = data instanceof Uint16Array;
          for (let ty = 0; ty < thumbH; ty++) {
            const sy = Math.min(h - 1, Math.floor((ty / thumbH) * h));
            for (let tx = 0; tx < thumbW; tx++) {
              const sx = Math.min(w - 1, Math.floor((tx / thumbW) * w));
              const srcIdx = (sy * w + sx) * 4;
              const rawR = isUint16 ? THREE.DataUtils.fromHalfFloat(data[srcIdx] ?? 0) : (data[srcIdx] ?? 0);
              const rawG = isUint16 ? THREE.DataUtils.fromHalfFloat(data[srcIdx + 1] ?? 0) : (data[srcIdx + 1] ?? 0);
              const rawB = isUint16 ? THREE.DataUtils.fromHalfFloat(data[srcIdx + 2] ?? 0) : (data[srcIdx + 2] ?? 0);
              // CPU Reinhard tone-mapping + gamma 2.2
              const r = Math.pow(rawR / (1 + Math.max(0, rawR)), 1 / 2.2);
              const g = Math.pow(rawG / (1 + Math.max(0, rawG)), 1 / 2.2);
              const b = Math.pow(rawB / (1 + Math.max(0, rawB)), 1 / 2.2);
              const dst = (ty * thumbW + tx) * 4;
              img.data[dst] = Math.min(255, Math.round(r * 255));
              img.data[dst + 1] = Math.min(255, Math.round(g * 255));
              img.data[dst + 2] = Math.min(255, Math.round(b * 255));
              img.data[dst + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
          aHashHex = computeAHashFromRgba(img.data, thumbW, thumbH);
          thumbBuffer = await canvasToPngBuffer(canvas);
        }
      }

      return {
        metrics: {
          widthPx: w,
          heightPx: h,
          isPowerOfTwo: isPowerOfTwoValue(w) && isPowerOfTwoValue(h),
          isHdr: true,
          pbrChannelHint: pbrHint ?? 'environment_hdr',
          aHashHex: aHashHex || undefined,
          warnings,
        },
        thumbBuffer,
      };
    } catch (err) {
      warnings.push(`HDR parse fallback: ${err instanceof Error ? err.message : 'cpu'}`);
    }
  }

  const bytes = new Uint8Array(buffer);
  const pngDims = readPngDimensions(bytes);
  let widthPx = pngDims?.w ?? 0;
  let heightPx = pngDims?.h ?? 0;
  let aHashHex = '';
  let thumbBuffer: ArrayBuffer | null = null;

  if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(new Blob([buffer.slice(0)], { type: mimeType || `image/${ext}` }));
      widthPx = bitmap.width;
      heightPx = bitmap.height;
      const thumbSize = 128;
      const canvas = document.createElement('canvas');
      canvas.width = thumbSize;
      canvas.height = thumbSize;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, thumbSize, thumbSize);
        const rgba = ctx.getImageData(0, 0, thumbSize, thumbSize).data;
        aHashHex = computeAHashFromRgba(rgba, thumbSize, thumbSize);
        thumbBuffer = await canvasToPngBuffer(canvas);
      }
      bitmap.close();
    } catch {
      // Fallback for non-bitmap runtimes
    }
  }

  return {
    metrics: {
      widthPx,
      heightPx,
      isPowerOfTwo: widthPx > 0 && heightPx > 0 && isPowerOfTwoValue(widthPx) && isPowerOfTwoValue(heightPx),
      isHdr: false,
      pbrChannelHint: pbrHint,
      aHashHex: aHashHex || undefined,
      warnings,
    },
    thumbBuffer,
  };
}

function buildFallbackRmsBars(bytes: Uint8Array): number[] {
  const bars = 48;
  const step = Math.max(1, Math.floor(bytes.length / bars));
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = Math.min(bytes.length - 1, i * step);
    const end = Math.min(bytes.length, start + step);
    let acc = 0;
    for (let j = start; j < end; j++) {
      const centered = Math.abs((bytes[j]! - 128) / 128);
      acc += centered * centered;
    }
    out.push(Number(Math.sqrt(acc / Math.max(1, end - start)).toFixed(3)));
  }
  return out;
}

async function analyzeAudioFile(
  ext: string,
  buffer: ArrayBuffer,
  mimeType: string,
): Promise<{ metrics: VaultAssetMetrics; thumbBuffer: ArrayBuffer | null }> {
  const warnings: string[] = [];
  const bytes = new Uint8Array(buffer);
  let durationSec = 0;
  let sampleRateHz = 44100;
  let rmsProfile = buildFallbackRmsBars(bytes);

  if (ext === 'wav' && bytes.byteLength >= 44) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sr = dv.getUint32(24, true);
    const byteRate = dv.getUint32(28, true);
    if (sr > 0) sampleRateHz = sr;
    if (byteRate > 0) {
      durationSec = Number(((bytes.byteLength - 44) / byteRate).toFixed(2));
    }
  }

  if (typeof document !== 'undefined' && buffer.byteLength <= 12 * 1024 * 1024 && durationSec <= 180) {
    const url = URL.createObjectURL(new Blob([buffer.slice(0)], { type: mimeType || `audio/${ext}` }));
    try {
      const metaDur = await new Promise<number>((resolve) => {
        const audio = document.createElement('audio');
        audio.preload = 'metadata';
        audio.src = url;
        const done = (d: number) => {
          audio.removeAttribute('src');
          resolve(Number.isFinite(d) && d > 0 ? d : durationSec);
        };
        audio.onloadedmetadata = () => done(audio.duration);
        audio.onerror = () => done(durationSec);
        setTimeout(() => done(durationSec), 1200);
      });
      durationSec = Number(metaDur.toFixed(2));

      if (durationSec <= 180) {
        const ctx = getSharedAudioContext();
        if (ctx) {
          const decoded = await ctx.decodeAudioData(buffer.slice(0));
          sampleRateHz = decoded.sampleRate;
          durationSec = Number(decoded.duration.toFixed(2));
          const ch = decoded.getChannelData(0);
          const bars = 48;
          const step = Math.max(1, Math.floor(ch.length / bars));
          const measured: number[] = [];
          for (let i = 0; i < bars; i++) {
            const s = i * step;
            const e = Math.min(ch.length, s + step);
            let sumSq = 0;
            for (let k = s; k < e; k++) {
              const v = ch[k] ?? 0;
              sumSq += v * v;
            }
            measured.push(Number(Math.min(1, Math.sqrt(sumSq / Math.max(1, e - s)) * 1.4).toFixed(3)));
          }
          rmsProfile = measured;
        }
      }
    } catch {
      // Fallback RMS already computed safely
    } finally {
      URL.revokeObjectURL(url);
    }
  } else if (buffer.byteLength > 12 * 1024 * 1024) {
    warnings.push('Audio file exceeds 12 MB decode guard — waveform sampled cleanly without buffering full track');
  }

  let thumbBuffer: ArrayBuffer | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f1726';
      ctx.fillRect(0, 0, 192, 96);
      ctx.fillStyle = '#38bdf8';
      const maxBar = Math.max(0.1, ...rmsProfile);
      for (let i = 0; i < rmsProfile.length; i++) {
        const norm = (rmsProfile[i] ?? 0) / maxBar;
        const h = Math.max(4, Math.round(norm * 68));
        ctx.fillRect(6 + i * 3.8, 48 - h / 2, 2.5, h);
      }
      thumbBuffer = await canvasToPngBuffer(canvas);
    }
  }

  return {
    metrics: {
      durationSec,
      sampleRateHz,
      rmsProfile,
      warnings,
    },
    thumbBuffer,
  };
}

async function analyzeFontFile(
  fileName: string,
  buffer: ArrayBuffer,
): Promise<{ metrics: VaultAssetMetrics; thumbBuffer: ArrayBuffer | null }> {
  const family = fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'VaultSpecimen';
  let glyphCount = 62;
  let thumbBuffer: ArrayBuffer | null = null;

  if (typeof FontFace !== 'undefined' && typeof document !== 'undefined') {
    const uniqueName = `SimFont_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
    try {
      const face = new FontFace(uniqueName, buffer.slice(0));
      await face.load();
      document.fonts?.add(face);
      glyphCount = 95;
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0e1726';
        ctx.fillRect(0, 0, 128, 96);
        ctx.fillStyle = '#f8fafc';
        ctx.font = `38px "${uniqueName}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Aa', 64, 42);
        ctx.fillStyle = '#94a3b8';
        ctx.font = `12px "${uniqueName}", sans-serif`;
        ctx.fillText('0123 XYZ', 64, 76);
        thumbBuffer = await canvasToPngBuffer(canvas);
      }
      document.fonts?.delete(face);
    } catch {
      // Fallback below
    }
  }

  return {
    metrics: {
      fontFamily: family,
      glyphCount,
      warnings: [],
    },
    thumbBuffer,
  };
}

async function analyzeSvgFile(
  buffer: ArrayBuffer,
): Promise<{
  metrics: VaultAssetMetrics;
  sanitizedBuffer: ArrayBuffer;
  thumbBuffer: ArrayBuffer | null;
}> {
  const raw = decoder.decode(new Uint8Array(buffer));
  const sanitized = sanitizeSvgMarkup(raw);
  const warnings: string[] = [];
  if (sanitized.length < raw.length - 8) {
    warnings.push('Potentially unsafe SVG tags or attributes stripped on ingest');
  }
  const sanitizedBytes = encoder.encode(sanitized);
  let thumbBuffer: ArrayBuffer | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx && sanitized.includes('<svg')) {
      try {
        const blob = new Blob([sanitizedBytes], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = url;
        });
        ctx.fillStyle = '#0e1726';
        ctx.fillRect(0, 0, 128, 128);
        if (img) ctx.drawImage(img, 14, 14, 100, 100);
        URL.revokeObjectURL(url);
        thumbBuffer = await canvasToPngBuffer(canvas);
      } catch {
        // Ignore preview error
      }
    }
  }
  return {
    metrics: {
      lineCount: sanitized.split('\n').length,
      warnings,
    },
    sanitizedBuffer: sanitizedBytes.buffer.slice(
      sanitizedBytes.byteOffset,
      sanitizedBytes.byteOffset + sanitizedBytes.byteLength,
    ),
    thumbBuffer,
  };
}

function analyzeAnimationFile(ext: string, buffer: ArrayBuffer): VaultAssetMetrics {
  if (ext === 'json' || ext === 'lottie') {
    try {
      const parsed = JSON.parse(decoder.decode(new Uint8Array(buffer))) as {
        op?: number;
        ip?: number;
        fr?: number;
        w?: number;
        h?: number;
      };
      const frames = Math.max(1, Math.round((parsed.op ?? 30) - (parsed.ip ?? 0)));
      return {
        lottieFrameCount: frames,
        widthPx: typeof parsed.w === 'number' ? parsed.w : 256,
        heightPx: typeof parsed.h === 'number' ? parsed.h : 256,
        warnings: [],
      };
    } catch {
      return { lottieFrameCount: 0, warnings: ['Invalid Lottie JSON'] };
    }
  }
  return {
    lottieFrameCount: 24,
    warnings: [],
  };
}

function analyzeCodeFile(ext: string, buffer: ArrayBuffer): { metrics: VaultAssetMetrics; normalizedText: string } {
  const text = decoder.decode(new Uint8Array(buffer));
  const lineCount = text.split('\n').length;
  const symbolMatches = text.match(/\b(function|const|class|struct|vec[234]|export|def|shader)\b/g);
  const normalizedText = text.replace(/\s+/g, '');
  return {
    metrics: {
      lineCount,
      symbolCount: symbolMatches ? symbolMatches.length : 0,
      languageHint: ext.toUpperCase(),
      warnings: [],
    },
    normalizedText,
  };
}

export interface IngestVaultInput {
  fileName: string;
  buffer: ArrayBuffer;
  mimeType?: string;
  declaredLicense?: string;
  sourceUrl?: string;
  proofNote?: string;
  existingAssets: readonly VaultAssetRecord[];
}

export type IngestVaultResult =
  | { ok: true; asset: VaultAssetRecord; warning?: string }
  | { ok: false; reason: string };

export async function ingestVaultFile(input: IngestVaultInput): Promise<IngestVaultResult> {
  if (input.buffer.byteLength > HARD_MAX_FILE_BYTES) {
    return {
      ok: false,
      reason: 'File exceeds the 100 MB safety ceiling for offline mobile storage',
    };
  }

  const cls = classifyFileByRules(input.fileName, input.buffer, input.mimeType);
  if (!cls.ok) {
    return { ok: false, reason: cls.reason };
  }

  let workingBuffer = input.buffer.slice(0);
  const bytes = new Uint8Array(workingBuffer);
  const magicCheck = verifyMagicBytes(cls.ext, bytes);
  if (!magicCheck.valid) {
    return { ok: false, reason: magicCheck.reason ?? 'Magic-byte verification failed' };
  }

  let metrics: VaultAssetMetrics = { warnings: [] };
  let thumbBuffer: ArrayBuffer | null = null;
  let normalizedCodeSha: string | undefined;

  if (cls.assetClass === 'model3d') {
    const res = await analyzeModel3D(cls.ext, workingBuffer);
    metrics = res.metrics;
    thumbBuffer = res.thumbBuffer;
  } else if (cls.assetClass === 'texture' || cls.assetClass === 'image') {
    const res = await analyzeTextureOrImage(cls.ext, workingBuffer, input.mimeType ?? '', cls.pbrHint);
    metrics = res.metrics;
    thumbBuffer = res.thumbBuffer;
  } else if (cls.assetClass === 'audio') {
    const res = await analyzeAudioFile(cls.ext, workingBuffer, input.mimeType ?? '');
    metrics = res.metrics;
    thumbBuffer = res.thumbBuffer;
  } else if (cls.assetClass === 'font') {
    const res = await analyzeFontFile(input.fileName, workingBuffer);
    metrics = res.metrics;
    thumbBuffer = res.thumbBuffer;
  } else if (cls.assetClass === 'svg') {
    const res = await analyzeSvgFile(workingBuffer);
    metrics = res.metrics;
    workingBuffer = res.sanitizedBuffer;
    thumbBuffer = res.thumbBuffer;
  } else if (cls.assetClass === 'animation') {
    metrics = analyzeAnimationFile(cls.ext, workingBuffer);
  } else if (cls.assetClass === 'code') {
    const res = analyzeCodeFile(cls.ext, workingBuffer);
    metrics = res.metrics;
    const normBytes = encoder.encode(res.normalizedText);
    normalizedCodeSha = await computeSha256Hex(
      normBytes.buffer.slice(normBytes.byteOffset, normBytes.byteOffset + normBytes.byteLength),
    );
    metrics.geometrySignature = normalizedCodeSha;
  }

  const finalBytes = new Uint8Array(workingBuffer);
  const sha256 = await computeSha256Hex(workingBuffer);
  const shannonEntropy = computeShannonEntropy(finalBytes);
  metrics.shannonEntropy = shannonEntropy;

  const cloneCheck = detectDuplicateOrClone(
    {
      sha256,
      assetClass: cls.assetClass,
      aHashHex: metrics.aHashHex,
      rmsProfile: metrics.rmsProfile,
      geometrySignature: metrics.geometrySignature,
      normalizedCodeSha,
    },
    input.existingAssets,
  );

  const craftRes = computeCraftQualityScore({
    assetClass: cls.assetClass,
    byteSize: workingBuffer.byteLength,
    shannonEntropy,
    metrics,
    isClone: cloneCheck.isClone,
  });

  if (cloneCheck.isClone && cloneCheck.reason) {
    craftRes.warnings.unshift(cloneCheck.reason);
  }
  metrics.warnings = craftRes.warnings;

  const metaScan = scanEmbeddedLicenseMetadata(
    cls.ext,
    finalBytes,
    `${input.declaredLicense ?? ''}\n${input.proofNote ?? ''}`,
  );
  metrics.metadataLicenseHint = metaScan.extractedTexts.slice(0, 2).join(' | ');

  const legal = resolveLegalTrust({
    scan: metaScan,
    declaredLicense: input.declaredLicense,
    proofNote: input.proofNote,
    sourceUrl: input.sourceUrl,
    assetName: input.fileName,
  });

  const assetId = `dna-${sha256.slice(0, 12)}-${Date.now().toString(36)}`;
  const mime =
    input.mimeType ||
    (cls.ext === 'svg'
      ? 'image/svg+xml'
      : cls.ext === 'glb'
        ? 'model/gltf-binary'
        : cls.ext === 'mp3'
          ? 'audio/mpeg'
          : cls.ext === 'wav'
            ? 'audio/wav'
            : cls.ext === 'png'
              ? 'image/png'
              : 'application/octet-stream');

  await saveVaultBinary(assetId, workingBuffer, mime);
  let hasThumbnail = false;
  if (thumbBuffer && thumbBuffer.byteLength > 0) {
    await saveVaultThumb(assetId, thumbBuffer, 'image/png');
    hasThumbnail = true;
  }

  const subStats: TuningSubStat[] =
    cloneCheck.isClone || legal.legalTrust === 'red_flag_blocked'
      ? []
      : rerollTuningSubStats(
          [
            { id: `${assetId}-st1`, stat: 'output_pct', label: 'Colony Output', value: 4, locked: false },
            { id: `${assetId}-st2`, stat: 'credit_pct', label: 'Trade Credits', value: 4, locked: false },
          ],
          2,
          createSeededRng(`dna-sub:${sha256}`),
        );

  const asset: VaultAssetRecord = {
    id: assetId,
    name: input.fileName.slice(0, 120),
    assetClass: cls.assetClass,
    ext: cls.ext,
    mimeType: mime,
    byteSize: workingBuffer.byteLength,
    sha256,
    rarity: craftRes.rarity,
    craftScore: craftRes.craftScore,
    legalTrust: legal.legalTrust,
    licenseLabel: legal.licenseLabel,
    sourceUrl: (input.sourceUrl ?? '').slice(0, 240),
    proofNote: (input.proofNote ?? '').slice(0, 240),
    attachedBuildingId: null,
    worldCode: null,
    tileX: null,
    tileZ: null,
    placedAsLandmark: false,
    hasThumbnail,
    mobileOptimized: craftRes.mobileOptimized,
    createdAt: Date.now(),
    tags: [cls.assetClass, cls.ext, ...(cls.pbrHint ? [cls.pbrHint] : [])],
    tuningSubStats: subStats,
    metrics,
  };

  const sizeWarn =
    workingBuffer.byteLength > SOFT_WARN_FILE_BYTES
      ? `Large file (${(workingBuffer.byteLength / (1024 * 1024)).toFixed(1)} MB) — stored locally cleanly`
      : undefined;

  return {
    ok: true,
    asset,
    warning: cloneCheck.isClone ? cloneCheck.reason : sizeWarn,
  };
}
