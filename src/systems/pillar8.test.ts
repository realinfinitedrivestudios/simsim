import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {
  ingestVaultFile,
  sanitizeSvgMarkup,
} from '../services/contentDnaEngine';
import {
  computeCraftQualityScore,
  computeShannonEntropy,
  computeVaultEconomyMultiplier,
  computeVaultSprintBuffs,
  detectDuplicateOrClone,
  resolveLegalTrust,
  scanEmbeddedLicenseMetadata,
  verifyMagicBytes,
} from '../services/craftGrader';
import {
  buildBlueprintPdfBuffer,
  buildPortableZipBuffer,
  buildRoadmapPdfBuffer,
  importPortableZip,
  isSafeZipEntryPath,
} from '../services/exportEngine';
import {
  canCallOpenverseApi,
  isLicenseAllowed,
  runFederatedSearch,
} from '../services/federatedSearch';
import {
  deleteVaultBinary,
  pruneOrphanBlobs,
  readVaultBinary,
  saveVaultBinary,
} from '../services/localAssetVault';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createDefaultSettings,
  createDefaultSprintState,
  createDefaultVaultPersistState,
  migrateSave,
  type PolymorphicNote,
  type VaultAssetRecord,
} from '../types/simContract';

const encoder = new TextEncoder();

function buildMinimalGlb(copyrightText?: string): ArrayBuffer {
  const jsonObj = {
    asset: {
      version: '2.0',
      ...(copyrightText ? { copyright: copyrightText } : {}),
    },
    scenes: [{ nodes: [] }],
  };
  const jsonRaw = encoder.encode(JSON.stringify(jsonObj));
  const jsonPad = (4 - (jsonRaw.byteLength % 4)) % 4;
  const jsonLen = jsonRaw.byteLength + jsonPad;
  const totalLen = 12 + 8 + jsonLen;

  const buf = new ArrayBuffer(totalLen);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  dv.setUint32(0, 0x46546c67, true); // glTF
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // JSON
  u8.set(jsonRaw, 20);
  for (let i = 0; i < jsonPad; i++) u8[20 + jsonRaw.byteLength + i] = 0x20;
  return buf;
}

function buildMinimalPng(textChunk?: string): ArrayBuffer {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  // Minimal 13-byte IHDR chunk + optional tEXt + IEND
  const ihdrData = new Uint8Array([
    0, 0, 0, 16, // w=16
    0, 0, 0, 16, // h=16
    8, 2, 0, 0, 0,
  ]);
  const makeChunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.byteLength);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.byteLength, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    return out;
  };
  const chunks = [
    new Uint8Array(sig),
    makeChunk('IHDR', ihdrData),
    ...(textChunk ? [makeChunk('tEXt', encoder.encode(textChunk))] : []),
    makeChunk('IEND', new Uint8Array(0)),
  ];
  const total = chunks.reduce((a, c) => a + c.byteLength, 0);
  const merged = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.byteLength;
  }
  return merged.buffer;
}

test('Magic-byte validator verifies GLB, PNG, HDR, rejects .gltf and forged PNG', () => {
  const validGlb = new Uint8Array(buildMinimalGlb('CC0 1.0 Public Domain'));
  assert.equal(verifyMagicBytes('glb', validGlb).valid, true);

  assert.equal(verifyMagicBytes('gltf', validGlb).valid, false);

  const validPng = new Uint8Array(buildMinimalPng());
  assert.equal(verifyMagicBytes('png', validPng).valid, true);

  const forgedPng = new Uint8Array(encoder.encode('not-actually-a-png-file-at-all'));
  assert.equal(verifyMagicBytes('png', forgedPng).valid, false);

  const validHdr = new Uint8Array(encoder.encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 4\n'));
  assert.equal(verifyMagicBytes('hdr', validHdr).valid, true);
});

test('5-Layer anti-cheat detects SHA-256 duplicate, aHash clone, RMS clone, low entropy, and red-flag licenses', () => {
  const existing: VaultAssetRecord = {
    id: 'vault-orig',
    name: 'orig.png',
    assetClass: 'image',
    ext: 'png',
    mimeType: 'image/png',
    byteSize: 2048,
    sha256: 'abc123',
    rarity: 'Rare',
    craftScore: 72,
    legalTrust: 'verified_green',
    licenseLabel: 'CC0 1.0',
    sourceUrl: '',
    proofNote: '',
    attachedBuildingId: null,
    worldCode: null,
    tileX: null,
    tileZ: null,
    placedAsLandmark: false,
    hasThumbnail: false,
    mobileOptimized: true,
    createdAt: 1000,
    tags: [],
    tuningSubStats: [],
    metrics: {
      aHashHex: '00ff00ff00ff00ff',
      rmsProfile: Array.from({ length: 48 }, (_, i) => (i % 4 === 0 ? 0.8 : 0.2)),
      warnings: [],
    },
  };

  // Exact SHA-256 clone
  assert.equal(
    detectDuplicateOrClone({ sha256: 'abc123', assetClass: 'image' }, [existing]).isClone,
    true,
  );

  // Perceptual aHash clone (Hamming distance = 2 <= 4)
  assert.equal(
    detectDuplicateOrClone(
      { sha256: 'diff', assetClass: 'image', aHashHex: '00ff00ff00ff00fc' },
      [existing],
    ).isClone,
    true,
  );

  // Audio RMS cosine clone
  const audioExisting: VaultAssetRecord = { ...existing, id: 'vault-aud', assetClass: 'audio', sha256: 'aud1' };
  assert.equal(
    detectDuplicateOrClone(
      {
        sha256: 'aud2',
        assetClass: 'audio',
        rmsProfile: Array.from({ length: 48 }, (_, i) => (i % 4 === 0 ? 0.79 : 0.21)),
      },
      [audioExisting],
    ).isClone,
    true,
  );

  // Zero-padded low Shannon entropy check
  const zeros = new Uint8Array(2048);
  const ent = computeShannonEntropy(zeros);
  assert.ok(ent < 1.8);
  const lowScore = computeCraftQualityScore({
    assetClass: 'texture',
    byteSize: 2048,
    shannonEntropy: ent,
    metrics: { widthPx: 256, heightPx: 256, isPowerOfTwo: true, warnings: [] },
    isClone: false,
  });
  assert.ok(lowScore.warnings.some((w) => w.toLowerCase().includes('entropy')));

  // Red-flag binary metadata detection (GLB & PNG)
  const blockedGlb = new Uint8Array(buildMinimalGlb('Copyright 2026 Studio. All Rights Reserved.'));
  const scanGlb = scanEmbeddedLicenseMetadata('glb', blockedGlb);
  const trustGlb = resolveLegalTrust({ scan: scanGlb, declaredLicense: 'CC0 1.0' });
  assert.equal(trustGlb.legalTrust, 'red_flag_blocked');

  const blockedPng = new Uint8Array(buildMinimalPng('License\0CC BY-NC 4.0 Non-Commercial'));
  const scanPng = scanEmbeddedLicenseMetadata('png', blockedPng);
  const trustPng = resolveLegalTrust({ scan: scanPng });
  assert.equal(trustPng.legalTrust, 'red_flag_blocked');
});

test('CVE-2026-84369 DOMPurify SVG sanitizer strips scripts, foreignObject, and onload handlers', () => {
  const dirty =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" onload="alert(1)"><script>alert(2)</script><foreignObject><div>bad</div></foreignObject><circle cx="12" cy="12" r="8"/></svg>';
  const clean = sanitizeSvgMarkup(dirty);
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('foreignObject'));
  assert.ok(!clean.includes('onload'));
  assert.ok(clean.includes('<circle'));
});

test('100% optional baseline stays exact 1.00x at 0/Clone/Blocked files and scales cleanly <= 3.50x', async () => {
  assert.equal(computeVaultEconomyMultiplier([]).multiplier, 1);

  const zeroBuffs = computeVaultSprintBuffs([], STARTER_PORTAL_CODE);
  assert.equal(zeroBuffs.activeLandmarkCount, 0);
  assert.equal(zeroBuffs.turretDmgPct, 0);

  const cloneOrBlocked: VaultAssetRecord[] = [
    {
      id: 'c1',
      name: 'clone.png',
      assetClass: 'image',
      ext: 'png',
      mimeType: 'image/png',
      byteSize: 1000,
      sha256: 's1',
      rarity: 'Clone',
      craftScore: 0,
      legalTrust: 'verified_green',
      licenseLabel: 'CC0',
      sourceUrl: '',
      proofNote: '',
      attachedBuildingId: null,
      worldCode: STARTER_PORTAL_CODE,
      tileX: 4,
      tileZ: 4,
      placedAsLandmark: true,
      hasThumbnail: false,
      mobileOptimized: true,
      createdAt: 1,
      tags: [],
      tuningSubStats: [],
      metrics: { warnings: [] },
    },
    {
      id: 'b1',
      name: 'blocked.glb',
      assetClass: 'model3d',
      ext: 'glb',
      mimeType: 'model/gltf-binary',
      byteSize: 1000,
      sha256: 's2',
      rarity: 'Epic',
      craftScore: 80,
      legalTrust: 'red_flag_blocked',
      licenseLabel: 'All Rights Reserved',
      sourceUrl: '',
      proofNote: '',
      attachedBuildingId: null,
      worldCode: STARTER_PORTAL_CODE,
      tileX: 8,
      tileZ: 8,
      placedAsLandmark: true,
      hasThumbnail: false,
      mobileOptimized: true,
      createdAt: 1,
      tags: [],
      tuningSubStats: [],
      metrics: { warnings: [] },
    },
  ];
  assert.equal(computeVaultEconomyMultiplier(cloneOrBlocked).multiplier, 1);
  assert.equal(computeVaultSprintBuffs(cloneOrBlocked, STARTER_PORTAL_CODE).activeLandmarkCount, 0);

  // Real verified asset ingestion -> boosts multiplier cleanly > 1.00x and caps <= 3.50x
  const glbBuf = buildMinimalGlb('CC0 1.0 Public Domain');
  const ingested = await ingestVaultFile({
    fileName: 'citadel_beacon.glb',
    buffer: glbBuf,
    declaredLicense: 'CC0 1.0',
    existingAssets: [],
  });
  assert.equal(ingested.ok, true);
  if (ingested.ok) {
    const ecoOne = computeVaultEconomyMultiplier([ingested.asset]);
    assert.ok(ecoOne.multiplier > 1.0 && ecoOne.multiplier <= 3.5);
    await deleteVaultBinary(ingested.asset.id);
  }
});

test('Federated search commercial license filter blocks NC/ND/SA and Starter Atlas works offline', async () => {
  assert.equal(isLicenseAllowed('CC0 1.0', 'verified_green', false), true);
  assert.equal(isLicenseAllowed('CC BY-NC 4.0', 'verified_green', true), false);
  assert.equal(isLicenseAllowed('CC BY-SA 4.0', 'verified_green', true), false);
  assert.equal(isLicenseAllowed('MIT', 'red_flag_blocked', true), false);

  assert.equal(canCallOpenverseApi(Date.now()).ok, true);

  const atlasRes = await runFederatedSearch({
    query: 'beacon',
    provider: 'atlas',
    allowUnverifiedAmber: false,
    explicitSubmit: false,
  });
  assert.ok(atlasRes.items.length >= 1);
});

test('Offline Blueprint & Roadmap PDFs have %PDF- headers and .simsim.zip enforces Zip-Slip + red-flag drop', async () => {
  const baseSave = migrateSave({
    schemaVersion: 7,
    slotId: 1,
    colonyName: 'Solace Station',
    seed: STARTER_PORTAL_CODE,
    savedAt: Date.now(),
    totalPlaySeconds: 120,
    resources: { regolith: '500', alloy: '200', energy: '150', biogel: '90', starlight: '10' },
    totalHarvested: { regolith: '500', alloy: '200', energy: '150', biogel: '90', starlight: '10' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(1),
    metaUpgradeLevels: {},
    sprintsCompleted: 0,
    unlockedTabs: ['build'],
    settings: createDefaultSettings(),
  });
  assert.ok(baseSave);
  assert.equal(baseSave.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(baseSave.vaultState, createDefaultVaultPersistState());

  const notes: PolymorphicNote[] = [
    {
      id: 'n1',
      title: 'Orbital Beacon Architecture',
      category: 'design',
      bodyMarkdown: 'Keep landmark draw calls strictly <= 4.',
      checklist: [{ id: 'c1', label: 'Verify PNG chunks', done: true }],
      tags: ['phase8', 'gpu'],
      worldCode: STARTER_PORTAL_CODE,
      attachedBuildingId: null,
      attachedAssetId: null,
      pinned: true,
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  const bpPdf = buildBlueprintPdfBuffer(baseSave, []);
  const rmPdf = buildRoadmapPdfBuffer(notes, baseSave.colonyName);
  assert.equal(new TextDecoder().decode(bpPdf.subarray(0, 5)), '%PDF-');
  assert.equal(new TextDecoder().decode(rmPdf.subarray(0, 5)), '%PDF-');

  // Zip-Slip path validator
  assert.equal(isSafeZipEntryPath('vault/asset.glb'), true);
  assert.equal(isSafeZipEntryPath('../evil/passwd'), false);
  assert.equal(isSafeZipEntryPath('/abs/path.txt'), false);

  const slipZip = new JSZip();
  slipZip.file('../escape.txt', 'bad');
  slipZip.file('save.json', JSON.stringify(baseSave));
  const slipBuf = await slipZip.generateAsync({ type: 'arraybuffer' });
  const slipRes = await importPortableZip(slipBuf);
  assert.equal(slipRes.ok, false);

  // Portable ZIP round-trip with valid + blocked asset exclusion
  const glbBuf = buildMinimalGlb('CC0 1.0');
  const blockedBuf = buildMinimalGlb('All Rights Reserved');
  const okIngest = await ingestVaultFile({ fileName: 'pad_beacon.glb', buffer: glbBuf, declaredLicense: 'CC0', existingAssets: [] });
  const badIngest = await ingestVaultFile({ fileName: 'locked_mesh.glb', buffer: blockedBuf, existingAssets: [] });
  assert.ok(okIngest.ok && badIngest.ok);

  if (okIngest.ok && badIngest.ok) {
    baseSave.vaultState.assets = [okIngest.asset, badIngest.asset];
    baseSave.vaultState.notes = notes;
    const zipBytes = await buildPortableZipBuffer(baseSave, baseSave.vaultState.assets, notes);
    const reimport = await importPortableZip(
      zipBytes.buffer.slice(zipBytes.byteOffset, zipBytes.byteOffset + zipBytes.byteLength) as ArrayBuffer,
    );
    assert.equal(reimport.ok, true);
    assert.equal(reimport.save?.vaultState.assets.length, 1);
    assert.equal(reimport.droppedRedFlags, 1);
    assert.equal(reimport.verifiedBinaries.has(okIngest.asset.id), true);

    await deleteVaultBinary(okIngest.asset.id);
    await deleteVaultBinary(badIngest.asset.id);
  }
});

test('Orphan blob pruning leaves active IDs intact and clears orphans', async () => {
  const b1 = new ArrayBuffer(16);
  const b2 = new ArrayBuffer(16);
  await saveVaultBinary('keep-id', b1, 'application/octet-stream');
  await saveVaultBinary('orphan-id', b2, 'application/octet-stream');
  await pruneOrphanBlobs(new Set(['keep-id']));
  assert.ok((await readVaultBinary('keep-id')) !== null);
  assert.equal(await readVaultBinary('orphan-id'), null);
  await deleteVaultBinary('keep-id');
});
