/**
 * Deterministic PRNG using cyrb128 string hashing + xoshiro128**.
 * Strictly zero Math.random() calls across simulation and world generation.
 */
export function cyrb128(seedStr: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < seedStr.length; i++) {
    const k = seedStr.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export interface SeededRng {
  next(): number;
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
}

export function createSeededRng(seedStr: string): SeededRng {
  let [a, b, c, d] = cyrb128(seedStr);

  const next = (): number => {
    const t = b << 9;
    let r = Math.imul(b, 5);
    r = ((r << 7) | (r >>> 25)) >>> 0;
    r = Math.imul(r, 9) >>> 0;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = ((d << 11) | (d >>> 21)) >>> 0;
    return (r >>> 0) / 4294967296;
  };

  return {
    next,
    range(min: number, max: number): number {
      return min + next() * (max - min);
    },
    int(min: number, maxInclusive: number): number {
      return Math.floor(min + next() * (maxInclusive - min + 1));
    },
    pick<T>(items: readonly T[]): T {
      const idx = Math.floor(next() * items.length);
      return items[Math.min(idx, items.length - 1)] as T;
    },
  };
}

export function generateSeedCode(nonce: number): string {
  const prefixes = ['KEPLER', 'LYRA', 'AURELIA', 'SOLARIS', 'VESTA', 'ORION', 'CRATER'];
  const rng = createSeededRng(`seed-roll-${nonce}`);
  const prefix = rng.pick(prefixes);
  const code = rng.int(104, 987);
  return `${prefix}-${code}`;
}
