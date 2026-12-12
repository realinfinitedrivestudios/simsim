import type {
  AssetClass,
  LegalTrust,
  RarityTier,
  VaultAssetMetrics,
  VaultAssetRecord,
} from '../types/simContract';
import { checkLate2026RedList } from './licenseFirewall';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: false });

// --- Layer 1: Cryptographic SHA-256 (WebCrypto with Pure-TS RFC 6234 Fallback) ---

const SHA_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Pure(bytes: Uint8Array): string {
  const l = bytes.length;
  const bitLenHi = Math.floor((l * 8) / 0x100000000);
  const bitLenLo = (l * 8) >>> 0;
  const padLen = ((l + 9 + 63) & ~63);
  const padded = new Uint8Array(padLen);
  padded.set(bytes, 0);
  padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, bitLenHi, false);
  view.setUint32(padLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    try {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
      const arr = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < arr.length; i++) {
        hex += arr[i]!.toString(16).padStart(2, '0');
      }
      return hex;
    } catch {
      // Fallback below
    }
  }
  return sha256Pure(new Uint8Array(buffer));
}

// --- Layer 1B: Magic-Byte Verification ---

export interface MagicByteCheckResult {
  valid: boolean;
  reason?: string;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let s = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i++) {
    s += String.fromCharCode(bytes[i]!);
  }
  return s;
}

export function verifyMagicBytes(ext: string, bytes: Uint8Array): MagicByteCheckResult {
  const cleanExt = ext.toLowerCase().replace(/^\./, '');
  if (bytes.byteLength === 0) {
    return { valid: false, reason: 'Empty file (0 bytes)' };
  }

  if (cleanExt === 'gltf') {
    return {
      valid: false,
      reason: 'Split .gltf files cannot locate external .bin textures offline — use self-contained .glb',
    };
  }

  if (cleanExt === 'glb') {
    if (bytes.byteLength < 12) return { valid: false, reason: 'Truncated GLB header' };
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = dv.getUint32(0, true);
    const version = dv.getUint32(4, true);
    const totalLen = dv.getUint32(8, true);
    if (magic !== 0x46546c67) return { valid: false, reason: 'Invalid GLB magic header' };
    if (version !== 2) return { valid: false, reason: `Unsupported GLB version v${version}` };
    if (totalLen > bytes.byteLength || totalLen < 12) {
      return { valid: false, reason: 'GLB length exceeds file bytes' };
    }
    return { valid: true };
  }

  if (cleanExt === 'png') {
    if (bytes.byteLength < 8) return { valid: false, reason: 'Truncated PNG' };
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < sig.length; i++) {
      if (bytes[i] !== sig[i]) return { valid: false, reason: 'Invalid PNG magic bytes' };
    }
    return { valid: true };
  }

  if (cleanExt === 'webp') {
    if (bytes.byteLength < 12) return { valid: false, reason: 'Truncated WEBP' };
    if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') {
      return { valid: false, reason: 'Invalid WEBP header' };
    }
    return { valid: true };
  }

  if (cleanExt === 'jpg' || cleanExt === 'jpeg') {
    if (bytes.byteLength < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return { valid: false, reason: 'Invalid JPEG signature' };
    }
    return { valid: true };
  }

  if (cleanExt === 'gif') {
    const hdr = readAscii(bytes, 0, 4);
    if (hdr !== 'GIF8') return { valid: false, reason: 'Invalid GIF header' };
    return { valid: true };
  }

  if (cleanExt === 'avif') {
    const box = readAscii(bytes, 4, 8);
    if (!box.startsWith('ftyp') || (!box.includes('avif') && !box.includes('avis'))) {
      return { valid: false, reason: 'Invalid AVIF container header' };
    }
    return { valid: true };
  }

  if (cleanExt === 'mp3') {
    const isId3 = readAscii(bytes, 0, 3) === 'ID3';
    const isSync =
      bytes.byteLength >= 2 &&
      bytes[0] === 0xff &&
      (bytes[1] === 0xfb || bytes[1] === 0xf3 || bytes[1] === 0xf2 || bytes[1] === 0xfa);
    if (!isId3 && !isSync) return { valid: false, reason: 'Invalid MP3 frame or ID3 header' };
    return { valid: true };
  }

  if (cleanExt === 'wav') {
    if (bytes.byteLength < 12 || readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WAVE') {
      return { valid: false, reason: 'Invalid WAV RIFF/WAVE signature' };
    }
    return { valid: true };
  }

  if (cleanExt === 'm4a' || cleanExt === 'mp4') {
    if (bytes.byteLength < 8 || readAscii(bytes, 4, 4) !== 'ftyp') {
      return { valid: false, reason: `Invalid ${cleanExt.toUpperCase()} ftyp box` };
    }
    return { valid: true };
  }

  if (cleanExt === 'aac') {
    const validAdts = bytes.byteLength >= 2 && bytes[0] === 0xff && (bytes[1] === 0xf1 || bytes[1] === 0xf9);
    const validAdif = readAscii(bytes, 0, 4) === 'ADIF';
    if (!validAdts && !validAdif) return { valid: false, reason: 'Invalid AAC ADTS header' };
    return { valid: true };
  }

  if (cleanExt === 'webm') {
    if (bytes.byteLength < 4 || bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf || bytes[3] !== 0xa3) {
      return { valid: false, reason: 'Invalid WebM EBML header' };
    }
    return { valid: true };
  }

  if (cleanExt === 'woff2') {
    if (readAscii(bytes, 0, 4) !== 'wOF2') return { valid: false, reason: 'Invalid WOFF2 magic header' };
    return { valid: true };
  }

  if (cleanExt === 'ttf') {
    if (bytes.byteLength < 4) return { valid: false, reason: 'Truncated TTF' };
    const isSfnt = bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00;
    const isTrue = readAscii(bytes, 0, 4) === 'true';
    if (!isSfnt && !isTrue) return { valid: false, reason: 'Invalid TTF sfnt header' };
    return { valid: true };
  }

  if (cleanExt === 'otf') {
    if (readAscii(bytes, 0, 4) !== 'OTTO') return { valid: false, reason: 'Invalid OTF CFF header' };
    return { valid: true };
  }

  if (cleanExt === 'hdr') {
    const hdr = readAscii(bytes, 0, 11);
    if (!hdr.startsWith('#?RADIANCE') && !hdr.startsWith('#?RGBE')) {
      return { valid: false, reason: 'Invalid Radiance HDR magic header' };
    }
    return { valid: true };
  }

  if (cleanExt === 'svg') {
    const head = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 4096))).toLowerCase();
    if (!head.includes('<svg')) return { valid: false, reason: 'Missing <svg> root tag' };
    return { valid: true };
  }

  if (cleanExt === 'json' || cleanExt === 'lottie') {
    try {
      const txt = decoder.decode(bytes);
      JSON.parse(txt);
      return { valid: true };
    } catch {
      return { valid: false, reason: 'Invalid JSON syntax' };
    }
  }

  if (cleanExt === 'stl') {
    const head = readAscii(bytes, 0, 5).toLowerCase();
    if (head === 'solid') {
      const text = decoder.decode(bytes);
      if (text.includes('facet') && text.includes('vertex')) return { valid: true };
    }
    if (bytes.byteLength < 84) return { valid: false, reason: 'Truncated STL binary' };
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const triCount = dv.getUint32(80, true);
    if (84 + triCount * 50 !== bytes.byteLength) {
      return { valid: false, reason: 'Binary STL triangle length mismatch' };
    }
    return { valid: true };
  }

  if (cleanExt === 'obj') {
    const text = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 16384)));
    if (!/^\s*(v|vn|vt|f|o|g|#)\b/m.test(text)) {
      return { valid: false, reason: 'No OBJ geometry directives found' };
    }
    return { valid: true };
  }

  if (['ts', 'tsx', 'js', 'jsx', 'glsl', 'wgsl', 'md', 'css', 'txt'].includes(cleanExt)) {
    // Reject obvious NUL binary bytes inside source files
    const checkLen = Math.min(bytes.length, 2048);
    for (let i = 0; i < checkLen; i++) {
      if (bytes[i] === 0) return { valid: false, reason: 'Unexpected binary NUL bytes in text file' };
    }
    return { valid: true };
  }

  return { valid: false, reason: `Unsupported file extension .${cleanExt}` };
}

// --- Layer 2: Duplicate & Resaved Clone Detection ---

export function hammingDistanceHex(hexA: string, hexB: string): number {
  const len = Math.min(hexA.length, hexB.length);
  if (len === 0) return 64;
  let dist = 0;
  for (let i = 0; i < len; i++) {
    const nibbleA = parseInt(hexA[i]!, 16);
    const nibbleB = parseInt(hexB[i]!, 16);
    if (Number.isNaN(nibbleA) || Number.isNaN(nibbleB)) continue;
    let xor = nibbleA ^ nibbleB;
    while (xor > 0) {
      dist += xor & 1;
      xor >>= 1;
    }
  }
  return dist;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
  }
  if (magA <= 1e-9 || magB <= 1e-9) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export function detectDuplicateOrClone(
  candidate: {
    sha256: string;
    assetClass: AssetClass;
    aHashHex?: string;
    rmsProfile?: number[];
    geometrySignature?: string;
    normalizedCodeSha?: string;
  },
  existingAssets: readonly VaultAssetRecord[],
): { isClone: boolean; reason?: string; matchedAssetName?: string } {
  for (const prev of existingAssets) {
    if (prev.sha256 === candidate.sha256) {
      return {
        isClone: true,
        reason: 'Exact SHA-256 duplicate of an already vaulted file',
        matchedAssetName: prev.name,
      };
    }

    if (
      candidate.aHashHex &&
      prev.metrics.aHashHex &&
      hammingDistanceHex(candidate.aHashHex, prev.metrics.aHashHex) <= 4
    ) {
      return {
        isClone: true,
        reason: 'Perceptually identical image (aHash distance <= 4)',
        matchedAssetName: prev.name,
      };
    }

    if (
      candidate.rmsProfile &&
      prev.metrics.rmsProfile &&
      cosineSimilarity(candidate.rmsProfile, prev.metrics.rmsProfile) > 0.97
    ) {
      return {
        isClone: true,
        reason: 'Perceptually identical audio waveform (>97% cosine match)',
        matchedAssetName: prev.name,
      };
    }

    if (
      candidate.geometrySignature &&
      prev.metrics.geometrySignature &&
      candidate.geometrySignature === prev.metrics.geometrySignature
    ) {
      return {
        isClone: true,
        reason: 'Identical 3D mesh topology & aspect signature',
        matchedAssetName: prev.name,
      };
    }

    if (
      candidate.normalizedCodeSha &&
      prev.metrics.geometrySignature === candidate.normalizedCodeSha
    ) {
      return {
        isClone: true,
        reason: 'Identical code structure after whitespace normalization',
        matchedAssetName: prev.name,
      };
    }
  }

  return { isClone: false };
}

// --- Layer 3: Shannon Entropy & Craft Quality ---

export function computeShannonEntropy(bytes: Uint8Array): number {
  const sampleLen = Math.min(bytes.length, 65536);
  if (sampleLen === 0) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < sampleLen; i++) {
    counts[bytes[i]!] = (counts[bytes[i]!] ?? 0) + 1;
  }
  let entropy = 0;
  for (let i = 0; i < 256; i++) {
    const c = counts[i]!;
    if (c === 0) continue;
    const p = c / sampleLen;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(3));
}

export function isPowerOfTwoValue(n: number): boolean {
  return n >= 2 && (n & (n - 1)) === 0;
}

export function computeCraftQualityScore(params: {
  assetClass: AssetClass;
  byteSize: number;
  shannonEntropy: number;
  metrics: VaultAssetMetrics;
  isClone: boolean;
}): {
  craftScore: number;
  rarity: RarityTier;
  mobileOptimized: boolean;
  warnings: string[];
} {
  if (params.isClone) {
    return {
      craftScore: 0,
      rarity: 'Clone',
      mobileOptimized: false,
      warnings: ['Clone detected — zero synergy multiplier'],
    };
  }

  let score = 42;
  const warnings = [...(params.metrics.warnings ?? [])];
  let mobileOptimized = true;

  const isTextFormat = params.assetClass === 'svg' || params.assetClass === 'code' || params.assetClass === 'animation';
  if (!isTextFormat && params.shannonEntropy < 1.8) {
    score -= 28;
    warnings.push(`Low binary entropy (${params.shannonEntropy} bits/byte)`);
  } else if (params.shannonEntropy >= 4.2) {
    score += 12;
  }

  if (params.assetClass === 'model3d') {
    const polys = params.metrics.polyCount ?? 0;
    const mats = params.metrics.materialCount ?? 1;
    if (polys > 0 && polys <= 6000) score += 26;
    else if (polys <= 12000) score += 16;
    else if (polys > 12000) {
      mobileOptimized = false;
      score -= 8;
      warnings.push(`High polycount (${polys.toLocaleString()} tris) for mobile`);
    }
    if (mats <= 3) score += 10;
    else warnings.push(`${mats} material draw calls — consider merging`);
    if ((params.metrics.boneCount ?? 0) > 0) score += 6;
    if ((params.metrics.animationCount ?? 0) > 0) score += 6;
  } else if (params.assetClass === 'texture' || params.assetClass === 'image') {
    const w = params.metrics.widthPx ?? 0;
    const h = params.metrics.heightPx ?? 0;
    if (w >= 256 && h >= 256) score += 18;
    if (params.metrics.isPowerOfTwo) score += 14;
    else if (params.assetClass === 'texture') warnings.push('Non-power-of-two texture dimensions');
    if (params.metrics.isHdr) score += 16;
    if (w > 2048 || h > 2048) {
      mobileOptimized = false;
      warnings.push(`Large texture (${w}x${h}) exceeds 2048 px mobile target`);
    }
  } else if (params.assetClass === 'audio') {
    const dur = params.metrics.durationSec ?? 0;
    if (dur >= 0.4 && dur <= 180) score += 22;
    else if (dur > 180) warnings.push('Long audio stream — metadata-only waveform');
    if ((params.metrics.sampleRateHz ?? 0) >= 44100) score += 10;
  } else if (params.assetClass === 'font') {
    if ((params.metrics.glyphCount ?? 0) >= 48) score += 24;
    if (params.byteSize <= 512 * 1024) score += 12;
  } else if (params.assetClass === 'svg') {
    score += 24;
    if (params.byteSize <= 64 * 1024) score += 10;
  } else if (params.assetClass === 'animation') {
    score += 24;
    if ((params.metrics.lottieFrameCount ?? 0) > 0) score += 12;
  } else if (params.assetClass === 'code') {
    const lines = params.metrics.lineCount ?? 0;
    if (lines >= 8) score += 20;
    if ((params.metrics.symbolCount ?? 0) >= 1) score += 12;
  }

  const clamped = Math.max(5, Math.min(100, Math.round(score)));
  const rarity: RarityTier =
    clamped >= 90
      ? 'Masterwork'
      : clamped >= 75
        ? 'Epic'
        : clamped >= 58
          ? 'Rare'
          : clamped >= 38
            ? 'Uncommon'
            : 'Common';

  return { craftScore: clamped, rarity, mobileOptimized, warnings };
}

// --- Layer 4 & Layer 5: Embedded Binary Metadata & Anti-Cheat Legal Trust ---

const RED_FLAG_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\ball\s+rights\s+reserved\b/i, reason: 'Contains "All Rights Reserved"' },
  { pattern: /\bcc[\s_-]?by[\s_-]?nc\b/i, reason: 'Non-Commercial (CC BY-NC) license detected' },
  { pattern: /\bnon[\s-]?commercial\b/i, reason: 'Non-Commercial restriction detected' },
  { pattern: /\bcc[\s_-]?by[\s_-]?nd\b/i, reason: 'No-Derivatives (CC BY-ND) restriction detected' },
  { pattern: /\beditorial\s+use\s+only\b/i, reason: 'Editorial-only restriction detected' },
  { pattern: /\bproprietary\b/i, reason: 'Proprietary notice detected' },
  { pattern: /\b(shutterstock|getty\s*images|adobe\s*stock|istockphoto)\b/i, reason: 'Stock agency watermark/notice detected' },
  { pattern: /\b(midjourney|dall-?e)\b/i, reason: 'AI generator provenance marker flagged' },
  { pattern: /(©|copyright\s+\d{4})/i, reason: 'Explicit copyright claim inside metadata' },
];

const GREEN_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /\bcc0\b|creative\s+commons\s+zero|public\s+domain/i, label: 'CC0 1.0' },
  { pattern: /\bcc[\s_-]?by[\s_-]?4\.0|\bcc[\s_-]?by\b/i, label: 'CC BY 4.0' },
  { pattern: /\bmit\s+license\b|\bspdx.*mit\b/i, label: 'MIT' },
  { pattern: /\bapache[\s-]2\.0\b/i, label: 'Apache-2.0' },
  { pattern: /\bsil\s+open\s+font|\bofl\b/i, label: 'SIL OFL 1.1' },
];

export interface MetadataScanResult {
  extractedTexts: string[];
  redFlagMatch: string | null;
  detectedLicenseLabel: string | null;
  hasGreenMarker: boolean;
}

function extractGlbJsonText(bytes: Uint8Array): string[] {
  if (bytes.byteLength < 20) return [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return [];
  const chunkLen = dv.getUint32(12, true);
  const chunkType = dv.getUint32(16, true);
  if (chunkType !== 0x4e4f534a || 20 + chunkLen > bytes.byteLength) return [];
  try {
    const jsonStr = decoder.decode(bytes.subarray(20, 20 + chunkLen));
    const parsed = JSON.parse(jsonStr) as {
      asset?: { copyright?: unknown; generator?: unknown; extras?: Record<string, unknown> };
    };
    const out: string[] = [];
    if (typeof parsed.asset?.copyright === 'string') out.push(parsed.asset.copyright);
    if (typeof parsed.asset?.extras?.license === 'string') out.push(parsed.asset.extras.license);
    if (typeof parsed.asset?.generator === 'string') out.push(parsed.asset.generator);
    return out;
  } catch {
    return [];
  }
}

function extractPngTextChunks(bytes: Uint8Array): string[] {
  if (bytes.byteLength < 16) return [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: string[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.byteLength) {
    const len = dv.getUint32(offset, false);
    const type = readAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.byteLength) break;
    if (type === 'tEXt' || type === 'iTXt') {
      const txt = decoder.decode(bytes.subarray(dataStart, dataEnd)).replace(/\0+/g, ' ');
      if (txt.trim().length > 0) out.push(txt.trim());
    }
    if (type === 'IEND') break;
    offset = dataEnd + 4;
  }
  return out;
}

function extractMp3Id3Text(bytes: Uint8Array): string[] {
  if (bytes.byteLength < 10 || readAscii(bytes, 0, 3) !== 'ID3') return [];
  const size =
    ((bytes[6]! & 0x7f) << 21) |
    ((bytes[7]! & 0x7f) << 14) |
    ((bytes[8]! & 0x7f) << 7) |
    (bytes[9]! & 0x7f);
  const end = Math.min(bytes.byteLength, 10 + size);
  const out: string[] = [];
  let pos = 10;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (pos + 10 <= end) {
    const frameId = readAscii(bytes, pos, 4);
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
    const frameSize = dv.getUint32(pos + 4, false);
    const bodyStart = pos + 10;
    const bodyEnd = Math.min(end, bodyStart + frameSize);
    if (frameSize === 0 || bodyEnd > end) break;
    if (frameId === 'TCOP' || frameId === 'TXXX' || frameId === 'COMM' || frameId === 'TIT2') {
      const text = decoder.decode(bytes.subarray(bodyStart + 1, bodyEnd)).replace(/\0+/g, ' ').trim();
      if (text) out.push(text);
    }
    pos = bodyEnd;
  }
  return out;
}

function extractWavInfoText(bytes: Uint8Array): string[] {
  if (bytes.byteLength < 12 || readAscii(bytes, 0, 4) !== 'RIFF') return [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: string[] = [];
  let pos = 12;
  while (pos + 8 <= bytes.byteLength) {
    const id = readAscii(bytes, pos, 4);
    const size = dv.getUint32(pos + 4, true);
    const end = Math.min(bytes.byteLength, pos + 8 + size);
    if (id === 'LIST' && readAscii(bytes, pos + 8, 4) === 'INFO') {
      let sub = pos + 12;
      while (sub + 8 <= end) {
        const subId = readAscii(bytes, sub, 4);
        const subSize = dv.getUint32(sub + 4, true);
        const subEnd = Math.min(end, sub + 8 + subSize);
        if (subId === 'ICOP' || subId === 'ICMT' || subId === 'ISFT') {
          const text = decoder.decode(bytes.subarray(sub + 8, subEnd)).replace(/\0+/g, '').trim();
          if (text) out.push(text);
        }
        sub = subEnd + (subSize & 1);
      }
    }
    pos = end + (size & 1);
  }
  return out;
}

function extractFontNameStrings(bytes: Uint8Array): string[] {
  if (bytes.byteLength < 12) return [];
  const tag = readAscii(bytes, 0, 4);
  if (tag !== 'OTTO' && !(bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) {
    return [];
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numTables = dv.getUint16(4, false);
  for (let i = 0; i < numTables; i++) {
    const recOffset = 12 + i * 16;
    if (recOffset + 16 > bytes.byteLength) break;
    if (readAscii(bytes, recOffset, 4) === 'name') {
      const tableOffset = dv.getUint32(recOffset + 8, false);
      if (tableOffset + 6 > bytes.byteLength) break;
      const count = dv.getUint16(tableOffset + 2, false);
      const storageOffset = tableOffset + dv.getUint16(tableOffset + 4, false);
      const out: string[] = [];
      for (let j = 0; j < count; j++) {
        const r = tableOffset + 6 + j * 12;
        if (r + 12 > bytes.byteLength) break;
        const nameId = dv.getUint16(r + 6, false);
        if (nameId !== 0 && nameId !== 13 && nameId !== 14) continue;
        const len = dv.getUint16(r + 8, false);
        const strOff = storageOffset + dv.getUint16(r + 10, false);
        if (strOff + len > bytes.byteLength) continue;
        const raw = decoder.decode(bytes.subarray(strOff, strOff + len)).replace(/\0+/g, '').trim();
        if (raw) out.push(raw);
      }
      return out;
    }
  }
  return [];
}

export function scanEmbeddedLicenseMetadata(
  ext: string,
  bytes: Uint8Array,
  extraText = '',
): MetadataScanResult {
  const cleanExt = ext.toLowerCase().replace(/^\./, '');
  let extractedTexts: string[] = [];

  if (cleanExt === 'glb') extractedTexts = extractGlbJsonText(bytes);
  else if (cleanExt === 'png') extractedTexts = extractPngTextChunks(bytes);
  else if (cleanExt === 'mp3') extractedTexts = extractMp3Id3Text(bytes);
  else if (cleanExt === 'wav') extractedTexts = extractWavInfoText(bytes);
  else if (cleanExt === 'ttf' || cleanExt === 'otf') extractedTexts = extractFontNameStrings(bytes);
  else if (['svg', 'ts', 'tsx', 'js', 'jsx', 'glsl', 'wgsl', 'md', 'css', 'txt', 'json'].includes(cleanExt)) {
    extractedTexts = [decoder.decode(bytes.subarray(0, Math.min(bytes.length, 4096)))];
  }

  if (extraText.trim()) {
    extractedTexts.push(extraText.trim());
  }

  const combined = extractedTexts.join('\n');

  let redFlagMatch: string | null = null;
  for (const rule of RED_FLAG_PATTERNS) {
    if (rule.pattern.test(combined)) {
      redFlagMatch = rule.reason;
      break;
    }
  }

  let detectedLicenseLabel: string | null = null;
  let hasGreenMarker = false;
  for (const rule of GREEN_PATTERNS) {
    if (rule.pattern.test(combined)) {
      detectedLicenseLabel = rule.label;
      hasGreenMarker = true;
      break;
    }
  }

  return {
    extractedTexts,
    redFlagMatch,
    detectedLicenseLabel,
    hasGreenMarker,
  };
}

export function resolveLegalTrust(params: {
  scan: MetadataScanResult;
  declaredLicense?: string;
  proofNote?: string;
  sourceUrl?: string;
  assetName?: string;
}): { legalTrust: LegalTrust; licenseLabel: string } {
  if (params.scan.redFlagMatch) {
    return {
      legalTrust: 'red_flag_blocked',
      licenseLabel: params.scan.redFlagMatch,
    };
  }

  const declared = (params.declaredLicense ?? '').trim();
  const note = (params.proofNote ?? '').trim();
  const src = (params.sourceUrl ?? '').trim();

  const redList = checkLate2026RedList({
    tier: 'tier2_user_export',
    assetName: params.assetName,
    license: declared,
    sourceUrl: src,
    proofNote: note,
    text: params.scan.extractedTexts.join('\n'),
  });
  if (redList.blocked && redList.reason) {
    return {
      legalTrust: 'red_flag_blocked',
      licenseLabel: redList.reason,
    };
  }

  if (params.scan.hasGreenMarker && params.scan.detectedLicenseLabel) {
    return {
      legalTrust: 'verified_green',
      licenseLabel: params.scan.detectedLicenseLabel,
    };
  }

  for (const rule of GREEN_PATTERNS) {
    if (rule.pattern.test(declared)) {
      return {
        legalTrust: 'verified_green',
        licenseLabel: rule.label,
      };
    }
  }

  if (note.length >= 6 || src.startsWith('https://')) {
    return {
      legalTrust: 'attested_proof',
      licenseLabel: declared || 'Author Attested',
    };
  }

  return {
    legalTrust: 'unverified_amber',
    licenseLabel: declared || 'Local Custom (Unverified)',
  };
}

// --- Economy & Combat Impact Rules (Strictly 0-File Playable & Zero P2W) ---

export const RARITY_WEIGHT: Record<RarityTier, number> = {
  Clone: 0,
  Common: 1.0,
  Uncommon: 1.35,
  Rare: 1.85,
  Epic: 2.45,
  Masterwork: 3.25,
};

/**
 * 100% Optional Content-DNA Economy Multiplier:
 * - Zero uploaded assets -> exact 1.00x baseline.
 * - Clones and red_flag_blocked assets contribute strictly 0%.
 * - Verified/Attested assets scale smoothly from 1.00x up to 3.50x across ~60+ diverse creations.
 */
export function computeVaultEconomyMultiplier(assets: readonly VaultAssetRecord[]): {
  multiplier: number;
  bonusPct: number;
  verifiedCount: number;
  totalCount: number;
} {
  let effectiveUnits = 0;
  let verifiedCount = 0;
  const seenClasses = new Set<AssetClass>();

  for (const asset of assets) {
    if (asset.rarity === 'Clone' || asset.legalTrust === 'red_flag_blocked') continue;
    const trustScale =
      asset.legalTrust === 'verified_green'
        ? 1.0
        : asset.legalTrust === 'attested_proof'
          ? 0.9
          : 0.45;
    const rarityW = RARITY_WEIGHT[asset.rarity] ?? 1;
    effectiveUnits += trustScale * rarityW * (asset.placedAsLandmark ? 1.15 : 1.0);
    if (asset.legalTrust === 'verified_green' || asset.legalTrust === 'attested_proof') {
      verifiedCount += 1;
    }
    seenClasses.add(asset.assetClass);
  }

  if (effectiveUnits <= 0) {
    return {
      multiplier: 1.0,
      bonusPct: 0,
      verifiedCount: 0,
      totalCount: assets.length,
    };
  }

  // Smooth diminishing curve capping cleanly at +250% (3.50x) at ~60+ high-craft diverse assets
  const diversityMult = 1 + Math.min(0.35, seenClasses.size * 0.045);
  const rawBonus = 2.5 * (1 - Math.exp(-(effectiveUnits * diversityMult) / 72));
  const multiplier = Number(Math.min(3.5, 1 + rawBonus).toFixed(4));
  const bonusPct = Math.round((multiplier - 1) * 100);

  return {
    multiplier,
    bonusPct,
    verifiedCount,
    totalCount: assets.length,
  };
}

export interface VaultSprintBuffs {
  turretDmgPct: number;
  fireRatePct: number;
  critChancePct: number;
  rangePct: number;
  colonyHpBonus: number;
  creditsBonusPct: number;
  activeLandmarkCount: number;
}

/**
 * Active-world placed Reality Artifacts confer honest sprint combat modifiers
 * matching their Content-DNA class (zero Clone / zero red_flag_blocked allowed).
 */
export function computeVaultSprintBuffs(
  assets: readonly VaultAssetRecord[],
  activePortalCode: string,
): VaultSprintBuffs {
  let turretDmgPct = 0;
  let fireRatePct = 0;
  let critChancePct = 0;
  let rangePct = 0;
  let colonyHpBonus = 0;
  let creditsBonusPct = 0;
  let activeLandmarkCount = 0;

  for (const asset of assets) {
    if (
      !asset.placedAsLandmark ||
      asset.worldCode !== activePortalCode ||
      asset.rarity === 'Clone' ||
      asset.legalTrust === 'red_flag_blocked'
    ) {
      continue;
    }
    activeLandmarkCount += 1;
    const scale = RARITY_WEIGHT[asset.rarity] * (asset.legalTrust === 'verified_green' ? 1 : 0.75);

    switch (asset.assetClass) {
      case 'model3d':
        colonyHpBonus += Math.round(14 * scale);
        break;
      case 'texture':
      case 'image':
        turretDmgPct += 0.04 * scale;
        break;
      case 'audio':
        fireRatePct += 0.04 * scale;
        break;
      case 'svg':
      case 'font':
        rangePct += 0.04 * scale;
        break;
      case 'animation':
        critChancePct += 0.025 * scale;
        break;
      case 'code':
        creditsBonusPct += 0.05 * scale;
        break;
    }

    for (const sub of asset.tuningSubStats) {
      if (sub.stat === 'crit_pct') critChancePct += sub.value / 100;
      if (sub.stat === 'range_pct') rangePct += sub.value / 100;
      if (sub.stat === 'credit_pct') creditsBonusPct += sub.value / 100;
    }
  }

  return {
    turretDmgPct: Math.min(0.85, Number(turretDmgPct.toFixed(4))),
    fireRatePct: Math.min(0.65, Number(fireRatePct.toFixed(4))),
    critChancePct: Math.min(0.25, Number(critChancePct.toFixed(4))),
    rangePct: Math.min(0.65, Number(rangePct.toFixed(4))),
    colonyHpBonus: Math.min(240, colonyHpBonus),
    creditsBonusPct: Math.min(0.8, Number(creditsBonusPct.toFixed(4))),
    activeLandmarkCount,
  };
}
