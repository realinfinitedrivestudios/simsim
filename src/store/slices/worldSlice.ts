import { BUILDING_CATALOG } from '../../data/catalog';
import {
  LEGACY_TO_CATALOG_ID,
  getCatalogEntry,
  resolveBuildingCatalogEntry,
} from '../../data/catalogCompiler';
import { CATALOG_DOMAINS } from '../../data/catalogDomains';
import { MICROCOPY } from '../../data/microcopy';
import { triggerHaptic } from '../../services/nativeBridge';
import { loadWorldChunkDeltas, saveChunkDeltaMap } from '../../services/saveManager';
import { simBus } from '../../services/simBus';
import {
  captureAreaAsStamp,
  expandStampWorldPlacements,
  getAllDistrictStamps,
} from '../../systems/districtStamps';
import {
  addResources,
  buildingFootprintRadius,
  canPlaceBuildingAt,
  canPlaceCatalogBuildingAt,
  findNearestClearCatalogSpot,
  findNearestClearSpot,
  getBuildingCost,
  getBulkUpgradePlan,
  getCatalogPlacementCost,
  getUpgradeCost,
  spendResources,
  type BulkUpgradeMode,
} from '../../systems/economy';
import { computeActiveMultiToolBonuses } from '../../systems/multiToolEngine';
import {
  computeBuildingVisualStage,
  type DistrictStamp,
  type HeatmapMode,
} from '../../types/catalogTypes';
import {
  STARTER_PORTAL_CODE,
  createDefaultSurvivalState,
  createDefaultUniverseState,
  type BookmarkedWorld,
  type BuildingType,
  type FlattenedPad,
  type PlacedBuilding,
  type SurvivalState,
  type TerraformTool,
  type WeatherState,
} from '../../types/simContract';
import { resolvePlanetProfile, type PlanetProfile } from '../../universe/archetypes';
import {
  CHUNK_TILES,
  TILE_SIZE,
  chunkKey,
  tileToChunkLocal,
  worldToTile,
  type TileDelta,
  type TilePaintId,
} from '../../universe/chunkManager';
import { createSeededRng } from '../../universe/prng';
import { decodePortalCode, generateRandomPortalCode } from '../../universe/seedEngine';
import { sampleWorldSurface, setActiveSurfaceContext } from '../../universe/terrainGenerator';
import { groundHeightAt } from '../../universe/worldGen';
import type { VaultAssetRecord } from '../../types/simContract';
import type { SliceCreator } from '../storeTypes';

function isTileBlockedByLandmark(
  x: number,
  z: number,
  radius: number,
  vaultAssets: readonly VaultAssetRecord[],
  worldCode: string,
): boolean {
  const minSpacing = radius + 1.8;
  for (const a of vaultAssets) {
    if (!a.placedAsLandmark || a.worldCode !== worldCode || a.tileX === null || a.tileZ === null) {
      continue;
    }
    const lx = a.tileX * TILE_SIZE;
    const lz = a.tileZ * TILE_SIZE;
    if (Math.hypot(x - lx, z - lz) < minSpacing) {
      return true;
    }
  }
  return false;
}

export interface TerraformTileChange {
  tileX: number;
  tileZ: number;
  before: TileDelta | null;
  after: TileDelta | null;
}

export interface TerraformUndoEntry {
  kind?: 'terraform' | 'stamp';
  worldCode: string;
  tool: TerraformTool;
  changes: TerraformTileChange[];
  addedBuildings?: PlacedBuilding[];
}

export interface WorldSlice {
  seed: string;
  colonyName: string;
  activeSlotId: number;
  activePortalCode: string;
  originTileX: number;
  originTileZ: number;
  bookmarkedWorlds: BookmarkedWorld[];
  weatherState: WeatherState;
  weatherTimerSec: number;
  stormWarningSec: number;
  hazardIntensity: number;
  weatherCycleCount: number;
  survival: SurvivalState;
  cameraFocusWorld: { x: number; z: number };
  buildings: PlacedBuilding[];
  flattenedPads: FlattenedPad[];
  chunkDeltas: Map<string, Map<number, TileDelta>>;
  chunkDeltaVersion: number;
  carvedCanalCount: number;
  undoStack: TerraformUndoEntry[];
  redoStack: TerraformUndoEntry[];
  placementType: BuildingType | null;
  placementCatalogId: string | null;
  placementGhostMode: boolean;
  placementRotation: number;
  activeStampId: string | null;
  stampRotQuarter: 0 | 1 | 2 | 3;
  movingBuildingId: string | null;
  activeHeatmap: HeatmapMode;
  favoriteCatalogIds: string[];
  savedDistrictStamps: DistrictStamp[];
  flattenMode: boolean;
  selectedBuildingId: string | null;
  worldNonce: number;
  setPlacementType: (type: BuildingType | null) => void;
  setPlacementCatalogId: (catalogId: string | null, ghostMode?: boolean) => void;
  togglePlacementGhostMode: (active?: boolean) => void;
  setActiveStamp: (stampId: string | null) => void;
  rotateStamp90: (dir?: 1 | -1) => void;
  rotatePlacement: () => void;
  toggleFlattenMode: (active?: boolean) => void;
  selectBuilding: (id: string | null) => void;
  focusBuilding: (id: string) => boolean;
  placeBuildingAt: (x: number, z: number, overrideType?: BuildingType) => boolean;
  quickPlaceBuilding: (type: BuildingType) => boolean;
  placeCatalogBuildingAt: (
    x: number,
    z: number,
    catalogIdOverride?: string,
    asGhost?: boolean,
  ) => boolean;
  quickPlaceCatalogBuilding: (catalogId: string, asGhost?: boolean) => boolean;
  placeActiveStampAt: (x: number, z: number, stampIdOverride?: string) => boolean;
  quickDropStamp: (stampId: string) => boolean;
  buildAllGhosts: () => number;
  startMoveBuilding: (id: string | null) => void;
  moveBuildingTo: (id: string, x: number, z: number) => boolean;
  upgradeSelectedBuilding: (id: string) => boolean;
  bulkUpgradeBuilding: (id: string, mode: BulkUpgradeMode) => boolean;
  forceSetBuildingLevel: (id: string, level: number) => boolean;
  dismantleBuilding: (id: string) => boolean;
  toggleFavoriteCatalog: (catalogId: string) => void;
  saveAreaAsStamp: (anchorBuildingId: string, customName?: string) => DistrictStamp | null;
  setHeatmapMode: (mode: HeatmapMode) => void;
  flattenTerrainAt: (x: number, z: number) => void;
  applyTerraformStroke: (worldX: number, worldZ: number, toolOverride?: TerraformTool) => boolean;
  undoTerraform: () => boolean;
  redoTerraform: () => boolean;
  warpToWorld: (portalCode: string, customLabel?: string) => Promise<boolean>;
  toggleBookmarkWorld: (portalCode: string, label: string, archetypeId: string) => void;
  rebaseOrigin: (
    nextOriginTileX: number,
    nextOriginTileZ: number,
    shiftLocalX: number,
    shiftLocalZ: number,
  ) => void;
  setCameraFocusWorld: (x: number, z: number) => void;
  triggerStormNow: () => void;
  clearWeatherNow: () => void;
  rollNewSeed: () => void;
  syncSurfaceContext: () => PlanetProfile;
}

const MAX_UNDO_STEPS = 20;

export function createStarterBuildings(worldCode = STARTER_PORTAL_CODE): PlacedBuilding[] {
  return [
    {
      id: 'spire-origin',
      type: 'command_spire',
      catalogId: 'base_core',
      x: 0,
      z: 0,
      rotationY: 0,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 2,
      footprintD: 2,
      builtAt: 0,
      worldCode,
    },
    {
      id: 'starter-solar',
      type: 'solar_collector',
      catalogId: 'solar_array',
      x: 6.4,
      z: -3.2,
      rotationY: 0.4,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode,
    },
    {
      id: 'starter-extractor',
      type: 'ore_extractor',
      catalogId: 'portable_refiner',
      x: -6.8,
      z: 3.4,
      rotationY: -0.6,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: 1,
      footprintD: 1,
      builtAt: 0,
      worldCode,
    },
  ];
}

function makeDeltaLookup(
  chunkDeltas: Map<string, Map<number, TileDelta>>,
): (worldX: number, worldZ: number) => number {
  return (worldX: number, worldZ: number) => {
    const { tileX, tileZ } = worldToTile(worldX, worldZ);
    const loc = tileToChunkLocal(tileX, tileZ);
    const chunkMap = chunkDeltas.get(chunkKey(loc.chunkX, loc.chunkZ));
    if (!chunkMap) return 0;
    const entry = chunkMap.get(loc.localIdx);
    return entry ? entry.deltaY_mm / 1000 : 0;
  };
}

function countCarvedCanals(chunkDeltas: Map<string, Map<number, TileDelta>>): number {
  let count = 0;
  for (const chunkMap of chunkDeltas.values()) {
    for (const delta of chunkMap.values()) {
      if (delta.paintId === 2) count += 1;
    }
  }
  return count;
}

function isTileOccupiedByBuilding(
  tileX: number,
  tileZ: number,
  buildings: readonly PlacedBuilding[],
  activePortalCode: string,
): boolean {
  const wx = tileX * TILE_SIZE;
  const wz = tileZ * TILE_SIZE;
  for (const b of buildings) {
    if (b.worldCode !== activePortalCode) continue;
    const guardRadius = buildingFootprintRadius(b) + 1.1;
    if (Math.hypot(wx - b.x, wz - b.z) <= guardRadius) {
      return true;
    }
  }
  return false;
}

const DEFAULT_UNIVERSE = createDefaultUniverseState();

// Initialize active surface context at module load for starter world
setActiveSurfaceContext(resolvePlanetProfile(STARTER_PORTAL_CODE), null);

export const createWorldSlice: SliceCreator<WorldSlice> = (set, get) => ({
  seed: STARTER_PORTAL_CODE,
  colonyName: 'Aurelia Basin',
  activeSlotId: 1,
  activePortalCode: DEFAULT_UNIVERSE.activePortalCode,
  originTileX: DEFAULT_UNIVERSE.originTileX,
  originTileZ: DEFAULT_UNIVERSE.originTileZ,
  bookmarkedWorlds: DEFAULT_UNIVERSE.bookmarkedWorlds,
  weatherState: DEFAULT_UNIVERSE.weatherState,
  weatherTimerSec: DEFAULT_UNIVERSE.weatherTimerSec,
  stormWarningSec: DEFAULT_UNIVERSE.stormWarningSec,
  hazardIntensity: DEFAULT_UNIVERSE.hazardIntensity,
  weatherCycleCount: DEFAULT_UNIVERSE.weatherCycleCount,
  survival: createDefaultSurvivalState(),
  cameraFocusWorld: { x: 0, z: 0 },
  buildings: createStarterBuildings(STARTER_PORTAL_CODE),
  flattenedPads: [],
  chunkDeltas: new Map(),
  chunkDeltaVersion: 1,
  carvedCanalCount: 0,
  undoStack: [],
  redoStack: [],
  placementType: null,
  placementCatalogId: null,
  placementGhostMode: false,
  placementRotation: 0,
  activeStampId: null,
  stampRotQuarter: 0,
  movingBuildingId: null,
  activeHeatmap: 'none',
  favoriteCatalogIds: ['solar_array', 'cryo_tower', 'habitat_dome', 'wonder_archive_lighthouse'],
  savedDistrictStamps: [],
  flattenMode: false,
  selectedBuildingId: null,
  worldNonce: 1,

  syncSurfaceContext: () => {
    const w = get().world;
    const profile = resolvePlanetProfile(w.activePortalCode);
    setActiveSurfaceContext(profile, makeDeltaLookup(w.chunkDeltas));
    return profile;
  },

  setPlacementType: (type) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((state) => ({
      world: {
        ...state.world,
        placementType: type,
        placementCatalogId: type ? LEGACY_TO_CATALOG_ID[type] : null,
        activeStampId: null,
        movingBuildingId: null,
        flattenMode: false,
        selectedBuildingId: null,
      },
      settings: {
        ...state.settings,
        settings: {
          ...state.settings.settings,
          activeTerraformTool: type ? 'none' : state.settings.settings.activeTerraformTool,
        },
      },
      ui: {
        ...state.ui,
        activeDrawer: type ? 'none' : state.ui.activeDrawer,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  setPlacementCatalogId: (catalogId, ghostMode) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((state) => ({
      world: {
        ...state.world,
        placementCatalogId: catalogId,
        placementType: null,
        placementGhostMode: ghostMode ?? state.world.placementGhostMode,
        activeStampId: null,
        movingBuildingId: null,
        flattenMode: false,
        selectedBuildingId: null,
      },
      settings: {
        ...state.settings,
        settings: {
          ...state.settings.settings,
          activeTerraformTool: catalogId ? 'none' : state.settings.settings.activeTerraformTool,
        },
      },
      ui: {
        ...state.ui,
        activeDrawer: catalogId ? 'none' : state.ui.activeDrawer,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  togglePlacementGhostMode: (active) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((state) => ({
      world: {
        ...state.world,
        placementGhostMode: active ?? !state.world.placementGhostMode,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  setActiveStamp: (stampId) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((state) => ({
      world: {
        ...state.world,
        activeStampId: stampId,
        placementCatalogId: null,
        placementType: null,
        movingBuildingId: null,
        flattenMode: false,
        selectedBuildingId: null,
      },
      settings: {
        ...state.settings,
        settings: {
          ...state.settings.settings,
          activeTerraformTool: stampId ? 'none' : state.settings.settings.activeTerraformTool,
        },
      },
      ui: {
        ...state.ui,
        activeDrawer: stampId ? 'none' : state.ui.activeDrawer,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  rotateStamp90: (dir = 1) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((state) => {
      const nextQ = (((state.world.stampRotQuarter + dir) % 4 + 4) % 4) as 0 | 1 | 2 | 3;
      return {
        world: {
          ...state.world,
          stampRotQuarter: nextQ,
          placementRotation: nextQ * (Math.PI / 2),
        },
      };
    });
    simBus.emit('scene:invalidate');
  },

  rotatePlacement: () => {
    get().world.rotateStamp90(1);
  },

  toggleFlattenMode: (active) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((state) => {
      const next = active ?? !state.world.flattenMode;
      return {
        world: {
          ...state.world,
          flattenMode: next,
          placementType: null,
          placementCatalogId: null,
          activeStampId: null,
          movingBuildingId: null,
          selectedBuildingId: null,
        },
        settings: {
          ...state.settings,
          settings: {
            ...state.settings.settings,
            activeTerraformTool: next ? 'flatten' : 'none',
          },
        },
        ui: {
          ...state.ui,
          activeDrawer: next ? 'none' : state.ui.activeDrawer,
        },
      };
    });
    simBus.emit('scene:invalidate');
  },

  selectBuilding: (id) => {
    set((state) => ({
      world: {
        ...state.world,
        selectedBuildingId: id,
        placementType: id ? null : state.world.placementType,
        placementCatalogId: id ? null : state.world.placementCatalogId,
        activeStampId: id ? null : state.world.activeStampId,
        movingBuildingId: null,
        flattenMode: id ? false : state.world.flattenMode,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  focusBuilding: (id) => {
    const target = get().world.buildings.find((b) => b.id === id);
    if (!target) return false;
    set((state) => ({
      world: {
        ...state.world,
        selectedBuildingId: target.id,
        cameraFocusWorld: { x: target.x, z: target.z },
        placementType: null,
        placementCatalogId: null,
        activeStampId: null,
        movingBuildingId: null,
        flattenMode: false,
      },
      ui: {
        ...state.ui,
        activeDrawer: 'none',
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
    return true;
  },

  placeBuildingAt: (x, z, overrideType) => {
    const state = get();
    const type = overrideType ?? state.world.placementType;
    if (!type) return false;

    const activeCode = state.world.activePortalCode;
    const isExtended = activeCode !== STARTER_PORTAL_CODE || Math.hypot(x, z) > 28;
    const check = canPlaceBuildingAt(type, x, z, state.world.buildings, activeCode, isExtended);
    const blockedByArtifact = isTileBlockedByLandmark(
      x,
      z,
      BUILDING_CATALOG[type].footprintRadius,
      state.meta.vaultAssets,
      activeCode,
    );
    if (!check.ok || blockedByArtifact) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }

    const existingCount = state.world.buildings.filter((b) => b.type === type).length;
    const cost = getBuildingCost(type, existingCount);
    const remaining = spendResources(state.economy.resources, cost);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const catalogId = LEGACY_TO_CATALOG_ID[type];
    const entry = getCatalogEntry(catalogId);
    const nonce = state.world.worldNonce + 1;
    const newBuilding: PlacedBuilding = {
      id: `${type}-${nonce}`,
      type,
      catalogId,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      rotationY: state.world.placementRotation,
      level: 1,
      paragonStage: 0,
      isGhost: false,
      footprintW: entry?.footprintW ?? 1,
      footprintD: entry?.footprintD ?? 1,
      builtAt: Math.round(state.economy.totalPlaySeconds),
      worldCode: activeCode,
    };

    const nextBuildings = [...state.world.buildings, newBuilding];
    const playerBuiltCount = nextBuildings.length - 3;

    set((s) => ({
      world: {
        ...s.world,
        buildings: nextBuildings,
        worldNonce: nonce,
        selectedBuildingId: newBuilding.id,
        placementType: null,
        placementCatalogId: null,
      },
      economy: {
        ...s.economy,
        resources: remaining,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('BUILDING_PLACED', {
      worldCode: activeCode,
      buildingId: newBuilding.id,
      x: newBuilding.x,
      z: newBuilding.z,
      footprintRadius: BUILDING_CATALOG[type].footprintRadius,
      footprintW: newBuilding.footprintW,
      footprintD: newBuilding.footprintD,
    });
    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    get().ui.pushToast(`${BUILDING_CATALOG[type].name} anchored`, 'success');

    if (playerBuiltCount >= 1) {
      get().meta.unlockTab('craft', MICROCOPY.notices.unlockedCraft);
      get().meta.unlockTab('refiner', MICROCOPY.notices.unlockedRefiner);
      get().meta.unlockTab('tools', MICROCOPY.notices.unlockedTools);
      get().meta.unlockTab('music');
    }
    if (playerBuiltCount >= 2 || type === 'drone_hangar') {
      get().meta.unlockTab('fleet', MICROCOPY.notices.unlockedFleet);
      get().meta.unlockTab('hangar', MICROCOPY.notices.unlockedHangar);
      get().meta.unlockTab('economy', MICROCOPY.notices.unlockedEconomy);
    }
    if (playerBuiltCount >= 3 || type === 'launch_pad') {
      get().meta.unlockTab('sprint', MICROCOPY.notices.unlockedSprint);
      get().meta.unlockTab('market', MICROCOPY.notices.unlockedMarket);
    }

    simBus.emit('scene:invalidate');
    return true;
  },

  quickPlaceBuilding: (type) => {
    const state = get();
    const anchor = state.world.cameraFocusWorld;
    const spot = findNearestClearSpot(
      type,
      state.world.buildings,
      state.world.activePortalCode,
      anchor.x,
      anchor.z,
    );
    if (!spot) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }
    const ok = state.world.placeBuildingAt(spot.x, spot.z, type);
    if (ok) {
      state.ui.closeDrawer();
    }
    return ok;
  },

  placeCatalogBuildingAt: (x, z, catalogIdOverride, asGhost) => {
    const state = get();
    const catalogId = catalogIdOverride ?? state.world.placementCatalogId;
    if (!catalogId) return false;
    const entry = getCatalogEntry(catalogId);
    if (!entry) return false;

    const isGhost = asGhost ?? state.world.placementGhostMode;
    const activeCode = state.world.activePortalCode;
    const isExtended = activeCode !== STARTER_PORTAL_CODE || Math.hypot(x, z) > 16;
    const check = canPlaceCatalogBuildingAt(
      entry,
      x,
      z,
      state.world.buildings,
      activeCode,
      isExtended,
    );
    const blockedByArtifact = isTileBlockedByLandmark(
      x,
      z,
      Math.max(entry.footprintW, entry.footprintD) * 0.85,
      state.meta.vaultAssets,
      activeCode,
    );
    if (!check.ok || blockedByArtifact) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }

    let nextResources = state.economy.resources;
    if (!isGhost) {
      const existingCount = state.world.buildings.filter(
        (b) => !b.isGhost && b.catalogId === entry.id,
      ).length;
      const cost = getCatalogPlacementCost(entry, existingCount);
      const remaining = spendResources(state.economy.resources, cost);
      if (!remaining) {
        simBus.emit('audio:cue', { kind: 'error' });
        triggerHaptic('warning');
        state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
        return false;
      }
      nextResources = remaining;
    }

    const legacyType = CATALOG_DOMAINS[entry.domainId].legacyType;
    const nonce = state.world.worldNonce + 1;
    const newBuilding: PlacedBuilding = {
      id: `${entry.id}-${nonce}`,
      type: legacyType,
      catalogId: entry.id,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      rotationY: state.world.stampRotQuarter * (Math.PI / 2),
      level: 1,
      paragonStage: 0,
      isGhost,
      footprintW: entry.footprintW,
      footprintD: entry.footprintD,
      builtAt: Math.round(state.economy.totalPlaySeconds),
      worldCode: activeCode,
    };

    const nextBuildings = [...state.world.buildings, newBuilding];
    const playerBuiltCount = nextBuildings.filter((b) => !b.isGhost).length - 3;

    set((s) => ({
      world: {
        ...s.world,
        buildings: nextBuildings,
        worldNonce: nonce,
        selectedBuildingId: isGhost ? s.world.selectedBuildingId : newBuilding.id,
        placementCatalogId: null,
        placementType: null,
      },
      economy: {
        ...s.economy,
        resources: nextResources,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('BUILDING_PLACED', {
      worldCode: activeCode,
      buildingId: newBuilding.id,
      x: newBuilding.x,
      z: newBuilding.z,
      footprintRadius: buildingFootprintRadius(newBuilding),
      footprintW: entry.footprintW,
      footprintD: entry.footprintD,
    });
    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    get().ui.pushToast(
      isGhost ? `${entry.name} · ${MICROCOPY.notices.ghostPlaced}` : `${entry.name} anchored`,
      'success',
    );

    if (!isGhost) {
      if (playerBuiltCount >= 1) {
        get().meta.unlockTab('craft', MICROCOPY.notices.unlockedCraft);
        get().meta.unlockTab('refiner', MICROCOPY.notices.unlockedRefiner);
        get().meta.unlockTab('tools', MICROCOPY.notices.unlockedTools);
      }
      if (playerBuiltCount >= 2 || entry.domainId === 'starports_fleets') {
        get().meta.unlockTab('fleet', MICROCOPY.notices.unlockedFleet);
        get().meta.unlockTab('hangar', MICROCOPY.notices.unlockedHangar);
        get().meta.unlockTab('economy', MICROCOPY.notices.unlockedEconomy);
      }
      if (playerBuiltCount >= 3 || entry.id === 'orbital_launch_pad') {
        get().meta.unlockTab('sprint', MICROCOPY.notices.unlockedSprint);
        get().meta.unlockTab('market', MICROCOPY.notices.unlockedMarket);
      }
    }

    simBus.emit('scene:invalidate');
    return true;
  },

  quickPlaceCatalogBuilding: (catalogId, asGhost = false) => {
    const state = get();
    const entry = getCatalogEntry(catalogId);
    if (!entry) return false;
    const anchor = state.world.cameraFocusWorld;
    const spot = findNearestClearCatalogSpot(
      entry,
      state.world.buildings,
      state.world.activePortalCode,
      anchor.x,
      anchor.z,
    );
    if (!spot) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }
    const ok = state.world.placeCatalogBuildingAt(spot.x, spot.z, catalogId, asGhost);
    if (ok) {
      state.ui.closeDrawer();
    }
    return ok;
  },

  placeActiveStampAt: (x, z, stampIdOverride) => {
    const state = get();
    const stampId = stampIdOverride ?? state.world.activeStampId;
    if (!stampId) return false;

    const allStamps = getAllDistrictStamps(state.world.savedDistrictStamps);
    const stamp = allStamps.find((st) => st.id === stampId);
    if (!stamp || stamp.items.length === 0) return false;

    const activeCode = state.world.activePortalCode;
    const placements = expandStampWorldPlacements(
      stamp,
      x,
      z,
      state.world.stampRotQuarter,
    );

    let nonce = state.world.worldNonce;
    const workingBuildings = [...state.world.buildings];
    const added: PlacedBuilding[] = [];

    for (const p of placements) {
      const entry = getCatalogEntry(p.catalogId);
      if (!entry) continue;
      const check = canPlaceCatalogBuildingAt(
        entry,
        p.worldX,
        p.worldZ,
        workingBuildings,
        activeCode,
        true,
      );
      if (
        !check.ok ||
        isTileBlockedByLandmark(
          p.worldX,
          p.worldZ,
          Math.max(entry.footprintW, entry.footprintD) * 0.85,
          state.meta.vaultAssets,
          activeCode,
        )
      ) {
        continue;
      }

      nonce += 1;
      const ghost: PlacedBuilding = {
        id: `stamp-${entry.id}-${nonce}`,
        type: CATALOG_DOMAINS[entry.domainId].legacyType,
        catalogId: entry.id,
        x: p.worldX,
        z: p.worldZ,
        rotationY: p.rotation,
        level: 1,
        paragonStage: 0,
        isGhost: true,
        footprintW: entry.footprintW,
        footprintD: entry.footprintD,
        builtAt: Math.round(state.economy.totalPlaySeconds),
        worldCode: activeCode,
      };
      workingBuildings.push(ghost);
      added.push(ghost);
    }

    if (added.length === 0) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }

    const undoEntry: TerraformUndoEntry = {
      kind: 'stamp',
      worldCode: activeCode,
      tool: 'none',
      changes: [],
      addedBuildings: added,
    };

    set((s) => ({
      world: {
        ...s.world,
        buildings: workingBuildings,
        worldNonce: nonce,
        activeStampId: null,
        undoStack: [...s.world.undoStack.slice(-(MAX_UNDO_STEPS - 1)), undoEntry],
        redoStack: [],
      },
    }));

    for (const b of added) {
      simBus.emit('BUILDING_PLACED', {
        worldCode: activeCode,
        buildingId: b.id,
        x: b.x,
        z: b.z,
        footprintRadius: buildingFootprintRadius(b),
        footprintW: b.footprintW,
        footprintD: b.footprintD,
      });
    }

    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    get().ui.pushToast(`${stamp.name} · ${added.length} ghosts placed`, 'success');
    simBus.emit('scene:invalidate');
    return true;
  },

  quickDropStamp: (stampId) => {
    const state = get();
    const anchor = state.world.cameraFocusWorld;
    // Try clear rings around focus so stamp drops neatly even in crowded bases
    for (let ring = 0; ring <= 4; ring++) {
      const r = ring === 0 ? 12 : 12 + ring * 6;
      const angle = ring * 1.15 + 0.4;
      const x = anchor.x + Math.cos(angle) * r;
      const z = anchor.z + Math.sin(angle) * r;
      if (state.world.placeActiveStampAt(x, z, stampId)) {
        state.ui.closeDrawer();
        return true;
      }
    }
    return false;
  },

  buildAllGhosts: () => {
    const state = get();
    const activeCode = state.world.activePortalCode;
    const ghosts = state.world.buildings.filter((b) => b.worldCode === activeCode && b.isGhost);
    if (ghosts.length === 0) return 0;

    let resources = { ...state.economy.resources };
    const builtIds = new Set<string>();
    const existingCounts = new Map<string, number>();

    for (const b of state.world.buildings) {
      if (!b.isGhost && b.catalogId) {
        existingCounts.set(b.catalogId, (existingCounts.get(b.catalogId) ?? 0) + 1);
      }
    }

    for (const g of ghosts) {
      const entry = resolveBuildingCatalogEntry(g);
      const count = existingCounts.get(entry.id) ?? 0;
      const cost = getCatalogPlacementCost(entry, count);
      const after = spendResources(resources, cost);
      if (after) {
        resources = after;
        builtIds.add(g.id);
        existingCounts.set(entry.id, count + 1);
      }
    }

    if (builtIds.size === 0) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.noGhostsAffordable, 'warning');
      return 0;
    }

    set((s) => ({
      world: {
        ...s.world,
        buildings: s.world.buildings.map((b) =>
          builtIds.has(b.id) ? { ...b, isGhost: false } : b,
        ),
      },
      economy: {
        ...s.economy,
        resources,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    get().ui.pushToast(`${builtIds.size} ${MICROCOPY.notices.ghostsBuilt}`, 'success');
    simBus.emit('scene:invalidate');
    return builtIds.size;
  },

  startMoveBuilding: (id) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((s) => ({
      world: {
        ...s.world,
        movingBuildingId: id,
        placementType: null,
        placementCatalogId: null,
        activeStampId: null,
        flattenMode: false,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  moveBuildingTo: (id, x, z) => {
    const state = get();
    const target = state.world.buildings.find((b) => b.id === id);
    if (!target) return false;

    const entry = resolveBuildingCatalogEntry(target);
    const activeCode = state.world.activePortalCode;
    const check = canPlaceCatalogBuildingAt(
      entry,
      x,
      z,
      state.world.buildings,
      activeCode,
      true,
      id,
    );
    const blockedByArtifact = isTileBlockedByLandmark(
      x,
      z,
      Math.max(entry.footprintW, entry.footprintD) * 0.85,
      state.meta.vaultAssets,
      activeCode,
    );
    if (!check.ok || blockedByArtifact) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.tooClose, 'warning');
      return false;
    }

    const nextX = Number(x.toFixed(2));
    const nextZ = Number(z.toFixed(2));
    set((s) => ({
      world: {
        ...s.world,
        buildings: s.world.buildings.map((b) =>
          b.id === id ? { ...b, x: nextX, z: nextZ } : b,
        ),
        movingBuildingId: null,
        selectedBuildingId: id,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('BUILDING_MOVED', {
      worldCode: activeCode,
      buildingId: id,
      x: nextX,
      z: nextZ,
      footprintRadius: buildingFootprintRadius(target),
      footprintW: target.footprintW ?? entry.footprintW,
      footprintD: target.footprintD ?? entry.footprintD,
    });
    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    get().ui.pushToast(MICROCOPY.notices.moved, 'success');
    simBus.emit('scene:invalidate');
    return true;
  },

  upgradeSelectedBuilding: (id) => {
    const state = get();
    const target = state.world.buildings.find((b) => b.id === id);
    if (!target || target.isGhost) return false;
    const cost = getUpgradeCost(target);
    const remaining = spendResources(state.economy.resources, cost);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const entry = resolveBuildingCatalogEntry(target);
    const nextLevel = target.level + 1;
    set((s) => ({
      world: {
        ...s.world,
        buildings: s.world.buildings.map((b) =>
          b.id === id ? { ...b, level: nextLevel } : b,
        ),
      },
      economy: {
        ...s.economy,
        resources: remaining,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('FLOATING_POP', {
      kind: 'surge',
      amountText: `Lv${nextLevel}`,
      x: target.x,
      y: 3.4,
      z: target.z,
    });
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    const stage = computeBuildingVisualStage(nextLevel, target.paragonStage ?? 0);
    get().ui.pushToast(
      `${entry.name} · Lv ${nextLevel} (Stage ${stage}/5)`,
      'success',
    );
    simBus.emit('scene:invalidate');
    return true;
  },

  bulkUpgradeBuilding: (id, mode) => {
    const state = get();
    const target = state.world.buildings.find((b) => b.id === id);
    if (!target || target.isGhost) return false;
    const plan = getBulkUpgradePlan(target, mode, state.economy.resources);
    if (!plan.affordable) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }
    const remaining = spendResources(state.economy.resources, plan.cost);
    if (!remaining) return false;

    const entry = resolveBuildingCatalogEntry(target);
    set((s) => ({
      world: {
        ...s.world,
        buildings: s.world.buildings.map((b) =>
          b.id === id ? { ...b, level: plan.targetLevel } : b,
        ),
      },
      economy: {
        ...s.economy,
        resources: remaining,
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    const stage = computeBuildingVisualStage(plan.targetLevel, target.paragonStage ?? 0);
    get().ui.pushToast(
      `${entry.name} upgraded +${plan.levels} → Lv ${plan.targetLevel} (Stage ${stage}/5)`,
      'success',
    );
    simBus.emit('scene:invalidate');
    return true;
  },

  forceSetBuildingLevel: (id, level) => {
    const state = get();
    const target = state.world.buildings.find((b) => b.id === id);
    if (!target) return false;
    const safeLevel = Math.max(1, Math.floor(level));
    set((s) => ({
      world: {
        ...s.world,
        buildings: s.world.buildings.map((b) =>
          b.id === id ? { ...b, level: safeLevel, isGhost: false } : b,
        ),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    simBus.emit('scene:invalidate');
    return true;
  },

  dismantleBuilding: (id) => {
    const state = get();
    const target = state.world.buildings.find((b) => b.id === id);
    if (!target || target.id === 'spire-origin') return false;

    const salvage: Partial<Record<'regolith' | 'alloy' | 'energy' | 'biogel' | 'starlight', number>> = {};
    if (!target.isGhost) {
      const entry = resolveBuildingCatalogEntry(target);
      const baseCost = getCatalogPlacementCost(entry, 0);
      for (const [k, v] of Object.entries(baseCost)) {
        if (typeof v === 'number') {
          salvage[k as 'regolith' | 'alloy' | 'energy' | 'biogel' | 'starlight'] = Math.round(v * 0.5);
        }
      }
    }

    set((s) => ({
      world: {
        ...s.world,
        buildings: s.world.buildings.filter((b) => b.id !== id),
        selectedBuildingId: null,
        movingBuildingId: s.world.movingBuildingId === id ? null : s.world.movingBuildingId,
      },
      economy: {
        ...s.economy,
        resources: addResources(s.economy.resources, salvage),
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('BUILDING_REMOVED', {
      worldCode: target.worldCode ?? state.world.activePortalCode,
      buildingId: target.id,
      x: target.x,
      z: target.z,
    });
    simBus.emit('audio:cue', { kind: 'click' });
    get().ui.pushToast(MICROCOPY.notices.dismantled, 'neutral');
    simBus.emit('scene:invalidate');
    return true;
  },

  toggleFavoriteCatalog: (catalogId) => {
    set((s) => {
      const exists = s.world.favoriteCatalogIds.includes(catalogId);
      return {
        world: {
          ...s.world,
          favoriteCatalogIds: exists
            ? s.world.favoriteCatalogIds.filter((id) => id !== catalogId)
            : [...s.world.favoriteCatalogIds, catalogId],
        },
      };
    });
    simBus.emit('audio:cue', { kind: 'click' });
  },

  saveAreaAsStamp: (anchorBuildingId, customName) => {
    const state = get();
    const anchor = state.world.buildings.find((b) => b.id === anchorBuildingId);
    if (!anchor) return null;
    const entry = resolveBuildingCatalogEntry(anchor);
    const stamp = captureAreaAsStamp(
      customName ?? `${entry.name.split(' ')[0]} cluster`,
      anchor,
      state.world.buildings,
      state.world.activePortalCode,
      6,
    );
    if (stamp.items.length === 0) return null;

    set((s) => ({
      world: {
        ...s.world,
        savedDistrictStamps: [...s.world.savedDistrictStamps.slice(-11), stamp],
      },
    }));
    simBus.emit('audio:cue', { kind: 'craft' });
    state.ui.pushToast(`${MICROCOPY.notices.stampSaved} (${stamp.items.length} units)`, 'success');
    return stamp;
  },

  setHeatmapMode: (mode) => {
    simBus.emit('audio:cue', { kind: 'click' });
    set((s) => ({
      world: {
        ...s.world,
        activeHeatmap: s.world.activeHeatmap === mode ? 'none' : mode,
      },
    }));
    simBus.emit('scene:invalidate');
  },

  flattenTerrainAt: (x, z) => {
    const state = get();
    const applied = state.world.applyTerraformStroke(x, z, 'flatten');
    if (!applied) return;

    const targetY = groundHeightAt(x, z, state.world.seed, state.world.flattenedPads);
    const nonce = state.world.worldNonce + 1;
    const pad: FlattenedPad = {
      id: `pad-${nonce}`,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      radius: 4.5,
      targetY: Number(Math.max(-0.4, Math.min(2.2, targetY)).toFixed(2)),
    };

    set((s) => ({
      world: {
        ...s.world,
        flattenedPads: [...s.world.flattenedPads.slice(-11), pad],
        worldNonce: nonce,
      },
    }));
  },

  applyTerraformStroke: (worldX, worldZ, toolOverride) => {
    const state = get();
    const tool: TerraformTool =
      toolOverride ??
      (state.settings.settings.activeTerraformTool !== 'none'
        ? state.settings.settings.activeTerraformTool
        : state.world.flattenMode
          ? 'flatten'
          : 'none');

    if (tool === 'none') return false;

    const brushRadius = state.settings.settings.terraformBrushRadius;
    const { tileX: centerTileX, tileZ: centerTileZ } = worldToTile(worldX, worldZ);
    const activeCode = state.world.activePortalCode;

    for (let dz = -brushRadius; dz <= brushRadius; dz++) {
      for (let dx = -brushRadius; dx <= brushRadius; dx++) {
        if (
          isTileOccupiedByBuilding(
            centerTileX + dx,
            centerTileZ + dz,
            state.world.buildings,
            activeCode,
          )
        ) {
          simBus.emit('audio:cue', { kind: 'error' });
          triggerHaptic('warning');
          state.ui.pushToast(MICROCOPY.notices.clearBuildingFirst, 'warning');
          return false;
        }
      }
    }

    const activeTool = state.fleet.multiTools.find(
      (t) => t.id === state.fleet.activeMultiToolId,
    );
    const terraEff = computeActiveMultiToolBonuses(activeTool).terraformEfficiency;
    const rawChargeCost =
      tool === 'restore' ? 0 : (brushRadius === 0 ? 3 : brushRadius === 1 ? 6 : 11);
    const chargeCost = rawChargeCost === 0 ? 0 : Number((rawChargeCost / terraEff).toFixed(2));
    if (chargeCost > 0 && state.world.survival.terraCharge < chargeCost) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.lowTerraCharge, 'warning');
      return false;
    }

    const profile = resolvePlanetProfile(activeCode);
    const centerSample = sampleWorldSurface(centerTileX * TILE_SIZE, centerTileZ * TILE_SIZE, profile);
    const targetFlattenY = Math.max(0.35, centerSample.height);

    const nextDeltas = new Map<string, Map<number, TileDelta>>();
    for (const [k, v] of state.world.chunkDeltas.entries()) {
      nextDeltas.set(k, new Map(v));
    }

    const touchedChunks = new Set<string>();
    const changes: TerraformTileChange[] = [];

    for (let dz = -brushRadius; dz <= brushRadius; dz++) {
      for (let dx = -brushRadius; dx <= brushRadius; dx++) {
        const tx = centerTileX + dx;
        const tz = centerTileZ + dz;
        const loc = tileToChunkLocal(tx, tz);
        const cKey = chunkKey(loc.chunkX, loc.chunkZ);

        let chunkMap = nextDeltas.get(cKey);
        const before = chunkMap?.get(loc.localIdx) ?? null;

        const rawHeight = sampleWorldSurface(tx * TILE_SIZE, tz * TILE_SIZE, profile, 0).height;
        const currentDeltaMm = before ? before.deltaY_mm : 0;

        let nextDelta: TileDelta | null = null;
        if (tool === 'restore') {
          nextDelta = null;
        } else if (tool === 'flatten') {
          const desiredMm = Math.round((targetFlattenY - rawHeight) * 1000);
          nextDelta = {
            deltaY_mm: Math.max(-14000, Math.min(14000, desiredMm)),
            paintId: 1 as TilePaintId,
          };
        } else if (tool === 'raise') {
          nextDelta = {
            deltaY_mm: Math.min(14000, currentDeltaMm + 1100),
            paintId: 3 as TilePaintId,
          };
        } else if (tool === 'lower') {
          nextDelta = {
            deltaY_mm: Math.max(-14000, currentDeltaMm - 1100),
            paintId: (before?.paintId ?? 0) as TilePaintId,
          };
        } else if (tool === 'canal') {
          const desiredMm = Math.round((-1.25 - rawHeight) * 1000);
          nextDelta = {
            deltaY_mm: Math.max(-14000, Math.min(14000, desiredMm)),
            paintId: 2 as TilePaintId,
          };
        }

        if (nextDelta && nextDelta.deltaY_mm === 0 && nextDelta.paintId === 0) {
          nextDelta = null;
        }

        if (!chunkMap && nextDelta) {
          chunkMap = new Map<number, TileDelta>();
          nextDeltas.set(cKey, chunkMap);
        }

        if (chunkMap) {
          if (nextDelta) {
            chunkMap.set(loc.localIdx, nextDelta);
          } else {
            chunkMap.delete(loc.localIdx);
            if (chunkMap.size === 0) {
              nextDeltas.delete(cKey);
            }
          }
        }

        touchedChunks.add(cKey);
        changes.push({
          tileX: tx,
          tileZ: tz,
          before: before ? { ...before } : null,
          after: nextDelta ? { ...nextDelta } : null,
        });
      }
    }

    for (const cKey of touchedChunks) {
      const [cxStr, czStr] = cKey.split(',');
      const cx = Number(cxStr);
      const cz = Number(czStr);
      const map = nextDeltas.get(cKey) ?? new Map<number, TileDelta>();
      void saveChunkDeltaMap(activeCode, cx, cz, map);
    }

    setActiveSurfaceContext(profile, makeDeltaLookup(nextDeltas));
    const nextCanals = countCarvedCanals(nextDeltas);

    const nextUndo: TerraformUndoEntry[] = [
      ...state.world.undoStack.slice(-(MAX_UNDO_STEPS - 1)),
      { kind: 'terraform', worldCode: activeCode, tool, changes },
    ];

    set((s) => ({
      world: {
        ...s.world,
        chunkDeltas: nextDeltas,
        chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        carvedCanalCount: nextCanals,
        undoStack: nextUndo,
        redoStack: [],
        survival: {
          ...s.world.survival,
          terraCharge: Math.max(0, Number((s.world.survival.terraCharge - chargeCost).toFixed(2))),
        },
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('TILE_TERRAFORMED', {
      worldCode: activeCode,
      tool,
      tileX: centerTileX,
      tileZ: centerTileZ,
      affectedCount: changes.length,
    });
    simBus.emit('audio:cue', { kind: 'flatten' });
    triggerHaptic('confirm');
    simBus.emit('scene:invalidate');
    return true;
  },

  undoTerraform: () => {
    const state = get();
    const stack = state.world.undoStack;
    if (stack.length === 0) return false;
    const entry = stack[stack.length - 1]!;
    if (entry.worldCode !== state.world.activePortalCode) return false;

    // Atomic 1-step Undo for District Stamp drops
    if (entry.kind === 'stamp' && entry.addedBuildings && entry.addedBuildings.length > 0) {
      const removeIds = new Set(entry.addedBuildings.map((b) => b.id));
      set((s) => ({
        world: {
          ...s.world,
          buildings: s.world.buildings.filter((b) => !removeIds.has(b.id)),
          undoStack: s.world.undoStack.slice(0, -1),
          redoStack: [...s.world.redoStack.slice(-(MAX_UNDO_STEPS - 1)), entry],
        },
      }));
      get().economy.recomputeRates();
      simBus.emit('audio:cue', { kind: 'click' });
      simBus.emit('scene:invalidate');
      return true;
    }

    const nextDeltas = new Map<string, Map<number, TileDelta>>();
    for (const [k, v] of state.world.chunkDeltas.entries()) {
      nextDeltas.set(k, new Map(v));
    }

    const touchedChunks = new Set<string>();
    for (const ch of entry.changes) {
      const loc = tileToChunkLocal(ch.tileX, ch.tileZ);
      const cKey = chunkKey(loc.chunkX, loc.chunkZ);
      touchedChunks.add(cKey);
      let chunkMap = nextDeltas.get(cKey);
      if (ch.before) {
        if (!chunkMap) {
          chunkMap = new Map<number, TileDelta>();
          nextDeltas.set(cKey, chunkMap);
        }
        chunkMap.set(loc.localIdx, { ...ch.before });
      } else if (chunkMap) {
        chunkMap.delete(loc.localIdx);
        if (chunkMap.size === 0) nextDeltas.delete(cKey);
      }
    }

    for (const cKey of touchedChunks) {
      const [cxStr, czStr] = cKey.split(',');
      void saveChunkDeltaMap(
        entry.worldCode,
        Number(cxStr),
        Number(czStr),
        nextDeltas.get(cKey) ?? new Map<number, TileDelta>(),
      );
    }

    const profile = resolvePlanetProfile(entry.worldCode);
    setActiveSurfaceContext(profile, makeDeltaLookup(nextDeltas));

    set((s) => ({
      world: {
        ...s.world,
        chunkDeltas: nextDeltas,
        chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        carvedCanalCount: countCarvedCanals(nextDeltas),
        undoStack: s.world.undoStack.slice(0, -1),
        redoStack: [...s.world.redoStack.slice(-(MAX_UNDO_STEPS - 1)), entry],
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
    return true;
  },

  redoTerraform: () => {
    const state = get();
    const stack = state.world.redoStack;
    if (stack.length === 0) return false;
    const entry = stack[stack.length - 1]!;
    if (entry.worldCode !== state.world.activePortalCode) return false;

    if (entry.kind === 'stamp' && entry.addedBuildings && entry.addedBuildings.length > 0) {
      const existingIds = new Set(state.world.buildings.map((b) => b.id));
      const toRestore = entry.addedBuildings.filter((b) => !existingIds.has(b.id));
      set((s) => ({
        world: {
          ...s.world,
          buildings: [...s.world.buildings, ...toRestore],
          undoStack: [...s.world.undoStack.slice(-(MAX_UNDO_STEPS - 1)), entry],
          redoStack: s.world.redoStack.slice(0, -1),
        },
      }));
      get().economy.recomputeRates();
      simBus.emit('audio:cue', { kind: 'click' });
      simBus.emit('scene:invalidate');
      return true;
    }

    const nextDeltas = new Map<string, Map<number, TileDelta>>();
    for (const [k, v] of state.world.chunkDeltas.entries()) {
      nextDeltas.set(k, new Map(v));
    }

    const touchedChunks = new Set<string>();
    for (const ch of entry.changes) {
      const loc = tileToChunkLocal(ch.tileX, ch.tileZ);
      const cKey = chunkKey(loc.chunkX, loc.chunkZ);
      touchedChunks.add(cKey);
      let chunkMap = nextDeltas.get(cKey);
      if (ch.after) {
        if (!chunkMap) {
          chunkMap = new Map<number, TileDelta>();
          nextDeltas.set(cKey, chunkMap);
        }
        chunkMap.set(loc.localIdx, { ...ch.after });
      } else if (chunkMap) {
        chunkMap.delete(loc.localIdx);
        if (chunkMap.size === 0) nextDeltas.delete(cKey);
      }
    }

    for (const cKey of touchedChunks) {
      const [cxStr, czStr] = cKey.split(',');
      void saveChunkDeltaMap(
        entry.worldCode,
        Number(cxStr),
        Number(czStr),
        nextDeltas.get(cKey) ?? new Map<number, TileDelta>(),
      );
    }

    const profile = resolvePlanetProfile(entry.worldCode);
    setActiveSurfaceContext(profile, makeDeltaLookup(nextDeltas));

    set((s) => ({
      world: {
        ...s.world,
        chunkDeltas: nextDeltas,
        chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        carvedCanalCount: countCarvedCanals(nextDeltas),
        undoStack: [...s.world.undoStack.slice(-(MAX_UNDO_STEPS - 1)), entry],
        redoStack: s.world.redoStack.slice(0, -1),
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
    return true;
  },

  warpToWorld: async (portalCode, customLabel) => {
    const decoded = decodePortalCode(portalCode);
    if (!decoded.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      get().ui.pushToast(MICROCOPY.universe.checksumInvalid, 'warning');
      return false;
    }

    const normalizedCode = decoded.canonicalCode;
    const profile = resolvePlanetProfile(normalizedCode);
    const loadedDeltas = await loadWorldChunkDeltas(normalizedCode);

    setActiveSurfaceContext(profile, makeDeltaLookup(loadedDeltas));
    const canalCount = countCarvedCanals(loadedDeltas);

    set((s) => ({
      world: {
        ...s.world,
        activePortalCode: normalizedCode,
        seed: normalizedCode,
        colonyName: customLabel ?? profile.planetName,
        originTileX: 0,
        originTileZ: 0,
        cameraFocusWorld: { x: 0, z: 0 },
        weatherState: 'clear',
        weatherTimerSec: 165,
        stormWarningSec: 0,
        hazardIntensity: 0,
        chunkDeltas: loadedDeltas,
        chunkDeltaVersion: s.world.chunkDeltaVersion + 1,
        carvedCanalCount: canalCount,
        undoStack: [],
        redoStack: [],
        placementType: null,
        placementCatalogId: null,
        activeStampId: null,
        movingBuildingId: null,
        flattenMode: false,
        selectedBuildingId: null,
      },
      ui: {
        ...s.ui,
        activeDrawer: 'none',
      },
    }));

    get().economy.recomputeRates();
    simBus.emit('WORLD_WARPED', {
      portalCode: normalizedCode,
      archetypeId: profile.archetype.id,
      planetName: profile.planetName,
    });
    simBus.emit('audio:cue', { kind: 'warp_engage' });
    triggerHaptic('confirm');
    get().ui.pushToast(`${MICROCOPY.notices.warpedWorld} · ${profile.planetName}`, 'success');
    simBus.emit('scene:invalidate');
    return true;
  },

  toggleBookmarkWorld: (portalCode, label, archetypeId) => {
    const state = get();
    const exists = state.world.bookmarkedWorlds.some((b) => b.portalCode === portalCode);
    const nextList = exists
      ? state.world.bookmarkedWorlds.filter((b) => b.portalCode !== portalCode)
      : [
          ...state.world.bookmarkedWorlds,
          { portalCode, label: label.slice(0, 40), archetypeId },
        ];

    set((s) => ({
      world: {
        ...s.world,
        bookmarkedWorlds: nextList,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    state.ui.pushToast(
      exists ? MICROCOPY.notices.unbookmarked : MICROCOPY.notices.bookmarked,
      exists ? 'neutral' : 'success',
    );
  },

  rebaseOrigin: (nextOriginTileX, nextOriginTileZ, shiftLocalX, shiftLocalZ) => {
    set((s) => ({
      world: {
        ...s.world,
        originTileX: nextOriginTileX,
        originTileZ: nextOriginTileZ,
      },
    }));
    simBus.emit('ORIGIN_REBASED', {
      originTileX: nextOriginTileX,
      originTileZ: nextOriginTileZ,
      shiftLocalX,
      shiftLocalZ,
    });
    simBus.emit('scene:invalidate');
  },

  setCameraFocusWorld: (x, z) => {
    const prev = get().world.cameraFocusWorld;
    if (Math.hypot(prev.x - x, prev.z - z) < 0.25) return;
    set((s) => ({
      world: {
        ...s.world,
        cameraFocusWorld: { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) },
      },
    }));
  },

  triggerStormNow: () => {
    const profile = resolvePlanetProfile(get().world.activePortalCode);
    const tierPeak =
      profile.archetype.hazardTier === 'Extreme'
        ? 0.96
        : profile.archetype.hazardTier === 'Severe'
          ? 0.78
          : profile.archetype.hazardTier === 'Moderate'
            ? 0.65
            : 0.52;
    set((s) => ({
      world: {
        ...s.world,
        weatherState: 'storm',
        weatherTimerSec: 45,
        stormWarningSec: 0,
        hazardIntensity: tierPeak,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('WEATHER_CHANGED', {
      weatherState: 'storm',
      hazardIntensity: tierPeak,
      stormWarningSec: 0,
    });
    simBus.emit('audio:cue', { kind: 'sprint_start' });
    simBus.emit('scene:invalidate');
  },

  clearWeatherNow: () => {
    set((s) => ({
      world: {
        ...s.world,
        weatherState: 'clear',
        weatherTimerSec: 180,
        stormWarningSec: 0,
        hazardIntensity: 0,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('WEATHER_CHANGED', {
      weatherState: 'clear',
      hazardIntensity: 0,
      stormWarningSec: 0,
    });
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  rollNewSeed: () => {
    const nextNonce = get().world.worldNonce + 7;
    const nextPortal = generateRandomPortalCode(createSeededRng(`simsim-roll-${nextNonce}`));
    set((s) => ({
      world: {
        ...s.world,
        worldNonce: nextNonce,
      },
    }));
    void get().world.warpToWorld(nextPortal);
  },
});

export { CHUNK_TILES };
