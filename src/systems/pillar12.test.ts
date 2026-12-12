import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import {
  ATLAS_CATEGORIES,
  RECONCILED_RESOURCE_ATLAS,
  getAtlasByCategory,
  getRedListOverrides,
  searchReconciledAtlas,
} from '../data/reconciledResourceAtlas';
import {
  OPTIONAL_SHELL_ASSET_SLOTS,
  SHIPPED_NPM_BOM,
  verifyShellZero404Slots,
} from '../data/verifiedAssetBom';
import {
  compileAssetManifest,
  compileCreditsMarkdown,
  getStoredLicenseRecords,
  syncLicensesToDexie,
} from '../services/creditsCompiler';
import {
  resolveLegalTrust,
} from '../services/craftGrader';
import {
  SIM_SIM_CORE_FAIRNESS_OFFER,
  formatTransparentStoreOffer,
  getDisclosedOddsTables,
  runEthicsComplianceAudit,
} from '../services/ethicsComplianceGate';
import {
  buildBlueprintMarkdown,
  buildBlueprintPdfBuffer,
  buildPortableZipBuffer,
} from '../services/exportEngine';
import { isLicenseAllowed } from '../services/federatedSearch';
import {
  LATE_2026_RED_LIST,
  checkLate2026RedList,
  isSpdxCommercialSafe,
  runEightGateAudit,
} from '../services/licenseFirewall';
import {
  CURRENT_SCHEMA_VERSION,
  type ColonySaveData,
  type VaultAssetRecord,
  createDefaultSprintState,
  migrateSave,
} from '../types/simContract';

function makeTestSave(colonyName: string, schemaVersion = 11): ColonySaveData {
  const migrated = migrateSave({
    schemaVersion,
    slotId: 1,
    colonyName,
    seed: 'SIM-0202-MZWR-0XM0-1QH2-20X7',
    savedAt: Date.now(),
    totalPlaySeconds: 420,
    resources: { regolith: '220', alloy: '64', energy: '110', biogel: '32', starlight: '12' },
    totalHarvested: { regolith: '220', alloy: '64', energy: '110', biogel: '32', starlight: '12' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(1),
    metaUpgradeLevels: {},
    sprintsCompleted: 1,
    unlockedTabs: ['build', 'craft'],
  });
  assert.ok(migrated);
  return migrated;
}

test('P12.1: Late-2026 Red-List blocks restricted domains, copyleft, stock watermarks, and .ogg audio', () => {
  assert.ok(LATE_2026_RED_LIST.length >= 14);

  const blockedInputs = [
    { sourceUrl: 'https://freepbr.com/materials/rusted-iron' },
    { sourceUrl: 'https://mixkit.co/free-stock-music/cosmic-horizon' },
    { sourceUrl: 'https://iconking.io/set/orbital' },
    { sourceUrl: 'https://pixabay.com/music/ambient/space' },
    { license: 'CC BY-NC 4.0' },
    { license: 'CC BY-ND 4.0' },
    { license: 'CC BY-SA 4.0' },
    { license: 'Editorial use only' },
    { license: 'All Rights Reserved' },
    { text: 'Downloaded from Shutterstock preview' },
    { license: 'GPL-3.0-only' },
    { assetName: 'ambience_wind.ogg' },
  ];

  for (const input of blockedInputs) {
    const res = checkLate2026RedList(input);
    assert.equal(res.blocked, true, `Expected Red-List block for ${JSON.stringify(input)}`);
    assert.ok(res.reason && res.reason.length > 10);
  }

  // Dual-licensed MIT OR GPL-3.0 passes only when MIT is explicitly elected
  const jszipBlockedWithoutElection = checkLate2026RedList({
    tier: 'tier1_shell',
    assetName: 'jszip',
    license: 'MIT OR GPL-3.0-or-later',
    mitElected: false,
  });
  assert.equal(jszipBlockedWithoutElection.blocked, true);

  const jszipClearedWithElection = checkLate2026RedList({
    tier: 'tier1_shell',
    assetName: 'jszip',
    license: 'MIT OR GPL-3.0-or-later',
    mitElected: true,
  });
  assert.equal(jszipClearedWithElection.blocked, false);
});

test('P12.2: 8-Gate License Firewall enforces Tier 1 shell SPDX & Tier 2 user vault rules', () => {
  const tier1Pass = runEightGateAudit({
    name: 'jszip',
    tier: 'tier1_shell',
    licenseSpdx: 'MIT OR GPL-3.0-or-later',
    sourceUrl: 'https://github.com/Stuk/jszip',
    attributionRequired: true,
    attributionNotice: 'JSZip — Stuart Knightley (MIT Elected)',
    mitElected: true,
    requiresBootNetwork: false,
  });
  assert.equal(tier1Pass.passed, true);
  assert.equal(tier1Pass.passedGates, 8);
  assert.equal(tier1Pass.trustBadge, 'verified_green');

  const tier1BootNetBlocked = runEightGateAudit({
    name: 'remote_hdr',
    tier: 'tier1_shell',
    licenseSpdx: 'CC0 1.0',
    requiresBootNetwork: true,
  });
  assert.equal(tier1BootNetBlocked.passed, false);
  assert.equal(tier1BootNetBlocked.trustBadge, 'red_flag_blocked');

  const tier2CloneBlocked = runEightGateAudit({
    name: 'clone_tower.glb',
    tier: 'tier2_user_export',
    licenseSpdx: 'CC0 1.0',
    isClone: true,
  });
  assert.equal(tier2CloneBlocked.passed, false);
  assert.equal(tier2CloneBlocked.trustBadge, 'red_flag_blocked');

  assert.equal(isSpdxCommercialSafe('CC0 1.0'), true);
  assert.equal(isSpdxCommercialSafe('Apache-2.0'), true);
  assert.equal(isSpdxCommercialSafe('SIL OFL 1.1'), true);
  assert.equal(isSpdxCommercialSafe('CC BY-NC 4.0'), false);
});

test('P12.3: Shipped npm BOM (21 packages) and 12 Zero-404 procedural_active slots pass 8-gate audit', () => {
  assert.equal(SHIPPED_NPM_BOM.length, 21);
  assert.equal(OPTIONAL_SHELL_ASSET_SLOTS.length, 12);

  const slots = verifyShellZero404Slots();
  assert.equal(slots.ok, true);
  assert.equal(slots.proceduralActiveCount, 12);
  assert.equal(slots.bundledLocalCount, 0);

  for (const pkg of SHIPPED_NPM_BOM) {
    const report = runEightGateAudit({
      name: pkg.packageName,
      tier: 'tier1_shell',
      licenseSpdx: pkg.licenseSpdx,
      sourceUrl: pkg.repositoryUrl,
      attributionRequired: pkg.attributionRequired,
      attributionNotice: pkg.attributionNotice,
      mitElected: pkg.mitElected,
      requiresBootNetwork: false,
    });
    assert.equal(
      report.passed,
      true,
      `Expected shipped dependency ${pkg.packageName} to clear 8-gate audit: ${report.summaryReason}`,
    );
  }
});

test('P12.4: Reconciled 7-Category Resource Atlas covers all 7 categories and 4 Red-List overrides', () => {
  assert.equal(ATLAS_CATEGORIES.length, 7);
  assert.ok(RECONCILED_RESOURCE_ATLAS.length >= 70);

  for (const cat of ATLAS_CATEGORIES) {
    const items = getAtlasByCategory(cat.id);
    assert.ok(items.length >= 8, `Expected >= 8 entries in category ${cat.id}`);
  }

  const overrides = getRedListOverrides();
  assert.equal(overrides.length, 4);
  const overrideIds = new Set(overrides.map((o) => o.id));
  assert.ok(overrideIds.has('red_freepbr'));
  assert.ok(overrideIds.has('red_mixkit_music'));
  assert.ok(overrideIds.has('red_iconking'));
  assert.ok(overrideIds.has('red_pixabay_music'));

  const filteredRed = searchReconciledAtlas('', 'all', true);
  assert.equal(filteredRed.length, 4);
});

test('P12.5: Static CREDITS.md, ASSET_MANIFEST.json, and Dexie license sync exclude blocked assets', async () => {
  const staticCredits = fs.readFileSync(path.resolve('public/_LICENSES/CREDITS.md'), 'utf8');
  const staticManifestRaw = fs.readFileSync(
    path.resolve('public/_LICENSES/ASSET_MANIFEST.json'),
    'utf8',
  );
  const staticManifest = JSON.parse(staticManifestRaw) as ReturnType<typeof compileAssetManifest>;

  assert.equal(staticManifest.zero404Guaranteed, true);
  assert.equal(staticManifest.summaryStats.shippedNpmCount, 21);
  assert.equal(staticManifest.summaryStats.proceduralActiveSlotsCount, 12);
  assert.ok(staticCredits.includes('JSZip — Stuart Knightley (MIT License Elected)'));

  const cleanAsset: VaultAssetRecord = {
    id: 'vault-clean-1',
    name: 'basalt_panel.png',
    ext: 'png',
    mimeType: 'image/png',
    assetClass: 'texture',
    byteSize: 4096,
    sha256: 'cleanhash123456',
    craftScore: 82,
    rarity: 'Epic',
    legalTrust: 'verified_green',
    licenseLabel: 'CC0 1.0',
    sourceUrl: 'https://polyhaven.com/textures',
    proofNote: 'Powered by Poly Haven',
    attachedBuildingId: null,
    worldCode: null,
    mobileOptimized: true,
    placedAsLandmark: true,
    tileX: 4,
    tileZ: 4,
    hasThumbnail: false,
    tags: [],
    tuningSubStats: [],
    metrics: { widthPx: 512, heightPx: 512, shannonEntropy: 6.1, warnings: [] },
    createdAt: 1734000000000,
  };

  const blockedAsset: VaultAssetRecord = {
    ...cleanAsset,
    id: 'vault-red-2',
    name: 'forbidden_track.mp3',
    ext: 'mp3',
    mimeType: 'audio/mpeg',
    assetClass: 'audio',
    sha256: 'redhash999999',
    craftScore: 0,
    rarity: 'Common',
    legalTrust: 'red_flag_blocked',
    licenseLabel: 'Mixkit Music Free',
    sourceUrl: 'https://mixkit.co/free-stock-music/',
  };

  const md = compileCreditsMarkdown([cleanAsset, blockedAsset]);
  assert.ok(md.includes('basalt_panel.png'));
  assert.equal(md.includes('forbidden_track.mp3'), false);

  const manifest = compileAssetManifest([cleanAsset, blockedAsset]);
  assert.equal(manifest.summaryStats.tier2VerifiedCount, 1);
  assert.equal(manifest.summaryStats.excludedRedFlagsCount, 1);

  const syncRes = await syncLicensesToDexie([cleanAsset, blockedAsset]);
  assert.equal(syncRes.excludedRedFlags, 1);
  assert.equal(syncRes.syncedCount, 21 + 12 + 1);
  const stored = await getStoredLicenseRecords();
  assert.equal(stored.length, 34);
  assert.equal(stored.some((r) => r.assetId === 'vault-red-2'), false);
});

test('P12.6: Phase 8 pipeline quarantines Red-List sources and embeds _LICENSES/ in .simsim.zip', async () => {
  const trust = resolveLegalTrust({
    scan: {
      extractedTexts: [],
      redFlagMatch: null,
      detectedLicenseLabel: 'CC0 1.0',
      hasGreenMarker: true,
    },
    declaredLicense: 'CC0 1.0',
    sourceUrl: 'https://pixabay.com/music/track-1',
    assetName: 'space_pixabay.mp3',
  });
  assert.equal(trust.legalTrust, 'red_flag_blocked');
  assert.equal(
    isLicenseAllowed('CC0 1.0', 'verified_green', false, 'https://iconking.io/pack'),
    false,
  );

  const save = makeTestSave('Audit Haven', CURRENT_SCHEMA_VERSION);
  const blockedVault: VaultAssetRecord = {
    id: 'blocked-zip-item',
    name: 'bad_freepbr.png',
    ext: 'png',
    mimeType: 'image/png',
    assetClass: 'texture',
    byteSize: 1024,
    sha256: 'badbad',
    craftScore: 0,
    rarity: 'Common',
    legalTrust: 'red_flag_blocked',
    licenseLabel: 'Free Tier',
    sourceUrl: 'https://freepbr.com/rock',
    proofNote: '',
    attachedBuildingId: null,
    worldCode: null,
    mobileOptimized: true,
    placedAsLandmark: false,
    tileX: 0,
    tileZ: 0,
    hasThumbnail: false,
    tags: [],
    tuningSubStats: [],
    metrics: { shannonEntropy: 4.5, warnings: [] },
    createdAt: Date.now(),
  };

  const pdf = buildBlueprintPdfBuffer(save, [blockedVault]);
  assert.ok(pdf.byteLength > 1000);

  const blueprintMd = buildBlueprintMarkdown(save, [blockedVault]);
  assert.ok(blueprintMd.includes('Shipped Runtime & Build Dependencies'));

  const zipBytes = await buildPortableZipBuffer(
    save,
    [blockedVault],
    [],
    async () => new ArrayBuffer(128),
  );
  const zip = await JSZip.loadAsync(zipBytes);
  assert.ok(zip.file('_LICENSES/CREDITS.md'));
  assert.ok(zip.file('_LICENSES/ASSET_MANIFEST.json'));
  assert.equal(zip.file('vault/blocked-zip-item.png'), null);
});

test('P12.7: Ethics & Compliance Gate enforces 100.00% Disclosed Odds and EU 7 Principles', () => {
  const tables = getDisclosedOddsTables();
  assert.equal(tables.length, 4);
  for (const t of tables) {
    assert.equal(t.isPaidRng, false);
    assert.ok(
      t.totalPct >= 99.99 && t.totalPct <= 100.01,
      `Expected ${t.id} odds sum ~100.00%, got ${t.totalPct}`,
    );
  }

  const cleanCard = formatTransparentStoreOffer(SIM_SIM_CORE_FAIRNESS_OFFER);
  assert.equal(cleanCard.compliantWithEu2026, true);
  assert.equal(cleanCard.principles.length, 7);

  const darkPatternCard = formatTransparentStoreOffer({
    id: 'dark_pattern_test',
    title: 'Limited Gem Pack',
    description: 'Fake urgency test',
    realPriceUsd: 4.99,
    isCosmeticOnly: false,
    oddsDisclosed: false,
    hasCountdownPressure: true,
    hasOddLotTrap: true,
  });
  assert.equal(darkPatternCard.compliantWithEu2026, false);

  const audit = runEthicsComplianceAudit();
  assert.equal(audit.passed, true);
  assert.equal(audit.totalPassed, audit.totalChecks);
});

test('P12.8: Lossless Schema v11 -> current migration and zero raw #hex / title= in Phase 12 UI', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 12);
  const v11Base = makeTestSave('Compliance Citadel', 11);
  const v11Save = {
    ...v11Base,
    schemaVersion: 11,
    vaultState: {
      assets: v11Base.vaultState.assets,
      searchBookmarks: v11Base.vaultState.searchBookmarks,
      notes: v11Base.vaultState.notes,
      tuningRollCount: v11Base.vaultState.tuningRollCount,
    },
  };
  const migrated = migrateSave(v11Save);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.vaultState.acknowledgedLegalTermsVersion, '2026.12');
  assert.equal(migrated.vaultState.lastManifestAuditAt, null);

  const modalSrc = fs.readFileSync(
    path.resolve('src/components/legal/CreditsAndLegalModal.tsx'),
    'utf8',
  );
  assert.equal(/\btitle=/.test(modalSrc), false, 'Native title= must not exist in CreditsAndLegalModal');
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(modalSrc), false, 'Raw hex must not exist in CreditsAndLegalModal');
});
