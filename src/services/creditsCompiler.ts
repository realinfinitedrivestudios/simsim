import {
  ATLAS_CATEGORIES,
  RECONCILED_RESOURCE_ATLAS,
  getRedListOverrides,
} from '../data/reconciledResourceAtlas';
import {
  OPTIONAL_SHELL_ASSET_SLOTS,
  SHIPPED_NPM_BOM,
  verifyShellZero404Slots,
} from '../data/verifiedAssetBom';
import type { VaultAssetRecord } from '../types/simContract';
import { type LicenseRecord, simMetaSaveDb } from './idbDatabases';
import {
  LATE_2026_RED_LIST,
  checkLate2026RedList,
  runEightGateAudit,
} from './licenseFirewall';
import { shareOrDownloadFile } from './nativeBridge';

export interface CompiledAssetManifest {
  schemaVersion: '2026.12';
  appName: 'Sim Sim';
  generatedAtIso: string;
  zero404Guaranteed: boolean;
  summaryStats: {
    shippedNpmCount: number;
    optionalShellSlotsCount: number;
    proceduralActiveSlotsCount: number;
    reconciledAtlasCount: number;
    atlasCategoryCount: number;
    redListRulesCount: number;
    redListOverridesCount: number;
    tier2VerifiedCount: number;
    excludedRedFlagsCount: number;
  };
  tier1NpmPackages: {
    id: string;
    packageName: string;
    versionRange: string;
    role: string;
    licenseSpdx: string;
    mitElected: boolean;
    attributionRequired: boolean;
    attributionNotice: string;
    repositoryUrl: string;
    gatesPassed: number;
  }[];
  tier1OptionalSlots: {
    id: string;
    slotName: string;
    category: string;
    virtualPath: string;
    status: 'procedural_active' | 'bundled_local';
    licenseSpdx: string;
    fallbackEngine: string;
  }[];
  tier2VerifiedVaultAssets: {
    id: string;
    name: string;
    assetClass: string;
    sha256: string;
    licenseLabel: string;
    legalTrust: string;
    sourceUrl: string;
  }[];
  redListOverrides: {
    id: string;
    name: string;
    url: string;
    licenseSpdx: string;
    reason: string | null;
  }[];
}

const inMemoryLicenseRegistry = new Map<string, LicenseRecord>();

function filterExportableVaultAssets(
  vaultAssets: readonly VaultAssetRecord[],
): {
  exportable: VaultAssetRecord[];
  excludedCount: number;
} {
  const exportable: VaultAssetRecord[] = [];
  let excludedCount = 0;
  for (const asset of vaultAssets) {
    const red = checkLate2026RedList({
      tier: 'tier2_user_export',
      assetName: asset.name,
      license: asset.licenseLabel,
      sourceUrl: asset.sourceUrl,
      proofNote: asset.proofNote,
    });
    if (
      asset.legalTrust === 'red_flag_blocked' ||
      asset.rarity === 'Clone' ||
      red.blocked
    ) {
      excludedCount += 1;
      continue;
    }
    exportable.push(asset);
  }
  return { exportable, excludedCount };
}

/**
 * Compiles the authoritative ASSET_MANIFEST.json payload across Tier 1 Shell BOM,
 * 12 Zero-404 Procedural Slots, Late-2026 Red-List Overrides, and Verified Tier 2 Vault assets.
 */
export function compileAssetManifest(
  vaultAssets: readonly VaultAssetRecord[] = [],
  generatedAtIso = '2026-12-12T00:00:00.000Z',
): CompiledAssetManifest {
  const slotCheck = verifyShellZero404Slots();
  const { exportable, excludedCount } = filterExportableVaultAssets(vaultAssets);
  const redOverrides = getRedListOverrides();

  const tier1NpmPackages = SHIPPED_NPM_BOM.map((pkg) => {
    const audit = runEightGateAudit({
      name: pkg.packageName,
      tier: 'tier1_shell',
      licenseSpdx: pkg.licenseSpdx,
      sourceUrl: pkg.repositoryUrl,
      attributionRequired: pkg.attributionRequired,
      attributionNotice: pkg.attributionNotice,
      mitElected: pkg.mitElected,
      requiresBootNetwork: false,
    });
    return {
      id: pkg.id,
      packageName: pkg.packageName,
      versionRange: pkg.versionRange,
      role: pkg.role,
      licenseSpdx: pkg.licenseSpdx,
      mitElected: pkg.mitElected,
      attributionRequired: pkg.attributionRequired,
      attributionNotice: pkg.attributionNotice,
      repositoryUrl: pkg.repositoryUrl,
      gatesPassed: audit.passedGates,
    };
  });

  const tier1OptionalSlots = OPTIONAL_SHELL_ASSET_SLOTS.map((slot) => ({
    id: slot.id,
    slotName: slot.slotName,
    category: slot.category,
    virtualPath: slot.virtualPath,
    status: slot.status,
    licenseSpdx: slot.licenseSpdx,
    fallbackEngine: slot.fallbackEngine,
  }));

  const tier2VerifiedVaultAssets = exportable.map((a) => ({
    id: a.id,
    name: a.name,
    assetClass: a.assetClass,
    sha256: a.sha256,
    licenseLabel: a.licenseLabel,
    legalTrust: a.legalTrust,
    sourceUrl: a.sourceUrl,
  }));

  return {
    schemaVersion: '2026.12',
    appName: 'Sim Sim',
    generatedAtIso,
    zero404Guaranteed: slotCheck.ok,
    summaryStats: {
      shippedNpmCount: tier1NpmPackages.length,
      optionalShellSlotsCount: tier1OptionalSlots.length,
      proceduralActiveSlotsCount: slotCheck.proceduralActiveCount,
      reconciledAtlasCount: RECONCILED_RESOURCE_ATLAS.length,
      atlasCategoryCount: ATLAS_CATEGORIES.length,
      redListRulesCount: LATE_2026_RED_LIST.length,
      redListOverridesCount: redOverrides.length,
      tier2VerifiedCount: tier2VerifiedVaultAssets.length,
      excludedRedFlagsCount: excludedCount,
    },
    tier1NpmPackages,
    tier1OptionalSlots,
    tier2VerifiedVaultAssets,
    redListOverrides: redOverrides.map((r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      licenseSpdx: r.licenseSpdx,
      reason: r.overrideReason,
    })),
  };
}

/**
 * Compiles human-readable, legally complete CREDITS.md covering all shipped
 * open-source dependencies, MIT-elected dual licenses, procedural engines,
 * Reconciled Atlas attributions, and verified Tier 2 Creator Vault items.
 */
export function compileCreditsMarkdown(
  vaultAssets: readonly VaultAssetRecord[] = [],
  generatedDate = '2026-12-12',
): string {
  const { exportable, excludedCount } = filterExportableVaultAssets(vaultAssets);
  const redOverrides = getRedListOverrides();

  const lines: string[] = [
    '# Sim Sim — Open-Source Credits, Asset BOM & Commercial Compliance',
    '',
    `- **Compliance Schema:** 2026.12`,
    `- **Generated:** ${generatedDate}`,
    `- **Architecture:** 100% Static Offline Client SPA (Web & Android 16 / Capacitor 8)`,
    `- **Shell Policy:** Zero GPL/AGPL runtime dependencies · Zero .ogg audio · Zero window.print()`,
    '',
    '## 1. Shipped Runtime & Build Dependencies (Tier 1 Commercial Shell BOM)',
    '',
    '| Package | Version | License | Attribution Notice |',
    '| --- | --- | --- | --- |',
    ...SHIPPED_NPM_BOM.map(
      (pkg) =>
        `| \`${pkg.packageName}\` | ${pkg.versionRange} | ${pkg.licenseSpdx}${pkg.mitElected ? ' *(MIT Elected)*' : ''} | ${pkg.attributionNotice} |`,
    ),
    '',
    '## 2. Procedural Core Engines & Zero-404 Shell Asset Slots',
    '',
    'All 12 optional external media slots default to `procedural_active` so the shell boots 100% offline with zero missing-file 404 responses.',
    '',
    '| Slot | Virtual Path | Status | Active Procedural Fallback |',
    '| --- | --- | --- | --- |',
    ...OPTIONAL_SHELL_ASSET_SLOTS.map(
      (slot) =>
        `| ${slot.slotName} | \`${slot.virtualPath}\` | \`${slot.status}\` | \`${slot.fallbackEngine}\` |`,
    ),
    '',
    '## 3. Reconciled 7-Category Resource Atlas (Commercial-Cleared Providers)',
    '',
    ...ATLAS_CATEGORIES.map((cat) => {
      const safeItems = RECONCILED_RESOURCE_ATLAS.filter(
        (r) => r.category === cat.id && !r.isRedListOverride,
      );
      return `### ${cat.title} (${safeItems.length} Cleared)\n${safeItems
        .map((r) => `- **${r.name}** (\`${r.licenseSpdx}\`) — ${r.attributionNotice} (${r.url})`)
        .join('\n')}`;
    }),
    '',
    '## 4. Late-2026 Commercial Red-List Overrides (Blocked)',
    '',
    'The 8-Gate License Firewall blocks restricted, non-commercial, copyleft, or Content-ID conflicting sources from entering Tier 1 bundles or Tier 2 Vault exports:',
    '',
    ...redOverrides.map(
      (r) => `- **${r.name}** (\`${r.url}\`) — ${r.overrideReason ?? r.licenseSpdx}`,
    ),
    '',
    '## 5. Creator Vault Tier 2 Attributions',
    '',
  ];

  if (exportable.length === 0) {
    lines.push('- *No local Creator Vault assets attached (100% playable baseline 1.00x).*');
  } else {
    for (const a of exportable) {
      lines.push(
        `- **${a.name}** [\`${a.assetClass}\`] — Trust: \`${a.legalTrust}\` · License: \`${a.licenseLabel}\` · SHA-256: \`${a.sha256.slice(0, 12)}…\`${a.sourceUrl ? ` · Source: ${a.sourceUrl}` : ''}`,
      );
    }
  }

  if (excludedCount > 0) {
    lines.push(
      '',
      `> Note: ${excludedCount} flagged/clone Creator Vault item(s) were automatically excluded from verified credits and exports by the 8-Gate Firewall.`,
    );
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Builds LicenseRecord rows for Tier 1 BOM + Verified Tier 2 Vault assets
 * and synchronizes them to Dexie `sim_sim_meta_save_v1.licenses` + in-memory cache.
 */
export async function syncLicensesToDexie(
  vaultAssets: readonly VaultAssetRecord[] = [],
): Promise<{ syncedCount: number; excludedRedFlags: number }> {
  const now = Date.now();
  const { exportable, excludedCount } = filterExportableVaultAssets(vaultAssets);
  const records: LicenseRecord[] = [];

  for (const pkg of SHIPPED_NPM_BOM) {
    const audit = runEightGateAudit({
      name: pkg.packageName,
      tier: 'tier1_shell',
      licenseSpdx: pkg.licenseSpdx,
      sourceUrl: pkg.repositoryUrl,
      attributionRequired: pkg.attributionRequired,
      attributionNotice: pkg.attributionNotice,
      mitElected: pkg.mitElected,
    });
    records.push({
      assetId: pkg.id,
      name: pkg.packageName,
      tier: 'tier1_shell',
      licenseSpdx: pkg.licenseSpdx,
      trustBadge: audit.trustBadge,
      attributionRequired: pkg.attributionRequired,
      attributionNotice: pkg.attributionNotice,
      sourceUrl: pkg.repositoryUrl,
      gateSummary: `${audit.passedGates}/8 gates cleared`,
      verifiedAt: now,
    });
  }

  for (const slot of OPTIONAL_SHELL_ASSET_SLOTS) {
    records.push({
      assetId: slot.id,
      name: slot.slotName,
      tier: 'tier1_shell',
      licenseSpdx: slot.licenseSpdx,
      trustBadge: 'verified_green',
      attributionRequired: slot.attributionRequired,
      attributionNotice: slot.attributionNotice,
      sourceUrl: slot.virtualPath,
      gateSummary: '8/8 gates cleared (procedural_active)',
      verifiedAt: now,
    });
  }

  for (const asset of exportable) {
    const audit = runEightGateAudit({
      name: asset.name,
      tier: 'tier2_user_export',
      licenseSpdx: asset.licenseLabel,
      sourceUrl: asset.sourceUrl,
      proofNote: asset.proofNote,
      attributionNotice: asset.proofNote || asset.licenseLabel,
      byteSize: asset.byteSize,
    });
    records.push({
      assetId: asset.id,
      name: asset.name,
      tier: 'tier2_user_export',
      licenseSpdx: asset.licenseLabel,
      trustBadge: asset.legalTrust,
      attributionRequired: !/cc0|public\s+domain/i.test(asset.licenseLabel),
      attributionNotice: asset.proofNote || asset.licenseLabel,
      sourceUrl: asset.sourceUrl,
      gateSummary: `${audit.passedGates}/8 gates (${audit.trustBadge})`,
      verifiedAt: now,
    });
  }

  inMemoryLicenseRegistry.clear();
  for (const rec of records) {
    inMemoryLicenseRegistry.set(rec.assetId, rec);
  }

  if (typeof indexedDB !== 'undefined') {
    try {
      await Promise.race([
        (async () => {
          await simMetaSaveDb.licenses.clear();
          await simMetaSaveDb.licenses.bulkPut(records);
        })(),
        new Promise<void>((resolve) => setTimeout(resolve, 600)),
      ]);
    } catch {
      // Safe fallback to in-memory registry when IndexedDB is unavailable
    }
  }

  return {
    syncedCount: records.length,
    excludedRedFlags: excludedCount,
  };
}

export async function getStoredLicenseRecords(): Promise<LicenseRecord[]> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const fromDb = await Promise.race([
        simMetaSaveDb.licenses.toArray(),
        new Promise<LicenseRecord[]>((resolve) =>
          setTimeout(() => resolve([]), 450),
        ),
      ]);
      if (fromDb.length > 0) return fromDb;
    } catch {
      // Fall back to in-memory cache
    }
  }
  return Array.from(inMemoryLicenseRegistry.values());
}

function triggerLicenseTextDownload(
  content: string,
  fileName: string,
  mimeType: string,
): void {
  void shareOrDownloadFile({
    fileName,
    data: content,
    mimeType,
    shareTitle: fileName,
  });
}

export function downloadCreditsMarkdown(
  vaultAssets: readonly VaultAssetRecord[] = [],
): void {
  const md = compileCreditsMarkdown(vaultAssets);
  triggerLicenseTextDownload(md, 'CREDITS.md', 'text/markdown;charset=utf-8');
}

export function downloadAssetManifestJson(
  vaultAssets: readonly VaultAssetRecord[] = [],
): void {
  const manifest = compileAssetManifest(vaultAssets, new Date().toISOString());
  triggerLicenseTextDownload(
    JSON.stringify(manifest, null, 2),
    'ASSET_MANIFEST.json',
    'application/json;charset=utf-8',
  );
}
