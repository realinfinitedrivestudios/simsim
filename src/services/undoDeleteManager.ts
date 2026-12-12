import type { PolymorphicNote, VaultAssetRecord } from '../types/simContract';
import { pruneOrphanBlobs } from './localAssetVault';

export type UndoItem =
  | {
      kind: 'vault_asset';
      asset: VaultAssetRecord;
    }
  | {
      kind: 'note';
      note: PolymorphicNote;
    }
  | {
      kind: 'landmark';
      assetId: string;
      worldCode: string | null;
      tileX: number | null;
      tileZ: number | null;
    }
  | {
      kind: 'music_track';
      playlistId: string;
      sha256: string;
      index: number;
    };

export interface StagedUndoEntry {
  token: string;
  label: string;
  expiresAtMs: number;
  item: UndoItem;
}

const UNDO_WINDOW_MS = 5000;
const stagedMap = new Map<string, { entry: StagedUndoEntry; timerId: ReturnType<typeof setTimeout> | null }>();

export function stageUndoDeletion(
  item: UndoItem,
  label: string,
  getActiveAssetIds: () => Set<string>,
  onExpire?: (entry: StagedUndoEntry) => void,
): StagedUndoEntry {
  const token = `undo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const entry: StagedUndoEntry = {
    token,
    label,
    expiresAtMs: Date.now() + UNDO_WINDOW_MS,
    item,
  };

  const timerId =
    typeof setTimeout !== 'undefined'
      ? setTimeout(() => {
          stagedMap.delete(token);
          if (item.kind === 'vault_asset') {
            void pruneOrphanBlobs(getActiveAssetIds());
          }
          onExpire?.(entry);
        }, UNDO_WINDOW_MS)
      : null;

  stagedMap.set(token, { entry, timerId });
  return entry;
}

export function consumeUndoDeletion(token: string): StagedUndoEntry | null {
  const rec = stagedMap.get(token);
  if (!rec) return null;
  if (rec.timerId !== null) {
    clearTimeout(rec.timerId);
  }
  stagedMap.delete(token);
  return rec.entry;
}

export function clearUndoStaging(): void {
  for (const rec of stagedMap.values()) {
    if (rec.timerId !== null) clearTimeout(rec.timerId);
  }
  stagedMap.clear();
}
