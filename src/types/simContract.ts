import { z } from 'zod';
import {
  createStarterMaterialStock,
  mergeMaterialRecord,
} from '../data/materialMatrix';

export const CURRENT_SCHEMA_VERSION = 14;
export const SAVE_SCHEMA_VERSION = 14;
export const STARTER_PORTAL_CODE = 'SIM-0202-MZWR-0XM0-1QH2-20X7';

export const ResourceIdSchema = z.enum([
  'regolith',
  'alloy',
  'energy',
  'biogel',
  'starlight',
]);
export type ResourceId = z.infer<typeof ResourceIdSchema>;

export const BuildingTypeSchema = z.enum([
  'command_spire',
  'solar_collector',
  'ore_extractor',
  'bio_dome',
  'alloy_foundry',
  'drone_hangar',
  'launch_pad',
]);
export type BuildingType = z.infer<typeof BuildingTypeSchema>;

export const CraftRecipeIdSchema = z.enum([
  'smelt_alloy',
  'refine_cell',
  'brew_biogel',
  'forge_starcore',
]);
export type CraftRecipeId = z.infer<typeof CraftRecipeIdSchema>;

export const InRunUpgradeIdSchema = z.enum([
  'overclock_extractors',
  'solar_amplifiers',
  'drone_afterburners',
  'foundry_catalyst',
]);
export type InRunUpgradeId = z.infer<typeof InRunUpgradeIdSchema>;

export const MetaRelicIdSchema = z.enum([
  'orbital_blueprint',
  'cryo_capacitor',
  'swarm_coordination',
  'stellar_compass',
]);
export type MetaRelicId = z.infer<typeof MetaRelicIdSchema>;

export const DrawerTabSchema = z.enum([
  'none',
  'build',
  'terraform',
  'craft',
  'refiner',
  'economy',
  'market',
  'fleet',
  'hangar',
  'tools',
  'sprint',
  'meta',
  'constellation',
  'starmap',
  'portal',
  'atlas',
  'search',
  'vault',
  'notes',
  'music',
  'legal',
  'saves',
  'settings',
  'qa',
]);
export type DrawerTab = z.infer<typeof DrawerTabSchema>;

export const GamePhaseSchema = z.enum([
  'title',
  'playing',
  'paused',
  'sprint_summary',
]);
export type GamePhase = z.infer<typeof GamePhaseSchema>;

export const TerraformToolSchema = z.enum([
  'none',
  'flatten',
  'raise',
  'lower',
  'canal',
  'restore',
]);
export type TerraformTool = z.infer<typeof TerraformToolSchema>;

export const TerraformBrushRadiusSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
]);
export type TerraformBrushRadius = z.infer<typeof TerraformBrushRadiusSchema>;

export const WeatherStateSchema = z.enum([
  'clear',
  'gathering',
  'storm',
  'clearing',
]);
export type WeatherState = z.infer<typeof WeatherStateSchema>;

export const BookmarkedWorldSchema = z.object({
  portalCode: z.string(),
  label: z.string().max(40),
  archetypeId: z.string(),
});
export type BookmarkedWorld = z.infer<typeof BookmarkedWorldSchema>;

export interface PortalCoords {
  galaxy: number;
  sectorX: number;
  sectorY: number;
  sectorZ: number;
  systemIdx: number;
  planetIdx: number;
  tileX: number;
  tileZ: number;
}

export const PlacedBuildingSchema = z.object({
  id: z.string(),
  type: BuildingTypeSchema,
  catalogId: z.string().optional(),
  x: z.number(),
  z: z.number(),
  rotationY: z.number(),
  level: z.number().int().min(1),
  paragonStage: z.number().int().min(0).max(5).optional(),
  isGhost: z.boolean().optional(),
  footprintW: z.number().int().min(1).max(4).optional(),
  footprintD: z.number().int().min(1).max(4).optional(),
  builtAt: z.number(),
  worldCode: z.string().default(STARTER_PORTAL_CODE),
});
export type PlacedBuilding = z.infer<typeof PlacedBuildingSchema>;

export const SavedDistrictStampItemSchema = z.object({
  catalogId: z.string(),
  relX: z.number().int(),
  relZ: z.number().int(),
  rotQuarter: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});

export const SavedDistrictStampSchema = z.object({
  id: z.string(),
  name: z.string().max(40),
  items: z.array(SavedDistrictStampItemSchema).min(1).max(24),
});
export type SavedDistrictStamp = z.infer<typeof SavedDistrictStampSchema>;

export const GearGradeSchema = z.enum(['C', 'B', 'A', 'S', 'X']);
export type GearGrade = z.infer<typeof GearGradeSchema>;

export const TechGridSlotSchema = z.object({
  slotIdx: z.number().int().min(0).max(35),
  supercharged: z.boolean(),
  moduleId: z.string().nullable(),
});
export type TechGridSlot = z.infer<typeof TechGridSlotSchema>;

export const MultiToolArchetypeSchema = z.enum([
  'pistol',
  'rifle',
  'experimental',
  'alien',
  'sentinel',
  'royal_staff',
]);
export type MultiToolArchetype = z.infer<typeof MultiToolArchetypeSchema>;

export const MultiToolModeSchema = z.enum([
  'mining',
  'sculptor',
  'visor',
  'defense',
  'builder',
  'extractor',
]);
export type MultiToolMode = z.infer<typeof MultiToolModeSchema>;

export const MultiToolInstanceSchema = z.object({
  id: z.string(),
  name: z.string().max(48),
  archetype: MultiToolArchetypeSchema,
  grade: GearGradeSchema,
  seed: z.number().int(),
  gridCols: z.number().int().min(3).max(6),
  gridRows: z.number().int().min(2).max(6),
  slots: z.array(TechGridSlotSchema),
});
export type MultiToolInstance = z.infer<typeof MultiToolInstanceSchema>;

export const StarshipClassSchema = z.enum([
  'fighter',
  'hauler',
  'explorer',
  'shuttle',
  'solar_sail',
  'exotic_living',
]);
export type StarshipClass = z.infer<typeof StarshipClassSchema>;

export const StarshipDnaSchema = z.object({
  shipClass: StarshipClassSchema,
  cockpitIdx: z.number().int().min(0).max(11),
  fuselageIdx: z.number().int().min(0).max(11),
  wingIdx: z.number().int().min(0).max(13),
  thrusterIdx: z.number().int().min(0).max(11),
  finIdx: z.number().int().min(0).max(9),
  paletteIdx: z.number().int().min(0).max(15),
});
export type StarshipDna = z.infer<typeof StarshipDnaSchema>;

export const StarshipInstanceSchema = z.object({
  id: z.string(),
  name: z.string().max(48),
  grade: GearGradeSchema,
  dna: StarshipDnaSchema,
  cargoBonus: z.number().min(0),
  warpRange: z.number().positive(),
  shieldPower: z.number().positive(),
  slots: z.array(TechGridSlotSchema),
});
export type StarshipInstance = z.infer<typeof StarshipInstanceSchema>;

export const CorvetteSlotTypeSchema = z.enum([
  'cockpit',
  'hab_bay',
  'reactor',
  'shield_core',
  'cargo_pod',
  'wing_left',
  'wing_right',
  'thruster',
]);
export type CorvetteSlotType = z.infer<typeof CorvetteSlotTypeSchema>;

export const CorvetteModuleSchema = z.object({
  slotType: CorvetteSlotTypeSchema,
  variantIdx: z.number().int().min(0).max(3),
  tintHex: z.string(),
});
export type CorvetteModule = z.infer<typeof CorvetteModuleSchema>;

export const CorvetteBuildSchema = z.object({
  name: z.string().max(48),
  modules: z.array(CorvetteModuleSchema),
  linkedStorageEnabled: z.boolean(),
});
export type CorvetteBuild = z.infer<typeof CorvetteBuildSchema>;

export const FrigateSpecialtySchema = z.enum([
  'combat',
  'exploration',
  'industrial',
  'trade',
  'support',
]);
export type FrigateSpecialty = z.infer<typeof FrigateSpecialtySchema>;

export const FrigateSchema = z.object({
  id: z.string(),
  name: z.string().max(48),
  specialty: FrigateSpecialtySchema,
  grade: z.enum(['C', 'B', 'A', 'S']),
  power: z.number().positive(),
  missionId: z.string().nullable(),
});
export type Frigate = z.infer<typeof FrigateSchema>;

export const FrigateExpeditionSchema = z.object({
  id: z.string(),
  title: z.string().max(64),
  specialty: FrigateSpecialtySchema,
  frigateIds: z.array(z.string()),
  startedAtMs: z.number(),
  durationSec: z.number().positive(),
  rewardCredits: z.number().nonnegative(),
  rewardMaterials: z.record(z.string(), z.number().nonnegative()),
  claimed: z.boolean(),
});
export type FrigateExpedition = z.infer<typeof FrigateExpeditionSchema>;

export const FreighterStateSchema = z.object({
  owned: z.boolean(),
  name: z.string().max(48),
  grade: z.enum(['C', 'B', 'A', 'S']),
  frigates: z.array(FrigateSchema).max(30),
  activeExpeditions: z.array(FrigateExpeditionSchema),
});
export type FreighterState = z.infer<typeof FreighterStateSchema>;

export const ExocraftIdSchema = z.enum([
  'roamer',
  'nomad',
  'colossus',
  'pilgrim',
  'nautilon',
]);
export type ExocraftId = z.infer<typeof ExocraftIdSchema>;

export const ExocraftPosSchema = z.object({
  worldCode: z.string(),
  worldX: z.number(),
  worldZ: z.number(),
  headingRad: z.number(),
});
export type ExocraftPos = z.infer<typeof ExocraftPosSchema>;

export const RefinerJobSchema = z.object({
  jobId: z.string(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  recipeId: z.string(),
  batchesTotal: z.number().int().min(1),
  batchesDone: z.number().int().min(0),
  progressSec: z.number().min(0),
  secPerBatch: z.number().positive(),
});
export type RefinerJob = z.infer<typeof RefinerJobSchema>;

export function createStarterMultiTool(): MultiToolInstance {
  const slots: TechGridSlot[] = Array.from({ length: 12 }, (_, idx) => ({
    slotIdx: idx,
    supercharged: idx === 1,
    moduleId: idx === 0 ? 'mining_beam_mk1' : idx === 1 ? 'mining_focus_lens' : null,
  }));
  return {
    id: 'mt-starter-pistol',
    name: 'Aurelia Precision Pistol',
    archetype: 'pistol',
    grade: 'C',
    seed: 104729,
    gridCols: 4,
    gridRows: 3,
    slots,
  };
}

export function createStarterStarship(): StarshipInstance {
  const slots: TechGridSlot[] = Array.from({ length: 12 }, (_, idx) => ({
    slotIdx: idx,
    supercharged: idx === 0,
    moduleId: idx === 0 ? 'pulse_drive_mk1' : idx === 1 ? 'shield_matrix_mk1' : null,
  }));
  return {
    id: 'ship-starter-explorer',
    name: 'Horizon Hopper Mk.I',
    grade: 'C',
    dna: {
      shipClass: 'explorer',
      cockpitIdx: 2,
      fuselageIdx: 4,
      wingIdx: 3,
      thrusterIdx: 1,
      finIdx: 2,
      paletteIdx: 0,
    },
    cargoBonus: 18,
    warpRange: 140,
    shieldPower: 110,
    slots,
  };
}

export function createStarterCorvette(): CorvetteBuild {
  return {
    name: 'Aurelia Starhopper',
    linkedStorageEnabled: true,
    modules: [
      { slotType: 'cockpit', variantIdx: 0, tintHex: '#38bdf8' },
      { slotType: 'hab_bay', variantIdx: 0, tintHex: '#e2e8f0' },
      { slotType: 'reactor', variantIdx: 0, tintHex: '#f59e0b' },
      { slotType: 'shield_core', variantIdx: 0, tintHex: '#60a5fa' },
      { slotType: 'cargo_pod', variantIdx: 0, tintHex: '#94a3b8' },
      { slotType: 'wing_left', variantIdx: 0, tintHex: '#38bdf8' },
      { slotType: 'wing_right', variantIdx: 0, tintHex: '#38bdf8' },
      { slotType: 'thruster', variantIdx: 0, tintHex: '#fb923c' },
    ],
  };
}

export function createStarterFreighter(): FreighterState {
  return {
    owned: true,
    name: 'CSN Aurelia Sovereign',
    grade: 'C',
    frigates: [
      {
        id: 'frig-starter-1',
        name: 'FSV Meridian Scout',
        specialty: 'exploration',
        grade: 'C',
        power: 34,
        missionId: null,
      },
      {
        id: 'frig-starter-2',
        name: 'FSV Vulcan Hauler',
        specialty: 'industrial',
        grade: 'C',
        power: 38,
        missionId: null,
      },
    ],
    activeExpeditions: [],
  };
}

export function createDefaultExocraftPos(worldCode = STARTER_PORTAL_CODE): ExocraftPos {
  return {
    worldCode,
    worldX: 8,
    worldZ: 8,
    headingRad: 0.4,
  };
}

export const CatalogAndFleetSliceSchema = z.object({
  verifiedCatalogCount: z.number().int().default(2090),
  catalogZeroCloneVerified: z.boolean().default(false),
  favoriteCatalogIds: z.array(z.string()).default([]),
  savedDistrictStamps: z.array(SavedDistrictStampSchema).default([]),
  materials: z.record(z.string(), z.number().nonnegative()).default(() => createStarterMaterialStock()),
  multiTools: z.array(MultiToolInstanceSchema).default(() => [createStarterMultiTool()]),
  activeMultiToolId: z.string().default('mt-starter-pistol'),
  activeToolMode: MultiToolModeSchema.default('mining'),
  starships: z.array(StarshipInstanceSchema).default(() => [createStarterStarship()]),
  activeStarshipId: z.string().default('ship-starter-explorer'),
  salvagedShipParts: z.record(z.string(), z.number().int().nonnegative()).default(() => ({
    cockpit_core: 2,
    fuselage_frame: 2,
    wing_assembly: 2,
    thruster_pack: 2,
  })),
  corvette: CorvetteBuildSchema.default(() => createStarterCorvette()),
  freighter: FreighterStateSchema.default(() => createStarterFreighter()),
  activeExocraft: ExocraftIdSchema.nullable().default('roamer'),
  exocraftPos: ExocraftPosSchema.default(() => createDefaultExocraftPos()),
  refinerQueues: z.array(RefinerJobSchema).max(3).default([]),
  unlockedRecipes: z.array(z.string()).default([]),
});
export type CatalogPersistState = z.infer<typeof CatalogAndFleetSliceSchema>;

export function createDefaultCatalogPersistState(): CatalogPersistState {
  return {
    verifiedCatalogCount: 2090,
    catalogZeroCloneVerified: true,
    favoriteCatalogIds: ['base_core', 'solar_array', 'portable_refiner', 'cryo_tower'],
    savedDistrictStamps: [],
    materials: createStarterMaterialStock(),
    multiTools: [createStarterMultiTool()],
    activeMultiToolId: 'mt-starter-pistol',
    activeToolMode: 'mining',
    starships: [createStarterStarship()],
    activeStarshipId: 'ship-starter-explorer',
    salvagedShipParts: {
      cockpit_core: 2,
      fuselage_frame: 2,
      wing_assembly: 2,
      thruster_pack: 2,
    },
    corvette: createStarterCorvette(),
    freighter: createStarterFreighter(),
    activeExocraft: 'roamer',
    exocraftPos: createDefaultExocraftPos(),
    refinerQueues: [],
    unlockedRecipes: [],
  };
}

export const FlattenedPadSchema = z.object({
  id: z.string(),
  x: z.number(),
  z: z.number(),
  radius: z.number().min(2).max(12),
  targetY: z.number(),
});
export type FlattenedPad = z.infer<typeof FlattenedPadSchema>;

export const CraftJobSchema = z.object({
  id: z.string(),
  recipeId: CraftRecipeIdSchema,
  durationSec: z.number().positive(),
  elapsedSec: z.number().min(0),
});
export type CraftJob = z.infer<typeof CraftJobSchema>;

export const DroneUnitSchema = z.object({
  id: z.string(),
  name: z.string(),
  speedTier: z.number().int().min(1),
  cargoTier: z.number().int().min(1),
  targetDepositIndex: z.number().int().min(0),
  phase: z.enum(['outbound', 'mining', 'returning']),
  progress: z.number().min(0).max(1),
});
export type DroneUnit = z.infer<typeof DroneUnitSchema>;

export const SprintAnomalyChoiceSchema = z.object({
  id: z.string(),
  label: z.string(),
  summary: z.string(),
  yieldMultiplierDelta: z.number(),
  powerMultiplierDelta: z.number(),
  instantQuotaBonus: z.number(),
});
export type SprintAnomalyChoice = z.infer<typeof SprintAnomalyChoiceSchema>;

export const ActiveSprintSchema = z.object({
  active: z.boolean(),
  sprintNumber: z.number().int().min(1),
  elapsedSec: z.number().min(0),
  durationSec: z.number().positive(),
  quotaTarget: z.number().positive(),
  quotaCurrent: z.number().min(0),
  yieldMultiplier: z.number().positive(),
  powerMultiplier: z.number().positive(),
  inRunUpgradeLevels: z.record(z.string(), z.number().int().min(0)),
  pendingAnomalyId: z.string().nullable(),
  resolvedAnomalies: z.number().int().min(0),
});
export type ActiveSprintState = z.infer<typeof ActiveSprintSchema>;

export const SprintSummarySchema = z.object({
  sprintNumber: z.number().int().min(1),
  succeeded: z.boolean(),
  quotaReached: z.number(),
  quotaTarget: z.number(),
  durationSec: z.number(),
  starlightEarned: z.number(),
  resolvedAnomalies: z.number(),
  upgradesPurchased: z.number(),
});
export type SprintSummary = z.infer<typeof SprintSummarySchema>;

export const UniverseSliceSchema = z.object({
  activePortalCode: z.string().default(STARTER_PORTAL_CODE),
  originTileX: z.number().int().default(0),
  originTileZ: z.number().int().default(0),
  bookmarkedWorlds: z.array(BookmarkedWorldSchema).default([]),
  weatherState: WeatherStateSchema.default('clear'),
  weatherTimerSec: z.number().nonnegative().default(180),
  stormWarningSec: z.number().nonnegative().default(0),
  hazardIntensity: z.number().min(0).max(1).default(0),
  weatherCycleCount: z.number().int().nonnegative().default(0),
});
export type UniversePersistState = z.infer<typeof UniverseSliceSchema>;

export const SurvivalStateSchema = z.object({
  lifeSupport: z.number().min(0).max(100).default(100),
  hazardShield: z.number().min(0).max(100).default(100),
  terraCharge: z.number().min(0).max(100).default(100),
  inSafeHabitat: z.boolean().default(true),
});
export type SurvivalState = z.infer<typeof SurvivalStateSchema>;

export const LightingMoodSchema = z.enum(['auto', 'daylight', 'golden', 'twilight']);
export type LightingMood = z.infer<typeof LightingMoodSchema>;

export const GraphicsQualityPresetSchema = z.enum(['ultra', 'balanced', 'battery']);
export type GraphicsQualityPreset = z.infer<typeof GraphicsQualityPresetSchema>;

export const CameraPresetSchema = z.enum(['diorama', 'street', 'overview']);
export type CameraPreset = z.infer<typeof CameraPresetSchema>;

export const ThemeModeSchema = z.enum(['dark', 'light']);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const ColorblindModeSchema = z.enum([
  'standard',
  'deuteranopia',
  'protanopia',
  'tritanopia',
]);
export type ColorblindMode = z.infer<typeof ColorblindModeSchema>;

export const TextScaleSchema = z.enum(['compact', 'default', 'large']);
export type TextScale = z.infer<typeof TextScaleSchema>;

export const SheetHeightModeSchema = z.enum(['peek', 'half', 'full']);
export type SheetHeightMode = z.infer<typeof SheetHeightModeSchema>;

export const SupportedLocaleSchema = z.enum(['en-US', 'en-GB', 'en-XA']);
export type SupportedLocale = z.infer<typeof SupportedLocaleSchema>;

export const KeybindingActionSchema = z.enum([
  'togglePause',
  'toggleVisor',
  'openSprint',
  'rotateLeft',
  'rotateRight',
  'toggleMute',
  'toggleFocusMode',
  'togglePhotoMode',
  'openBuild',
  'openSettings',
  'openShortcuts',
  'cycleSheetHeight',
  'tool1',
  'tool2',
  'tool3',
  'tool4',
  'tool5',
  'tool6',
]);
export type KeybindingAction = z.infer<typeof KeybindingActionSchema>;

export const DEFAULT_KEYBINDINGS: Record<KeybindingAction, string> = {
  togglePause: 'KeyP',
  toggleVisor: 'KeyV',
  openSprint: 'Space',
  rotateLeft: 'KeyQ',
  rotateRight: 'KeyE',
  toggleMute: 'KeyM',
  toggleFocusMode: 'KeyF',
  togglePhotoMode: 'KeyC',
  openBuild: 'KeyB',
  openSettings: 'Comma',
  openShortcuts: 'Slash',
  cycleSheetHeight: 'KeyH',
  tool1: 'Digit1',
  tool2: 'Digit2',
  tool3: 'Digit3',
  tool4: 'Digit4',
  tool5: 'Digit5',
  tool6: 'Digit6',
};

export const UiAndSettingsSliceSchema = z.object({
  muted: z.boolean().default(false),
  volume: z.number().min(0).max(1).default(0.65),
  reducedMotion: z.boolean().default(false),
  cameraSensitivity: z.number().min(0.4).max(2.0).default(1.0),
  showAllTabs: z.boolean().default(false),
  activeTerraformTool: TerraformToolSchema.default('none'),
  terraformBrushRadius: TerraformBrushRadiusSchema.default(1),
  lightingMood: LightingMoodSchema.default('auto'),
  qualityPreset: GraphicsQualityPresetSchema.default('balanced'),
  photoFovDeg: z.number().min(35).max(70).default(48),
  cameraPreset: CameraPresetSchema.default('diorama'),
  cameraShakeScale: z.number().min(0).max(1.5).default(1.0),
  hitStopEnabled: z.boolean().default(true),
  rarityBeamsEnabled: z.boolean().default(true),
  contactShadowsEnabled: z.boolean().default(true),
  showFloatingNumbers: z.boolean().default(true),
  ambientMotionEnabled: z.boolean().default(true),
  themeMode: ThemeModeSchema.default('dark'),
  highContrastMode: z.boolean().default(false),
  textScale: TextScaleSchema.default('default'),
  colorblindMode: ColorblindModeSchema.default('standard'),
  tooltipsEnabled: z.boolean().default(true),
  wakeLockEnabled: z.boolean().default(false),
  hapticsEnabled: z.boolean().default(true),
  sheetHeightMode: SheetHeightModeSchema.default('half'),
  screenReaderAnnouncerEnabled: z.boolean().default(true),
  confirmDestructiveActions: z.boolean().default(true),
  keybindings: z
    .record(z.string(), z.string())
    .default(() => ({ ...DEFAULT_KEYBINDINGS })),
  notificationsEnabled: z.boolean().default(false),
  notifyOnExpedition: z.boolean().default(true),
  notifyOnRefiner: z.boolean().default(true),
  notifyOnOfflineCap: z.boolean().default(true),
  cloudSyncEnabled: z.boolean().default(false),
  cloudSyncLastAt: z.number().nullable().default(null),
  cloudSyncLastHash: z.string().nullable().default(null),
  cloudAccountEmail: z.string().nullable().default(null),
  locale: SupportedLocaleSchema.default('en-US'),
  conciseTipsMode: z.boolean().default(false),
});
export const SettingsSchema = UiAndSettingsSliceSchema;
export type SettingsState = z.infer<typeof SettingsSchema>;

export const BioVoiceNicheSchema = z.enum(['grazer', 'flyer', 'aquatic', 'megafauna']);
export type BioVoiceNiche = z.infer<typeof BioVoiceNicheSchema>;

export const BioVoiceDnaSchema = z.object({
  dnaHash: z.string(),
  massKg: z.number().positive(),
  niche: BioVoiceNicheSchema,
  f0Hz: z.number().positive(),
  formant1Hz: z.number().positive(),
  formant2Hz: z.number().positive(),
  filterQ: z.number().positive(),
  warbleHz: z.number().positive(),
  durationSec: z.number().min(0.4).max(2.2),
  waveType: z.enum(['sawtooth', 'triangle']),
});
export type BioVoiceDna = z.infer<typeof BioVoiceDnaSchema>;

export const DiscoveryCategorySchema = z.enum(['flora', 'fauna', 'mineral', 'wonder']);
export type DiscoveryCategory = z.infer<typeof DiscoveryCategorySchema>;

export const DiscoveredSpeciesSchema = z.object({
  dnaHash: z.string(),
  portalCode: z.string(),
  category: DiscoveryCategorySchema,
  name: z.string().min(1).max(60),
  customName: z.string().max(40).optional(),
  archetypeId: z.string().optional(),
  niche: z.string().optional(),
  yieldMaterial: z.string().optional(),
  paletteHex: z.tuple([z.string(), z.string(), z.string()]).optional(),
  morphologySeed: z.number().optional(),
  bioVoiceDna: BioVoiceDnaSchema.optional(),
  scannedAt: z.number().default(0),
});
export type DiscoveredSpecies = z.infer<typeof DiscoveredSpeciesSchema>;

export const EcosystemSliceSchema = z.object({
  discoveredSpecies: z.array(DiscoveredSpeciesSchema).default([]),
  completedPlanetFaunaBonus: z.array(z.string()).default([]),
  customWorldNames: z.record(z.string(), z.string().max(40)).default({}),
});
export type EcosystemPersistState = z.infer<typeof EcosystemSliceSchema>;

export function createDefaultEcosystemState(): EcosystemPersistState {
  return {
    discoveredSpecies: [],
    completedPlanetFaunaBonus: [],
    customWorldNames: {},
  };
}

/**
 * Pure input sanitizer for player-named worlds and discovered species.
 * Strips HTML tags, angle brackets, and control characters; clamps strictly to <= 40 chars.
 */
export function sanitizeCustomName(raw: string): string {
  const withoutTags = raw.replace(/<[^>]*>/g, '');
  const withoutControls = withoutTags.replace(/[\u0000-\u001f\u007f<>]/g, '');
  return withoutControls.replace(/\s+/g, ' ').trim().slice(0, 40);
}

export const SpecialistRoleSchema = z.enum([
  'engineer',
  'thermal_tech',
  'trader',
  'logistician',
  'scientist',
  'civic_lead',
]);
export type SpecialistRole = z.infer<typeof SpecialistRoleSchema>;

export const SpecialistQuirkIdSchema = z.enum([
  'fast_hands',
  'cool_head',
  'shrewd',
  'perfectionist',
  'night_owl',
  'green_thumb',
]);
export type SpecialistQuirkId = z.infer<typeof SpecialistQuirkIdSchema>;

export const SpecialistSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(48),
  role: SpecialistRoleSchema,
  quirkId: SpecialistQuirkIdSchema,
  level: z.number().int().min(1).max(100),
  salaryCreditsPerMin: z.number().nonnegative(),
  assignedBuildingId: z.string().nullable(),
  xp: z.number().nonnegative(),
});
export type Specialist = z.infer<typeof SpecialistSchema>;

export const StarportTradeRouteSchema = z.object({
  id: z.string(),
  fromWorldCode: z.string(),
  toWorldCode: z.string(),
  materialId: z.string(),
  unitsPerMin: z.number().positive(),
  assignedShipId: z.string().nullable(),
  active: z.boolean(),
});
export type StarportTradeRoute = z.infer<typeof StarportTradeRouteSchema>;

export const DeliveryContractSchema = z.object({
  id: z.string(),
  clientName: z.string().min(1).max(56),
  materialId: z.string(),
  qtyRequired: z.number().int().min(1),
  qtyDelivered: z.number().int().min(0),
  rewardCredits: z.number().nonnegative(),
  rewardBlueprints: z.number().nonnegative(),
  rewardLicenseSeals: z.number().int().nonnegative(),
  expiresAtMs: z.number(),
  completed: z.boolean(),
});
export type DeliveryContract = z.infer<typeof DeliveryContractSchema>;

export const MarketEventKindSchema = z.enum([
  'shortage_surge',
  'wholesale_dip',
  'festival_boom',
  'storm_premium',
]);
export type MarketEventKind = z.infer<typeof MarketEventKindSchema>;

export const MarketEventSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(64),
  affectedMaterialIds: z.array(z.string()),
  priceMultiplier: z.number().positive(),
  endsAtMs: z.number(),
  kind: MarketEventKindSchema,
});
export type MarketEvent = z.infer<typeof MarketEventSchema>;

export const LoanOfferTierSchema = z.object({
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  id: z.string(),
  label: z.string().min(1).max(48),
  principal: z.number().positive(),
  remaining: z.number().nonnegative(),
  interestRatePct: z.number().nonnegative(),
  maxRepayShare: z.number().min(0.05).max(0.35),
});
export type LoanOfferTier = z.infer<typeof LoanOfferTierSchema>;

export const MacroPoliciesSchema = z.object({
  overclockRatio: z.number().min(-1).max(1).default(0),
  rdReinvestPct: z.number().min(0).max(0.5).default(0.1),
  qualityVsRush: z.number().min(-1).max(1).default(0),
});
export type MacroPolicies = z.infer<typeof MacroPoliciesSchema>;

export const AutomatorRulesSchema = z.object({
  auto_eco_cool: z.boolean().default(false),
  auto_claim_contracts: z.boolean().default(false),
  auto_buy_dips: z.boolean().default(false),
  auto_queue_bottlenecks: z.boolean().default(false),
});
export type AutomatorRules = z.infer<typeof AutomatorRulesSchema>;

export const WorldEconomyCacheEntrySchema = z.object({
  sparksPerSec: z.number().nonnegative(),
  creditsPerMin: z.number(),
  blueprintsPerMin: z.number().nonnegative(),
  buildingCount: z.number().int().nonnegative(),
});
export type WorldEconomyCacheEntry = z.infer<typeof WorldEconomyCacheEntrySchema>;

export const StaggeredGoalsProgressSchema = z.object({
  shortDone: z.number().int().nonnegative().default(0),
  mediumDone: z.number().int().nonnegative().default(0),
  longDone: z.number().int().nonnegative().default(0),
});
export type StaggeredGoalsProgress = z.infer<typeof StaggeredGoalsProgressSchema>;

export function createStarterSpecialists(): Specialist[] {
  return [
    {
      id: 'spec-starter-eng',
      name: 'Lin Vance',
      role: 'engineer',
      quirkId: 'fast_hands',
      level: 3,
      salaryCreditsPerMin: 14,
      assignedBuildingId: null,
      xp: 0,
    },
  ];
}

export const MacroEconomyPersistSchema = z.object({
  credits: z.number().nonnegative().default(240),
  blueprints: z.number().nonnegative().default(12),
  licenseSeals: z.number().int().nonnegative().default(2),
  policies: MacroPoliciesSchema.default(() => ({
    overclockRatio: 0,
    rdReinvestPct: 0.1,
    qualityVsRush: 0,
  })),
  specialists: z.array(SpecialistSchema).default(() => createStarterSpecialists()),
  starportRoutes: z.array(StarportTradeRouteSchema).default([]),
  activeContracts: z.array(DeliveryContractSchema).default([]),
  activeMarketEvent: MarketEventSchema.nullable().default(null),
  marketFlowRatios: z.record(z.string(), z.number().min(-2).max(2)).default({}),
  marketCostBasis: z.record(z.string(), z.number().nonnegative()).default({}),
  activeLoans: z.array(LoanOfferTierSchema).default([]),
  cityHappiness: z.number().min(0).max(100).default(78),
  bottleneckIds: z.array(z.string()).default([]),
  worldEconomyCache: z.record(z.string(), WorldEconomyCacheEntrySchema).default({}),
  staggeredGoals: StaggeredGoalsProgressSchema.default(() => ({
    shortDone: 0,
    mediumDone: 0,
    longDone: 0,
  })),
  automatorEnabled: z.boolean().default(false),
  automatorRules: AutomatorRulesSchema.default(() => ({
    auto_eco_cool: false,
    auto_claim_contracts: false,
    auto_buy_dips: false,
    auto_queue_bottlenecks: false,
  })),
  unlockedOfflineCapSec: z.number().int().min(14400).max(86400).default(14400),
});
export type MacroEconomyPersistState = z.infer<typeof MacroEconomyPersistSchema>;

export function createDefaultMacroEconomyState(): MacroEconomyPersistState {
  return {
    credits: 240,
    blueprints: 12,
    licenseSeals: 2,
    policies: {
      overclockRatio: 0,
      rdReinvestPct: 0.1,
      qualityVsRush: 0,
    },
    specialists: createStarterSpecialists(),
    starportRoutes: [],
    activeContracts: [],
    activeMarketEvent: null,
    marketFlowRatios: {},
    marketCostBasis: {},
    activeLoans: [],
    cityHappiness: 78,
    bottleneckIds: [],
    worldEconomyCache: {},
    staggeredGoals: { shortDone: 0, mediumDone: 0, longDone: 0 },
    automatorEnabled: false,
    automatorRules: {
      auto_eco_cool: false,
      auto_claim_contracts: false,
      auto_buy_dips: false,
      auto_queue_bottlenecks: false,
    },
    unlockedOfflineCapSec: 14400,
  };
}

export const CommanderDoctrineIdSchema = z.enum([
  'architect',
  'glass_cannon',
  'merchant',
  'thermal_berserker',
  'shieldwright',
]);
export type CommanderDoctrineId = z.infer<typeof CommanderDoctrineIdSchema>;

export const ShowcaseBiomeSchema = z.enum([
  'none',
  'blueprint_archipelago',
  'zen_sakura',
  'orbital_neon',
]);
export type ShowcaseBiomeId = z.infer<typeof ShowcaseBiomeSchema>;

export const TuningSubStatKindSchema = z.enum([
  'output_pct',
  'power_pct',
  'cooling_pct',
  'crit_pct',
  'credit_pct',
  'range_pct',
]);
export type TuningSubStatKind = z.infer<typeof TuningSubStatKindSchema>;

export const TuningSubStatSchema = z.object({
  id: z.string(),
  stat: TuningSubStatKindSchema,
  label: z.string(),
  value: z.number(),
  locked: z.boolean(),
});
export type TuningSubStat = z.infer<typeof TuningSubStatSchema>;

export const SprintRecapSchema = z.object({
  runSeed: z.string(),
  worldCode: z.string(),
  waveReached: z.number().int().min(1),
  heatLevel: z.number().int().min(0).max(10),
  doctrineId: CommanderDoctrineIdSchema,
  outcome: z.enum(['victory', 'defeat', 'extracted']),
  causeOfLoss: z.string(),
  tacticalTip: z.string(),
  shipStarsEarned: z.number().int().nonnegative(),
  starlightEarned: z.number().int().nonnegative(),
  creditsEarned: z.number().nonnegative(),
  draftedRelicIds: z.array(z.string()),
  evolvedTurretIds: z.array(z.string()),
  durationSec: z.number().nonnegative(),
  bossesDefeated: z.number().int().nonnegative(),
});
export type SprintRecap = z.infer<typeof SprintRecapSchema>;

export const DailyBountyKindSchema = z.enum([
  'clear_waves',
  'scan_species',
  'refine_batches',
  'place_buildings',
]);
export type DailyBountyKind = z.infer<typeof DailyBountyKindSchema>;

export const DailyBountySchema = z.object({
  id: z.string(),
  dateStr: z.string(),
  kind: DailyBountyKindSchema,
  title: z.string(),
  target: z.number().int().positive(),
  progress: z.number().int().nonnegative(),
  rewardShipStars: z.number().int().positive(),
  rewardCredits: z.number().nonnegative(),
  claimed: z.boolean(),
});
export type DailyBounty = z.infer<typeof DailyBountySchema>;

export const ActiveEventProgressSchema = z.object({
  cycleId: z.number().int().nonnegative(),
  eventId: z.string(),
  score: z.number().int().nonnegative(),
  claimedTier: z.number().int().min(0).max(3),
});
export type ActiveEventProgress = z.infer<typeof ActiveEventProgressSchema>;

export const MidRunCheckpointSchema = z.object({
  runSeed: z.string(),
  worldCode: z.string(),
  wave: z.number().int().min(1),
  waveProgressSec: z.number().nonnegative(),
  colonyHp: z.number().nonnegative(),
  colonyMaxHp: z.number().positive(),
  inRunShards: z.number().nonnegative(),
  inRunUpgradeLevels: z.record(z.string(), z.number().int().min(0)),
  draftedRelicIds: z.array(z.string()),
  evolvedTurretIds: z.array(z.string()),
  pendingDraftChoices: z.array(z.string()),
  heatLevel: z.number().int().min(0).max(10),
  doctrineId: CommanderDoctrineIdSchema,
  hotfixDefyUsedCount: z.number().int().nonnegative(),
  bossesDefeated: z.number().int().nonnegative(),
  shipStarsEarnedThisRun: z.number().int().nonnegative(),
  elapsedSec: z.number().nonnegative(),
  savedAtMs: z.number(),
});
export type MidRunCheckpoint = z.infer<typeof MidRunCheckpointSchema>;

export const RoguelitePersistSchema = z.object({
  runSeed: z.string().default('SIM-RUN-001'),
  inRunShards: z.number().nonnegative().default(0),
  evolvedTurretIds: z.array(z.string()).default([]),
  pendingDraftChoices: z.array(z.string()).default([]),
  bannedRelicIds: z.array(z.string()).default([]),
  completedChecklistIds: z.array(z.string()).default([]),
  flagshipTuningStats: z.array(TuningSubStatSchema).default([]),
  sprintBestWave: z.number().int().nonnegative().default(0),
  maxUnlockedHeat: z.number().int().min(0).max(10).default(0),
  activeHeatLevel: z.number().int().min(0).max(10).default(0),
  activeDoctrineId: CommanderDoctrineIdSchema.default('architect'),
  constellationNodes: z.record(z.string(), z.number().int().min(0)).default({}),
  shipStars: z.number().int().nonnegative().default(0),
  planetAscensionTiers: z.record(z.string(), z.number().int().min(0).max(5)).default({}),
  bossWavesClearedByWorld: z.record(z.string(), z.number().int().nonnegative()).default({}),
  paragonRank: z.number().int().nonnegative().default(0),
  sprintSpeed: z.union([z.literal(1), z.literal(2), z.literal(4)]).default(1),
  autoStartWaves: z.boolean().default(true),
  lastRunRecap: SprintRecapSchema.nullable().default(null),
  activeMidRunCheckpoint: MidRunCheckpointSchema.nullable().default(null),
  dailyBounties: z.array(DailyBountySchema).default([]),
  dailyBountiesDate: z.string().default(''),
  activeEventProgress: ActiveEventProgressSchema.nullable().default(null),
  unlockedShowcaseBiomes: z.array(ShowcaseBiomeSchema).default([]),
  activeShowcaseOverride: z.record(z.string(), ShowcaseBiomeSchema).default({}),
  totalBossesDefeated: z.number().int().nonnegative().default(0),
  totalCometsClicked: z.number().int().nonnegative().default(0),
  totalBountiesClaimed: z.number().int().nonnegative().default(0),
  highestEvoInRun: z.number().int().nonnegative().default(0),
});
export type RoguelitePersistState = z.infer<typeof RoguelitePersistSchema>;

export function createDefaultRoguelitePersistState(): RoguelitePersistState {
  return {
    runSeed: 'SIM-RUN-001',
    inRunShards: 0,
    evolvedTurretIds: [],
    pendingDraftChoices: [],
    bannedRelicIds: [],
    completedChecklistIds: [],
    flagshipTuningStats: [
      { id: 'tune-slot-1', stat: 'output_pct', label: 'Colony Output', value: 6, locked: false },
      { id: 'tune-slot-2', stat: 'power_pct', label: 'Solar Grid Yield', value: 5, locked: false },
      { id: 'tune-slot-3', stat: 'crit_pct', label: 'Bastion Crit Rate', value: 4, locked: false },
    ],
    sprintBestWave: 0,
    maxUnlockedHeat: 0,
    activeHeatLevel: 0,
    activeDoctrineId: 'architect',
    constellationNodes: {},
    shipStars: 0,
    planetAscensionTiers: {},
    bossWavesClearedByWorld: {},
    paragonRank: 0,
    sprintSpeed: 1,
    autoStartWaves: true,
    lastRunRecap: null,
    activeMidRunCheckpoint: null,
    dailyBounties: [],
    dailyBountiesDate: '',
    activeEventProgress: null,
    unlockedShowcaseBiomes: [],
    activeShowcaseOverride: {},
    totalBossesDefeated: 0,
    totalCometsClicked: 0,
    totalBountiesClaimed: 0,
    highestEvoInRun: 0,
  };
}

// === PHASE 8: CONTENT-DNA VAULT, FEDERATED SEARCH & POLYMORPHIC NOTES ===

export const AssetClassSchema = z.enum([
  'model3d',
  'texture',
  'audio',
  'font',
  'svg',
  'image',
  'animation',
  'code',
]);
export type AssetClass = z.infer<typeof AssetClassSchema>;

export const RarityTierSchema = z.enum([
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Masterwork',
  'Clone',
]);
export type RarityTier = z.infer<typeof RarityTierSchema>;

export const LegalTrustSchema = z.enum([
  'verified_green',
  'unverified_amber',
  'attested_proof',
  'red_flag_blocked',
]);
export type LegalTrust = z.infer<typeof LegalTrustSchema>;

export const VaultAssetMetricsSchema = z.object({
  polyCount: z.number().int().nonnegative().optional(),
  materialCount: z.number().int().nonnegative().optional(),
  boneCount: z.number().int().nonnegative().optional(),
  animationCount: z.number().int().nonnegative().optional(),
  boundsText: z.string().optional(),
  widthPx: z.number().int().nonnegative().optional(),
  heightPx: z.number().int().nonnegative().optional(),
  isPowerOfTwo: z.boolean().optional(),
  isHdr: z.boolean().optional(),
  pbrChannelHint: z.string().optional(),
  durationSec: z.number().nonnegative().optional(),
  sampleRateHz: z.number().int().nonnegative().optional(),
  rmsProfile: z.array(z.number()).optional(),
  aHashHex: z.string().optional(),
  geometrySignature: z.string().optional(),
  fontFamily: z.string().optional(),
  glyphCount: z.number().int().nonnegative().optional(),
  lineCount: z.number().int().nonnegative().optional(),
  symbolCount: z.number().int().nonnegative().optional(),
  languageHint: z.string().optional(),
  lottieFrameCount: z.number().int().nonnegative().optional(),
  shannonEntropy: z.number().nonnegative().optional(),
  metadataLicenseHint: z.string().optional(),
  warnings: z.array(z.string()).default([]),
});
export type VaultAssetMetrics = z.infer<typeof VaultAssetMetricsSchema>;

export const VaultAssetRecordSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  assetClass: AssetClassSchema,
  ext: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  sha256: z.string(),
  rarity: RarityTierSchema,
  craftScore: z.number().int().min(0).max(100),
  legalTrust: LegalTrustSchema,
  licenseLabel: z.string().default('Unknown'),
  sourceUrl: z.string().default(''),
  proofNote: z.string().default(''),
  attachedBuildingId: z.string().nullable().default(null),
  worldCode: z.string().nullable().default(null),
  tileX: z.number().int().nullable().default(null),
  tileZ: z.number().int().nullable().default(null),
  placedAsLandmark: z.boolean().default(false),
  hasThumbnail: z.boolean().default(false),
  mobileOptimized: z.boolean().default(true),
  createdAt: z.number(),
  tags: z.array(z.string()).default([]),
  tuningSubStats: z.array(TuningSubStatSchema).max(3).default([]),
  metrics: VaultAssetMetricsSchema.default(() => ({ warnings: [] })),
});
export type VaultAssetRecord = z.infer<typeof VaultAssetRecordSchema>;

export const SearchProviderIdSchema = z.enum([
  'iconify',
  'fontsource',
  'polyhaven',
  'ambientcg',
  'sketchfab',
  'icosa',
  'openverse',
  'atlas',
]);
export type SearchProviderId = z.infer<typeof SearchProviderIdSchema>;

export const SearchBookmarkSchema = z.object({
  id: z.string(),
  provider: SearchProviderIdSchema,
  title: z.string(),
  assetClass: AssetClassSchema,
  licenseLabel: z.string(),
  legalTrust: LegalTrustSchema,
  previewUrl: z.string().default(''),
  downloadUrl: z.string().default(''),
  sourceUrl: z.string().default(''),
  savedAt: z.number(),
});
export type SearchBookmark = z.infer<typeof SearchBookmarkSchema>;

export const NoteCategorySchema = z.enum([
  'todo',
  'design',
  'lore',
  'bug',
  'blueprint',
  'voice',
]);
export type NoteCategory = z.infer<typeof NoteCategorySchema>;

export const PolymorphicNoteSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(100),
  category: NoteCategorySchema.default('design'),
  bodyMarkdown: z.string().default(''),
  checklist: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        done: z.boolean(),
      }),
    )
    .default([]),
  tags: z.array(z.string()).default([]),
  worldCode: z.string().nullable().default(null),
  attachedBuildingId: z.string().nullable().default(null),
  attachedAssetId: z.string().nullable().default(null),
  pinned: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type PolymorphicNote = z.infer<typeof PolymorphicNoteSchema>;
export type NoteChecklistItem = PolymorphicNote['checklist'][number];

export const VaultPersistSchema = z.object({
  assets: z.array(VaultAssetRecordSchema).default([]),
  searchBookmarks: z.array(SearchBookmarkSchema).default([]),
  notes: z.array(PolymorphicNoteSchema).default([]),
  tuningRollCount: z.number().int().nonnegative().default(0),
  lastManifestAuditAt: z.number().nullable().default(null),
  acknowledgedLegalTermsVersion: z.string().default('2026.12'),
});
export type VaultPersistState = z.infer<typeof VaultPersistSchema>;

export function createDefaultVaultPersistState(): VaultPersistState {
  return {
    assets: [],
    searchBookmarks: [],
    notes: [],
    tuningRollCount: 0,
    lastManifestAuditAt: null,
    acknowledgedLegalTermsVersion: '2026.12',
  };
}

// === PHASE 9: UNIFIED AUDIO, 4-MOOD SOUNDTRACK & 15-PLAYLIST OFFLINE MUSIC PLAYER ===

export const FOLEY_CUE_IDS = [
  'hover_tick',
  'key_down',
  'drawer_open',
  'drawer_close',
  'build_place',
  'build_upgrade',
  'build_dismantle',
  'craft_start',
  'craft_complete',
  'refine_complete',
  'mine_hit',
  'visor_lock',
  'discovery_log',
  'terraform_brush',
  'warp_engage',
  'sprint_start',
  'sprint_win',
  'sprint_defeat',
  'evo_fusion',
  'hotfix_defy',
  'comet_claim',
  'paragon_ascend',
  'undo_action',
  'error_soft',
  'playlist_skip',
] as const;

export const FoleyCueIdSchema = z.enum(FOLEY_CUE_IDS);
export type FoleyCueId = z.infer<typeof FoleyCueIdSchema>;

export const SoundtrackMoodSchema = z.enum(['explore', 'build', 'twilight', 'sprint']);
export type SoundtrackMood = z.infer<typeof SoundtrackMoodSchema>;

export const SoundtrackSourceSchema = z.enum(['synth', 'playlist', 'off']);
export type SoundtrackSource = z.infer<typeof SoundtrackSourceSchema>;

export const MusicLoopModeSchema = z.enum(['off', 'all', 'one']);
export type MusicLoopMode = z.infer<typeof MusicLoopModeSchema>;

export const MusicPlaybackStateSchema = z.enum(['stopped', 'playing', 'paused']);
export type MusicPlaybackState = z.infer<typeof MusicPlaybackStateSchema>;

export const AudioChannelVolumesSchema = z.object({
  master: z.number().min(0).max(1).default(0.65),
  uiSfx: z.number().min(0).max(1).default(0.82),
  ambience: z.number().min(0).max(1).default(0.55),
  creatures: z.number().min(0).max(1).default(0.78),
  music: z.number().min(0).max(1).default(0.68),
});
export type AudioChannelVolumes = z.infer<typeof AudioChannelVolumesSchema>;

export const MusicTrackMetaSchema = z.object({
  sha256: z.string().min(8),
  title: z.string().min(1).max(140),
  ext: z.enum(['mp3', 'm4a', 'wav', 'aac']),
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  durationSec: z.number().nonnegative(),
  storageMode: z.enum(['idb_blob', 'uri_pointer', 'memory']).default('idb_blob'),
  nativeUri: z.string().optional(),
  addedAt: z.number(),
});
export type MusicTrackMeta = z.infer<typeof MusicTrackMetaSchema>;

export const MusicPlaylistSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(48),
  trackSha256s: z.array(z.string()).max(500).default([]),
  totalDurationSec: z.number().nonnegative().default(0),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type MusicPlaylist = z.infer<typeof MusicPlaylistSchema>;

export const MusicAndAudioPersistSchema = z.object({
  volumes: AudioChannelVolumesSchema.default(() => ({
    master: 0.65,
    uiSfx: 0.82,
    ambience: 0.55,
    creatures: 0.78,
    music: 0.68,
  })),
  soundtrackSource: SoundtrackSourceSchema.default('synth'),
  activeMood: SoundtrackMoodSchema.default('explore'),
  manualMoodOverride: z.boolean().default(false),
  activePlaylistId: z.string().nullable().default(null),
  activeTrackSha256: z.string().nullable().default(null),
  playbackState: MusicPlaybackStateSchema.default('stopped'),
  shuffle: z.boolean().default(false),
  shuffleSeed: z.number().int().nonnegative().default(1337),
  loop: MusicLoopModeSchema.default('all'),
  duckingEnabled: z.boolean().default(true),
  beatPulseEnabled: z.boolean().default(true),
  nonExclusiveAudioFocus: z.boolean().default(true),
  playlists: z.array(MusicPlaylistSchema).max(15).default([]),
  trackLibrary: z.record(z.string(), MusicTrackMetaSchema).default({}),
});
export type MusicAndAudioPersistState = z.infer<typeof MusicAndAudioPersistSchema>;

export function createDefaultMusicAudioState(): MusicAndAudioPersistState {
  return {
    volumes: {
      master: 0.65,
      uiSfx: 0.82,
      ambience: 0.55,
      creatures: 0.78,
      music: 0.68,
    },
    soundtrackSource: 'synth',
    activeMood: 'explore',
    manualMoodOverride: false,
    activePlaylistId: null,
    activeTrackSha256: null,
    playbackState: 'stopped',
    shuffle: false,
    shuffleSeed: 1337,
    loop: 'all',
    duckingEnabled: true,
    beatPulseEnabled: true,
    nonExclusiveAudioFocus: true,
    playlists: [],
    trackLibrary: {},
  };
}

export const ColonySaveSchema = z.object({
  schemaVersion: z.number().int().min(1),
  slotId: z.number().int().min(1).max(3),
  colonyName: z.string().min(1).max(40),
  seed: z.string().min(1).max(64),
  savedAt: z.number(),
  totalPlaySeconds: z.number().min(0),
  resources: z.record(z.string(), z.string()),
  totalHarvested: z.record(z.string(), z.string()),
  buildings: z.array(PlacedBuildingSchema),
  flattenedPads: z.array(FlattenedPadSchema),
  craftQueue: z.array(CraftJobSchema),
  craftedCounts: z.record(z.string(), z.number().int().min(0)),
  drones: z.array(DroneUnitSchema),
  sprint: ActiveSprintSchema,
  metaUpgradeLevels: z.record(z.string(), z.number().int().min(0)),
  sprintsCompleted: z.number().int().min(0),
  unlockedTabs: z.array(DrawerTabSchema),
  settings: SettingsSchema,
  universe: UniverseSliceSchema.default(() => createDefaultUniverseState()),
  survival: SurvivalStateSchema.default(() => createDefaultSurvivalState()),
  ecosystem: EcosystemSliceSchema.default(() => createDefaultEcosystemState()),
  catalog: CatalogAndFleetSliceSchema.default(() => createDefaultCatalogPersistState()),
  macroEconomy: MacroEconomyPersistSchema.default(() => createDefaultMacroEconomyState()),
  roguelite: RoguelitePersistSchema.default(() => createDefaultRoguelitePersistState()),
  vaultState: VaultPersistSchema.default(() => createDefaultVaultPersistState()),
  musicAudio: MusicAndAudioPersistSchema.default(() => createDefaultMusicAudioState()),
});
export type ColonySaveData = z.infer<typeof ColonySaveSchema>;

export interface SaveSlotSummary {
  slotId: number;
  colonyName: string;
  seed: string;
  savedAt: number;
  buildingCount: number;
  sprintsCompleted: number;
  starlight: string;
}

export interface OfflineReceipt {
  elapsedSec: number;
  cappedSec: number;
  gains: Partial<Record<ResourceId, string>>;
  wasCapped: boolean;
  creditsGain?: number;
  blueprintsGain?: number;
  loanServicePaid?: number;
  starportExports?: number;
  worldsCount?: number;
  offlineCapHours?: number;
}

export function createDefaultUniverseState(): UniversePersistState {
  return {
    activePortalCode: STARTER_PORTAL_CODE,
    originTileX: 0,
    originTileZ: 0,
    bookmarkedWorlds: [
      {
        portalCode: STARTER_PORTAL_CODE,
        label: 'Aurelia Home Meadow',
        archetypeId: 'lush_meadow',
      },
    ],
    weatherState: 'clear',
    weatherTimerSec: 180,
    stormWarningSec: 0,
    hazardIntensity: 0,
    weatherCycleCount: 0,
  };
}

export function createDefaultSurvivalState(): SurvivalState {
  return {
    lifeSupport: 100,
    hazardShield: 100,
    terraCharge: 100,
    inSafeHabitat: true,
  };
}

export function createDefaultSprintState(sprintNumber = 1): ActiveSprintState {
  return {
    active: false,
    sprintNumber,
    elapsedSec: 0,
    durationSec: 180,
    quotaTarget: Math.round(180 * Math.pow(1.45, sprintNumber - 1)),
    quotaCurrent: 0,
    yieldMultiplier: 1,
    powerMultiplier: 1,
    inRunUpgradeLevels: {
      overclock_extractors: 0,
      solar_amplifiers: 0,
      drone_afterburners: 0,
      foundry_catalyst: 0,
    },
    pendingAnomalyId: null,
    resolvedAnomalies: 0,
  };
}

export function createDefaultSettings(): SettingsState {
  return {
    muted: false,
    volume: 0.65,
    reducedMotion: false,
    cameraSensitivity: 1.0,
    showAllTabs: false,
    activeTerraformTool: 'none',
    terraformBrushRadius: 1,
    lightingMood: 'auto',
    qualityPreset: 'balanced',
    photoFovDeg: 48,
    cameraPreset: 'diorama',
    cameraShakeScale: 1.0,
    hitStopEnabled: true,
    rarityBeamsEnabled: true,
    contactShadowsEnabled: true,
    showFloatingNumbers: true,
    ambientMotionEnabled: true,
    themeMode: 'dark',
    highContrastMode: false,
    textScale: 'default',
    colorblindMode: 'standard',
    tooltipsEnabled: true,
    wakeLockEnabled: false,
    hapticsEnabled: true,
    sheetHeightMode: 'half',
    screenReaderAnnouncerEnabled: true,
    confirmDestructiveActions: true,
    keybindings: { ...DEFAULT_KEYBINDINGS },
    notificationsEnabled: false,
    notifyOnExpedition: true,
    notifyOnRefiner: true,
    notifyOnOfflineCap: true,
    cloudSyncEnabled: false,
    cloudSyncLastAt: null,
    cloudSyncLastHash: null,
    cloudAccountEmail: null,
    locale: 'en-US',
    conciseTipsMode: false,
  };
}

/**
 * Forward-compatible save migration preserving 100% of v1..v13 fields into v14.
 */
export function migrateSave(raw: unknown): ColonySaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = { ...(raw as Record<string, unknown>) };

  if (!Array.isArray(record.flattenedPads)) {
    record.flattenedPads = [];
  }
  if (!record.sprint || typeof record.sprint !== 'object') {
    record.sprint = createDefaultSprintState(1);
  }
  if (!Array.isArray(record.unlockedTabs)) {
    record.unlockedTabs = ['build'];
  }

  // Upgrade settings cleanly with Pillar 2..13 defaults
  const defaultSettings = createDefaultSettings();
  const rawSettings =
    record.settings && typeof record.settings === 'object'
      ? (record.settings as Record<string, unknown>)
      : {};
  const rawKeybindings =
    rawSettings.keybindings && typeof rawSettings.keybindings === 'object'
      ? (rawSettings.keybindings as Record<string, string>)
      : {};
  record.settings = {
    ...defaultSettings,
    ...rawSettings,
    notificationsEnabled:
      typeof rawSettings.notificationsEnabled === 'boolean'
        ? rawSettings.notificationsEnabled
        : defaultSettings.notificationsEnabled,
    notifyOnExpedition:
      typeof rawSettings.notifyOnExpedition === 'boolean'
        ? rawSettings.notifyOnExpedition
        : defaultSettings.notifyOnExpedition,
    notifyOnRefiner:
      typeof rawSettings.notifyOnRefiner === 'boolean'
        ? rawSettings.notifyOnRefiner
        : defaultSettings.notifyOnRefiner,
    notifyOnOfflineCap:
      typeof rawSettings.notifyOnOfflineCap === 'boolean'
        ? rawSettings.notifyOnOfflineCap
        : defaultSettings.notifyOnOfflineCap,
    cloudSyncEnabled:
      typeof rawSettings.cloudSyncEnabled === 'boolean'
        ? rawSettings.cloudSyncEnabled
        : defaultSettings.cloudSyncEnabled,
    cloudSyncLastAt:
      typeof rawSettings.cloudSyncLastAt === 'number'
        ? rawSettings.cloudSyncLastAt
        : null,
    cloudSyncLastHash:
      typeof rawSettings.cloudSyncLastHash === 'string'
        ? rawSettings.cloudSyncLastHash
        : null,
    cloudAccountEmail:
      typeof rawSettings.cloudAccountEmail === 'string'
        ? rawSettings.cloudAccountEmail
        : null,
    locale:
      rawSettings.locale === 'en-US' ||
      rawSettings.locale === 'en-GB' ||
      rawSettings.locale === 'en-XA'
        ? rawSettings.locale
        : defaultSettings.locale,
    conciseTipsMode:
      typeof rawSettings.conciseTipsMode === 'boolean'
        ? rawSettings.conciseTipsMode
        : defaultSettings.conciseTipsMode,
    keybindings: {
      ...DEFAULT_KEYBINDINGS,
      ...rawKeybindings,
    },
  };

  // Upgrade universe & survival cleanly with Pillar 2 defaults
  const rawUniverse =
    record.universe && typeof record.universe === 'object'
      ? (record.universe as Record<string, unknown>)
      : {};
  record.universe = {
    ...createDefaultUniverseState(),
    ...rawUniverse,
  };

  const rawSurvival =
    record.survival && typeof record.survival === 'object'
      ? (record.survival as Record<string, unknown>)
      : {};
  record.survival = {
    ...createDefaultSurvivalState(),
    ...rawSurvival,
  };

  // Upgrade ecosystem cleanly with Pillar 3 defaults (v1/v2 -> v3)
  const rawEcosystem =
    record.ecosystem && typeof record.ecosystem === 'object'
      ? (record.ecosystem as Record<string, unknown>)
      : {};
  record.ecosystem = {
    ...createDefaultEcosystemState(),
    ...rawEcosystem,
  };

  // Upgrade catalog, materials (normalizing legacy ferrite -> ferrite_dust), and fleet persistence (v1..v4 -> v5)
  const rawCatalog =
    record.catalog && typeof record.catalog === 'object'
      ? (record.catalog as Record<string, unknown>)
      : {};
  const defaultCatalog = createDefaultCatalogPersistState();
  const rawMaterials =
    rawCatalog.materials && typeof rawCatalog.materials === 'object'
      ? (rawCatalog.materials as Record<string, number>)
      : record.materials && typeof record.materials === 'object'
        ? (record.materials as Record<string, number>)
        : undefined;
  const mergedMaterials = rawMaterials
    ? mergeMaterialRecord(rawMaterials)
    : defaultCatalog.materials;

  record.catalog = {
    ...defaultCatalog,
    ...rawCatalog,
    materials: mergedMaterials,
  };

  // Upgrade macroeconomic state cleanly (v1..v5 -> v6)
  const rawMacro =
    record.macroEconomy && typeof record.macroEconomy === 'object'
      ? (record.macroEconomy as Record<string, unknown>)
      : {};
  const defaultMacro = createDefaultMacroEconomyState();
  record.macroEconomy = {
    ...defaultMacro,
    ...rawMacro,
    policies: {
      ...defaultMacro.policies,
      ...((rawMacro.policies && typeof rawMacro.policies === 'object'
        ? (rawMacro.policies as Record<string, unknown>)
        : {})),
    },
    staggeredGoals: {
      ...defaultMacro.staggeredGoals,
      ...((rawMacro.staggeredGoals && typeof rawMacro.staggeredGoals === 'object'
        ? (rawMacro.staggeredGoals as Record<string, unknown>)
        : {})),
    },
    automatorRules: {
      ...defaultMacro.automatorRules,
      ...((rawMacro.automatorRules && typeof rawMacro.automatorRules === 'object'
        ? (rawMacro.automatorRules as Record<string, unknown>)
        : {})),
    },
  };

  // Upgrade Phase 7 Roguelite / Constellation / Paragon / Daily Bounties state cleanly (v1..v6 -> v7)
  const rawRoguelite =
    record.roguelite && typeof record.roguelite === 'object'
      ? (record.roguelite as Record<string, unknown>)
      : {};
  const defaultRoguelite = createDefaultRoguelitePersistState();
  record.roguelite = {
    ...defaultRoguelite,
    ...rawRoguelite,
  };

  // Upgrade Phase 8/12 Content-DNA Vault / Legal Audit / Notes cleanly (v1..v11 -> v12)
  const rawVault =
    record.vaultState && typeof record.vaultState === 'object'
      ? (record.vaultState as Record<string, unknown>)
      : {};
  const defaultVault = createDefaultVaultPersistState();
  const validSubStatKeys = new Set<string>(TuningSubStatKindSchema.options);
  const sanitizedAssets = Array.isArray(rawVault.assets)
    ? rawVault.assets.map((asset) => {
        if (!asset || typeof asset !== 'object') return asset;
        const aRec = { ...(asset as Record<string, unknown>) };
        if (Array.isArray(aRec.tuningSubStats)) {
          aRec.tuningSubStats = aRec.tuningSubStats
            .filter(
              (st) =>
                st &&
                typeof st === 'object' &&
                validSubStatKeys.has(String((st as Record<string, unknown>).stat)),
            )
            .slice(0, 3);
        }
        return aRec;
      })
    : defaultVault.assets;
  record.vaultState = {
    ...defaultVault,
    ...rawVault,
    assets: sanitizedAssets,
    lastManifestAuditAt:
      typeof rawVault.lastManifestAuditAt === 'number'
        ? rawVault.lastManifestAuditAt
        : defaultVault.lastManifestAuditAt,
    acknowledgedLegalTermsVersion:
      typeof rawVault.acknowledgedLegalTermsVersion === 'string' &&
      rawVault.acknowledgedLegalTermsVersion.trim().length > 0
        ? rawVault.acknowledgedLegalTermsVersion
        : defaultVault.acknowledgedLegalTermsVersion,
  };

  // Upgrade Phase 9 Unified Audio & 15-Playlist Music Metadata cleanly (v1..v8 -> v9)
  const rawMusic =
    record.musicAudio && typeof record.musicAudio === 'object'
      ? (record.musicAudio as Record<string, unknown>)
      : {};
  const defaultMusic = createDefaultMusicAudioState();
  record.musicAudio = {
    ...defaultMusic,
    ...rawMusic,
    volumes: {
      ...defaultMusic.volumes,
      ...((rawMusic.volumes && typeof rawMusic.volumes === 'object'
        ? (rawMusic.volumes as Record<string, unknown>)
        : {})),
    },
    playlists: Array.isArray(rawMusic.playlists)
      ? rawMusic.playlists.slice(0, 15)
      : defaultMusic.playlists,
    trackLibrary:
      rawMusic.trackLibrary && typeof rawMusic.trackLibrary === 'object'
        ? (rawMusic.trackLibrary as Record<string, unknown>)
        : defaultMusic.trackLibrary,
  };

  // Backfill worldCode on any legacy buildings
  if (Array.isArray(record.buildings)) {
    const activeCode =
      typeof (record.universe as Record<string, unknown>).activePortalCode === 'string'
        ? ((record.universe as Record<string, unknown>).activePortalCode as string)
        : STARTER_PORTAL_CODE;
    record.buildings = record.buildings.map((b) => {
      if (b && typeof b === 'object' && !('worldCode' in b)) {
        return { ...(b as Record<string, unknown>), worldCode: activeCode };
      }
      return b;
    });
  }

  record.schemaVersion = SAVE_SCHEMA_VERSION;

  const parsed = ColonySaveSchema.safeParse(record);
  if (!parsed.success) {
    return null;
  }
  return parsed.data;
}
