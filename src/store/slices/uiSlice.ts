import { MICROCOPY } from '../../data/microcopy';
import type { CloudSaveMeta } from '../../services/cloudSyncEngine';
import { recomputePlaylistDuration } from '../../services/musicPlayerEngine';
import { playUiFoleyCue } from '../../services/uiFoleyBus';
import {
  deleteColonySlot,
  listSaveSlots,
  loadColonyFromSlot,
  saveColonyToSlot,
} from '../../services/saveManager';
import { simBus } from '../../services/simBus';
import { consumeUndoDeletion } from '../../services/undoDeleteManager';
import type {
  ColonySaveData,
  DrawerTab,
  GamePhase,
  SaveSlotSummary,
} from '../../types/simContract';
import type { SliceCreator } from '../storeTypes';

export interface PendingCloudConflict {
  localMeta: CloudSaveMeta;
  remoteMeta: CloudSaveMeta;
  remotePayload: ColonySaveData;
}

export interface ToastNotice {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'warning';
}

export interface PendingUndoNotice {
  token: string;
  label: string;
}

export interface UiSlice {
  phase: GamePhase;
  activeDrawer: DrawerTab;
  visorActive: boolean;
  photoMode: boolean;
  focusMode: boolean;
  shortcutHelpOpen: boolean;
  toasts: ToastNotice[];
  toastNonce: number;
  slots: (SaveSlotSummary | null)[];
  hasAnySave: boolean;
  activePreviewAssetId: string | null;
  pendingUndo: PendingUndoNotice | null;
  cloudSyncModalOpen: boolean;
  pendingCloudConflict: PendingCloudConflict | null;
  startPlay: (loadExistingSlotId?: number) => Promise<void>;
  setPhase: (phase: GamePhase) => void;
  openDrawer: (tab: DrawerTab) => void;
  closeDrawer: () => void;
  toggleVisor: (force?: boolean) => void;
  togglePhotoMode: (force?: boolean) => void;
  toggleFocusMode: (force?: boolean) => void;
  toggleShortcutHelp: (force?: boolean) => void;
  openCloudSyncModal: () => void;
  closeCloudSyncModal: () => void;
  openCloudConflict: (conflict: PendingCloudConflict) => void;
  resolveCloudConflictChoice: (choice: 'keep_local' | 'load_remote') => Promise<void>;
  pushToast: (text: string, tone?: ToastNotice['tone']) => void;
  dismissToast: (id: number) => void;
  openPreviewCard: (assetId: string) => void;
  closePreviewCard: () => void;
  setPendingUndo: (notice: PendingUndoNotice | null) => void;
  clearPendingUndo: () => void;
  triggerUndo: () => boolean;
  refreshSlots: () => Promise<void>;
  saveToSlot: (slotId: number) => Promise<void>;
  loadFromSlot: (slotId: number) => Promise<void>;
  deleteSlot: (slotId: number) => Promise<void>;
  importSaveData: (save: ColonySaveData) => Promise<void>;
}

export const createUiSlice: SliceCreator<UiSlice> = (set, get) => ({
  phase: 'title',
  activeDrawer: 'none',
  visorActive: false,
  photoMode: false,
  focusMode: false,
  shortcutHelpOpen: false,
  toasts: [],
  toastNonce: 1,
  slots: [null, null, null],
  hasAnySave: false,
  activePreviewAssetId: null,
  pendingUndo: null,
  cloudSyncModalOpen: false,
  pendingCloudConflict: null,

  startPlay: async (loadExistingSlotId) => {
    if (loadExistingSlotId !== undefined) {
      const saved = await loadColonyFromSlot(loadExistingSlotId);
      if (saved) {
        get().applySaveSnapshot(saved, true);
      }
    }
    simBus.emit('audio:cue', { kind: 'sprint_start' });
    set((s) => ({
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'none',
        visorActive: false,
        photoMode: false,
        activePreviewAssetId: null,
      },
    }));
    simBus.emit('PREVIEW_CARD_STATE', { open: false, assetId: null });
    simBus.emit('scene:invalidate');
  },

  setPhase: (phase) => {
    set((s) => ({
      ui: {
        ...s.ui,
        phase,
        activeDrawer: phase === 'playing' ? s.ui.activeDrawer : 'none',
        visorActive: phase === 'playing' ? s.ui.visorActive : false,
        photoMode: phase === 'playing' ? s.ui.photoMode : false,
        activePreviewAssetId: phase === 'playing' ? s.ui.activePreviewAssetId : null,
      },
    }));
    if (phase !== 'playing') {
      simBus.emit('PREVIEW_CARD_STATE', { open: false, assetId: null });
    }
    simBus.emit('scene:invalidate');
  },

  openDrawer: (tab) => {
    const closing = get().ui.activeDrawer === tab;
    playUiFoleyCue(closing ? 'drawer_close' : 'drawer_open');
    set((s) => ({
      world: {
        ...s.world,
        placementType: null,
        flattenMode: false,
      },
      ui: {
        ...s.ui,
        activeDrawer: closing ? 'none' : tab,
        visorActive: false,
        photoMode: false,
      },
    }));
    if (tab === 'saves') {
      void get().ui.refreshSlots();
    }
  },

  closeDrawer: () => {
    if (get().ui.activeDrawer !== 'none') {
      playUiFoleyCue('drawer_close');
    }
    set((s) => ({
      ui: {
        ...s.ui,
        activeDrawer: 'none',
      },
    }));
    simBus.emit('scene:invalidate');
  },

  toggleVisor: (force) => {
    const next = force ?? !get().ui.visorActive;
    simBus.emit('audio:cue', { kind: next ? 'visor_lock' : 'click' });
    set((s) => ({
      world: {
        ...s.world,
        placementType: next ? null : s.world.placementType,
        flattenMode: next ? false : s.world.flattenMode,
        selectedBuildingId: next ? null : s.world.selectedBuildingId,
      },
      settings: {
        ...s.settings,
        settings: {
          ...s.settings.settings,
          activeTerraformTool: next ? 'none' : s.settings.settings.activeTerraformTool,
        },
      },
      ui: {
        ...s.ui,
        visorActive: next,
        photoMode: next ? false : s.ui.photoMode,
        activeDrawer: next ? 'none' : s.ui.activeDrawer,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  togglePhotoMode: (force) => {
    const next = force ?? !get().ui.photoMode;
    playUiFoleyCue('key_down');
    set((s) => ({
      world: {
        ...s.world,
        placementType: next ? null : s.world.placementType,
        placementCatalogId: next ? null : s.world.placementCatalogId,
        activeStampId: next ? null : s.world.activeStampId,
        movingBuildingId: next ? null : s.world.movingBuildingId,
        flattenMode: next ? false : s.world.flattenMode,
        selectedBuildingId: next ? null : s.world.selectedBuildingId,
      },
      settings: {
        ...s.settings,
        settings: {
          ...s.settings.settings,
          activeTerraformTool: next ? 'none' : s.settings.settings.activeTerraformTool,
        },
      },
      ui: {
        ...s.ui,
        photoMode: next,
        visorActive: next ? false : s.ui.visorActive,
        activeDrawer: next ? 'none' : s.ui.activeDrawer,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  toggleFocusMode: (force) => {
    const next = force ?? !get().ui.focusMode;
    playUiFoleyCue('key_down');
    set((s) => ({
      ui: {
        ...s.ui,
        focusMode: next,
        activeDrawer: next ? 'none' : s.ui.activeDrawer,
      },
    }));
  },

  toggleShortcutHelp: (force) => {
    const next = force ?? !get().ui.shortcutHelpOpen;
    playUiFoleyCue(next ? 'drawer_open' : 'drawer_close');
    set((s) => ({
      ui: {
        ...s.ui,
        shortcutHelpOpen: next,
      },
    }));
  },

  openCloudSyncModal: () => {
    playUiFoleyCue('drawer_open');
    set((s) => ({
      ui: {
        ...s.ui,
        cloudSyncModalOpen: true,
      },
    }));
  },

  closeCloudSyncModal: () => {
    if (get().ui.cloudSyncModalOpen) {
      playUiFoleyCue('drawer_close');
    }
    set((s) => ({
      ui: {
        ...s.ui,
        cloudSyncModalOpen: false,
      },
    }));
  },

  openCloudConflict: (conflict) => {
    playUiFoleyCue('drawer_open');
    set((s) => ({
      ui: {
        ...s.ui,
        pendingCloudConflict: conflict,
      },
    }));
  },

  resolveCloudConflictChoice: async (choice) => {
    const conflict = get().ui.pendingCloudConflict;
    set((s) => ({
      ui: {
        ...s.ui,
        pendingCloudConflict: null,
      },
    }));
    if (!conflict) return;
    if (choice === 'load_remote') {
      await get().ui.importSaveData(conflict.remotePayload);
      get().settings.updateSettings({
        cloudSyncEnabled: true,
        cloudSyncLastAt: Date.now(),
        cloudSyncLastHash: conflict.remoteMeta.payloadHash,
      });
      get().ui.pushToast('Loaded cloud save cleanly', 'success');
    } else {
      get().settings.updateSettings({
        cloudSyncLastAt: Date.now(),
      });
      get().ui.pushToast('Kept colony save on this device', 'neutral');
    }
  },

  pushToast: (text, tone = 'neutral') => {
    const id = get().ui.toastNonce + 1;
    set((s) => ({
      ui: {
        ...s.ui,
        toastNonce: id,
        toasts: [...s.ui.toasts.slice(-2), { id, text, tone }],
      },
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().ui.dismissToast(id);
      }, 3200);
    }
  },

  dismissToast: (id) => {
    set((s) => ({
      ui: {
        ...s.ui,
        toasts: s.ui.toasts.filter((t) => t.id !== id),
      },
    }));
  },

  openPreviewCard: (assetId) => {
    set((s) => ({
      ui: {
        ...s.ui,
        activePreviewAssetId: assetId,
      },
    }));
    simBus.emit('PREVIEW_CARD_STATE', { open: true, assetId });
    simBus.emit('audio:cue', { kind: 'click' });
  },

  closePreviewCard: () => {
    if (!get().ui.activePreviewAssetId) return;
    set((s) => ({
      ui: {
        ...s.ui,
        activePreviewAssetId: null,
      },
    }));
    simBus.emit('PREVIEW_CARD_STATE', { open: false, assetId: null });
    simBus.emit('scene:invalidate');
  },

  setPendingUndo: (notice) => {
    set((s) => ({
      ui: {
        ...s.ui,
        pendingUndo: notice,
      },
    }));
  },

  clearPendingUndo: () => {
    set((s) => ({
      ui: {
        ...s.ui,
        pendingUndo: null,
      },
    }));
  },

  triggerUndo: () => {
    const pending = get().ui.pendingUndo;
    if (!pending) return false;
    const entry = consumeUndoDeletion(pending.token);
    if (!entry) {
      get().ui.clearPendingUndo();
      return false;
    }

    if (entry.item.kind === 'vault_asset') {
      const asset = entry.item.asset;
      set((s) => ({
        meta: {
          ...s.meta,
          vaultAssets: [asset, ...s.meta.vaultAssets.filter((a) => a.id !== asset.id)],
        },
        ui: {
          ...s.ui,
          pendingUndo: null,
        },
      }));
      get().economy.recomputeRates();
    } else if (entry.item.kind === 'note') {
      const note = entry.item.note;
      set((s) => ({
        meta: {
          ...s.meta,
          notes: [note, ...s.meta.notes.filter((n) => n.id !== note.id)],
        },
        ui: {
          ...s.ui,
          pendingUndo: null,
        },
      }));
    } else if (entry.item.kind === 'landmark') {
      const { assetId, worldCode, tileX, tileZ } = entry.item;
      set((s) => ({
        meta: {
          ...s.meta,
          vaultAssets: s.meta.vaultAssets.map((a) =>
            a.id === assetId
              ? { ...a, placedAsLandmark: true, worldCode, tileX, tileZ }
              : a,
          ),
        },
        ui: {
          ...s.ui,
          pendingUndo: null,
        },
      }));
      get().economy.recomputeRates();
    } else if (entry.item.kind === 'music_track') {
      const { playlistId, sha256, index } = entry.item;
      set((s) => {
        const ma = s.settings.musicAudio;
        const nextPlaylists = ma.playlists.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const nextShas = [...pl.trackSha256s];
          const insertAt = Math.max(0, Math.min(nextShas.length, index));
          nextShas.splice(insertAt, 0, sha256);
          return recomputePlaylistDuration(
            { ...pl, trackSha256s: nextShas, updatedAt: Date.now() },
            ma.trackLibrary,
          );
        });
        return {
          settings: {
            ...s.settings,
            musicAudio: {
              ...ma,
              playlists: nextPlaylists,
            },
          },
          ui: {
            ...s.ui,
            pendingUndo: null,
          },
        };
      });
      get().ui.pushToast(MICROCOPY.notices.musicUndone, 'success');
    }

    playUiFoleyCue('undo_action');
    simBus.emit('scene:invalidate');
    return true;
  },

  refreshSlots: async () => {
    const slots = await listSaveSlots();
    set((s) => ({
      ui: {
        ...s.ui,
        slots,
        hasAnySave: slots.some((slot) => slot !== null),
      },
    }));
  },

  saveToSlot: async (slotId) => {
    const snapshot = get().buildSaveSnapshot(slotId);
    await saveColonyToSlot(snapshot);
    set((s) => ({
      world: {
        ...s.world,
        activeSlotId: slotId,
      },
    }));
    await get().ui.refreshSlots();
    simBus.emit('audio:cue', { kind: 'craft' });
    get().ui.pushToast(`${MICROCOPY.notices.saved} ${slotId}`, 'success');
  },

  loadFromSlot: async (slotId) => {
    const saved = await loadColonyFromSlot(slotId);
    if (!saved) return;
    get().applySaveSnapshot(saved, true);
    set((s) => ({
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'none',
      },
    }));
    simBus.emit('audio:cue', { kind: 'place' });
    get().ui.pushToast(`${MICROCOPY.notices.loaded} ${slotId}`, 'success');
    simBus.emit('scene:invalidate');
  },

  deleteSlot: async (slotId) => {
    await deleteColonySlot(slotId);
    await get().ui.refreshSlots();
    simBus.emit('audio:cue', { kind: 'click' });
    get().ui.pushToast(`${MICROCOPY.notices.erased} ${slotId}`, 'neutral');
  },

  importSaveData: async (save) => {
    await saveColonyToSlot(save);
    get().applySaveSnapshot(save, false);
    await get().ui.refreshSlots();
    set((s) => ({
      ui: {
        ...s.ui,
        phase: 'playing',
        activeDrawer: 'none',
      },
    }));
    simBus.emit('audio:cue', { kind: 'upgrade' });
    get().ui.pushToast(MICROCOPY.notices.jsonImported, 'success');
    simBus.emit('scene:invalidate');
  },
});
