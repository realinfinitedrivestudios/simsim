import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BUILDING_CATALOG } from '../data/catalog';
import { formatDecimal } from '../systems/economy';
import {
  type ColonySaveData,
  type DiscoveredSpecies,
  type SaveSlotSummary,
  type SettingsState,
  migrateSave,
} from '../types/simContract';
import {
  type TileDelta,
  chunkKey,
  deserializeChunkDeltas,
  serializeChunkDeltas,
} from '../universe/chunkManager';
import {
  simPrefsDb,
  simSlotsDb,
  simStatsDb,
  simWorldDb,
} from './idbDatabases';
import { shareOrDownloadFile } from './nativeBridge';

const FALLBACK_STORAGE_PREFIX = 'simsim_slot_v2_';

// In-memory fallback mirrors when IndexedDB is unavailable (e.g. unit tests)
const memoryDeltaStore = new Map<string, Uint8Array>();
const memoryDiscoveryStore = new Map<string, DiscoveredSpecies>();

function withIdbTimeout<T>(promise: Promise<T>, fallback: T, timeoutMs = 1500): Promise<T> {
  if (typeof window === 'undefined') return promise;
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      window.setTimeout(() => resolve(fallback), timeoutMs);
    }),
  ]);
}

export async function saveDiscoveryRecord(species: DiscoveredSpecies): Promise<void> {
  memoryDiscoveryStore.set(species.dnaHash, species);
  try {
    await withIdbTimeout(
      simStatsDb.discoveries.put({
        dnaHash: species.dnaHash,
        portalCode: species.portalCode,
        category: species.category,
        species,
        updatedAt: Date.now(),
      }),
      species.dnaHash,
    );
  } catch {
    // Fallback already written to memoryDiscoveryStore
  }
}

export async function deleteDiscoveryRecord(dnaHash: string): Promise<void> {
  memoryDiscoveryStore.delete(dnaHash);
  try {
    await withIdbTimeout(simStatsDb.discoveries.delete(dnaHash), undefined);
  } catch {
    // Ignore in non-IDB environments
  }
}

export async function deleteDiscoveryRecords(dnaHashes: readonly string[]): Promise<void> {
  for (const h of dnaHashes) {
    memoryDiscoveryStore.delete(h);
  }
  if (dnaHashes.length === 0) return;
  try {
    await withIdbTimeout(simStatsDb.discoveries.bulkDelete([...dnaHashes]), undefined);
  } catch {
    // Ignore in non-IDB environments
  }
}

export async function loadAllDiscoveries(): Promise<DiscoveredSpecies[]> {
  try {
    const records = await withIdbTimeout(simStatsDb.discoveries.toArray(), []);
    if (records.length > 0) {
      return records.map((r) => r.species);
    }
  } catch {
    // Fallback below
  }
  return Array.from(memoryDiscoveryStore.values());
}

export async function countDiscoveries(): Promise<number> {
  try {
    return await withIdbTimeout(
      simStatsDb.discoveries.count(),
      memoryDiscoveryStore.size,
    );
  } catch {
    return memoryDiscoveryStore.size;
  }
}

function deltaRecordKey(worldCode: string, chunkX: number, chunkZ: number): string {
  return `${worldCode}:${chunkX},${chunkZ}`;
}

export async function saveChunkDeltaMap(
  worldCode: string,
  chunkX: number,
  chunkZ: number,
  tileMap: ReadonlyMap<number, TileDelta>,
): Promise<number> {
  const key = deltaRecordKey(worldCode, chunkX, chunkZ);
  const bytes = serializeChunkDeltas(tileMap);

  if (bytes.byteLength === 0) {
    memoryDeltaStore.delete(key);
    try {
      await simWorldDb.chunkDeltas.delete(key);
    } catch {
      // Ignore in non-IDB environments
    }
    return 0;
  }

  memoryDeltaStore.set(key, bytes);
  try {
    await simWorldDb.chunkDeltas.put({
      key,
      worldCode,
      chunkX,
      chunkZ,
      bytes,
      updatedAt: Date.now(),
    });
  } catch {
    // Fallback already stored in memoryDeltaStore
  }
  return bytes.byteLength;
}

export async function loadWorldChunkDeltas(
  worldCode: string,
): Promise<Map<string, Map<number, TileDelta>>> {
  const result = new Map<string, Map<number, TileDelta>>();

  try {
    const records = await simWorldDb.chunkDeltas
      .where('worldCode')
      .equals(worldCode)
      .toArray();
    for (const rec of records) {
      if (rec.bytes && rec.bytes.byteLength > 0) {
        const decoded = deserializeChunkDeltas(
          rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes),
        );
        if (decoded.size > 0) {
          result.set(chunkKey(rec.chunkX, rec.chunkZ), decoded);
        }
      }
    }
    if (result.size > 0) {
      return result;
    }
  } catch {
    // Fall back to in-memory mirror
  }

  const prefix = `${worldCode}:`;
  for (const [k, bytes] of memoryDeltaStore.entries()) {
    if (!k.startsWith(prefix)) continue;
    const coordPart = k.slice(prefix.length);
    const decoded = deserializeChunkDeltas(bytes);
    if (decoded.size > 0) {
      result.set(coordPart, decoded);
    }
  }

  return result;
}

export async function countWorldDeltaRecords(worldCode: string): Promise<number> {
  try {
    return await simWorldDb.chunkDeltas.where('worldCode').equals(worldCode).count();
  } catch {
    const prefix = `${worldCode}:`;
    let count = 0;
    for (const k of memoryDeltaStore.keys()) {
      if (k.startsWith(prefix)) count += 1;
    }
    return count;
  }
}

function readLocalFallback(slotId: number): ColonySaveData | null {
  try {
    const raw = window.localStorage.getItem(`${FALLBACK_STORAGE_PREFIX}${slotId}`);
    if (!raw) return null;
    return migrateSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalFallback(save: ColonySaveData): void {
  try {
    window.localStorage.setItem(
      `${FALLBACK_STORAGE_PREFIX}${save.slotId}`,
      JSON.stringify(save),
    );
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export async function saveColonyToSlot(save: ColonySaveData): Promise<boolean> {
  const stamped: ColonySaveData = {
    ...save,
    savedAt: Date.now(),
  };

  writeLocalFallback(stamped);

  try {
    await simSlotsDb.slots.put({
      slotId: stamped.slotId,
      payload: stamped,
      updatedAt: stamped.savedAt,
    });
    await simWorldDb.worlds.put({
      key: `slot-${stamped.slotId}`,
      seed: stamped.universe.activePortalCode || stamped.seed,
      flattenedCount: stamped.flattenedPads.length,
      updatedAt: stamped.savedAt,
    });
    await simStatsDb.stats.put({
      key: 'lifetime',
      sprintsCompleted: stamped.sprintsCompleted,
      bestQuota: Math.round(stamped.sprint.quotaCurrent),
      updatedAt: stamped.savedAt,
    });
    await simPrefsDb.prefs.put({
      key: 'user',
      settings: stamped.settings,
      activeSlotId: stamped.slotId,
      updatedAt: stamped.savedAt,
    });
    return true;
  } catch {
    return true;
  }
}

export async function loadColonyFromSlot(slotId: number): Promise<ColonySaveData | null> {
  try {
    const rec = await simSlotsDb.slots.get(slotId);
    if (rec?.payload) {
      const migrated = migrateSave(rec.payload);
      if (migrated) return migrated;
    }
  } catch {
    // Fallback below
  }
  return readLocalFallback(slotId);
}

export async function deleteColonySlot(slotId: number): Promise<void> {
  try {
    window.localStorage.removeItem(`${FALLBACK_STORAGE_PREFIX}${slotId}`);
  } catch {
    // Ignore
  }
  try {
    await simSlotsDb.slots.delete(slotId);
  } catch {
    // Ignore
  }
}

export async function listSaveSlots(): Promise<(SaveSlotSummary | null)[]> {
  const result: (SaveSlotSummary | null)[] = [null, null, null];
  for (let slotId = 1; slotId <= 3; slotId++) {
    const save = await loadColonyFromSlot(slotId);
    if (save) {
      result[slotId - 1] = {
        slotId,
        colonyName: save.colonyName,
        seed: save.universe.activePortalCode || save.seed,
        savedAt: save.savedAt,
        buildingCount: save.buildings.length,
        sprintsCompleted: save.sprintsCompleted,
        starlight: formatDecimal(save.resources.starlight ?? '0'),
      };
    }
  }
  return result;
}

export async function loadSavedPrefs(): Promise<{ settings: SettingsState; activeSlotId: number } | null> {
  try {
    const rec = await simPrefsDb.prefs.get('user');
    if (rec) {
      return { settings: rec.settings, activeSlotId: rec.activeSlotId };
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function saveUserPrefs(settings: SettingsState, activeSlotId: number): Promise<void> {
  try {
    await simPrefsDb.prefs.put({
      key: 'user',
      settings,
      activeSlotId,
      updatedAt: Date.now(),
    });
  } catch {
    // Ignore
  }
}

export function downloadJsonBackup(save: ColonySaveData): void {
  void shareOrDownloadFile({
    fileName: `simsim-${save.seed.toLowerCase()}-slot${save.slotId}.json`,
    data: JSON.stringify(save, null, 2),
    mimeType: 'application/json',
    shareTitle: `${save.colonyName} Backup`,
  });
}

export function parseJsonBackup(text: string): ColonySaveData | null {
  try {
    const parsed = JSON.parse(text);
    return migrateSave(parsed);
  } catch {
    return null;
  }
}

/**
 * Generates an offline PDF Colony Dossier via jsPDF + jspdf-autotable.
 * Never calls window.print() (Android WebView safe).
 */
export function exportColonyPdfDossier(save: ColonySaveData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('SIM SIM — Colony Dossier', 42, 54);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Colony: ${save.colonyName}`, 42, 78);
  doc.text(`Portal Code: ${save.universe.activePortalCode}`, 42, 95);
  doc.text(`Sprints Completed: ${save.sprintsCompleted}`, 42, 112);
  doc.text(`Exported: ${new Date().toLocaleString()}`, 42, 129);

  autoTable(doc, {
    startY: 152,
    head: [['Resource', 'Current Stock', 'Lifetime Harvested']],
    body: [
      ['Regolith', formatDecimal(save.resources.regolith ?? '0'), formatDecimal(save.totalHarvested.regolith ?? '0')],
      ['Alloy', formatDecimal(save.resources.alloy ?? '0'), formatDecimal(save.totalHarvested.alloy ?? '0')],
      ['Energy', formatDecimal(save.resources.energy ?? '0'), formatDecimal(save.totalHarvested.energy ?? '0')],
      ['Bio-gel', formatDecimal(save.resources.biogel ?? '0'), formatDecimal(save.totalHarvested.biogel ?? '0')],
      ['Starlight', formatDecimal(save.resources.starlight ?? '0'), formatDecimal(save.totalHarvested.starlight ?? '0')],
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 34, 51] },
  });

  const buildingRows = save.buildings.map((b, idx) => [
    String(idx + 1),
    BUILDING_CATALOG[b.type].name,
    `Tier ${b.level}`,
    `${b.x.toFixed(1)}, ${b.z.toFixed(1)}`,
  ]);

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  const nextY = (lastTable?.finalY ?? 290) + 28;

  autoTable(doc, {
    startY: nextY,
    head: [['#', 'Structure', 'Level', 'Coordinates']],
    body: buildingRows,
    theme: 'striped',
    headStyles: { fillColor: [24, 34, 51] },
  });

  const bytes = new Uint8Array(doc.output('arraybuffer'));
  void shareOrDownloadFile({
    fileName: `simsim-dossier-${save.seed.toLowerCase()}.pdf`,
    data: bytes,
    mimeType: 'application/pdf',
    shareTitle: `${save.colonyName} Colony Dossier`,
  });
}
