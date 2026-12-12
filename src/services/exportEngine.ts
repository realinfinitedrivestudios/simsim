import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import { resolveBuildingCatalogEntry } from '../data/catalogCompiler';
import { formatDecimal } from '../systems/economy';
import {
  type ColonySaveData,
  type PolymorphicNote,
  type VaultAssetRecord,
  migrateSave,
} from '../types/simContract';
import {
  compileAssetManifest,
  compileCreditsMarkdown,
} from './creditsCompiler';
import {
  computeVaultEconomyMultiplier,
  resolveLegalTrust,
  scanEmbeddedLicenseMetadata,
  verifyMagicBytes,
} from './craftGrader';
import { checkLate2026RedList } from './licenseFirewall';
import { readVaultBinary } from './localAssetVault';
import { shareOrDownloadFile } from './nativeBridge';

const MAX_ZIP_ENTRY_BYTES = 100 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 250 * 1024 * 1024;

function triggerBlobDownload(bytes: Uint8Array | string, fileName: string, mimeType: string): void {
  void shareOrDownloadFile({
    fileName,
    data: bytes,
    mimeType,
    shareTitle: fileName,
  });
}

// --- Colony Blueprint PDF & Markdown Exports (Zero window.print()) ---

export function buildBlueprintPdfBuffer(
  save: ColonySaveData,
  vaultAssets: readonly VaultAssetRecord[],
): Uint8Array {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const vaultSummary = computeVaultEconomyMultiplier(vaultAssets);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SIM SIM — Colony & Asset Blueprint', 42, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Colony: ${save.colonyName}   Portal: ${save.universe.activePortalCode}`, 42, 68);
  doc.text(
    `Best Wave: ${save.roguelite.sprintBestWave}   Ship Stars: ${save.roguelite.shipStars}   Content-DNA Synergy: ${vaultSummary.multiplier.toFixed(2)}x (+${vaultSummary.bonusPct}%)`,
    42,
    84,
  );

  autoTable(doc, {
    startY: 104,
    head: [['Resource / Metric', 'Current Stock', 'Notes']],
    body: [
      ['Regolith', formatDecimal(save.resources.regolith ?? '0'), 'Structural mass'],
      ['Alloy', formatDecimal(save.resources.alloy ?? '0'), 'Refined plating'],
      ['Energy', formatDecimal(save.resources.energy ?? '0'), 'Solar & grid charge'],
      ['Bio-gel', formatDecimal(save.resources.biogel ?? '0'), 'Habitat sustenance'],
      ['Starlight', formatDecimal(save.resources.starlight ?? '0'), 'Permanent meta fuel'],
      ['Credits / Blueprints', `${Math.round(save.macroEconomy.credits)} Cr / ${Math.round(save.macroEconomy.blueprints)} BP`, `Sprints: ${save.sprintsCompleted}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [20, 32, 50] },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 260;

  autoTable(doc, {
    startY: lastY + 20,
    head: [['Structure', 'Lv', 'World', 'Coords']],
    body: save.buildings.slice(0, 40).map((b) => [
      resolveBuildingCatalogEntry(b).name,
      `Lv ${b.level}`,
      b.worldCode.slice(0, 14),
      `${b.x.toFixed(0)}, ${b.z.toFixed(0)}`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [20, 32, 50] },
  });

  if (vaultAssets.length > 0) {
    const secondY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 480;
    autoTable(doc, {
      startY: secondY + 20,
      head: [['Content-DNA Asset', 'Class', 'Rarity / Score', 'Trust / License']],
      body: vaultAssets.slice(0, 30).map((a) => [
        a.name,
        a.assetClass,
        `${a.rarity} (${a.craftScore})`,
        `${a.legalTrust} · ${a.licenseLabel}`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [20, 32, 50] },
    });
  }

  const manifestSummary = compileAssetManifest(vaultAssets);
  const complianceY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 540;
  autoTable(doc, {
    startY: complianceY + 18,
    head: [['License & Attribution Gate (2026.12)', 'Verified Status']],
    body: [
      ['Shipped Runtime Dependencies', `${manifestSummary.summaryStats.shippedNpmCount} MIT / Apache-2.0 / ISC / MIT-Elected JSZip`],
      ['Optional Shell Asset Slots', `${manifestSummary.summaryStats.proceduralActiveSlotsCount}/${manifestSummary.summaryStats.optionalShellSlotsCount} procedural_active (zero 404s)`],
      ['Verified Vault Attributions', `${manifestSummary.summaryStats.tier2VerifiedCount} cleared · ${manifestSummary.summaryStats.excludedRedFlagsCount} blocked/clones excluded`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [20, 32, 50] },
  });

  return new Uint8Array(doc.output('arraybuffer'));
}

export function exportBlueprintPdf(save: ColonySaveData, vaultAssets: readonly VaultAssetRecord[]): void {
  const bytes = buildBlueprintPdfBuffer(save, vaultAssets);
  triggerBlobDownload(bytes, `simsim-blueprint-${save.seed.toLowerCase()}.pdf`, 'application/pdf');
}

export function buildBlueprintMarkdown(
  save: ColonySaveData,
  vaultAssets: readonly VaultAssetRecord[],
): string {
  const vaultSummary = computeVaultEconomyMultiplier(vaultAssets);
  const lines = [
    `# ${save.colonyName} — Colony Blueprint`,
    ``,
    `- **Portal Code:** \`${save.universe.activePortalCode}\``,
    `- **Best Sprint Wave:** ${save.roguelite.sprintBestWave} · **Paragon Rank:** ${save.roguelite.paragonRank}`,
    `- **Ship Stars:** ${save.roguelite.shipStars} · **Credits:** ${Math.round(save.macroEconomy.credits)} Cr`,
    `- **Content-DNA Economy Multiplier:** ${vaultSummary.multiplier.toFixed(2)}x (+${vaultSummary.bonusPct}% across ${vaultAssets.length} vaulted assets)`,
    ``,
    `## Placed Structures (${save.buildings.length})`,
    ...save.buildings.map(
      (b) => `- **${resolveBuildingCatalogEntry(b).name}** (Lv ${b.level}) at (${b.x.toFixed(0)}, ${b.z.toFixed(0)}) on \`${b.worldCode}\``,
    ),
    ``,
    `## Content-DNA Asset Vault (${vaultAssets.length})`,
    ...(vaultAssets.length === 0
      ? ['- *Zero uploaded files (100% playable baseline 1.00x)*']
      : vaultAssets.map(
          (a) =>
            `- **${a.name}** [${a.assetClass}] — ${a.rarity} (${a.craftScore}/100) · Trust: \`${a.legalTrust}\` (${a.licenseLabel})${a.placedAsLandmark ? ` · Landmark @ (${a.tileX}, ${a.tileZ})` : ''}`,
        )),
    ``,
    `---`,
    ``,
    compileCreditsMarkdown(vaultAssets),
  ];
  return lines.join('\n');
}

export function exportBlueprintMarkdown(save: ColonySaveData, vaultAssets: readonly VaultAssetRecord[]): void {
  triggerBlobDownload(
    buildBlueprintMarkdown(save, vaultAssets),
    `simsim-blueprint-${save.seed.toLowerCase()}.md`,
    'text/markdown;charset=utf-8',
  );
}

// --- Universal Project Roadmap PDF & Markdown Exports ---

export function buildRoadmapMarkdown(notes: readonly PolymorphicNote[], colonyName: string): string {
  const sorted = [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  const lines = [
    `# ${colonyName} — Universal Project Roadmap & Notes`,
    ``,
    `Generated offline on ${new Date().toISOString().slice(0, 10)} (${sorted.length} notes)`,
    ``,
  ];

  for (const note of sorted) {
    lines.push(`## ${note.pinned ? '[Pinned] ' : ''}${note.title} (${note.category.toUpperCase()})`);
    if (note.tags.length > 0) {
      lines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`);
    }
    if (note.attachedBuildingId) {
      lines.push(`Linked Structure ID: \`${note.attachedBuildingId}\``);
    }
    if (note.attachedAssetId) {
      lines.push(`Linked Vault Asset ID: \`${note.attachedAssetId}\``);
    }
    if (note.bodyMarkdown.trim()) {
      lines.push('', note.bodyMarkdown.trim());
    }
    if (note.checklist.length > 0) {
      lines.push('');
      for (const item of note.checklist) {
        lines.push(`- [${item.done ? 'x' : ' '}] ${item.label}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function exportRoadmapMarkdown(notes: readonly PolymorphicNote[], colonyName: string): void {
  triggerBlobDownload(
    buildRoadmapMarkdown(notes, colonyName),
    `simsim-roadmap-${colonyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
    'text/markdown;charset=utf-8',
  );
}

export function buildRoadmapPdfBuffer(notes: readonly PolymorphicNote[], colonyName: string): Uint8Array {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(`${colonyName} — Project Roadmap`, 42, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Total Notes: ${notes.length}   Offline Export`, 42, 66);

  autoTable(doc, {
    startY: 84,
    head: [['Category', 'Title', 'Checklist', 'Tags / Summary']],
    body: notes.map((n) => {
      const done = n.checklist.filter((c) => c.done).length;
      const checkTxt = n.checklist.length > 0 ? `${done}/${n.checklist.length} done` : '—';
      return [
        n.category.toUpperCase(),
        `${n.pinned ? '* ' : ''}${n.title}`,
        checkTxt,
        `${n.tags.join(', ')} ${n.bodyMarkdown.slice(0, 72)}`.trim(),
      ];
    }),
    theme: 'grid',
    headStyles: { fillColor: [20, 32, 50] },
  });

  return new Uint8Array(doc.output('arraybuffer'));
}

export function exportRoadmapPdf(notes: readonly PolymorphicNote[], colonyName: string): void {
  const bytes = buildRoadmapPdfBuffer(notes, colonyName);
  triggerBlobDownload(
    bytes,
    `simsim-roadmap-${colonyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
    'application/pdf',
  );
}

// --- Portable Offline .simsim.zip Bundle with Zip-Slip & Zip-Bomb Guards ---

export function isSafeZipEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.includes('\0')) return false;
  if (entryPath.startsWith('/') || entryPath.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  const parts = entryPath.split(/[\\/]+/);
  return !parts.some((seg) => seg === '..');
}

export async function buildPortableZipBuffer(
  save: ColonySaveData,
  vaultAssets: readonly VaultAssetRecord[],
  notes: readonly PolymorphicNote[],
  binaryLookup?: (assetId: string) => Promise<ArrayBuffer | null>,
): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('save.json', JSON.stringify(save, null, 2));
  zip.file('blueprint.md', buildBlueprintMarkdown(save, vaultAssets));
  zip.file('roadmap.md', buildRoadmapMarkdown(notes, save.colonyName));

  const notesFolder = zip.folder('notes');
  for (const n of notes) {
    notesFolder?.file(
      `${n.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`,
      `# ${n.title}\n\nCategory: ${n.category}\n\n${n.bodyMarkdown}\n`,
    );
  }

  const exportableVaultAssets = vaultAssets.filter((asset) => {
    if (asset.rarity === 'Clone' || asset.legalTrust === 'red_flag_blocked') return false;
    const red = checkLate2026RedList({
      tier: 'tier2_user_export',
      assetName: asset.name,
      license: asset.licenseLabel,
      sourceUrl: asset.sourceUrl,
      proofNote: asset.proofNote,
    });
    return !red.blocked;
  });

  const vaultFolder = zip.folder('vault');
  for (const asset of exportableVaultAssets) {
    const bin = binaryLookup
      ? await binaryLookup(asset.id)
      : (await readVaultBinary(asset.id))?.buffer ?? null;
    if (bin && bin.byteLength > 0) {
      vaultFolder?.file(`${asset.id}.${asset.ext}`, bin.slice(0));
    }
  }

  const licensesFolder = zip.folder('_LICENSES');
  licensesFolder?.file('CREDITS.md', compileCreditsMarkdown(exportableVaultAssets));
  licensesFolder?.file(
    'ASSET_MANIFEST.json',
    JSON.stringify(compileAssetManifest(exportableVaultAssets), null, 2),
  );

  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function exportPortableZip(
  save: ColonySaveData,
  vaultAssets: readonly VaultAssetRecord[],
  notes: readonly PolymorphicNote[],
): Promise<void> {
  const bytes = await buildPortableZipBuffer(save, vaultAssets, notes);
  triggerBlobDownload(bytes, `simsim-${save.seed.toLowerCase()}.simsim.zip`, 'application/zip');
}

export interface ImportedZipResult {
  ok: boolean;
  reason?: string;
  save?: ColonySaveData;
  verifiedBinaries: Map<string, { buffer: ArrayBuffer; mimeType: string }>;
  droppedRedFlags: number;
  droppedMalformed: number;
}

export async function importPortableZip(zipBuffer: ArrayBuffer): Promise<ImportedZipResult> {
  const zip = await JSZip.loadAsync(zipBuffer);
  const entryPaths = Object.keys(zip.files);

  let totalBytes = 0;
  for (const p of entryPaths) {
    if (!isSafeZipEntryPath(p)) {
      return {
        ok: false,
        reason: `Blocked unsafe Zip-Slip entry path: ${p}`,
        verifiedBinaries: new Map(),
        droppedRedFlags: 0,
        droppedMalformed: 0,
      };
    }
  }

  const saveFile = zip.file('save.json');
  if (!saveFile) {
    return {
      ok: false,
      reason: 'Archive does not contain save.json',
      verifiedBinaries: new Map(),
      droppedRedFlags: 0,
      droppedMalformed: 0,
    };
  }

  const saveBytes = await saveFile.async('uint8array');
  if (saveBytes.byteLength > MAX_ZIP_ENTRY_BYTES) {
    return {
      ok: false,
      reason: 'save.json exceeds 100 MB safety ceiling',
      verifiedBinaries: new Map(),
      droppedRedFlags: 0,
      droppedMalformed: 0,
    };
  }
  totalBytes += saveBytes.byteLength;

  let migrated: ColonySaveData | null = null;
  try {
    migrated = migrateSave(JSON.parse(new TextDecoder().decode(saveBytes)));
  } catch {
    migrated = null;
  }
  if (!migrated) {
    return {
      ok: false,
      reason: 'save.json could not be migrated safely',
      verifiedBinaries: new Map(),
      droppedRedFlags: 0,
      droppedMalformed: 0,
    };
  }

  const verifiedBinaries = new Map<string, { buffer: ArrayBuffer; mimeType: string }>();
  const keptAssets: VaultAssetRecord[] = [];
  let droppedRedFlags = 0;
  let droppedMalformed = 0;

  for (const asset of migrated.vaultState.assets) {
    const entryName = `vault/${asset.id}.${asset.ext}`;
    const entry = zip.file(entryName);
    if (!entry) {
      // Keep metadata safely only if not blocked; binary may not have been bundled
      if (asset.legalTrust !== 'red_flag_blocked') {
        keptAssets.push(asset);
      } else {
        droppedRedFlags += 1;
      }
      continue;
    }

    const binU8 = await entry.async('uint8array');
    if (binU8.byteLength > MAX_ZIP_ENTRY_BYTES || totalBytes + binU8.byteLength > MAX_ZIP_TOTAL_BYTES) {
      return {
        ok: false,
        reason: 'Zip-Bomb safety limit exceeded (>100 MB entry or >250 MB bundle)',
        verifiedBinaries: new Map(),
        droppedRedFlags,
        droppedMalformed,
      };
    }
    totalBytes += binU8.byteLength;

    const magic = verifyMagicBytes(asset.ext, binU8);
    if (!magic.valid) {
      droppedMalformed += 1;
      continue;
    }

    const scan = scanEmbeddedLicenseMetadata(asset.ext, binU8, `${asset.licenseLabel}\n${asset.proofNote}`);
    const legal = resolveLegalTrust({
      scan,
      declaredLicense: asset.licenseLabel,
      proofNote: asset.proofNote,
      sourceUrl: asset.sourceUrl,
    });
    if (legal.legalTrust === 'red_flag_blocked') {
      droppedRedFlags += 1;
      continue;
    }

    const arrBuf = binU8.buffer.slice(binU8.byteOffset, binU8.byteOffset + binU8.byteLength) as ArrayBuffer;
    verifiedBinaries.set(asset.id, { buffer: arrBuf, mimeType: asset.mimeType });
    keptAssets.push({ ...asset, legalTrust: legal.legalTrust, licenseLabel: legal.licenseLabel });
  }

  migrated.vaultState = {
    ...migrated.vaultState,
    assets: keptAssets,
  };

  return {
    ok: true,
    save: migrated,
    verifiedBinaries,
    droppedRedFlags,
    droppedMalformed,
  };
}
