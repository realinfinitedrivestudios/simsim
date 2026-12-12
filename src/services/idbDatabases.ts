import Dexie, { type EntityTable } from 'dexie';
import type {
  ColonySaveData,
  DiscoveredSpecies,
  SettingsState,
} from '../types/simContract';

export interface SlotRecord {
  slotId: number;
  payload: ColonySaveData;
  updatedAt: number;
}

export interface WorldSnapshotRecord {
  key: string;
  seed: string;
  flattenedCount: number;
  updatedAt: number;
}

export interface ChunkDeltaRecord {
  key: string; // `${worldCode}:${chunkX},${chunkZ}`
  worldCode: string;
  chunkX: number;
  chunkZ: number;
  bytes: Uint8Array;
  updatedAt: number;
}

export interface LifetimeStatRecord {
  key: string;
  sprintsCompleted: number;
  bestQuota: number;
  updatedAt: number;
}

export interface DiscoveryRecord {
  dnaHash: string;
  portalCode: string;
  category: string;
  species: DiscoveredSpecies;
  updatedAt: number;
}

export interface PrefRecord {
  key: string;
  settings: SettingsState;
  activeSlotId: number;
  updatedAt: number;
}

/**
 * Four isolated Dexie v4 IndexedDB stores per Sim Sim storage contract:
 * 1. simSlotsDb  — multi-slot crash-safe colony saves
 * 2. simWorldDb  — terrain/world seed snapshots + 5-byte binary sparse chunk deltas
 * 3. simStatsDb  — cross-run milestone, sprint history, and Universal Discovery Atlas records
 * 4. simPrefsDb  — user audio/comfort/UI preferences
 */
class SimSlotsDatabase extends Dexie {
  slots!: EntityTable<SlotRecord, 'slotId'>;
  constructor() {
    super('SimSimSlotsDB');
    this.version(1).stores({
      slots: 'slotId, updatedAt',
    });
  }
}

class SimWorldDatabase extends Dexie {
  worlds!: EntityTable<WorldSnapshotRecord, 'key'>;
  chunkDeltas!: EntityTable<ChunkDeltaRecord, 'key'>;
  constructor() {
    super('SimSimWorldDB');
    this.version(1).stores({
      worlds: 'key, updatedAt',
    });
    this.version(2).stores({
      worlds: 'key, updatedAt',
      chunkDeltas: 'key, worldCode, updatedAt',
    });
  }
}

class SimStatsDatabase extends Dexie {
  stats!: EntityTable<LifetimeStatRecord, 'key'>;
  discoveries!: EntityTable<DiscoveryRecord, 'dnaHash'>;
  constructor() {
    super('SimSimStatsDB');
    this.version(1).stores({
      stats: 'key, updatedAt',
    });
    this.version(2).stores({
      stats: 'key, updatedAt',
      discoveries: 'dnaHash, portalCode, category, updatedAt',
    });
  }
}

export interface VaultFileRecord {
  id: string;
  byteSize: number;
  mimeType: string;
  buffer: ArrayBuffer;
  updatedAt: number;
}

export interface VaultThumbRecord {
  id: string;
  mimeType: string;
  buffer: ArrayBuffer;
  updatedAt: number;
}

export interface ApiCacheRecord {
  key: string;
  provider: string;
  payloadJson: string;
  cachedAt: number;
  expiresAt: number;
}

class SimPrefsDatabase extends Dexie {
  prefs!: EntityTable<PrefRecord, 'key'>;
  constructor() {
    super('SimSimPrefsDB');
    this.version(1).stores({
      prefs: 'key, updatedAt',
    });
  }
}

class SimAssetVaultDatabase extends Dexie {
  files!: EntityTable<VaultFileRecord, 'id'>;
  thumbs!: EntityTable<VaultThumbRecord, 'id'>;
  apiCache!: EntityTable<ApiCacheRecord, 'key'>;
  constructor() {
    super('sim_sim_asset_vault_v1');
    this.version(1).stores({
      files: 'id, updatedAt',
      thumbs: 'id, updatedAt',
      apiCache: 'key, provider, expiresAt',
    });
  }
}

export interface MusicTrackBlobRecord {
  sha256: string;
  mimeType: string;
  byteSize: number;
  durationSec: number;
  buffer: ArrayBuffer;
  updatedAt: number;
}

export interface MusicPlaylistRecord {
  id: string;
  name: string;
  trackSha256s: string[];
  updatedAt: number;
}

class SimMusicVaultDatabase extends Dexie {
  tracks!: EntityTable<MusicTrackBlobRecord, 'sha256'>;
  playlists!: EntityTable<MusicPlaylistRecord, 'id'>;
  constructor() {
    super('sim_sim_music_vault_v1');
    this.version(1).stores({
      tracks: 'sha256, updatedAt',
      playlists: 'id, updatedAt',
    });
  }
}

export interface LicenseRecord {
  assetId: string;
  name: string;
  tier: 'tier1_shell' | 'tier2_user_export';
  licenseSpdx: string;
  trustBadge: 'verified_green' | 'attested_proof' | 'unverified_amber' | 'red_flag_blocked';
  attributionRequired: boolean;
  attributionNotice: string;
  sourceUrl: string;
  gateSummary: string;
  verifiedAt: number;
}

class SimMetaSaveDatabase extends Dexie {
  licenses!: EntityTable<LicenseRecord, 'assetId'>;
  constructor() {
    super('sim_sim_meta_save_v1');
    this.version(1).stores({
      licenses: 'assetId, tier, licenseSpdx, verifiedAt',
    });
  }
}

export const simSlotsDb = new SimSlotsDatabase();
export const simWorldDb = new SimWorldDatabase();
export const simStatsDb = new SimStatsDatabase();
export const simPrefsDb = new SimPrefsDatabase();
export const simAssetVaultDb = new SimAssetVaultDatabase();
export const simMusicVaultDb = new SimMusicVaultDatabase();
export const simMetaSaveDb = new SimMetaSaveDatabase();
