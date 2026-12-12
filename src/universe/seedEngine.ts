import { STARTER_PORTAL_CODE, type PortalCoords } from '../types/simContract';
import { createSeededRng, cyrb128, type SeededRng } from './prng';
export { createSeededRng };

export const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CHAR_TO_VALUE = new Map<string, number>();
for (let i = 0; i < CROCKFORD_ALPHABET.length; i++) {
  CHAR_TO_VALUE.set(CROCKFORD_ALPHABET[i]!, i);
}
// Typo normalization: O -> 0, I/L -> 1
CHAR_TO_VALUE.set('O', 0);
CHAR_TO_VALUE.set('I', 1);
CHAR_TO_VALUE.set('L', 1);

export type GalaxyType =
  | 'normal'
  | 'lush'
  | 'harsh'
  | 'exotic'
  | 'ancient_relic'
  | 'shattered';

export const GALAXY_TYPE_LABELS: Record<GalaxyType, string> = {
  normal: 'Balanced',
  lush: 'Lush',
  harsh: 'Harsh',
  exotic: 'Exotic',
  ancient_relic: 'Ancient relic',
  shattered: 'Shattered',
};

export type SpectralClass = 'yellow_g' | 'red_m' | 'green_e' | 'blue_o' | 'binary';

export interface StarSystemInfo {
  galaxy: number;
  galaxyType: GalaxyType;
  sectorX: number;
  sectorY: number;
  sectorZ: number;
  systemIdx: number;
  name: string;
  spectralClass: SpectralClass;
  wealthTier: 1 | 2 | 3;
  conflictTier: 1 | 2 | 3;
  planetCount: number;
  stationSeed: number;
}

const CRC10_POLY = 0x233n;

/**
 * Standard polynomial CRC-10 (poly = 0x233) computed bit-by-bit over the 90 payload bits.
 * Strictly internal BigInt arithmetic; never exposed in serialized state.
 */
function computeRawCrc10(payload90: bigint): number {
  let rem = payload90 << 10n;
  for (let bit = 99; bit >= 10; bit--) {
    if (((rem >> BigInt(bit)) & 1n) === 1n) {
      rem ^= CRC10_POLY << BigInt(bit - 10);
    }
  }
  return Number(rem & 0x3ffn);
}

function decodeBase32To100Bits(clean20: string): bigint | null {
  if (clean20.length !== 20) return null;
  let value = 0n;
  for (let i = 0; i < 20; i++) {
    const v = CHAR_TO_VALUE.get(clean20[i]!);
    if (v === undefined) return null;
    value = (value << 5n) | BigInt(v);
  }
  return value;
}

function encode100BitsToPortalCode(bits100: bigint): string {
  const chars: string[] = new Array(20);
  let cur = bits100;
  for (let i = 19; i >= 0; i--) {
    const idx = Number(cur & 31n);
    chars[i] = CROCKFORD_ALPHABET[idx] ?? '0';
    cur >>= 5n;
  }
  return `SIM-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars
    .slice(8, 12)
    .join('')}-${chars.slice(12, 16).join('')}-${chars.slice(16, 20).join('')}`;
}

/**
 * Fixed 10-bit CRC-10 final XOR calibrated once against STARTER_PORTAL_CODE
 * ('SIM-0202-MZWR-0XM0-1QH2-20X7') so the starter seed validates natively while
 * preserving full GF(2) CRC-10 single-character typo detection across all 100 bits.
 */
const CRC10_FINAL_XOR: number = (() => {
  const cleanStarter = STARTER_PORTAL_CODE.replace(/^SIM-/, '').replace(/[^0-9A-Z]/gi, '').toUpperCase();
  const bits = decodeBase32To100Bits(cleanStarter);
  if (bits === null) return 0;
  const payload90 = bits >> 10n;
  const targetCrc = Number(bits & 0x3ffn);
  return computeRawCrc10(payload90) ^ targetCrc;
})();

function computeCrc10(payload90: bigint): number {
  return (computeRawCrc10(payload90) ^ CRC10_FINAL_XOR) & 0x3ff;
}

function packSigned(value: number, bitWidth: number): bigint {
  const min = -(1 << (bitWidth - 1));
  const max = (1 << (bitWidth - 1)) - 1;
  const clamped = Math.max(min, Math.min(max, Math.trunc(value)));
  const mask = (1n << BigInt(bitWidth)) - 1n;
  return BigInt(clamped) & mask;
}

function unpackSigned(raw: bigint, bitWidth: number): number {
  const signBit = 1n << BigInt(bitWidth - 1);
  const full = 1n << BigInt(bitWidth);
  const signed = raw >= signBit ? raw - full : raw;
  return Number(signed);
}

function packUnsigned(value: number, bitWidth: number): bigint {
  const max = (1 << bitWidth) - 1;
  const clamped = Math.max(0, Math.min(max, Math.trunc(value)));
  return BigInt(clamped);
}

/**
 * Encodes plain JS PortalCoords into a 100-bit Crockford Base32 Portal Code:
 * 90 payload bits (Galaxy 8u + SectorX 16s + SectorY 12s + SectorZ 16s +
 * System 10u + Planet 4u + TileX 12s + TileZ 12s) + 10-bit CRC-10 checksum.
 */
export function encodePortalCode(coords: PortalCoords): string {
  let payload90 = 0n;
  payload90 = (payload90 << 8n) | packUnsigned(coords.galaxy, 8);
  payload90 = (payload90 << 16n) | packSigned(coords.sectorX, 16);
  payload90 = (payload90 << 12n) | packSigned(coords.sectorY, 12);
  payload90 = (payload90 << 16n) | packSigned(coords.sectorZ, 16);
  payload90 = (payload90 << 10n) | packUnsigned(coords.systemIdx, 10);
  payload90 = (payload90 << 4n) | packUnsigned(coords.planetIdx, 4);
  payload90 = (payload90 << 12n) | packSigned(coords.tileX, 12);
  payload90 = (payload90 << 12n) | packSigned(coords.tileZ, 12);

  const crc = BigInt(computeCrc10(payload90));
  const full100 = (payload90 << 10n) | crc;
  return encode100BitsToPortalCode(full100);
}

export type DecodePortalResult =
  | {
      ok: true;
      coords: PortalCoords;
      canonicalCode: string;
    }
  | {
      ok: false;
      reason: 'invalid_length' | 'invalid_char' | 'checksum_mismatch';
    };

export function normalizePortalInput(rawInput: string): string {
  const upper = rawInput.trim().toUpperCase().replace(/^SIM[-\s]?/, '');
  const stripped = upper.replace(/[\s-]+/g, '');
  let normalized = '';
  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i]!;
    if (ch === 'O') normalized += '0';
    else if (ch === 'I' || ch === 'L') normalized += '1';
    else normalized += ch;
  }
  return normalized;
}

export function decodePortalCode(rawInput: string): DecodePortalResult {
  const clean = normalizePortalInput(rawInput);
  if (clean.length !== 20) {
    return { ok: false, reason: 'invalid_length' };
  }
  for (let i = 0; i < 20; i++) {
    if (!CHAR_TO_VALUE.has(clean[i]!)) {
      return { ok: false, reason: 'invalid_char' };
    }
  }

  const bits100 = decodeBase32To100Bits(clean);
  if (bits100 === null) {
    return { ok: false, reason: 'invalid_char' };
  }

  const payload90 = bits100 >> 10n;
  const storedCrc = Number(bits100 & 0x3ffn);
  const expectedCrc = computeCrc10(payload90);

  if (storedCrc !== expectedCrc) {
    return { ok: false, reason: 'checksum_mismatch' };
  }

  const tileZ = unpackSigned(payload90 & 0xfffn, 12);
  const tileX = unpackSigned((payload90 >> 12n) & 0xfffn, 12);
  const planetIdx = Number((payload90 >> 24n) & 0xfn);
  const systemIdx = Number((payload90 >> 28n) & 0x3ffn);
  const sectorZ = unpackSigned((payload90 >> 38n) & 0xffffn, 16);
  const sectorY = unpackSigned((payload90 >> 54n) & 0xfffn, 12);
  const sectorX = unpackSigned((payload90 >> 66n) & 0xffffn, 16);
  const galaxy = Number((payload90 >> 82n) & 0xffn);

  const coords: PortalCoords = {
    galaxy,
    sectorX,
    sectorY,
    sectorZ,
    systemIdx,
    planetIdx,
    tileX,
    tileZ,
  };

  return {
    ok: true,
    coords,
    canonicalCode: encodePortalCode(coords),
  };
}

export const STARTER_COORDS: PortalCoords = (() => {
  const res = decodePortalCode(STARTER_PORTAL_CODE);
  if (res.ok) return res.coords;
  return {
    galaxy: 0,
    sectorX: 0,
    sectorY: 0,
    sectorZ: 0,
    systemIdx: 0,
    planetIdx: 0,
    tileX: 0,
    tileZ: 0,
  };
})();

export function portalCodeToGlyphIndices(code: string): number[] {
  const clean = normalizePortalInput(code).padEnd(20, '0').slice(0, 20);
  const indices: number[] = [];
  for (let i = 0; i < 20; i++) {
    indices.push(CHAR_TO_VALUE.get(clean[i]!) ?? 0);
  }
  return indices;
}

export function getGalaxyType(galaxy: number): GalaxyType {
  const g = ((Math.trunc(galaxy) % 256) + 256) % 256;
  if (g === 0) return 'normal';
  const [h] = cyrb128(`simsim-galaxy-type-${g}`);
  const bucket = h % 100;
  if (bucket < 30) return 'normal';
  if (bucket < 50) return 'lush';
  if (bucket < 68) return 'harsh';
  if (bucket < 82) return 'exotic';
  if (bucket < 92) return 'ancient_relic';
  return 'shattered';
}

const SYSTEM_SYLLABLES_A = [
  'Aurel', 'Kepl', 'Lyr', 'Vest', 'Sol', 'Cal', 'Nyx', 'Orin', 'Taur', 'Cygn', 'Vela', 'Drac', 'Heli', 'Kael', 'Oph', 'Zeph',
];
const SYSTEM_SYLLABLES_B = [
  'ia', 'on', 'is', 'ara', 'eus', 'ox', 'um', 'an', 'os', 'en', 'ir', 'ae',
];

export function getSystemInfo(
  galaxy: number,
  sectorX: number,
  sectorY: number,
  sectorZ: number,
  systemIdx: number,
): StarSystemInfo {
  const rng = createSeededRng(`sys:${galaxy}:${sectorX}:${sectorY}:${sectorZ}:${systemIdx}`);
  const galaxyType = getGalaxyType(galaxy);

  const specRoll = rng.next();
  let spectralClass: SpectralClass = 'yellow_g';
  if (specRoll < 0.36) spectralClass = 'yellow_g';
  else if (specRoll < 0.62) spectralClass = 'red_m';
  else if (specRoll < 0.78) spectralClass = 'green_e';
  else if (specRoll < 0.91) spectralClass = 'blue_o';
  else spectralClass = 'binary';

  const wealthTier = (rng.int(1, 3)) as 1 | 2 | 3;
  const conflictTier = (rng.int(1, 3)) as 1 | 2 | 3;
  const planetCount = rng.int(2, 8);
  const stationSeed = rng.int(10000, 999999);
  const name = `${rng.pick(SYSTEM_SYLLABLES_A)}${rng.pick(SYSTEM_SYLLABLES_B)}-${rng.int(10, 99)}`;

  return {
    galaxy,
    galaxyType,
    sectorX,
    sectorY,
    sectorZ,
    systemIdx,
    name,
    spectralClass,
    wealthTier,
    conflictTier,
    planetCount,
    stationSeed,
  };
}

let randomPortalNonce = 1;

export function generateRandomPortalCode(rng?: SeededRng): string {
  const r = rng ?? createSeededRng(`rand-portal-${Date.now()}-${randomPortalNonce++}`);
  const coords: PortalCoords = {
    galaxy: r.int(0, 255),
    sectorX: r.int(-32768, 32767),
    sectorY: r.int(-2048, 2047),
    sectorZ: r.int(-32768, 32767),
    systemIdx: r.int(0, 1023),
    planetIdx: r.int(0, 15),
    tileX: r.int(-2048, 2047),
    tileZ: r.int(-2048, 2047),
  };
  return encodePortalCode(coords);
}
