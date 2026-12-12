import { simAssetVaultDb } from './idbDatabases';

export const HARD_MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB hard ceiling
export const SOFT_WARN_FILE_BYTES = 25 * 1024 * 1024; // 25 MB mobile safety warning

// In-memory mirrors ensure 100% functionality in headless tests or restricted sandboxes
const memoryFiles = new Map<string, { byteSize: number; mimeType: string; buffer: ArrayBuffer; updatedAt: number }>();
const memoryThumbs = new Map<string, { mimeType: string; buffer: ArrayBuffer; updatedAt: number }>();
const memoryApiCache = new Map<string, { provider: string; payloadJson: string; cachedAt: number; expiresAt: number }>();

interface RefUrlEntry {
  url: string;
  count: number;
}
const activeBlobUrls = new Map<string, RefUrlEntry>();

export class VaultQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultQuotaError';
  }
}

export class VaultFileTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultFileTooLargeError';
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name ?? '';
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

export async function saveVaultBinary(
  id: string,
  buffer: ArrayBuffer,
  mimeType: string,
): Promise<void> {
  if (buffer.byteLength > HARD_MAX_FILE_BYTES) {
    throw new VaultFileTooLargeError(`File exceeds 100 MB limit (${Math.round(buffer.byteLength / (1024 * 1024))} MB)`);
  }
  const cloned = buffer.slice(0);
  const now = Date.now();
  memoryFiles.set(id, { byteSize: cloned.byteLength, mimeType, buffer: cloned, updatedAt: now });

  try {
    await simAssetVaultDb.files.put({
      id,
      byteSize: cloned.byteLength,
      mimeType,
      buffer: cloned,
      updatedAt: now,
    });
  } catch (err) {
    if (isQuotaError(err)) {
      memoryFiles.delete(id);
      throw new VaultQuotaError('Device storage quota reached — run Clean unused or remove large files');
    }
    // Non-IDB fallback already persisted in memoryFiles
  }
}

export async function readVaultBinary(
  id: string,
): Promise<{ buffer: ArrayBuffer; mimeType: string; byteSize: number } | null> {
  const mem = memoryFiles.get(id);
  if (mem) {
    return {
      buffer: mem.buffer.slice(0),
      mimeType: mem.mimeType,
      byteSize: mem.byteSize,
    };
  }
  try {
    const rec = await simAssetVaultDb.files.get(id);
    if (rec && rec.buffer) {
      memoryFiles.set(id, {
        byteSize: rec.byteSize,
        mimeType: rec.mimeType,
        buffer: rec.buffer,
        updatedAt: rec.updatedAt,
      });
      return {
        buffer: rec.buffer.slice(0),
        mimeType: rec.mimeType,
        byteSize: rec.byteSize,
      };
    }
  } catch {
    // Fallback below
  }
  return null;
}

export async function deleteVaultBinary(id: string): Promise<void> {
  memoryFiles.delete(id);
  memoryThumbs.delete(id);
  forceRevokeBlobUrl(id);
  try {
    await simAssetVaultDb.files.delete(id);
    await simAssetVaultDb.thumbs.delete(id);
  } catch {
    // Ignore in non-IDB environments
  }
}

export async function saveVaultThumb(
  id: string,
  buffer: ArrayBuffer,
  mimeType = 'image/png',
): Promise<void> {
  const cloned = buffer.slice(0);
  const now = Date.now();
  memoryThumbs.set(id, { mimeType, buffer: cloned, updatedAt: now });
  try {
    await simAssetVaultDb.thumbs.put({
      id,
      mimeType,
      buffer: cloned,
      updatedAt: now,
    });
  } catch {
    // Ignore in non-IDB environments
  }
}

export async function readVaultThumb(
  id: string,
): Promise<{ buffer: ArrayBuffer; mimeType: string } | null> {
  const mem = memoryThumbs.get(id);
  if (mem) {
    return { buffer: mem.buffer.slice(0), mimeType: mem.mimeType };
  }
  try {
    const rec = await simAssetVaultDb.thumbs.get(id);
    if (rec && rec.buffer) {
      memoryThumbs.set(id, {
        mimeType: rec.mimeType,
        buffer: rec.buffer,
        updatedAt: rec.updatedAt,
      });
      return { buffer: rec.buffer.slice(0), mimeType: rec.mimeType };
    }
  } catch {
    // Fallback below
  }
  return null;
}

export async function readApiCache<T = unknown>(key: string): Promise<T | null> {
  const now = Date.now();
  const mem = memoryApiCache.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      try {
        return JSON.parse(mem.payloadJson) as T;
      } catch {
        return null;
      }
    }
    memoryApiCache.delete(key);
  }
  try {
    const rec = await simAssetVaultDb.apiCache.get(key);
    if (rec && rec.expiresAt > now) {
      memoryApiCache.set(key, {
        provider: rec.provider,
        payloadJson: rec.payloadJson,
        cachedAt: rec.cachedAt,
        expiresAt: rec.expiresAt,
      });
      return JSON.parse(rec.payloadJson) as T;
    }
    if (rec) {
      await simAssetVaultDb.apiCache.delete(key);
    }
  } catch {
    // Ignore in non-IDB environments
  }
  return null;
}

export async function writeApiCache(
  key: string,
  provider: string,
  payload: unknown,
  ttlMs: number,
): Promise<void> {
  const now = Date.now();
  const payloadJson = JSON.stringify(payload);
  const expiresAt = now + ttlMs;
  memoryApiCache.set(key, { provider, payloadJson, cachedAt: now, expiresAt });
  try {
    await simAssetVaultDb.apiCache.put({
      key,
      provider,
      payloadJson,
      cachedAt: now,
      expiresAt,
    });
  } catch {
    // Ignore in non-IDB environments
  }
}

export async function getVaultStorageUsageBytes(): Promise<{
  filesBytes: number;
  fileCount: number;
  thumbCount: number;
}> {
  let filesBytes = 0;
  let fileCount = 0;
  let thumbCount = 0;

  try {
    const recs = await simAssetVaultDb.files.toArray();
    for (const r of recs) {
      filesBytes += r.byteSize;
      fileCount += 1;
    }
    thumbCount = await simAssetVaultDb.thumbs.count();
    if (fileCount > 0 || memoryFiles.size === 0) {
      return { filesBytes, fileCount, thumbCount };
    }
  } catch {
    // Fall back to memory
  }

  for (const r of memoryFiles.values()) {
    filesBytes += r.byteSize;
    fileCount += 1;
  }
  thumbCount = memoryThumbs.size;
  return { filesBytes, fileCount, thumbCount };
}

/**
 * Deletes binary blobs and thumbnails whose IDs are NOT present in activeAssetIds
 * and clears expired apiCache entries.
 */
export async function pruneOrphanBlobs(activeAssetIds: ReadonlySet<string>): Promise<{
  removedFiles: number;
  removedThumbs: number;
  removedCache: number;
}> {
  let removedFiles = 0;
  let removedThumbs = 0;
  let removedCache = 0;
  const now = Date.now();

  for (const id of Array.from(memoryFiles.keys())) {
    if (!activeAssetIds.has(id)) {
      memoryFiles.delete(id);
      forceRevokeBlobUrl(id);
      removedFiles += 1;
    }
  }
  for (const id of Array.from(memoryThumbs.keys())) {
    if (!activeAssetIds.has(id)) {
      memoryThumbs.delete(id);
      removedThumbs += 1;
    }
  }
  for (const [k, rec] of Array.from(memoryApiCache.entries())) {
    if (rec.expiresAt <= now) {
      memoryApiCache.delete(k);
      removedCache += 1;
    }
  }

  try {
    const fileKeys = await simAssetVaultDb.files.toCollection().primaryKeys();
    for (const k of fileKeys) {
      if (!activeAssetIds.has(k)) {
        await simAssetVaultDb.files.delete(k);
        removedFiles += 1;
      }
    }
    const thumbKeys = await simAssetVaultDb.thumbs.toCollection().primaryKeys();
    for (const k of thumbKeys) {
      if (!activeAssetIds.has(k)) {
        await simAssetVaultDb.thumbs.delete(k);
        removedThumbs += 1;
      }
    }
    const cacheRecs = await simAssetVaultDb.apiCache.toArray();
    for (const rec of cacheRecs) {
      if (rec.expiresAt <= now) {
        await simAssetVaultDb.apiCache.delete(rec.key);
        removedCache += 1;
      }
    }
  } catch {
    // Ignore in non-IDB environments
  }

  return { removedFiles, removedThumbs, removedCache };
}

export function acquireBlobUrl(assetId: string, buffer: ArrayBuffer, mimeType: string): string {
  const existing = activeBlobUrls.get(assetId);
  if (existing) {
    existing.count += 1;
    return existing.url;
  }
  const url = URL.createObjectURL(new Blob([buffer.slice(0)], { type: mimeType }));
  activeBlobUrls.set(assetId, { url, count: 1 });
  return url;
}

export function releaseBlobUrl(assetId: string): void {
  const entry = activeBlobUrls.get(assetId);
  if (!entry) return;
  entry.count -= 1;
  if (entry.count <= 0) {
    URL.revokeObjectURL(entry.url);
    activeBlobUrls.delete(assetId);
  }
}

export function forceRevokeBlobUrl(assetId: string): void {
  const entry = activeBlobUrls.get(assetId);
  if (entry) {
    URL.revokeObjectURL(entry.url);
    activeBlobUrls.delete(assetId);
  }
}

export function getActiveBlobUrlCount(): number {
  return activeBlobUrls.size;
}
