import { META_RELICS } from '../../data/catalog';
import { MICROCOPY } from '../../data/microcopy';
import { UNLOCK_CHECKLIST } from '../../data/relicCatalog';
import { resolveLegalTrust, scanEmbeddedLicenseMetadata } from '../../services/craftGrader';
import {
  deleteVaultBinary,
  pruneOrphanBlobs,
  readVaultBinary,
} from '../../services/localAssetVault';
import { triggerHaptic } from '../../services/nativeBridge';
import { saveDiscoveryRecord } from '../../services/saveManager';
import { simBus } from '../../services/simBus';
import { stageUndoDeletion } from '../../services/undoDeleteManager';
import { addResources, buildingFootprintRadius, spendResources } from '../../systems/economy';
import { getMetaRelicCost } from '../../systems/launchSprint';
import {
  canAscendWorld,
  canPurchaseConstellationNode,
  computeConstellationBonuses,
  executeWorldAscension,
  generateDailyBounties,
  getActiveFrontierEvent,
  getLocalDateString,
  rerollTuningSubStats,
} from '../../systems/metaConstellation';
import { computeActiveMultiToolBonuses } from '../../systems/multiToolEngine';
import {
  type ActiveEventProgress,
  type BioVoiceDna,
  type DailyBounty,
  type DailyBountyKind,
  type DiscoveredSpecies,
  type DiscoveryCategory,
  type DrawerTab,
  type MetaRelicId,
  type NoteCategory,
  type PolymorphicNote,
  type ResourceId,
  type SearchBookmark,
  type ShowcaseBiomeId,
  type TuningSubStat,
  type VaultAssetRecord,
  type VaultPersistState,
  createDefaultRoguelitePersistState,
  createDefaultVaultPersistState,
  sanitizeCustomName,
} from '../../types/simContract';
import { TILE_SIZE } from '../../universe/chunkManager';
import { generateWorldFaunaRoster } from '../../universe/faunaGenerator';
import { createSeededRng } from '../../universe/prng';
import type { SliceCreator } from '../storeTypes';

export interface ScanSpeciesInput {
  dnaHash: string;
  portalCode: string;
  category: DiscoveryCategory;
  name: string;
  archetypeId?: string;
  niche?: string;
  yieldMaterial?: string;
  paletteHex?: [string, string, string];
  morphologySeed?: number;
  bioVoiceDna?: BioVoiceDna;
  silent?: boolean;
}

export interface ScanSpeciesResult {
  isNew: boolean;
  planetFaunaCompleted: boolean;
  entry: DiscoveredSpecies;
}

export interface MetaSlice {
  metaUpgradeLevels: Record<string, number>;
  sprintsCompleted: number;
  unlockedTabs: DrawerTab[];
  discoveredSpecies: DiscoveredSpecies[];
  completedPlanetFaunaBonus: string[];
  customWorldNames: Record<string, string>;
  faunaCompleteBanner: { portalCode: string; bonusPct: number } | null;

  // Phase 7 Constellation, Nested Per-Planet Paragon, Checklist, Tuning, Bounties & Events
  shipStars: number;
  constellationNodes: Record<string, number>;
  planetAscensionTiers: Record<string, number>;
  bossWavesClearedByWorld: Record<string, number>;
  paragonRank: number;
  sprintBestWave: number;
  maxUnlockedHeat: number;
  bannedRelicIds: string[];
  completedChecklistIds: string[];
  flagshipTuningStats: TuningSubStat[];
  tuningRollCount: number;
  dailyBounties: DailyBounty[];
  dailyBountiesDate: string;
  activeEventProgress: ActiveEventProgress | null;
  unlockedShowcaseBiomes: ShowcaseBiomeId[];
  activeShowcaseOverride: Record<string, ShowcaseBiomeId>;
  totalBossesDefeated: number;
  totalCometsClicked: number;
  totalBountiesClaimed: number;
  highestEvoInRun: number;

  // Phase 8 Content-DNA Vault, Keyless Search Bookmarks & Polymorphic Notes
  vaultAssets: VaultAssetRecord[];
  searchBookmarks: SearchBookmark[];
  notes: PolymorphicNote[];
  vaultTuningRollCount: number;
  lastManifestAuditAt: number | null;
  acknowledgedLegalTermsVersion: string;

  // Phase 1-6 Actions
  buyMetaRelic: (id: MetaRelicId) => boolean;
  unlockTab: (tab: DrawerTab, notice?: string) => void;
  scanSpecies: (input: ScanSpeciesInput) => ScanSpeciesResult;
  renameSpecies: (dnaHash: string, rawName: string) => string | null;
  renameWorld: (portalCode: string, rawName: string) => string | null;
  dismissFaunaBanner: () => void;
  restoreEcosystemState: (
    discoveredSpecies: DiscoveredSpecies[],
    completedPlanetFaunaBonus: string[],
    customWorldNames: Record<string, string>,
  ) => void;

  // Phase 7 Actions
  purchaseConstellationNode: (nodeId: string) => boolean;
  ascendActiveWorld: () => boolean;
  toggleTuningLock: (slotId: string) => void;
  rerollTuningStats: () => boolean;
  toggleBanRelic: (relicId: string) => void;
  syncDailyBountiesAndEvent: () => void;
  recordBountyProgress: (kind: DailyBountyKind, amount?: number) => void;
  claimDailyBounty: (bountyId: string) => boolean;
  claimFrontierEventTier: () => boolean;
  setWorldShowcaseBiome: (worldCode: string, biome: ShowcaseBiomeId) => void;
  evaluateUnlockChecklist: () => void;
  grantShipStars: (amount: number) => void;

  // Phase 8 Actions
  addVaultAsset: (asset: VaultAssetRecord, warning?: string) => void;
  deleteVaultAssetWithUndo: (assetId: string) => void;
  toggleSearchBookmark: (bookmark: SearchBookmark) => void;
  upsertNote: (input: {
    id?: string;
    title: string;
    category: NoteCategory;
    bodyMarkdown: string;
    checklist?: { id: string; label: string; done: boolean }[];
    tags?: string[];
    worldCode?: string | null;
    attachedBuildingId?: string | null;
    attachedAssetId?: string | null;
    pinned?: boolean;
  }) => PolymorphicNote;
  deleteNoteWithUndo: (noteId: string) => void;
  placeVaultAssetAsLandmark: (assetId: string, tileX?: number, tileZ?: number) => boolean;
  removeLandmarkWithUndo: (assetId: string) => void;
  attachAssetToBuilding: (assetId: string, buildingId: string | null) => void;
  updateVaultAssetProof: (assetId: string, declaredLicense: string, proofNote: string) => Promise<void>;
  toggleVaultAssetSubStatLock: (assetId: string, slotId: string) => void;
  rerollVaultAssetSubStats: (assetId: string) => boolean;
  cleanUnusedStorage: () => Promise<{ removedFiles: number; removedThumbs: number; removedCache: number }>;
  restoreVaultState: (vaultState: VaultPersistState) => void;

  // Phase 12 Legal, Manifest & Compliance Audit Actions
  recordManifestAudit: (timestampMs?: number) => void;
  acknowledgeLegalTerms: (version?: string) => void;
}

const DEFAULT_ROGUELITE = createDefaultRoguelitePersistState();
const DEFAULT_VAULT = createDefaultVaultPersistState();
const INITIAL_DATE_STR = getLocalDateString();
const INITIAL_EVENT = getActiveFrontierEvent();

export const createMetaSlice: SliceCreator<MetaSlice> = (set, get) => ({
  metaUpgradeLevels: {
    orbital_blueprint: 0,
    cryo_capacitor: 0,
    swarm_coordination: 0,
    stellar_compass: 0,
  },
  sprintsCompleted: 0,
  unlockedTabs: ['build'],
  discoveredSpecies: [],
  completedPlanetFaunaBonus: [],
  customWorldNames: {},
  faunaCompleteBanner: null,

  shipStars: DEFAULT_ROGUELITE.shipStars,
  constellationNodes: { ...DEFAULT_ROGUELITE.constellationNodes },
  planetAscensionTiers: { ...DEFAULT_ROGUELITE.planetAscensionTiers },
  bossWavesClearedByWorld: { ...DEFAULT_ROGUELITE.bossWavesClearedByWorld },
  paragonRank: DEFAULT_ROGUELITE.paragonRank,
  sprintBestWave: DEFAULT_ROGUELITE.sprintBestWave,
  maxUnlockedHeat: DEFAULT_ROGUELITE.maxUnlockedHeat,
  bannedRelicIds: [...DEFAULT_ROGUELITE.bannedRelicIds],
  completedChecklistIds: [...DEFAULT_ROGUELITE.completedChecklistIds],
  flagshipTuningStats: DEFAULT_ROGUELITE.flagshipTuningStats.map((t) => ({ ...t })),
  tuningRollCount: 0,
  dailyBounties: generateDailyBounties(INITIAL_DATE_STR),
  dailyBountiesDate: INITIAL_DATE_STR,
  activeEventProgress: {
    cycleId: INITIAL_EVENT.cycleId,
    eventId: INITIAL_EVENT.eventId,
    score: 0,
    claimedTier: 0,
  },
  unlockedShowcaseBiomes: [...DEFAULT_ROGUELITE.unlockedShowcaseBiomes],
  activeShowcaseOverride: { ...DEFAULT_ROGUELITE.activeShowcaseOverride },
  totalBossesDefeated: 0,
  totalCometsClicked: 0,
  totalBountiesClaimed: 0,
  highestEvoInRun: 0,

  vaultAssets: [...DEFAULT_VAULT.assets],
  searchBookmarks: [...DEFAULT_VAULT.searchBookmarks],
  notes: [...DEFAULT_VAULT.notes],
  vaultTuningRollCount: DEFAULT_VAULT.tuningRollCount,
  lastManifestAuditAt: DEFAULT_VAULT.lastManifestAuditAt,
  acknowledgedLegalTermsVersion: DEFAULT_VAULT.acknowledgedLegalTermsVersion,

  buyMetaRelic: (id) => {
    const state = get();
    const spec = META_RELICS[id];
    const currentLevel = state.meta.metaUpgradeLevels[id] ?? 0;
    if (currentLevel >= spec.maxLevel) return false;

    const cost = getMetaRelicCost(id, currentLevel);
    const remaining = spendResources(state.economy.resources, { starlight: cost });
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    set((s) => ({
      economy: {
        ...s.economy,
        resources: remaining,
      },
      meta: {
        ...s.meta,
        metaUpgradeLevels: {
          ...s.meta.metaUpgradeLevels,
          [id]: currentLevel + 1,
        },
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    state.ui.pushToast(`${spec.name} attuned to tier ${currentLevel + 1}`, 'success');
    return true;
  },

  unlockTab: (tab, notice) => {
    const current = get().meta.unlockedTabs;
    if (current.includes(tab)) return;
    set((s) => ({
      meta: {
        ...s.meta,
        unlockedTabs: [...s.meta.unlockedTabs, tab],
      },
    }));
    if (notice) {
      get().ui.pushToast(notice, 'success');
    }
  },

  scanSpecies: (input) => {
    const state = get();
    const existing = state.meta.discoveredSpecies.find((d) => d.dnaHash === input.dnaHash);
    if (existing) {
      if (!input.silent) {
        simBus.emit('audio:cue', { kind: 'click' });
        state.ui.pushToast(
          `${existing.customName ?? existing.name} · ${MICROCOPY.notices.alreadyScanned}`,
          'neutral',
        );
      }
      return { isNew: false, planetFaunaCompleted: false, entry: existing };
    }

    const entry: DiscoveredSpecies = {
      dnaHash: input.dnaHash,
      portalCode: input.portalCode,
      category: input.category,
      name: input.name,
      archetypeId: input.archetypeId,
      niche: input.niche,
      yieldMaterial: input.yieldMaterial,
      paletteHex: input.paletteHex,
      morphologySeed: input.morphologySeed,
      bioVoiceDna: input.bioVoiceDna,
      scannedAt: Date.now(),
    };

    const nextDiscovered = [entry, ...state.meta.discoveredSpecies];

    // Check 100% planetary fauna completion bonus
    let nextBonusWorlds = state.meta.completedPlanetFaunaBonus;
    let planetFaunaCompleted = false;

    if (input.category === 'fauna' && !nextBonusWorlds.includes(input.portalCode)) {
      const faunaRoster = generateWorldFaunaRoster(input.portalCode);
      const scannedFaunaSet = new Set(
        nextDiscovered
          .filter((d) => d.portalCode === input.portalCode && d.category === 'fauna')
          .map((d) => d.dnaHash),
      );
      const allFound =
        faunaRoster.species.length > 0 &&
        faunaRoster.species.every((sp) => scannedFaunaSet.has(sp.dnaHash));
      if (allFound) {
        planetFaunaCompleted = true;
        nextBonusWorlds = [...nextBonusWorlds, input.portalCode];
      }
    }

    const activeTool = state.fleet.multiTools.find(
      (t) => t.id === state.fleet.activeMultiToolId,
    );
    const toolBonuses = computeActiveMultiToolBonuses(activeTool);
    const cBonuses = computeConstellationBonuses(state.meta.constellationNodes);
    const scanMult = toolBonuses.scanBonusMult * cBonuses.scanBonusMult;

    const rewards: Partial<Record<ResourceId, number>> =
      input.category === 'wonder'
        ? {
            regolith: Math.round(45 * scanMult),
            energy: Math.round(25 * scanMult),
            starlight: 2,
          }
        : input.category === 'fauna'
          ? {
              regolith: Math.round(32 * scanMult),
              biogel: Math.round(6 * scanMult),
              starlight: planetFaunaCompleted ? 3 : 1,
            }
          : {
              regolith: Math.round(22 * scanMult),
              energy: Math.round(12 * scanMult),
            };

    if (input.yieldMaterial) {
      const matQty = Math.max(2, Math.round(3 * toolBonuses.miningMult));
      state.crafting.addMaterials({ [input.yieldMaterial]: matQty });
    }

    set((s) => ({
      economy: {
        ...s.economy,
        resources: addResources(s.economy.resources, rewards),
        totalHarvested: addResources(s.economy.totalHarvested, rewards),
      },
      meta: {
        ...s.meta,
        discoveredSpecies: nextDiscovered,
        completedPlanetFaunaBonus: nextBonusWorlds,
        faunaCompleteBanner: planetFaunaCompleted
          ? { portalCode: input.portalCode, bonusPct: nextBonusWorlds.length * 5 }
          : s.meta.faunaCompleteBanner,
      },
    }));

    void saveDiscoveryRecord(entry);
    get().meta.unlockTab('atlas', input.silent ? undefined : MICROCOPY.notices.unlockedAtlas);
    get().meta.recordBountyProgress('scan_species', 1);
    get().meta.evaluateUnlockChecklist();

    if (planetFaunaCompleted) {
      get().economy.recomputeRates();
    }

    simBus.emit('SPECIES_DISCOVERED', {
      dnaHash: entry.dnaHash,
      portalCode: entry.portalCode,
      category: entry.category,
      name: entry.name,
      planetFaunaCompleted,
    });

    if (!input.silent) {
      simBus.emit('audio:cue', { kind: planetFaunaCompleted ? 'sprint_win' : 'discovery_log' });
      triggerHaptic('confirm');
      state.ui.pushToast(
        planetFaunaCompleted
          ? `${MICROCOPY.discovery.allFaunaFound} · +5% permanent output`
          : `${entry.name} · ${MICROCOPY.notices.speciesLogged}`,
        'success',
      );
    }

    return { isNew: true, planetFaunaCompleted, entry };
  },

  renameSpecies: (dnaHash, rawName) => {
    const clean = sanitizeCustomName(rawName);
    if (!clean) return null;

    let updatedEntry: DiscoveredSpecies | null = null;
    set((s) => ({
      meta: {
        ...s.meta,
        discoveredSpecies: s.meta.discoveredSpecies.map((d) => {
          if (d.dnaHash !== dnaHash) return d;
          updatedEntry = { ...d, customName: clean };
          return updatedEntry;
        }),
      },
    }));

    if (updatedEntry) {
      void saveDiscoveryRecord(updatedEntry);
      simBus.emit('audio:cue', { kind: 'click' });
      get().ui.pushToast(MICROCOPY.notices.renamedSaved, 'success');
    }
    return clean;
  },

  renameWorld: (portalCode, rawName) => {
    const clean = sanitizeCustomName(rawName);
    if (!clean) return null;

    set((s) => ({
      meta: {
        ...s.meta,
        customWorldNames: {
          ...s.meta.customWorldNames,
          [portalCode]: clean,
        },
      },
      world:
        s.world.activePortalCode === portalCode
          ? { ...s.world, colonyName: clean }
          : s.world,
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    get().ui.pushToast(MICROCOPY.notices.renamedSaved, 'success');
    return clean;
  },

  dismissFaunaBanner: () => {
    set((s) => ({
      meta: {
        ...s.meta,
        faunaCompleteBanner: null,
      },
    }));
  },

  restoreEcosystemState: (discoveredSpecies, completedPlanetFaunaBonus, customWorldNames) => {
    set((s) => ({
      meta: {
        ...s.meta,
        discoveredSpecies,
        completedPlanetFaunaBonus,
        customWorldNames,
        faunaCompleteBanner: null,
      },
    }));
    get().economy.recomputeRates();
  },

  // === PHASE 7: CONSTELLATION, PARAGON, TUNING, CHECKLIST, BOUNTIES & EVENTS ===
  purchaseConstellationNode: (nodeId) => {
    const state = get();
    const check = canPurchaseConstellationNode(
      nodeId,
      state.meta.constellationNodes,
      state.meta.shipStars,
    );
    if (!check.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(check.reason ?? 'Cannot unlock node yet', 'warning');
      return false;
    }

    const nextNodes = {
      ...state.meta.constellationNodes,
      [nodeId]: (state.meta.constellationNodes[nodeId] ?? 0) + 1,
    };
    const nextBonuses = computeConstellationBonuses(nextNodes);
    const mergedThemes = Array.from(
      new Set([...state.meta.unlockedShowcaseBiomes, ...nextBonuses.unlockedShowcaseBiomes]),
    );

    set((s) => ({
      meta: {
        ...s.meta,
        shipStars: Math.max(0, s.meta.shipStars - check.cost),
        constellationNodes: nextNodes,
        unlockedShowcaseBiomes: mergedThemes,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    simBus.emit('scene:invalidate');
    return true;
  },

  ascendActiveWorld: () => {
    const state = get();
    const worldCode = state.world.activePortalCode;
    const check = canAscendWorld(
      worldCode,
      state.world.buildings,
      state.meta.bossWavesClearedByWorld,
      state.meta.planetAscensionTiers,
    );
    if (!check.eligible) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(check.reason, 'warning');
      return false;
    }

    const result = executeWorldAscension(
      worldCode,
      state.world.buildings,
      state.meta.planetAscensionTiers,
      state.meta.paragonRank,
    );

    set((s) => ({
      world: {
        ...s.world,
        buildings: result.nextBuildings,
      },
      meta: {
        ...s.meta,
        planetAscensionTiers: result.nextPlanetAscensionTiers,
        paragonRank: result.nextParagonRank,
        shipStars: s.meta.shipStars + result.shipStarsAwarded,
      },
    }));

    get().meta.evaluateUnlockChecklist();
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'paragon_ascend' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${MICROCOPY.notices.paragonAscended} · Tier ${result.newTier} (+${result.shipStarsAwarded} Ship Stars)`,
      'success',
    );
    simBus.emit('scene:invalidate');
    return true;
  },

  toggleTuningLock: (slotId) => {
    set((s) => ({
      meta: {
        ...s.meta,
        flagshipTuningStats: s.meta.flagshipTuningStats.map((st) =>
          st.id === slotId ? { ...st, locked: !st.locked } : st,
        ),
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  rerollTuningStats: () => {
    const state = get();
    const lockedCount = state.meta.flagshipTuningStats.filter((st) => st.locked).length;
    const starCost = 2 + lockedCount * 2;
    if (state.meta.shipStars < starCost) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(`Needs ${starCost} Ship Stars to tune flagship stats`, 'warning');
      return false;
    }

    const nextRoll = state.meta.tuningRollCount + 1;
    const rng = createSeededRng(`tune:${state.world.activePortalCode}:${nextRoll}`);
    const nextStats = rerollTuningSubStats(state.meta.flagshipTuningStats, 3, rng);

    set((s) => ({
      meta: {
        ...s.meta,
        shipStars: Math.max(0, s.meta.shipStars - starCost),
        flagshipTuningStats: nextStats,
        tuningRollCount: nextRoll,
      },
    }));

    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('tap');
    return true;
  },

  toggleBanRelic: (relicId) => {
    set((s) => {
      const exists = s.meta.bannedRelicIds.includes(relicId);
      const next = exists
        ? s.meta.bannedRelicIds.filter((id) => id !== relicId)
        : s.meta.bannedRelicIds.length >= 6
          ? [...s.meta.bannedRelicIds.slice(1), relicId]
          : [...s.meta.bannedRelicIds, relicId];
      return {
        meta: {
          ...s.meta,
          bannedRelicIds: next,
        },
      };
    });
    simBus.emit('audio:cue', { kind: 'click' });
  },

  syncDailyBountiesAndEvent: () => {
    const state = get();
    const today = getLocalDateString();
    const activeEvent = getActiveFrontierEvent();

    const needsBounties =
      state.meta.dailyBountiesDate !== today || state.meta.dailyBounties.length === 0;
    const needsEvent =
      !state.meta.activeEventProgress ||
      state.meta.activeEventProgress.cycleId !== activeEvent.cycleId;

    if (!needsBounties && !needsEvent) return;

    set((s) => ({
      meta: {
        ...s.meta,
        dailyBounties: needsBounties ? generateDailyBounties(today) : s.meta.dailyBounties,
        dailyBountiesDate: today,
        activeEventProgress: needsEvent
          ? {
              cycleId: activeEvent.cycleId,
              eventId: activeEvent.eventId,
              score: 0,
              claimedTier: 0,
            }
          : s.meta.activeEventProgress,
      },
    }));
  },

  recordBountyProgress: (kind, amount = 1) => {
    const state = get();
    const today = getLocalDateString();
    const currentBounties =
      state.meta.dailyBountiesDate === today && state.meta.dailyBounties.length > 0
        ? state.meta.dailyBounties
        : generateDailyBounties(today);

    const activeEvent = getActiveFrontierEvent();
    const currentEvent =
      state.meta.activeEventProgress &&
      state.meta.activeEventProgress.cycleId === activeEvent.cycleId
        ? state.meta.activeEventProgress
        : {
            cycleId: activeEvent.cycleId,
            eventId: activeEvent.eventId,
            score: 0,
            claimedTier: 0,
          };

    const nextBounties = currentBounties.map((b) =>
      b.kind === kind && !b.claimed
        ? { ...b, progress: Math.min(b.target, b.progress + amount) }
        : b,
    );

    set((s) => ({
      meta: {
        ...s.meta,
        dailyBountiesDate: today,
        dailyBounties: nextBounties,
        activeEventProgress: {
          ...currentEvent,
          score: currentEvent.score + amount,
        },
      },
    }));
  },

  claimDailyBounty: (bountyId) => {
    const state = get();
    const bounty = state.meta.dailyBounties.find((b) => b.id === bountyId);
    if (!bounty || bounty.claimed || bounty.progress < bounty.target) {
      return false;
    }

    set((s) => ({
      economy: {
        ...s.economy,
        credits: Number((s.economy.credits + bounty.rewardCredits).toFixed(2)),
      },
      meta: {
        ...s.meta,
        shipStars: s.meta.shipStars + bounty.rewardShipStars,
        totalBountiesClaimed: s.meta.totalBountiesClaimed + 1,
        dailyBounties: s.meta.dailyBounties.map((b) =>
          b.id === bountyId ? { ...b, claimed: true } : b,
        ),
      },
    }));

    get().meta.evaluateUnlockChecklist();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${MICROCOPY.notices.bountyClaimed} (+${bounty.rewardShipStars} Ship Stars, +${bounty.rewardCredits} Cr)`,
      'success',
    );
    return true;
  },

  claimFrontierEventTier: () => {
    const state = get();
    const activeEvent = getActiveFrontierEvent();
    const prog = state.meta.activeEventProgress;
    if (!prog || prog.cycleId !== activeEvent.cycleId) return false;
    const nextTierIdx = prog.claimedTier;
    if (nextTierIdx >= 3) return false;
    const target = activeEvent.tierTargets[nextTierIdx]!;
    if (prog.score < target) return false;

    const rewardStars = activeEvent.tierStarRewards[nextTierIdx]!;
    set((s) => ({
      meta: {
        ...s.meta,
        shipStars: s.meta.shipStars + rewardStars,
        activeEventProgress: s.meta.activeEventProgress
          ? { ...s.meta.activeEventProgress, claimedTier: nextTierIdx + 1 }
          : null,
      },
    }));

    simBus.emit('audio:cue', { kind: 'sprint_win' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${activeEvent.title} Tier ${nextTierIdx + 1} claimed (+${rewardStars} Ship Stars)`,
      'success',
    );
    return true;
  },

  setWorldShowcaseBiome: (worldCode, biome) => {
    set((s) => ({
      meta: {
        ...s.meta,
        activeShowcaseOverride: {
          ...s.meta.activeShowcaseOverride,
          [worldCode]: biome,
        },
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  evaluateUnlockChecklist: () => {
    const state = get();
    const builtCount = state.world.buildings.filter((b) => !b.isGhost).length;
    const ascendedWorlds = Object.values(state.meta.planetAscensionTiers).filter((t) => t > 0).length;

    const metricValues: Record<(typeof UNLOCK_CHECKLIST)[number]['metric'], number> = {
      waves_cleared: state.meta.sprintBestWave,
      bosses_defeated: state.meta.totalBossesDefeated,
      species_scanned: state.meta.discoveredSpecies.length,
      buildings_placed: builtCount,
      worlds_ascended: ascendedWorlds,
      heat_cleared: state.meta.maxUnlockedHeat,
      evo_forged: state.meta.highestEvoInRun,
      comets_clicked: state.meta.totalCometsClicked,
      bounties_claimed: state.meta.totalBountiesClaimed,
      sprints_completed: state.meta.sprintsCompleted,
    };

    const existing = new Set(state.meta.completedChecklistIds);
    const newlyCompleted: string[] = [];
    let bonusStars = 0;

    for (const item of UNLOCK_CHECKLIST) {
      if (existing.has(item.id)) continue;
      if (metricValues[item.metric] >= item.targetCount) {
        newlyCompleted.push(item.id);
        bonusStars += item.rewardShipStars;
      }
    }

    if (newlyCompleted.length === 0) return;

    set((s) => ({
      meta: {
        ...s.meta,
        completedChecklistIds: [...s.meta.completedChecklistIds, ...newlyCompleted],
        shipStars: s.meta.shipStars + bonusStars,
      },
    }));
  },

  grantShipStars: (amount) => {
    set((s) => ({
      meta: {
        ...s.meta,
        shipStars: s.meta.shipStars + Math.max(0, Math.round(amount)),
      },
    }));
    simBus.emit('audio:cue', { kind: 'upgrade' });
  },

  // === PHASE 8: CONTENT-DNA VAULT, SEARCH BOOKMARKS & POLYMORPHIC NOTES ===

  addVaultAsset: (asset, warning) => {
    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: [asset, ...s.meta.vaultAssets.filter((a) => a.id !== asset.id)],
      },
    }));
    get().economy.recomputeRates();
    if (asset.legalTrust === 'red_flag_blocked') {
      simBus.emit('audio:cue', { kind: 'error' });
      get().ui.pushToast(MICROCOPY.notices.vaultRedFlagBlocked, 'warning');
    } else if (asset.rarity === 'Clone') {
      simBus.emit('audio:cue', { kind: 'error' });
      get().ui.pushToast(warning ?? MICROCOPY.notices.vaultCloneWarning, 'warning');
    } else {
      simBus.emit('audio:cue', { kind: 'upgrade' });
      triggerHaptic('confirm');
      get().ui.pushToast(warning ?? `${asset.name} · ${asset.rarity} (${asset.craftScore})`, 'success');
    }
  },

  deleteVaultAssetWithUndo: (assetId) => {
    const state = get();
    const target = state.meta.vaultAssets.find((a) => a.id === assetId);
    if (!target) return;

    if (state.ui.activePreviewAssetId === assetId) {
      state.ui.closePreviewCard();
    }

    const entry = stageUndoDeletion(
      { kind: 'vault_asset', asset: target },
      `Removed ${target.name}`,
      () => new Set(get().meta.vaultAssets.map((a) => a.id)),
      () => {
        if (get().ui.pendingUndo?.token === entry.token) {
          get().ui.clearPendingUndo();
        }
        void deleteVaultBinary(target.id);
      },
    );

    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: s.meta.vaultAssets.filter((a) => a.id !== assetId),
      },
    }));
    get().ui.setPendingUndo({ token: entry.token, label: entry.label });
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  toggleSearchBookmark: (bookmark) => {
    const exists = get().meta.searchBookmarks.some((b) => b.id === bookmark.id);
    set((s) => ({
      meta: {
        ...s.meta,
        searchBookmarks: exists
          ? s.meta.searchBookmarks.filter((b) => b.id !== bookmark.id)
          : [bookmark, ...s.meta.searchBookmarks],
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    get().ui.pushToast(MICROCOPY.notices.bookmarkSaved, 'success');
  },

  upsertNote: (input) => {
    const now = Date.now();
    const existing = input.id
      ? get().meta.notes.find((n) => n.id === input.id)
      : undefined;
    const cleanTitle = input.title.trim().slice(0, 100) || 'Untitled note';

    const note: PolymorphicNote = existing
      ? {
          ...existing,
          title: cleanTitle,
          category: input.category,
          bodyMarkdown: input.bodyMarkdown,
          checklist: input.checklist ?? existing.checklist,
          tags: input.tags ?? existing.tags,
          worldCode: input.worldCode !== undefined ? input.worldCode : existing.worldCode,
          attachedBuildingId:
            input.attachedBuildingId !== undefined
              ? input.attachedBuildingId
              : existing.attachedBuildingId,
          attachedAssetId:
            input.attachedAssetId !== undefined
              ? input.attachedAssetId
              : existing.attachedAssetId,
          pinned: input.pinned ?? existing.pinned,
          updatedAt: now,
        }
      : {
          id: input.id ?? `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          category: input.category,
          bodyMarkdown: input.bodyMarkdown,
          checklist: input.checklist ?? [],
          tags: input.tags ?? [],
          worldCode: input.worldCode ?? get().world.activePortalCode,
          attachedBuildingId: input.attachedBuildingId ?? null,
          attachedAssetId: input.attachedAssetId ?? null,
          pinned: input.pinned ?? false,
          createdAt: now,
          updatedAt: now,
        };

    set((s) => ({
      meta: {
        ...s.meta,
        notes: existing
          ? s.meta.notes.map((n) => (n.id === note.id ? note : n))
          : [note, ...s.meta.notes],
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    get().ui.pushToast(MICROCOPY.notices.noteSaved, 'success');
    return note;
  },

  deleteNoteWithUndo: (noteId) => {
    const target = get().meta.notes.find((n) => n.id === noteId);
    if (!target) return;

    const entry = stageUndoDeletion(
      { kind: 'note', note: target },
      `Deleted note "${target.title}"`,
      () => new Set(get().meta.vaultAssets.map((a) => a.id)),
      () => {
        if (get().ui.pendingUndo?.token === entry.token) {
          get().ui.clearPendingUndo();
        }
      },
    );

    set((s) => ({
      meta: {
        ...s.meta,
        notes: s.meta.notes.filter((n) => n.id !== noteId),
      },
    }));
    get().ui.setPendingUndo({ token: entry.token, label: entry.label });
    simBus.emit('audio:cue', { kind: 'click' });
  },

  placeVaultAssetAsLandmark: (assetId, tileXArg, tileZArg) => {
    const state = get();
    const asset = state.meta.vaultAssets.find((a) => a.id === assetId);
    if (!asset) return false;
    if (asset.legalTrust === 'red_flag_blocked' || asset.rarity === 'Clone') {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(
        asset.legalTrust === 'red_flag_blocked'
          ? MICROCOPY.notices.vaultRedFlagBlocked
          : MICROCOPY.notices.vaultCloneWarning,
        'warning',
      );
      return false;
    }

    const activeCode = state.world.activePortalCode;
    const isSpotClear = (tx: number, tz: number): boolean => {
      const wx = tx * TILE_SIZE;
      const wz = tz * TILE_SIZE;
      for (const b of state.world.buildings) {
        if (b.worldCode !== activeCode) continue;
        const minDist = buildingFootprintRadius(b) + TILE_SIZE * 0.48 + 0.55;
        if (Math.hypot(wx - b.x, wz - b.z) < minDist) return false;
      }
      for (const other of state.meta.vaultAssets) {
        if (
          other.id !== assetId &&
          other.placedAsLandmark &&
          other.worldCode === activeCode &&
          other.tileX === tx &&
          other.tileZ === tz
        ) {
          return false;
        }
      }
      return true;
    };

    let chosenX: number | null = typeof tileXArg === 'number' ? Math.round(tileXArg) : null;
    let chosenZ: number | null = typeof tileZArg === 'number' ? Math.round(tileZArg) : null;

    if (chosenX !== null && chosenZ !== null && !isSpotClear(chosenX, chosenZ)) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }

    if (chosenX === null || chosenZ === null) {
      const baseTx = Math.round(state.world.cameraFocusWorld.x / TILE_SIZE);
      const baseTz = Math.round(state.world.cameraFocusWorld.z / TILE_SIZE);
      outer: for (let r = 2; r <= 12; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const cx = baseTx + dx;
            const cz = baseTz + dz;
            if (isSpotClear(cx, cz)) {
              chosenX = cx;
              chosenZ = cz;
              break outer;
            }
          }
        }
      }
    }

    if (chosenX === null || chosenZ === null) {
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }

    const wx = chosenX * TILE_SIZE;
    const wz = chosenZ * TILE_SIZE;

    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: s.meta.vaultAssets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                placedAsLandmark: true,
                worldCode: activeCode,
                tileX: chosenX,
                tileZ: chosenZ,
              }
            : a,
        ),
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('BUILDING_PLACED', {
      worldCode: activeCode,
      buildingId: assetId,
      x: wx,
      z: wz,
      footprintRadius: TILE_SIZE * 0.48,
      footprintW: 1,
      footprintD: 1,
    });
    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    get().ui.pushToast(`${asset.name} · ${MICROCOPY.notices.landmarkPlaced}`, 'success');
    simBus.emit('scene:invalidate');
    return true;
  },

  removeLandmarkWithUndo: (assetId) => {
    const asset = get().meta.vaultAssets.find((a) => a.id === assetId);
    if (!asset || !asset.placedAsLandmark) return;

    const entry = stageUndoDeletion(
      {
        kind: 'landmark',
        assetId,
        worldCode: asset.worldCode,
        tileX: asset.tileX,
        tileZ: asset.tileZ,
      },
      `Packed landmark ${asset.name}`,
      () => new Set(get().meta.vaultAssets.map((a) => a.id)),
      () => {
        if (get().ui.pendingUndo?.token === entry.token) {
          get().ui.clearPendingUndo();
        }
      },
    );

    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: s.meta.vaultAssets.map((a) =>
          a.id === assetId
            ? { ...a, placedAsLandmark: false, tileX: null, tileZ: null }
            : a,
        ),
      },
    }));

    get().ui.setPendingUndo({ token: entry.token, label: entry.label });
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  attachAssetToBuilding: (assetId, buildingId) => {
    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: s.meta.vaultAssets.map((a) =>
          a.id === assetId ? { ...a, attachedBuildingId: buildingId } : a,
        ),
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  updateVaultAssetProof: async (assetId, declaredLicense, proofNote) => {
    const asset = get().meta.vaultAssets.find((a) => a.id === assetId);
    if (!asset) return;
    const bin = await readVaultBinary(assetId);
    const bytes = bin ? new Uint8Array(bin.buffer) : new Uint8Array(0);
    const scan = scanEmbeddedLicenseMetadata(asset.ext, bytes, `${declaredLicense}\n${proofNote}`);
    const legal = resolveLegalTrust({
      scan,
      declaredLicense,
      proofNote,
      sourceUrl: asset.sourceUrl,
    });

    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: s.meta.vaultAssets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                legalTrust: legal.legalTrust,
                licenseLabel: legal.licenseLabel,
                proofNote: proofNote.slice(0, 240),
              }
            : a,
        ),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: legal.legalTrust === 'red_flag_blocked' ? 'error' : 'upgrade' });
  },

  toggleVaultAssetSubStatLock: (assetId, slotId) => {
    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: s.meta.vaultAssets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                tuningSubStats: a.tuningSubStats.map((st) =>
                  st.id === slotId ? { ...st, locked: !st.locked } : st,
                ),
              }
            : a,
        ),
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  rerollVaultAssetSubStats: (assetId) => {
    const state = get();
    const asset = state.meta.vaultAssets.find((a) => a.id === assetId);
    if (!asset || asset.rarity === 'Clone' || asset.legalTrust === 'red_flag_blocked') {
      return false;
    }
    const lockedCount = asset.tuningSubStats.filter((st) => st.locked).length;
    const starCost = 1 + lockedCount;
    if (state.meta.shipStars < starCost) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(`Needs ${starCost} Ship Stars to tune artifact stats`, 'warning');
      return false;
    }
    const nextRoll = state.meta.vaultTuningRollCount + 1;
    const baseSlots =
      asset.tuningSubStats.length > 0
        ? asset.tuningSubStats
        : [
            { id: `${assetId}-st1`, stat: 'output_pct' as const, label: 'Colony Output', value: 4, locked: false },
            { id: `${assetId}-st2`, stat: 'crit_pct' as const, label: 'Bastion Crit Rate', value: 4, locked: false },
          ];
    const nextStats = rerollTuningSubStats(
      baseSlots,
      2,
      createSeededRng(`vault-tune:${assetId}:${nextRoll}`),
    );
    set((s) => ({
      meta: {
        ...s.meta,
        shipStars: Math.max(0, s.meta.shipStars - starCost),
        vaultTuningRollCount: nextRoll,
        vaultAssets: s.meta.vaultAssets.map((a) =>
          a.id === assetId ? { ...a, tuningSubStats: nextStats } : a,
        ),
      },
    }));
    simBus.emit('audio:cue', { kind: 'upgrade' });
    return true;
  },

  cleanUnusedStorage: async () => {
    const activeIds = new Set(get().meta.vaultAssets.map((a) => a.id));
    const stats = await pruneOrphanBlobs(activeIds);
    simBus.emit('audio:cue', { kind: 'click' });
    get().ui.pushToast(
      `${MICROCOPY.notices.cleanUnusedDone} (${stats.removedFiles + stats.removedThumbs + stats.removedCache} cleaned)`,
      'success',
    );
    return stats;
  },

  restoreVaultState: (vaultState) => {
    set((s) => ({
      meta: {
        ...s.meta,
        vaultAssets: vaultState.assets,
        searchBookmarks: vaultState.searchBookmarks,
        notes: vaultState.notes,
        vaultTuningRollCount: vaultState.tuningRollCount,
        lastManifestAuditAt: vaultState.lastManifestAuditAt ?? null,
        acknowledgedLegalTermsVersion: vaultState.acknowledgedLegalTermsVersion ?? '2026.12',
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('scene:invalidate');
  },

  recordManifestAudit: (timestampMs) => {
    const ts = timestampMs ?? Date.now();
    set((s) => ({
      meta: {
        ...s.meta,
        lastManifestAuditAt: ts,
      },
    }));
  },

  acknowledgeLegalTerms: (version = '2026.12') => {
    set((s) => ({
      meta: {
        ...s.meta,
        acknowledgedLegalTermsVersion: version,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },
});
