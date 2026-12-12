import * as THREE from 'three';

export const KITBASH_PART_COUNTS = {
  bases: 12,
  mids: 16,
  roofs: 16,
  accents: 14,
  trims: 14,
  total: 72,
} as const;

export interface KitbashGeometryLibrary {
  bases: THREE.BufferGeometry[];
  mids: THREE.BufferGeometry[];
  roofs: THREE.BufferGeometry[];
  accents: THREE.BufferGeometry[];
  trims: THREE.BufferGeometry[];
  all: THREE.BufferGeometry[];
  totalTriangles: number;
}

/**
 * Guarantees every single one of the 72 procedural parts has identical indexed
 * BufferGeometry format and identical attribute layout: (position, normal, uv) ONLY.
 * Required by Three.js r187+ THREE.BatchedMesh.addGeometry().
 */
export function normalizeForBatchedMesh(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const geom = raw.index ? raw.clone() : raw.clone();

  // Strip any extra attributes like color or tangent so all 72 match strictly
  for (const attrName of Object.keys(geom.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geom.deleteAttribute(attrName);
    }
  }

  const posAttr = geom.getAttribute('position');
  const vertCount = posAttr.count;

  // Ensure standard Float32BufferAttribute for position
  if (!(posAttr instanceof THREE.Float32BufferAttribute)) {
    const arr = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      arr[i * 3] = posAttr.getX(i);
      arr[i * 3 + 1] = posAttr.getY(i);
      arr[i * 3 + 2] = posAttr.getZ(i);
    }
    geom.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  }

  // Ensure normal exists as Float32BufferAttribute
  if (!geom.getAttribute('normal')) {
    geom.computeVertexNormals();
  }
  const normAttr = geom.getAttribute('normal');
  if (!(normAttr instanceof THREE.Float32BufferAttribute)) {
    const arr = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      arr[i * 3] = normAttr.getX(i);
      arr[i * 3 + 1] = normAttr.getY(i);
      arr[i * 3 + 2] = normAttr.getZ(i);
    }
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(arr, 3));
  }

  // Ensure UV exists as Float32BufferAttribute
  const uvAttr = geom.getAttribute('uv');
  if (!uvAttr || !(uvAttr instanceof THREE.Float32BufferAttribute)) {
    const uvArr = new Float32Array(vertCount * 2);
    const p = geom.getAttribute('position');
    for (let i = 0; i < vertCount; i++) {
      uvArr[i * 2] = p.getX(i) * 0.5 + 0.5;
      uvArr[i * 2 + 1] = p.getY(i) * 0.5 + 0.5;
    }
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  }

  // Guarantee indexed geometry with Uint16Array
  if (!geom.index) {
    const indices = new Uint16Array(vertCount);
    for (let i = 0; i < vertCount; i++) indices[i] = i;
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
  } else if (!(geom.index.array instanceof Uint16Array)) {
    const src = geom.index.array;
    const indices = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) indices[i] = src[i]!;
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
  }

  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  if (raw !== geom) {
    raw.dispose();
  }
  return geom;
}

function mergeNormalizedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normParts = parts.map((p) => normalizeForBatchedMesh(p));
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of normParts) {
    totalVerts += g.getAttribute('position').count;
    totalIndices += g.index!.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const indices = new Uint16Array(totalIndices);

  let vOff = 0;
  let iOff = 0;

  for (const g of normParts) {
    const p = g.getAttribute('position').array as Float32Array;
    const n = g.getAttribute('normal').array as Float32Array;
    const u = g.getAttribute('uv').array as Float32Array;
    const idx = g.index!.array;

    pos.set(p, vOff * 3);
    norm.set(n, vOff * 3);
    uv.set(u, vOff * 2);

    for (let i = 0; i < idx.length; i++) {
      indices[iOff + i] = idx[i]! + vOff;
    }

    vOff += g.getAttribute('position').count;
    iOff += idx.length;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function tx(geom: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  geom.translate(x, y, z);
  return geom;
}

function rot(geom: THREE.BufferGeometry, rx: number, ry: number, rz: number): THREE.BufferGeometry {
  if (rx) geom.rotateX(rx);
  if (ry) geom.rotateY(ry);
  if (rz) geom.rotateZ(rz);
  return geom;
}

function buildBases(): THREE.BufferGeometry[] {
  return [
    // 0: Square plinth
    normalizeForBatchedMesh(tx(new THREE.BoxGeometry(1.0, 0.36, 1.0), 0, 0.18, 0)),
    // 1: Octagonal pad
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.54, 0.62, 0.34, 8), 0, 0.17, 0)),
    // 2: Stepped ziggurat base
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(1.04, 0.2, 1.04), 0, 0.1, 0),
      tx(new THREE.BoxGeometry(0.84, 0.2, 0.84), 0, 0.3, 0),
    ]),
    // 3: Hex pier
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.55, 0.6, 0.4, 6), 0, 0.2, 0)),
    // 4: Reinforced wide slab
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(1.06, 0.26, 1.06), 0, 0.13, 0),
      tx(new THREE.BoxGeometry(0.92, 0.14, 0.92), 0, 0.32, 0),
    ]),
    // 5: Circular terrace
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.56, 0.62, 0.32, 12), 0, 0.16, 0)),
    // 6: Chamfered dock base
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.68, 0.72, 0.32, 4), 0, 0.16, 0)),
    // 7: Stilted platform
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(1.0, 0.14, 1.0), 0, 0.34, 0),
      tx(new THREE.BoxGeometry(0.22, 0.28, 0.22), -0.36, 0.14, -0.36),
      tx(new THREE.BoxGeometry(0.22, 0.28, 0.22), 0.36, 0.14, -0.36),
      tx(new THREE.BoxGeometry(0.22, 0.28, 0.22), -0.36, 0.14, 0.36),
      tx(new THREE.BoxGeometry(0.22, 0.28, 0.22), 0.36, 0.14, 0.36),
    ]),
    // 8: Sloped bunker base
    normalizeForBatchedMesh(tx(rot(new THREE.CylinderGeometry(0.56, 0.76, 0.42, 4), 0, Math.PI / 4, 0), 0, 0.21, 0)),
    // 9: Industrial skid deck
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(1.04, 0.18, 0.36), 0, 0.09, -0.32),
      tx(new THREE.BoxGeometry(1.04, 0.18, 0.36), 0, 0.09, 0.32),
      tx(new THREE.BoxGeometry(0.96, 0.16, 0.92), 0, 0.26, 0),
    ]),
    // 10: Concentric apron
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.62, 0.66, 0.16, 10), 0, 0.08, 0),
      tx(new THREE.CylinderGeometry(0.46, 0.52, 0.22, 10), 0, 0.27, 0),
    ]),
    // 11: Flared monument dais
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.58, 0.68, 0.22, 8), 0, 0.11, 0),
      tx(new THREE.CylinderGeometry(0.44, 0.52, 0.22, 8), 0, 0.33, 0),
    ]),
  ];
}

function buildMids(): THREE.BufferGeometry[] {
  return [
    // 0: Tapered spire shaft
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.32, 0.44, 1.0, 8), 0, 0.5, 0)),
    // 1: Angled solar frame body
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.24, 0.86, 0.24), 0, 0.43, 0),
      tx(rot(new THREE.BoxGeometry(0.92, 0.1, 0.62), 0.36, 0, 0), 0, 0.72, 0),
    ]),
    // 2: Industrial refiner block
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.76, 0.86, 0.72), 0, 0.43, 0),
      tx(new THREE.CylinderGeometry(0.18, 0.22, 0.96, 6), 0.26, 0.48, -0.18),
    ]),
    // 3: Ribbed cryo tower core
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.3, 0.34, 1.0, 8), 0, 0.5, 0),
      tx(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 8), 0, 0.32, 0),
      tx(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 8), 0, 0.68, 0),
    ]),
    // 4: Pressurized habitat cylinder
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.46, 0.48, 0.76, 10), 0, 0.38, 0)),
    // 5: Relay truss mast
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.16, 0.34, 1.05, 4), 0, 0.525, 0),
      tx(new THREE.BoxGeometry(0.62, 0.14, 0.62), 0, 0.66, 0),
    ]),
    // 6: Launch pad gantry frame
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.86, 0.24, 0.86), 0, 0.12, 0),
      tx(new THREE.BoxGeometry(0.16, 0.96, 0.16), -0.34, 0.56, -0.34),
      tx(new THREE.BoxGeometry(0.16, 0.96, 0.16), 0.34, 0.56, -0.34),
    ]),
    // 7: Low transit deck
    normalizeForBatchedMesh(tx(new THREE.BoxGeometry(0.92, 0.28, 0.92), 0, 0.14, 0)),
    // 8: Twin storage silos
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.24, 0.24, 0.92, 8), -0.22, 0.46, 0),
      tx(new THREE.CylinderGeometry(0.24, 0.24, 0.92, 8), 0.22, 0.46, 0),
    ]),
    // 9: Arcology terraced block
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.82, 0.5, 0.82), 0, 0.25, 0),
      tx(new THREE.BoxGeometry(0.62, 0.48, 0.62), 0, 0.74, 0),
    ]),
    // 10: Cantilever studio wing
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.5, 0.92, 0.56), -0.1, 0.46, 0),
      tx(new THREE.BoxGeometry(0.74, 0.38, 0.64), 0.1, 0.72, 0),
    ]),
    // 11: Hexagonal reactor chamber
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.42, 0.46, 0.94, 6), 0, 0.47, 0)),
    // 12: Twin-wing hangar shell
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.9, 0.54, 0.66), 0, 0.27, 0),
      tx(new THREE.BoxGeometry(0.52, 0.34, 0.56), 0, 0.7, 0),
    ]),
    // 13: Slanted observatory shaft
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.28, 0.48, 0.96, 6), 0, 0.48, 0)),
    // 14: Buttressed fortress core
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.64, 0.9, 0.64), 0, 0.45, 0),
      tx(new THREE.BoxGeometry(0.92, 0.42, 0.32), 0, 0.21, 0),
      tx(new THREE.BoxGeometry(0.32, 0.42, 0.92), 0, 0.21, 0),
    ]),
    // 15: Tall crystal monolith body
    normalizeForBatchedMesh(tx(new THREE.CylinderGeometry(0.22, 0.36, 1.18, 5), 0, 0.59, 0)),
  ];
}

function buildRoofs(): THREE.BufferGeometry[] {
  return [
    // 0: Spire needle cap
    normalizeForBatchedMesh(tx(new THREE.ConeGeometry(0.36, 0.64, 8), 0, 0.32, 0)),
    // 1: Photovoltaic panel canopy
    normalizeForBatchedMesh(tx(rot(new THREE.BoxGeometry(0.96, 0.08, 0.72), 0.28, 0, 0), 0, 0.2, 0)),
    // 2: Industrial twin stacks
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.11, 0.14, 0.56, 6), -0.18, 0.28, 0),
      tx(new THREE.CylinderGeometry(0.11, 0.14, 0.46, 6), 0.18, 0.23, 0),
    ]),
    // 3: Cryo ring radiator
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.38, 0.28, 0.26, 8), 0, 0.13, 0),
      tx(new THREE.ConeGeometry(0.22, 0.38, 8), 0, 0.44, 0),
    ]),
    // 4: Geodesic bio-dome cap
    normalizeForBatchedMesh(
      tx(new THREE.SphereGeometry(0.46, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 0.0, 0),
    ),
    // 5: Parabolic telemetry dish
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.08, 0.1, 0.34, 6), 0, 0.17, 0),
      tx(rot(new THREE.ConeGeometry(0.38, 0.22, 8), Math.PI * 0.78, 0, 0), 0, 0.38, 0.06),
    ]),
    // 6: Orbital beacon ring cap
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.44, 0.48, 0.12, 8), 0, 0.06, 0),
      tx(new THREE.ConeGeometry(0.16, 0.48, 6), 0, 0.34, 0),
    ]),
    // 7: Flat deck parapet
    normalizeForBatchedMesh(tx(new THREE.BoxGeometry(0.84, 0.14, 0.84), 0, 0.07, 0)),
    // 8: Pyramidal cap
    normalizeForBatchedMesh(tx(new THREE.ConeGeometry(0.52, 0.48, 4), 0, 0.24, 0)),
    // 9: Sawtooth foundry roof
    mergeNormalizedParts([
      tx(rot(new THREE.BoxGeometry(0.8, 0.26, 0.32), 0.35, 0, 0), 0, 0.14, -0.18),
      tx(rot(new THREE.BoxGeometry(0.8, 0.26, 0.32), 0.35, 0, 0), 0, 0.14, 0.18),
    ]),
    // 10: Vaulted lantern pavilion roof
    mergeNormalizedParts([
      tx(new THREE.ConeGeometry(0.56, 0.26, 6), 0, 0.13, 0),
      tx(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 6), 0, 0.3, 0),
    ]),
    // 11: Radar dome hood
    normalizeForBatchedMesh(tx(new THREE.IcosahedronGeometry(0.34, 0), 0, 0.28, 0)),
    // 12: Stepped ziggurat crown
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.68, 0.18, 0.68), 0, 0.09, 0),
      tx(new THREE.BoxGeometry(0.42, 0.22, 0.42), 0, 0.29, 0),
    ]),
    // 13: Finned cooling cap
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.72, 0.32, 0.1), 0, 0.16, 0),
      tx(new THREE.BoxGeometry(0.1, 0.32, 0.72), 0, 0.16, 0),
    ]),
    // 14: Observatory split dome
    mergeNormalizedParts([
      tx(new THREE.SphereGeometry(0.42, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0, 0),
      tx(rot(new THREE.CylinderGeometry(0.1, 0.12, 0.44, 6), 0.55, 0, 0), 0, 0.34, 0.18),
    ]),
    // 15: Twin arch wonder crown
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.14, 0.52, 0.14), -0.28, 0.26, 0),
      tx(new THREE.BoxGeometry(0.14, 0.52, 0.14), 0.28, 0.26, 0),
      tx(new THREE.BoxGeometry(0.74, 0.16, 0.22), 0, 0.52, 0),
    ]),
  ];
}

function buildAccents(): THREE.BufferGeometry[] {
  return [
    // 0: Twin side solar fins
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.12, 0.44, 0.54), -0.52, 0.5, 0),
      tx(new THREE.BoxGeometry(0.12, 0.44, 0.54), 0.52, 0.5, 0),
    ]),
    // 1: External pipe manifold
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.08, 0.08, 0.78, 6), 0.46, 0.44, 0.22),
      tx(new THREE.CylinderGeometry(0.08, 0.08, 0.78, 6), 0.46, 0.44, -0.22),
    ]),
    // 2: Corner buttress pylons
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.16, 0.62, 0.16), -0.44, 0.34, -0.44),
      tx(new THREE.BoxGeometry(0.16, 0.62, 0.16), 0.44, 0.34, 0.44),
    ]),
    // 3: Tall comms antenna mast
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.04, 0.06, 0.88, 6), 0.38, 0.76, -0.32),
      tx(new THREE.BoxGeometry(0.32, 0.06, 0.06), 0.38, 1.06, -0.32),
    ]),
    // 4: Dual cryo canister pods
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.14, 0.14, 0.52, 6), -0.48, 0.36, 0.18),
      tx(new THREE.CylinderGeometry(0.14, 0.14, 0.52, 6), 0.48, 0.36, -0.18),
    ]),
    // 5: Mid-height energy ring
    normalizeForBatchedMesh(tx(rot(new THREE.TorusGeometry(0.52, 0.055, 5, 10), Math.PI / 2, 0, 0), 0, 0.62, 0)),
    // 6: Cantilever balcony deck
    normalizeForBatchedMesh(tx(new THREE.BoxGeometry(0.86, 0.1, 0.3), 0, 0.58, 0.46)),
    // 7: Loading crane boom
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.12, 0.78, 0.12), -0.46, 0.48, -0.26),
      tx(new THREE.BoxGeometry(0.76, 0.1, 0.1), -0.14, 0.86, -0.26),
    ]),
    // 8: Side shield emitter dishes
    mergeNormalizedParts([
      tx(rot(new THREE.ConeGeometry(0.22, 0.14, 6), 0, 0, Math.PI / 2), -0.52, 0.66, 0),
      tx(rot(new THREE.ConeGeometry(0.22, 0.14, 6), 0, 0, -Math.PI / 2), 0.52, 0.66, 0),
    ]),
    // 9: Vertical louver heat fins
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.08, 0.7, 0.36), -0.48, 0.52, 0),
      tx(new THREE.BoxGeometry(0.08, 0.7, 0.36), 0.48, 0.52, 0),
      tx(new THREE.BoxGeometry(0.36, 0.7, 0.08), 0, 0.52, 0.48),
    ]),
    // 10: Perimeter turret pods
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.22, 0.22, 0.22), 0.44, 0.64, 0.34),
      tx(rot(new THREE.CylinderGeometry(0.04, 0.05, 0.36, 5), Math.PI / 2, 0, 0), 0.44, 0.66, 0.56),
    ]),
    // 11: Hanging lantern pillars
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.05, 0.06, 0.52, 5), -0.48, 0.32, 0.44),
      tx(new THREE.CylinderGeometry(0.05, 0.06, 0.52, 5), 0.48, 0.32, 0.44),
      tx(new THREE.BoxGeometry(0.14, 0.14, 0.14), -0.48, 0.58, 0.44),
      tx(new THREE.BoxGeometry(0.14, 0.14, 0.14), 0.48, 0.58, 0.44),
    ]),
    // 12: Winged stabilizer vanes
    mergeNormalizedParts([
      tx(rot(new THREE.BoxGeometry(0.42, 0.08, 0.24), 0, 0, 0.32), -0.52, 0.72, 0),
      tx(rot(new THREE.BoxGeometry(0.42, 0.08, 0.24), 0, 0, -0.32), 0.52, 0.72, 0),
    ]),
    // 13: Quad collar chevrons
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.32, 0.14, 0.12), 0, 0.74, 0.46),
      tx(new THREE.BoxGeometry(0.32, 0.14, 0.12), 0, 0.74, -0.46),
      tx(new THREE.BoxGeometry(0.12, 0.14, 0.32), 0.46, 0.74, 0),
      tx(new THREE.BoxGeometry(0.12, 0.14, 0.32), -0.46, 0.74, 0),
    ]),
  ];
}

function buildTrims(): THREE.BufferGeometry[] {
  return [
    // 0: Octahedral paragon crystal
    normalizeForBatchedMesh(tx(new THREE.OctahedronGeometry(0.28, 0), 0, 0.34, 0)),
    // 1: Floating halo ring
    normalizeForBatchedMesh(tx(rot(new THREE.TorusGeometry(0.36, 0.06, 5, 10), Math.PI / 2, 0, 0), 0, 0.28, 0)),
    // 2: Sovereign crest spire
    mergeNormalizedParts([
      tx(new THREE.ConeGeometry(0.16, 0.52, 6), 0, 0.32, 0),
      tx(rot(new THREE.TorusGeometry(0.28, 0.045, 5, 8), Math.PI / 2, 0, 0), 0, 0.16, 0),
    ]),
    // 3: Dual crossed orbital rings
    mergeNormalizedParts([
      tx(rot(new THREE.TorusGeometry(0.32, 0.045, 5, 10), Math.PI / 3, 0, 0), 0, 0.34, 0),
      tx(rot(new THREE.TorusGeometry(0.32, 0.045, 5, 10), -Math.PI / 3, 0, Math.PI / 2), 0, 0.34, 0),
    ]),
    // 4: Star-prism crown
    mergeNormalizedParts([
      tx(new THREE.OctahedronGeometry(0.24, 0), 0, 0.36, 0),
      tx(new THREE.ConeGeometry(0.12, 0.36, 4), 0, 0.62, 0),
    ]),
    // 5: Golden laurel arch
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.1, 0.38, 0.1), -0.26, 0.2, 0),
      tx(new THREE.BoxGeometry(0.1, 0.38, 0.1), 0.26, 0.2, 0),
      tx(new THREE.BoxGeometry(0.62, 0.1, 0.14), 0, 0.4, 0),
    ]),
    // 6: Tri-crystal diadem
    mergeNormalizedParts([
      tx(new THREE.OctahedronGeometry(0.16, 0), 0, 0.38, 0),
      tx(new THREE.OctahedronGeometry(0.12, 0), -0.26, 0.24, 0),
      tx(new THREE.OctahedronGeometry(0.12, 0), 0.26, 0.24, 0),
    ]),
    // 7: Beacon lantern finial
    mergeNormalizedParts([
      tx(new THREE.CylinderGeometry(0.08, 0.1, 0.28, 6), 0, 0.14, 0),
      tx(new THREE.IcosahedronGeometry(0.2, 0), 0, 0.4, 0),
    ]),
    // 8: Astral compass crown
    mergeNormalizedParts([
      tx(new THREE.BoxGeometry(0.64, 0.08, 0.1), 0, 0.24, 0),
      tx(new THREE.BoxGeometry(0.1, 0.08, 0.64), 0, 0.24, 0),
      tx(new THREE.OctahedronGeometry(0.18, 0), 0, 0.42, 0),
    ]),
    // 9: Hexagonal halo crest
    normalizeForBatchedMesh(tx(rot(new THREE.TorusGeometry(0.38, 0.06, 5, 6), Math.PI / 2, 0, 0), 0, 0.28, 0)),
    // 10: Diamond prism needle
    mergeNormalizedParts([
      tx(new THREE.ConeGeometry(0.2, 0.32, 6), 0, 0.42, 0),
      tx(rot(new THREE.ConeGeometry(0.2, 0.24, 6), Math.PI, 0, 0), 0, 0.14, 0),
    ]),
    // 11: Celestial wing crest
    mergeNormalizedParts([
      tx(rot(new THREE.BoxGeometry(0.46, 0.08, 0.16), 0, 0, 0.42), -0.22, 0.3, 0),
      tx(rot(new THREE.BoxGeometry(0.46, 0.08, 0.16), 0, 0, -0.42), 0.22, 0.3, 0),
    ]),
    // 12: Hovering dodecahedron gem
    normalizeForBatchedMesh(tx(new THREE.DodecahedronGeometry(0.24, 0), 0, 0.34, 0)),
    // 13: Sovereign apex star
    mergeNormalizedParts([
      tx(new THREE.OctahedronGeometry(0.24, 0), 0, 0.36, 0),
      tx(rot(new THREE.TorusGeometry(0.36, 0.045, 5, 8), Math.PI / 2, 0, 0), 0, 0.36, 0),
    ]),
  ];
}

let cachedLib: KitbashGeometryLibrary | null = null;

export function getKitbashLibrary(): KitbashGeometryLibrary {
  if (cachedLib) return cachedLib;

  const bases = buildBases();
  const mids = buildMids();
  const roofs = buildRoofs();
  const accents = buildAccents();
  const trims = buildTrims();
  const all = [...bases, ...mids, ...roofs, ...accents, ...trims];

  let totalTriangles = 0;
  for (const g of all) {
    totalTriangles += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
  }

  cachedLib = {
    bases,
    mids,
    roofs,
    accents,
    trims,
    all,
    totalTriangles: Math.round(totalTriangles),
  };
  return cachedLib;
}

export interface KitbashUniformityReport {
  partCount: number;
  basesCount: number;
  midsCount: number;
  roofsCount: number;
  accentsCount: number;
  trimsCount: number;
  allIndexed: boolean;
  uniformAttributes: boolean;
  expectedAttributes: string[];
  maxPartTriangles: number;
  valid: boolean;
}

export function verifyKitbashAttributeUniformity(): KitbashUniformityReport {
  const lib = getKitbashLibrary();
  const expectedAttributes = ['normal', 'position', 'uv'];
  let allIndexed = true;
  let uniformAttributes = true;
  let maxPartTriangles = 0;

  for (const g of lib.all) {
    if (!g.index) allIndexed = false;
    const keys = Object.keys(g.attributes).sort();
    if (
      keys.length !== expectedAttributes.length ||
      keys.some((k, idx) => k !== expectedAttributes[idx])
    ) {
      uniformAttributes = false;
    }
    const tris = g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
    if (tris > maxPartTriangles) maxPartTriangles = Math.round(tris);
  }

  const valid =
    lib.all.length === KITBASH_PART_COUNTS.total &&
    lib.bases.length === KITBASH_PART_COUNTS.bases &&
    lib.mids.length === KITBASH_PART_COUNTS.mids &&
    lib.roofs.length === KITBASH_PART_COUNTS.roofs &&
    lib.accents.length === KITBASH_PART_COUNTS.accents &&
    lib.trims.length === KITBASH_PART_COUNTS.trims &&
    allIndexed &&
    uniformAttributes;

  return {
    partCount: lib.all.length,
    basesCount: lib.bases.length,
    midsCount: lib.mids.length,
    roofsCount: lib.roofs.length,
    accentsCount: lib.accents.length,
    trimsCount: lib.trims.length,
    allIndexed,
    uniformAttributes,
    expectedAttributes,
    maxPartTriangles,
    valid,
  };
}

export function disposeKitbashLibrary(): void {
  if (!cachedLib) return;
  for (const g of cachedLib.all) {
    g.dispose();
  }
  cachedLib = null;
}
