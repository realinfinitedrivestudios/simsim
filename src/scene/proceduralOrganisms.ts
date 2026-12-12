import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DiscoveryCategory } from '../types/simContract';
import { createSeededRng } from '../universe/prng';

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  // Remove UV mismatches if any exist across primitives
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  geo.dispose();
  return nonIndexed;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeForMerge);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    return new THREE.OctahedronGeometry(0.6, 0);
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds 11 distinct composite low-poly BufferGeometries (3-7 sub-parts each)
 * pivoted strictly at bottom-center (y = 0) for the 11 GPU-instanced pools.
 */
export function createEcosystemPoolGeometries(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  shrub: THREE.BufferGeometry;
  boulder: THREE.BufferGeometry;
  mineral: THREE.BufferGeometry;
  wonder: THREE.BufferGeometry;
  grazer: THREE.BufferGeometry;
  flyer: THREE.BufferGeometry;
  aquatic: THREE.BufferGeometry;
  megafauna: THREE.BufferGeometry;
  citizen: THREE.BufferGeometry;
} {
  // 1. Trunk: flared root base + tapered main stalk + upper fork branch
  const trunkBase = new THREE.CylinderGeometry(0.18, 0.32, 0.35, 6);
  trunkBase.translate(0, 0.175, 0);
  const trunkShaft = new THREE.CylinderGeometry(0.1, 0.2, 1.15, 6);
  trunkShaft.translate(0, 0.85, 0);
  const trunkBranch = new THREE.CylinderGeometry(0.05, 0.1, 0.55, 5);
  trunkBranch.rotateZ(0.52);
  trunkBranch.translate(0.18, 1.1, 0);
  const trunk = mergeParts([trunkBase, trunkShaft, trunkBranch]);

  // 2. Canopy: double-tiered crown + subtle upper crest
  const capLow = new THREE.ConeGeometry(0.78, 0.52, 7);
  capLow.translate(0, 0.24, 0);
  const capMid = new THREE.ConeGeometry(0.56, 0.44, 7);
  capMid.translate(0, 0.54, 0);
  const capTop = new THREE.OctahedronGeometry(0.28, 0);
  capTop.translate(0, 0.82, 0);
  const canopy = mergeParts([capLow, capMid, capTop]);

  // 3. Shrub: 3 angled fronds radiating from a base bulb
  const bulb = new THREE.DodecahedronGeometry(0.26, 0);
  bulb.translate(0, 0.22, 0);
  const frondA = new THREE.ConeGeometry(0.24, 0.65, 5);
  frondA.rotateZ(0.45);
  frondA.translate(0.22, 0.35, 0.08);
  const frondB = new THREE.ConeGeometry(0.22, 0.6, 5);
  frondB.rotateZ(-0.48);
  frondB.rotateY(0.8);
  frondB.translate(-0.18, 0.32, -0.14);
  const frondC = new THREE.ConeGeometry(0.2, 0.56, 5);
  frondC.rotateX(0.45);
  frondC.translate(0, 0.34, 0.2);
  const shrub = mergeParts([bulb, frondA, frondB, frondC]);

  // 4. Boulder: faceted main crag + secondary shoulder stone
  const rockMain = new THREE.DodecahedronGeometry(0.72, 0);
  rockMain.scale(1.15, 0.78, 0.95);
  rockMain.translate(0, 0.44, 0);
  const rockSide = new THREE.DodecahedronGeometry(0.42, 0);
  rockSide.scale(0.95, 0.68, 1.1);
  rockSide.translate(0.48, 0.24, 0.22);
  const boulder = mergeParts([rockMain, rockSide]);

  // 5. Mineral Vein: basal rock collar + 3 jutting crystalline spires
  const veinBase = new THREE.CylinderGeometry(0.55, 0.74, 0.32, 6);
  veinBase.translate(0, 0.16, 0);
  const shardMain = new THREE.OctahedronGeometry(0.46, 0);
  shardMain.scale(0.75, 1.85, 0.75);
  shardMain.rotateZ(0.14);
  shardMain.translate(0, 0.85, 0);
  const shardLeft = new THREE.OctahedronGeometry(0.32, 0);
  shardLeft.scale(0.65, 1.5, 0.65);
  shardLeft.rotateZ(-0.38);
  shardLeft.translate(-0.34, 0.62, 0.16);
  const shardRight = new THREE.OctahedronGeometry(0.28, 0);
  shardRight.scale(0.65, 1.35, 0.65);
  shardRight.rotateX(0.35);
  shardRight.translate(0.28, 0.54, -0.2);
  const mineral = mergeParts([veinBase, shardMain, shardLeft, shardRight]);

  // 6. Wonder: ancient relic monolith pedestal + obelisk + floating ring halo
  const monoBase = new THREE.CylinderGeometry(0.75, 0.95, 0.35, 6);
  monoBase.translate(0, 0.175, 0);
  const monoPillar = new THREE.CylinderGeometry(0.24, 0.44, 1.85, 4);
  monoPillar.translate(0, 1.25, 0);
  const monoCrown = new THREE.OctahedronGeometry(0.34, 0);
  monoCrown.translate(0, 2.45, 0);
  const monoRing = new THREE.TorusGeometry(0.56, 0.06, 6, 12);
  monoRing.rotateX(Math.PI / 2);
  monoRing.translate(0, 1.65, 0);
  const wonder = mergeParts([monoBase, monoPillar, monoCrown, monoRing]);

  // 7. Grazer: quadruped body + 4 legs + slender neck + horned head
  const gBody = new THREE.BoxGeometry(0.58, 0.44, 1.05);
  gBody.translate(0, 0.72, 0);
  const gNeck = new THREE.CylinderGeometry(0.11, 0.16, 0.58, 5);
  gNeck.rotateX(0.38);
  gNeck.translate(0, 1.06, 0.48);
  const gHead = new THREE.BoxGeometry(0.24, 0.2, 0.38);
  gHead.translate(0, 1.34, 0.66);
  const legPositions: [number, number][] = [
    [-0.2, 0.36],
    [0.2, 0.36],
    [-0.2, -0.36],
    [0.2, -0.36],
  ];
  const gLegs = legPositions.map(([lx, lz]) => {
    const leg = new THREE.CylinderGeometry(0.06, 0.05, 0.56, 5);
    leg.translate(lx, 0.28, lz);
    return leg;
  });
  const grazer = mergeParts([gBody, gNeck, gHead, ...gLegs]);

  // 8. Flyer: streamlined fuselage + twin swept glider wings + forked tail
  const fBody = new THREE.ConeGeometry(0.18, 1.15, 5);
  fBody.rotateX(Math.PI / 2);
  const fWingL = new THREE.BoxGeometry(1.15, 0.06, 0.44);
  fWingL.rotateY(-0.26);
  fWingL.rotateZ(0.12);
  fWingL.translate(-0.62, 0.06, -0.05);
  const fWingR = new THREE.BoxGeometry(1.15, 0.06, 0.44);
  fWingR.rotateY(0.26);
  fWingR.rotateZ(-0.12);
  fWingR.translate(0.62, 0.06, -0.05);
  const fTail = new THREE.ConeGeometry(0.24, 0.42, 4);
  fTail.rotateX(-Math.PI / 2);
  fTail.translate(0, 0.02, -0.68);
  const flyer = mergeParts([fBody, fWingL, fWingR, fTail]);

  // 9. Aquatic: sleek manta/leviathan body + pectoral fins + dorsal crest + tail fluke
  const aqBody = new THREE.OctahedronGeometry(0.52, 0);
  aqBody.scale(0.85, 0.42, 1.75);
  const aqFinL = new THREE.ConeGeometry(0.32, 0.95, 4);
  aqFinL.rotateZ(Math.PI / 2);
  aqFinL.rotateY(-0.3);
  aqFinL.translate(-0.65, 0, 0.1);
  const aqFinR = new THREE.ConeGeometry(0.32, 0.95, 4);
  aqFinR.rotateZ(-Math.PI / 2);
  aqFinR.rotateY(0.3);
  aqFinR.translate(0.65, 0, 0.1);
  const aqTail = new THREE.BoxGeometry(0.65, 0.06, 0.36);
  aqTail.translate(0, 0, -0.95);
  const aquatic = mergeParts([aqBody, aqFinL, aqFinR, aqTail]);

  // 10. Megafauna Titan: towering 6.5m base (scaled 1.25x-2.4x -> 8m-15.5m) long-legged colossus
  const mCarapace = new THREE.DodecahedronGeometry(1.45, 0);
  mCarapace.scale(1.1, 0.85, 1.55);
  mCarapace.translate(0, 4.35, 0);
  const mNeck = new THREE.CylinderGeometry(0.35, 0.58, 2.2, 6);
  mNeck.rotateX(0.36);
  mNeck.translate(0, 5.25, 1.85);
  const mHead = new THREE.OctahedronGeometry(0.62, 0);
  mHead.scale(1.15, 0.8, 1.35);
  mHead.translate(0, 6.1, 2.45);
  const mLegCoords: [number, number][] = [
    [-0.95, 1.05],
    [0.95, 1.05],
    [-0.95, -1.05],
    [0.95, -1.05],
  ];
  const mLegs = mLegCoords.map(([lx, lz]) => {
    const leg = new THREE.CylinderGeometry(0.26, 0.18, 4.0, 6);
    leg.translate(lx, 2.0, lz);
    return leg;
  });
  const megafauna = mergeParts([mCarapace, mNeck, mHead, ...mLegs]);

  // 11. Living Citizen: boots + torso + domed explorer helmet + visible carried supply crate
  const cLegs = new THREE.CylinderGeometry(0.14, 0.16, 0.42, 6);
  cLegs.translate(0, 0.21, 0);
  const cTorso = new THREE.CylinderGeometry(0.19, 0.16, 0.46, 6);
  cTorso.translate(0, 0.64, 0);
  const cHead = new THREE.SphereGeometry(0.17, 8, 6);
  cHead.translate(0, 1.02, 0);
  const cPack = new THREE.BoxGeometry(0.22, 0.26, 0.14);
  cPack.translate(0, 0.68, -0.18);
  const cCrate = new THREE.BoxGeometry(0.26, 0.2, 0.22);
  cCrate.translate(0, 0.62, 0.26);
  const citizen = mergeParts([cLegs, cTorso, cHead, cPack, cCrate]);

  return {
    trunk,
    canopy,
    shrub,
    boulder,
    mineral,
    wonder,
    grazer,
    flyer,
    aquatic,
    megafauna,
    citizen,
  };
}

/**
 * Builds a multi-material composite 3D showcase group for the Discovery Atlas singleton Turntable.
 */
export function buildTurntableSpecimenGroup(
  category: DiscoveryCategory,
  niche: string | undefined,
  paletteHex: [string, string, string],
  morphologySeed: number,
): THREE.Group {
  const rng = createSeededRng(`turntable:${morphologySeed}:${category}:${niche ?? ''}`);
  const group = new THREE.Group();

  const matPrimary = new THREE.MeshStandardMaterial({
    color: paletteHex[0],
    roughness: category === 'mineral' ? 0.26 : 0.68,
    metalness: category === 'mineral' || category === 'wonder' ? 0.55 : 0.12,
    flatShading: true,
  });
  const matSecondary = new THREE.MeshStandardMaterial({
    color: paletteHex[1],
    roughness: 0.42,
    metalness: 0.2,
    flatShading: true,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: paletteHex[2],
    emissive: paletteHex[2],
    emissiveIntensity: 0.42,
    roughness: 0.25,
    metalness: 0.45,
  });

  if (category === 'fauna') {
    if (niche === 'flyer') {
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.9, 6), matPrimary);
      body.rotation.x = Math.PI / 2;
      body.position.y = 1.25;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.68), matSecondary);
      wingL.position.set(-0.92, 1.32, -0.05);
      wingL.rotation.set(0, -0.25, 0.16);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.68), matSecondary);
      wingR.position.set(0.92, 1.32, -0.05);
      wingR.rotation.set(0, 0.25, -0.16);
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), matAccent);
      crest.position.set(0, 1.48, 0.45);
      group.add(body, wingL, wingR, crest);
    } else if (niche === 'aquatic') {
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), matPrimary);
      body.scale.set(0.9, 0.46, 1.85);
      body.position.y = 1.15;
      const finL = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 4), matSecondary);
      finL.rotation.set(0, -0.35, Math.PI / 2);
      finL.position.set(-0.95, 1.12, 0.1);
      const finR = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 4), matSecondary);
      finR.rotation.set(0, 0.35, -Math.PI / 2);
      finR.position.set(0.95, 1.12, 0.1);
      const lure = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), matAccent);
      lure.position.set(0, 1.35, 1.25);
      group.add(body, finL, finR, lure);
    } else if (niche === 'megafauna') {
      const carapace = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), matPrimary);
      carapace.scale.set(1.05, 0.78, 1.45);
      carapace.position.y = 1.55;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 1.15, 6), matSecondary);
      neck.rotation.x = 0.35;
      neck.position.set(0, 2.02, 0.98);
      const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), matAccent);
      head.position.set(0, 2.45, 1.28);
      group.add(carapace, neck, head);
      for (const [lx, lz] of [[-0.5, 0.55], [0.5, 0.55], [-0.5, -0.55], [0.5, -0.55]] as [number, number][]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 1.45, 6), matSecondary);
        leg.position.set(lx, 0.72, lz);
        group.add(leg);
      }
    } else {
      // Grazer
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 1.32), matPrimary);
      body.position.y = 0.95;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.72, 6), matSecondary);
      neck.rotation.x = 0.4;
      neck.position.set(0, 1.38, 0.6);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.48), matPrimary);
      head.position.set(0, 1.72, 0.84);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 5), matAccent);
      horn.position.set(0, 1.98, 0.78);
      group.add(body, neck, head, horn);
      for (const [lx, lz] of [[-0.26, 0.45], [0.26, 0.45], [-0.26, -0.45], [0.26, -0.45]] as [number, number][]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.75, 5), matSecondary);
        leg.position.set(lx, 0.38, lz);
        group.add(leg);
      }
    }
  } else if (category === 'mineral') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 0.36, 6), matSecondary);
    base.position.y = 0.18;
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), matPrimary);
    main.scale.set(0.8, 1.85, 0.8);
    main.position.y = 1.12;
    const sideA = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), matAccent);
    sideA.scale.set(0.68, 1.5, 0.68);
    sideA.rotation.z = -0.42;
    sideA.position.set(-0.52, 0.84, 0.18);
    const sideB = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), matPrimary);
    sideB.scale.set(0.68, 1.4, 0.68);
    sideB.rotation.x = 0.38;
    sideB.position.set(0.44, 0.74, -0.22);
    group.add(base, main, sideA, sideB);
  } else if (category === 'wonder') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.08, 0.38, 6), matSecondary);
    base.position.y = 0.19;
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 1.95, 4), matPrimary);
    obelisk.position.y = 1.32;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 8, 18), matAccent);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.65;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), matAccent);
    orb.position.y = 2.55;
    group.add(base, obelisk, ring, orb);
  } else {
    // Flora specimen
    const trunkH = rng.range(1.15, 1.55);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, trunkH, 6), matSecondary);
    trunk.position.y = trunkH * 0.5;
    const cap1 = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.62, 7), matPrimary);
    cap1.position.y = trunkH + 0.18;
    const cap2 = new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.52, 7), matPrimary);
    cap2.position.y = trunkH + 0.55;
    const spore = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), matAccent);
    spore.position.y = trunkH + 0.96;
    group.add(trunk, cap1, cap2, spore);
  }

  return group;
}
