export const DOMAIN_IDS = [
  'civic_core',
  'housing_habitats',
  'energy_grids',
  'thermal_cryo',
  'extraction_mining',
  'refining_metallurgy',
  'precision_manufacturing',
  'logistics_transit',
  'starports_fleets',
  'agriculture_bio',
  'aquatic_marine',
  'research_observatories',
  'defense_bastions',
  'weather_shields',
  'commerce_markets',
  'digital_studios',
  'culture_plazas',
  'monoliths_relics',
  'specialist_guilds',
  'grand_wonders',
] as const;

export type DomainId = (typeof DOMAIN_IDS)[number];

export const AURA_IDS = [
  'power_boost',
  'cool_zone',
  'speed_pulse',
  'shield_link',
  'yield_aura',
  'morale_glow',
  'bandwidth_mesh',
  'craft_crit',
  'trade_margin',
  'bio_regen',
  'gravity_stabilize',
  'hazard_ward',
] as const;

export type AuraId = (typeof AURA_IDS)[number];

export const TRAIT_IDS = [
  'self_cooling',
  'storm_hardened',
  'zero_waste',
  'overclock_ready',
  'solar_tuned',
  'hydro_synergy',
  'deep_vein_tap',
  'citizen_magnet',
  'drone_bay',
  'night_bloom',
  'modular_stack',
  'paragon_conduit',
] as const;

export type TraitId = (typeof TRAIT_IDS)[number];

export type FootprintCode = '1x1' | '1x2' | '2x1' | '2x2' | '3x3';

export type TierAKind = 'wonder' | 'flagship' | 'specialist' | 'starter';

export type HeatmapMode = 'none' | 'thermal' | 'power' | 'logistics' | 'mood' | 'fertility';

export interface KitbashSpec {
  baseIdx: number;   // 0..11 (12 bases)
  midIdx: number;    // 0..15 (16 mid-bodies)
  roofIdx: number;   // 0..15 (16 roofs)
  accentIdx: number; // 0..13 (14 accents)
  trimIdx: number;   // 0..13 (14 trim props / paragon crowns)
  primaryHex: string;
  accentHex: string;
  heightScale: number;
}

export interface CatalogRecipeInput {
  materialId: string;
  perMin: number;
}

export interface CatalogEntry {
  id: string;
  name: string;
  tier: 'A' | 'B';
  tierAKind?: TierAKind;
  domainId: DomainId;
  role: string;
  progressionTier: 1 | 2 | 3 | 4 | 5;
  footprint: FootprintCode;
  footprintW: number;
  footprintD: number;
  auraType: AuraId;
  auraRadius: number; // 2..7 tiles
  auraStrength: number;
  traitId: TraitId;
  isDecorMorale: boolean;
  costSparks: number;
  costMaterials: Record<string, number>;
  baseUpgradeCost: number;
  sparksPerSec: number;
  creditsPerMin: number;
  blueprintsPerMin: number;
  powerDelta: number;
  heatDelta: number;
  coolingCap: number;
  habitatShelterRadius: number;
  inputRecipe: CatalogRecipeInput[];
  outputMaterialId?: string;
  outputPerMin?: number;
  kitbash: KitbashSpec;
  visualStatus: 'kitbash' | 'bespoke_glb';
  modelPath: string;
  fingerprint: string;
}

export interface CatalogValidationReport {
  totalCount: number;
  tierACount: number;
  tierBCount: number;
  starterCount: number;
  flagshipCount: number;
  specialistCount: number;
  wonderCount: number;
  domainsCovered: number;
  duplicateIds: number;
  duplicateNames: number;
  duplicateFingerprints: number;
  starterCompatOk: boolean;
  valid: boolean;
}

export interface DistrictStampItem {
  catalogId: string;
  relX: number;
  relZ: number;
  rotQuarter: 0 | 1 | 2 | 3;
}

export interface DistrictStamp {
  id: string;
  name: string;
  items: DistrictStampItem[];
  isStarter?: boolean;
}

export interface AdjacencyLink {
  sourceId: string;
  targetId: string;
  auraType: AuraId;
  bonusPct: number;
  sourceName: string;
  targetName: string;
}

export function footprintDimensions(code: FootprintCode): [number, number] {
  switch (code) {
    case '1x2':
      return [1, 2];
    case '2x1':
      return [2, 1];
    case '2x2':
      return [2, 2];
    case '3x3':
      return [3, 3];
    default:
      return [1, 1];
  }
}

export function computeBuildingVisualStage(level: number, paragonStage = 0): 1 | 2 | 3 | 4 | 5 {
  if (paragonStage >= 1 || level >= 100) return 5;
  if (level >= 50) return 4;
  if (level >= 25) return 3;
  if (level >= 10) return 2;
  return 1;
}
