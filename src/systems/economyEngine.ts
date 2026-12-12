import { META_RELICS } from '../data/catalog';
import { resolveBuildingCatalogEntry } from '../data/catalogCompiler';
import { getMaterialDef, normalizeMaterialId } from '../data/materialMatrix';
import { buildBottleneckAdvice } from '../data/narrativeTemplates';
import type {
  ActiveSprintState,
  AutomatorRules,
  DeliveryContract,
  LoanOfferTier,
  MacroPolicies,
  MarketEvent,
  OfflineReceipt,
  PlacedBuilding,
  RefinerJob,
  ResourceId,
  Specialist,
  SpecialistQuirkId,
  SpecialistRole,
  StaggeredGoalsProgress,
  StarportTradeRoute,
  StarshipInstance,
  WeatherState,
  WorldEconomyCacheEntry,
} from '../types/simContract';
import type { ArchetypeModifiers } from '../universe/archetypes';
import { createSeededRng } from '../universe/prng';
import {
  type ColonyRatesSnapshot,
  computeAdjacencyNetwork,
  planetDiscoveryBonusMult,
} from './economy';
import {
  computeCappedLoanService,
  deliverContractUnits,
  executeMarketBuy,
  getBaseMaterialMarketPrice,
  getLiveMaterialMarketQuote,
} from './marketAndContracts';
import { getPrimaryRecipeForOutput } from './refinerEngine';

export const BASE_OFFLINE_CAP_SEC = 14_400; // 4 hours baseline
export const LIGHTHOUSE_OFFLINE_CAP_SEC = 86_400; // 24 hours with Archive Lighthouse or >= 25 buildings

export interface SpecialistQuirkInfo {
  id: SpecialistQuirkId;
  label: string;
  summary: string;
  speedBonus: number;
  heatReduction: number;
  creditsBonus: number;
  blueprintsBonus: number;
  bioBonus: number;
}

export const SPECIALIST_QUIRKS: Record<SpecialistQuirkId, SpecialistQuirkInfo> = {
  fast_hands: {
    id: 'fast_hands',
    label: 'Fast hands',
    summary: '+18% production speed on assigned module',
    speedBonus: 0.18,
    heatReduction: 0,
    creditsBonus: 0,
    blueprintsBonus: 0,
    bioBonus: 0,
  },
  cool_head: {
    id: 'cool_head',
    label: 'Cool head',
    summary: '-20% heat output on assigned module',
    speedBonus: 0.04,
    heatReduction: 0.2,
    creditsBonus: 0,
    blueprintsBonus: 0,
    bioBonus: 0,
  },
  shrewd: {
    id: 'shrewd',
    label: 'Shrewd',
    summary: '+20% Credits output on assigned module',
    speedBonus: 0,
    heatReduction: 0,
    creditsBonus: 0.2,
    blueprintsBonus: 0,
    bioBonus: 0,
  },
  perfectionist: {
    id: 'perfectionist',
    label: 'Perfectionist',
    summary: '+15% Blueprints output on assigned module',
    speedBonus: 0.05,
    heatReduction: 0,
    creditsBonus: 0,
    blueprintsBonus: 0.15,
    bioBonus: 0,
  },
  night_owl: {
    id: 'night_owl',
    label: 'Night owl',
    summary: '+25% steady twilight & storm output',
    speedBonus: 0.25,
    heatReduction: 0.05,
    creditsBonus: 0,
    blueprintsBonus: 0,
    bioBonus: 0,
  },
  green_thumb: {
    id: 'green_thumb',
    label: 'Green thumb',
    summary: '+25% Bio & Flora yield on assigned module',
    speedBonus: 0.08,
    heatReduction: 0,
    creditsBonus: 0,
    blueprintsBonus: 0,
    bioBonus: 0.25,
  },
};

export interface SpecialistRoleInfo {
  id: SpecialistRole;
  label: string;
  hireCostCredits: number;
  baseSalaryPerMin: number;
  defaultQuirk: SpecialistQuirkId;
}

export const SPECIALIST_ROLES: Record<SpecialistRole, SpecialistRoleInfo> = {
  engineer: {
    id: 'engineer',
    label: 'Systems Engineer',
    hireCostCredits: 180,
    baseSalaryPerMin: 14,
    defaultQuirk: 'fast_hands',
  },
  thermal_tech: {
    id: 'thermal_tech',
    label: 'Thermal Tech',
    hireCostCredits: 220,
    baseSalaryPerMin: 16,
    defaultQuirk: 'cool_head',
  },
  trader: {
    id: 'trader',
    label: 'Trade Factor',
    hireCostCredits: 260,
    baseSalaryPerMin: 20,
    defaultQuirk: 'shrewd',
  },
  logistician: {
    id: 'logistician',
    label: 'Logistics Lead',
    hireCostCredits: 240,
    baseSalaryPerMin: 18,
    defaultQuirk: 'night_owl',
  },
  scientist: {
    id: 'scientist',
    label: 'Lead Scientist',
    hireCostCredits: 300,
    baseSalaryPerMin: 22,
    defaultQuirk: 'perfectionist',
  },
  civic_lead: {
    id: 'civic_lead',
    label: 'Civic Steward',
    hireCostCredits: 210,
    baseSalaryPerMin: 15,
    defaultQuirk: 'green_thumb',
  },
};

const SPECIALIST_FIRST_NAMES = [
  'Kira', 'Milo', 'Sora', 'Nadia', 'Taro', 'Elena', 'Dax', 'Rhea', 'Juno', 'Caleb', 'Yuki', 'Zara',
] as const;
const SPECIALIST_LAST_NAMES = [
  'Chen', 'Voss', 'Orlov', 'Kovacs', 'Patel', 'Sato', 'Mercer', 'Solis', 'Bauer', 'Ndiaye',
] as const;

export function createRecruitedSpecialist(
  role: SpecialistRole,
  existingCount: number,
  seed: string,
): Specialist {
  const rng = createSeededRng(`specialist:${seed}:${role}:${existingCount}`);
  const first =
    SPECIALIST_FIRST_NAMES[Math.floor(rng.next() * SPECIALIST_FIRST_NAMES.length)] ?? 'Kira';
  const last =
    SPECIALIST_LAST_NAMES[Math.floor(rng.next() * SPECIALIST_LAST_NAMES.length)] ?? 'Chen';
  const roleInfo = SPECIALIST_ROLES[role];
  const quirkKeys = Object.keys(SPECIALIST_QUIRKS) as SpecialistQuirkId[];
  const quirkId =
    rng.next() < 0.6
      ? roleInfo.defaultQuirk
      : (quirkKeys[Math.floor(rng.next() * quirkKeys.length)] ?? roleInfo.defaultQuirk);

  return {
    id: `spec-${role}-${existingCount + 1}-${Math.floor(rng.next() * 9999)}`,
    name: `${first} ${last}`,
    role,
    quirkId,
    level: 1,
    salaryCreditsPerMin: roleInfo.baseSalaryPerMin,
    assignedBuildingId: null,
    xp: 0,
  };
}

/**
 * Logarithmic Soft-Cap beyond 5 identical copies on the same planet:
 * EffectiveCount(n) = n <= 5 ? n : 5 + 5 * ln(1 + (n - 5) / 5)
 */
export function computeEffectiveCopyCount(n: number): number {
  if (n <= 5) return Math.max(0, n);
  return 5 + 5 * Math.log(1 + (n - 5) / 5);
}

/**
 * Milestone Speed Breakpoints: Lv 10 = 2x, Lv 25 = 4x, Lv 50 = 8x, Lv 100 = 16x.
 */
export function computeMilestoneSpeedMult(level: number): number {
  if (level >= 100) return 16;
  if (level >= 50) return 8;
  if (level >= 25) return 4;
  if (level >= 10) return 2;
  return 1;
}

/**
 * Exact Coupled Thermal Throttling:
 * eta_thermal = max(0.35, 1.0 - 0.035 * max(0, H_gen - C_cap))
 */
export function computeThermalEfficiency(heatGen: number, coolingCap: number): number {
  const excess = Math.max(0, heatGen - coolingCap);
  return Number(Math.max(0.35, 1.0 - 0.035 * excess).toFixed(4));
}

/**
 * Exact Power Ratio Efficiency:
 * powerEff = load <= gen ? 1.0 : max(0.40, gen / max(1, load))
 */
export function computePowerEfficiency(powerGen: number, powerLoad: number): number {
  if (powerLoad <= powerGen) return 1.0;
  return Number(Math.max(0.4, powerGen / Math.max(1, powerLoad)).toFixed(4));
}

/**
 * Exact Bandwidth Congestion Efficiency:
 * util = demand / max(10, supply)
 * eff = util <= 1.0 ? 1.0 : max(0.55, 1.0 - 0.25 * (util - 1.0))
 */
export function computeBandwidthEfficiency(
  bandwidthDemand: number,
  bandwidthSupply: number,
): { utilization: number; efficiency: number } {
  const safeSupply = Math.max(10, bandwidthSupply);
  const utilization = Number((Math.max(0, bandwidthDemand) / safeSupply).toFixed(4));
  const efficiency =
    utilization <= 1.0
      ? 1.0
      : Number(Math.max(0.55, 1.0 - 0.25 * (utilization - 1.0)).toFixed(4));
  return { utilization, efficiency };
}

export interface PolicyMultipliers {
  overclockSpeedMult: number;
  overclockHeatMult: number;
  rdReinvestPct: number;
  qualitySellMult: number;
  qualityCraftSpeedMult: number;
  rushOutputSpeedMult: number;
  rushHeatMult: number;
  happinessPolicyDelta: number;
  combinedSpeedMult: number;
  combinedHeatMult: number;
}

/**
 * Exact 3-Slider Macro Policy Curves:
 * 1. overclockRatio (-1..+1): speed 0.85x..1.40x, heat 0.65x..1.65x
 * 2. rdReinvestPct (0..0.5): converts gross Credits/min -> Blueprints/min (+1 BP / 180 Cr)
 * 3. qualityVsRush (-1..+1): Quality +20% sell, +10 happiness, -12% craft speed; Rush +25% output, -10 happiness, +10% heat
 */
export function computePolicyMultipliers(policies: MacroPolicies): PolicyMultipliers {
  const oc = Math.max(-1, Math.min(1, policies.overclockRatio));
  const rd = Math.max(0, Math.min(0.5, policies.rdReinvestPct));
  const qr = Math.max(-1, Math.min(1, policies.qualityVsRush));

  const overclockSpeedMult = Number(
    (1.0 + (oc > 0 ? 0.4 * oc : 0.15 * oc)).toFixed(4),
  );
  const overclockHeatMult = Number(
    (1.0 + (oc > 0 ? 0.65 * oc : 0.35 * oc)).toFixed(4),
  );

  const qualityAmt = qr < 0 ? Math.abs(qr) : 0;
  const rushAmt = qr > 0 ? qr : 0;

  const qualitySellMult = Number((1.0 + 0.2 * qualityAmt).toFixed(4));
  const qualityCraftSpeedMult = Number((1.0 - 0.12 * qualityAmt).toFixed(4));
  const rushOutputSpeedMult = Number((1.0 + 0.25 * rushAmt).toFixed(4));
  const rushHeatMult = Number((1.0 + 0.1 * rushAmt).toFixed(4));
  const happinessPolicyDelta = Number((10 * qualityAmt - 10 * rushAmt).toFixed(2));

  return {
    overclockSpeedMult,
    overclockHeatMult,
    rdReinvestPct: rd,
    qualitySellMult,
    qualityCraftSpeedMult,
    rushOutputSpeedMult,
    rushHeatMult,
    happinessPolicyDelta,
    combinedSpeedMult: Number((overclockSpeedMult * rushOutputSpeedMult).toFixed(4)),
    combinedHeatMult: Number((overclockHeatMult * rushHeatMult).toFixed(4)),
  };
}

/**
 * Colony Resonance Sync (AFK Arena Resonating Crystal mechanic):
 * Takes the player's top 3 highest-level Specialists; returns the 3rd-highest level
 * (or lowest existing when < 3, or 1 if none).
 */
export function computeColonyResonanceLevel(specialists: readonly Specialist[]): number {
  if (specialists.length === 0) return 1;
  const sortedDesc = [...specialists]
    .map((s) => Math.max(1, Math.floor(s.level)))
    .sort((a, b) => b - a);
  if (sortedDesc.length >= 3) {
    return sortedDesc[2]!;
  }
  return sortedDesc[sortedDesc.length - 1] ?? 1;
}

export function getEffectiveSpecialistLevel(
  specialist: Specialist,
  allSpecialists: readonly Specialist[],
): number {
  const resonance = computeColonyResonanceLevel(allSpecialists);
  return Math.max(1, Math.max(specialist.level, resonance));
}

export function computeSpecialistBuildingBonus(
  specialist: Specialist | undefined,
  allSpecialists: readonly Specialist[],
): {
  effectiveLevel: number;
  speedMult: number;
  heatMult: number;
  creditsMult: number;
  blueprintsMult: number;
} {
  if (!specialist) {
    return {
      effectiveLevel: 0,
      speedMult: 1,
      heatMult: 1,
      creditsMult: 1,
      blueprintsMult: 1,
    };
  }
  const effectiveLevel = getEffectiveSpecialistLevel(specialist, allSpecialists);
  const quirk = SPECIALIST_QUIRKS[specialist.quirkId];
  const levelBoost = (effectiveLevel - 1) * 0.035;
  return {
    effectiveLevel,
    speedMult: Number((1 + levelBoost + quirk.speedBonus).toFixed(4)),
    heatMult: Number(Math.max(0.55, 1 - quirk.heatReduction).toFixed(4)),
    creditsMult: Number((1 + levelBoost * 0.6 + quirk.creditsBonus).toFixed(4)),
    blueprintsMult: Number((1 + levelBoost * 0.5 + quirk.blueprintsBonus).toFixed(4)),
  };
}

/**
 * Archive Lighthouse 24-Hour Offline Upgrade:
 * Expands offline cap from 14,400s (4h) to 86,400s (24h) if any colonized world
 * contains `archive_lighthouse` OR total built buildings >= 25.
 */
export function computeUnlockedOfflineCapSec(buildings: readonly PlacedBuilding[]): number {
  const built = buildings.filter((b) => !b.isGhost);
  const hasLighthouse = built.some(
    (b) => b.catalogId === 'archive_lighthouse' || b.catalogId === 'wonder_archive_lighthouse',
  );
  if (hasLighthouse || built.length >= 25) {
    return LIGHTHOUSE_OFFLINE_CAP_SEC;
  }
  return BASE_OFFLINE_CAP_SEC;
}

export interface PnlLineItem {
  id: string;
  label: string;
  creditsPerMin: number;
  category: 'building' | 'route' | 'world' | 'payroll' | 'rd' | 'loan';
}

export interface BuildingLiveStatus {
  buildingId: string;
  name: string;
  starvedMaterialId: string | null;
  starvedReason: string | null;
  overheating: boolean;
  unpowered: boolean;
  throttleFactor: number; // 1.0 normal, 0.25 starved
  creditsPerMin: number;
  sparksPerSec: number;
  heatGen: number;
  coolingCap: number;
  bandwidthDemand: number;
}

export interface LogisticsFlowLink {
  id: string;
  sourceId: string;
  targetId: string;
  sourceX: number;
  sourceZ: number;
  targetX: number;
  targetZ: number;
  tierColorHex: string;
  speedFactor: number;
  starved: boolean;
}

export interface MacroEconomyInput {
  buildings: readonly PlacedBuilding[];
  activePortalCode: string;
  materials: Record<string, number>;
  policies: MacroPolicies;
  specialists: readonly Specialist[];
  starportRoutes: readonly StarportTradeRoute[];
  starships: readonly StarshipInstance[];
  activeLoans: readonly LoanOfferTier[];
  worldEconomyCache: Record<string, WorldEconomyCacheEntry>;
  metaUpgradeLevels: Record<string, number>;
  sprint: ActiveSprintState;
  modifiers?: ArchetypeModifiers;
  weatherState?: WeatherState;
  carvedCanalCount?: number;
  completedPlanetFaunaCount?: number;
  achievementsUnlockedCount?: number;
  overheatTestBonusHeat?: number;
  worldParagonTier?: number;
  constellationOutputMult?: number;
  constellationPowerMult?: number;
  constellationCoolingBonus?: number;
  constellationCreditsMult?: number;
  constellationBlueprintsMult?: number;
  constellationOfflineBonusHours?: number;
  vaultEconomyMult?: number;
}

export interface MacroEconomySnapshot {
  powerGen: number;
  powerLoad: number;
  powerEfficiency: number;
  heatGen: number;
  coolingCap: number;
  thermalEfficiency: number;
  bandwidthSupply: number;
  bandwidthDemand: number;
  bandwidthUtilization: number;
  bandwidthEfficiency: number;
  cityHappiness: number;
  happinessMult: number;
  colonyResonanceLevel: number;
  sparksPerSec: number;
  activeWorldCreditsPerMin: number;
  starportCreditsPerMin: number;
  multiWorldCreditsPerMin: number;
  multiWorldSparksPerSec: number;
  grossCreditsPerMin: number;
  payrollCreditsPerMin: number;
  rdReinvestCreditsPerMin: number;
  loanServiceCreditsPerMin: number;
  netCreditsPerMin: number;
  blueprintsPerMin: number;
  bottleneckIds: string[];
  bottleneckReasons: Record<string, string>;
  perBuildingStatus: Record<string, BuildingLiveStatus>;
  topEarners: PnlLineItem[];
  topDrains: PnlLineItem[];
  logisticsLinks: LogisticsFlowLink[];
  unlockedOfflineCapSec: number;
  activeWorldCacheEntry: WorldEconomyCacheEntry;
}

export function evaluateMacroEconomy(input: MacroEconomyInput): MacroEconomySnapshot {
  const activeBuilt = input.buildings.filter(
    (b) => !b.isGhost && b.worldCode === input.activePortalCode,
  );
  const policyMults = computePolicyMultipliers(input.policies);
  const adjacencyNet = computeAdjacencyNetwork(activeBuilt, input.activePortalCode);
  const resonanceLevel = computeColonyResonanceLevel(input.specialists);

  const mods = input.modifiers;
  const weatherState = input.weatherState ?? 'clear';
  const carvedCanals = input.carvedCanalCount ?? 0;

  const weatherSolarMult =
    weatherState === 'storm' ? 0.72 : weatherState === 'gathering' ? 0.88 : 1.0;
  const solarBiomeMult = (mods?.solarMult ?? 1) * weatherSolarMult;
  const yieldBiomeMult =
    (mods?.yieldMult ?? 1) *
    (weatherState === 'storm' && mods && mods.stormSparksMult > 1
      ? 1 + (mods.stormSparksMult - 1) * 0.25
      : 1);
  const discoveryMult = planetDiscoveryBonusMult(input.completedPlanetFaunaCount ?? 0);
  const achievementMult = 1 + 0.02 * Math.max(0, input.achievementsUnlockedCount ?? 0);
  const blueprintRelicMult =
    1 + (input.metaUpgradeLevels.orbital_blueprint ?? 0) * META_RELICS.orbital_blueprint.bonusPerLevel;
  const worldParagonMult = 1 + 0.75 * Math.max(0, Math.min(5, input.worldParagonTier ?? 0));
  const constellationOutputMult = Math.max(1, input.constellationOutputMult ?? 1);
  const constellationPowerMult = Math.max(1, input.constellationPowerMult ?? 1);
  const constellationCoolingBonus = Math.max(0, input.constellationCoolingBonus ?? 0);
  const constellationCreditsMult = Math.max(1, input.constellationCreditsMult ?? 1);
  const constellationBlueprintsMult = Math.max(1, input.constellationBlueprintsMult ?? 1);

  const powerCapMult =
    (1 + (input.metaUpgradeLevels.cryo_capacitor ?? 0) * META_RELICS.cryo_capacitor.bonusPerLevel) *
    constellationPowerMult *
    (input.sprint.active ? input.sprint.powerMultiplier : 1);

  const specialistByBuilding = new Map<string, Specialist>();
  let payrollCreditsPerMin = 0;
  for (const sp of input.specialists) {
    payrollCreditsPerMin += sp.salaryCreditsPerMin;
    if (sp.assignedBuildingId) {
      specialistByBuilding.set(sp.assignedBuildingId, sp);
    }
  }

  // Duplicate copy counts on active world for exact logarithmic soft-cap
  const copyCounts = new Map<string, number>();
  for (const b of activeBuilt) {
    const entry = resolveBuildingCatalogEntry(b);
    copyCounts.set(entry.id, (copyCounts.get(entry.id) ?? 0) + 1);
  }

  // Pass 1: Grid totals (Power, Heat/Cooling, Bandwidth, Habitat coverage)
  let powerGen = 0;
  let powerLoad = 0;
  let heatGen = Math.max(0, input.overheatTestBonusHeat ?? 0);
  let coolingCap =
    12 +
    Math.max(0, (mods?.coolingBonus ?? 0) * 0.8) +
    Math.min(48, carvedCanals * 8) +
    constellationCoolingBonus;
  let bandwidthSupply = 18;
  let bandwidthDemand = 0;
  let habitatCapacity = 0;
  let decorCount = 0;

  for (const b of activeBuilt) {
    const entry = resolveBuildingCatalogEntry(b);
    const spBonus = computeSpecialistBuildingBonus(
      specialistByBuilding.get(b.id),
      input.specialists,
    );
    const lvlScale = 1 + (b.level - 1) * 0.22;
    const isSolar = b.type === 'solar_collector' || entry.traitId === 'solar_tuned';

    if (entry.powerDelta >= 0) {
      powerGen += entry.powerDelta * lvlScale * powerCapMult * (isSolar ? solarBiomeMult : 1);
    } else {
      powerLoad += Math.abs(entry.powerDelta) * (1 + (b.level - 1) * 0.14);
    }

    const bHeat = entry.heatDelta * (1 + (b.level - 1) * 0.12) * policyMults.combinedHeatMult * spBonus.heatMult;
    heatGen += bHeat;
    coolingCap += entry.coolingCap * (1 + (b.level - 1) * 0.18);

    if (
      entry.domainId === 'logistics_transit' ||
      entry.domainId === 'starports_fleets' ||
      entry.domainId === 'civic_core' ||
      entry.auraType === 'bandwidth_mesh'
    ) {
      bandwidthSupply += 14 * (1 + (b.level - 1) * 0.12);
    }
    bandwidthDemand += 2.2 + (entry.inputRecipe.length > 0 ? 3.5 : 0) + (entry.progressionTier >= 3 ? 2 : 0);

    if (entry.habitatShelterRadius > 0 || entry.domainId === 'housing_habitats' || b.type === 'command_spire') {
      habitatCapacity += 1;
    }
    if (entry.isDecorMorale || entry.auraType === 'morale_glow') {
      decorCount += 1;
    }
  }

  const powerEfficiency = computePowerEfficiency(powerGen, powerLoad);
  const thermalEfficiency = computeThermalEfficiency(heatGen, coolingCap);
  const bw = computeBandwidthEfficiency(bandwidthDemand, bandwidthSupply);

  // Citizen Happiness (0..100)
  const habitatRatio = activeBuilt.length > 0 ? Math.min(1, (habitatCapacity * 4) / activeBuilt.length) : 1;
  const rawHappiness =
    62 +
    habitatRatio * 14 +
    Math.min(16, decorCount * 4) +
    (thermalEfficiency - 1) * 38 +
    (powerEfficiency - 1) * 32 +
    policyMults.happinessPolicyDelta;
  const cityHappiness = Math.round(Math.max(0, Math.min(100, rawHappiness)));
  const happinessMult =
    cityHappiness < 30
      ? 0.8
      : cityHappiness >= 85
        ? 1.3
        : Number((0.8 + ((cityHappiness - 30) / 55) * 0.5).toFixed(4));

  const vaultEconomyMult = Math.max(1, Math.min(3.5, input.vaultEconomyMult ?? 1));

  const globalMult =
    blueprintRelicMult *
    constellationOutputMult *
    worldParagonMult *
    vaultEconomyMult *
    (input.sprint.active ? input.sprint.yieldMultiplier : 1) *
    yieldBiomeMult *
    discoveryMult *
    achievementMult *
    adjacencyNet.decorMoraleMult *
    happinessMult *
    thermalEfficiency *
    bw.efficiency *
    policyMults.combinedSpeedMult;

  // Pass 2: Evaluate each structure's production, multi-stage I/O bottlenecks & P&L
  const perBuildingStatus: Record<string, BuildingLiveStatus> = {};
  const bottleneckIds: string[] = [];
  const bottleneckReasons: Record<string, string> = {};
  const earnerLines: PnlLineItem[] = [];

  let sparksPerSec = 0;
  let activeWorldCreditsPerMin = 0;
  let directBlueprintsPerMin = 0;

  const isOverheatingGrid = thermalEfficiency < 0.88;
  const isBrownoutGrid = powerEfficiency < 0.88;

  for (const b of activeBuilt) {
    const entry = resolveBuildingCatalogEntry(b);
    const copies = copyCounts.get(entry.id) ?? 1;
    const effCopies = computeEffectiveCopyCount(copies);
    const softCapFactor = copies > 0 ? effCopies / copies : 1;
    const milestoneMult = computeMilestoneSpeedMult(b.level);
    const lvlGrowth = 1 + (b.level - 1) * 0.16;
    const adjMult = adjacencyNet.perBuildingBonusMult[b.id] ?? 1;
    const spBonus = computeSpecialistBuildingBonus(
      specialistByBuilding.get(b.id),
      input.specialists,
    );

    // Check multi-stage material inputs
    let starvedMaterialId: string | null = null;
    let starvedReason: string | null = null;
    for (const req of entry.inputRecipe) {
      const canon = normalizeMaterialId(req.materialId);
      const stock = input.materials[canon] ?? 0;
      if (stock <= 0.0001) {
        starvedMaterialId = canon;
        const matName = getMaterialDef(canon)?.name ?? canon;
        starvedReason = buildBottleneckAdvice('material', { materialName: matName });
        break;
      }
    }

    const drawsPower = entry.powerDelta < 0;
    const unpowered = drawsPower && isBrownoutGrid;
    const overheating = entry.heatDelta > 0 && isOverheatingGrid;
    const throttleFactor = starvedMaterialId ? 0.25 : 1.0;

    if (starvedMaterialId) {
      bottleneckIds.push(b.id);
      bottleneckReasons[b.id] = starvedReason!;
    } else if (overheating) {
      bottleneckIds.push(b.id);
      bottleneckReasons[b.id] = buildBottleneckAdvice('thermal');
    } else if (unpowered) {
      bottleneckIds.push(b.id);
      bottleneckReasons[b.id] = buildBottleneckAdvice('power');
    }

    const effPower = drawsPower ? powerEfficiency : 1.0;
    const buildingMult =
      lvlGrowth *
      milestoneMult *
      softCapFactor *
      adjMult *
      effPower *
      globalMult *
      spBonus.speedMult *
      throttleFactor;

    const bSparks = entry.sparksPerSec * buildingMult;
    // Baseline Credits/min scales smoothly with both explicit trade value and industrial spark output
    const baseCr = Math.max(entry.creditsPerMin, entry.sparksPerSec * 10);
    const bCredits = baseCr * buildingMult * spBonus.creditsMult * constellationCreditsMult;
    const bBlueprints = entry.blueprintsPerMin * buildingMult * spBonus.blueprintsMult * constellationBlueprintsMult;

    sparksPerSec += bSparks;
    activeWorldCreditsPerMin += bCredits;
    directBlueprintsPerMin += bBlueprints;

    perBuildingStatus[b.id] = {
      buildingId: b.id,
      name: entry.name,
      starvedMaterialId,
      starvedReason,
      overheating,
      unpowered,
      throttleFactor,
      creditsPerMin: Number(bCredits.toFixed(1)),
      sparksPerSec: Number(bSparks.toFixed(2)),
      heatGen: Number((entry.heatDelta * policyMults.combinedHeatMult * spBonus.heatMult).toFixed(1)),
      coolingCap: Number(entry.coolingCap.toFixed(1)),
      bandwidthDemand: Number((2.2 + (entry.inputRecipe.length > 0 ? 3.5 : 0)).toFixed(1)),
    };

    if (bCredits >= 1) {
      earnerLines.push({
        id: b.id,
        label: `${entry.name} (Lv ${b.level})`,
        creditsPerMin: Number(bCredits.toFixed(1)),
        category: 'building',
      });
    }
  }

  // Pass 3: Starport Inter-World Trade Routes
  let starportCreditsPerMin = 0;
  for (const route of input.starportRoutes) {
    if (!route.active) continue;
    const ship = input.starships.find((sh) => sh.id === route.assignedShipId);
    const haulerMult = ship?.dna.shipClass === 'hauler' ? 2.0 : ship ? 1.25 : 1.0;
    const matPrice = getBaseMaterialMarketPrice(route.materialId);
    const stock = input.materials[normalizeMaterialId(route.materialId)] ?? 0;
    // Routes exporting to orbital station or another world earn steady trade margin
    const flowActiveMult = stock > 0 ? 1.0 : 0.35;
    const routeCr = route.unitsPerMin * haulerMult * matPrice * 0.42 * flowActiveMult * policyMults.qualitySellMult;
    starportCreditsPerMin += routeCr;
    earnerLines.push({
      id: route.id,
      label: `Starport route: ${getMaterialDef(route.materialId)?.name ?? route.materialId}`,
      creditsPerMin: Number(routeCr.toFixed(1)),
      category: 'route',
    });
  }

  // Pass 4: Multi-World Colony Aggregation from worldEconomyCache (excluding active world)
  let multiWorldCreditsPerMin = 0;
  let multiWorldSparksPerSec = 0;
  for (const [worldCode, cached] of Object.entries(input.worldEconomyCache)) {
    if (worldCode === input.activePortalCode) continue;
    if (cached.buildingCount <= 0) continue;
    multiWorldCreditsPerMin += Math.max(0, cached.creditsPerMin);
    multiWorldSparksPerSec += Math.max(0, cached.sparksPerSec);
    if (cached.creditsPerMin >= 1) {
      earnerLines.push({
        id: `world-${worldCode}`,
        label: `Off-world colony (${worldCode.slice(0, 9)})`,
        creditsPerMin: Number(cached.creditsPerMin.toFixed(1)),
        category: 'world',
      });
    }
  }

  const grossCreditsPerMin = Number(
    (activeWorldCreditsPerMin + starportCreditsPerMin + multiWorldCreditsPerMin).toFixed(1),
  );

  // R&D Reinvestment Policy Slider conversion (+1 Blueprint per 180 Cr reinvested)
  const rdReinvestCreditsPerMin = Number(
    (Math.max(0, grossCreditsPerMin) * policyMults.rdReinvestPct).toFixed(1),
  );
  const rdBlueprintsPerMin =
    (rdReinvestCreditsPerMin / 180) * blueprintRelicMult;
  const blueprintsPerMin = Number((directBlueprintsPerMin + rdBlueprintsPerMin).toFixed(2));

  // Forgiving Frontier Loan Service (strictly <= 35% of positive gross Credits/min)
  const loanService = computeCappedLoanService(
    input.activeLoans,
    grossCreditsPerMin,
    1,
  );
  const loanServiceCreditsPerMin = loanService.serviceCreditsPerMin;

  const drainLines: PnlLineItem[] = [];
  if (payrollCreditsPerMin > 0) {
    drainLines.push({
      id: 'drain-payroll',
      label: `Specialist payroll (${input.specialists.length})`,
      creditsPerMin: Number(payrollCreditsPerMin.toFixed(1)),
      category: 'payroll',
    });
  }
  if (rdReinvestCreditsPerMin > 0) {
    drainLines.push({
      id: 'drain-rd',
      label: `R&D Blueprints (${Math.round(policyMults.rdReinvestPct * 100)}%)`,
      creditsPerMin: rdReinvestCreditsPerMin,
      category: 'rd',
    });
  }
  if (loanServiceCreditsPerMin > 0) {
    drainLines.push({
      id: 'drain-loans',
      label: 'Frontier loan service (<=35% cap)',
      creditsPerMin: loanServiceCreditsPerMin,
      category: 'loan',
    });
  }

  const netCreditsPerMin = Number(
    (
      grossCreditsPerMin -
      payrollCreditsPerMin -
      rdReinvestCreditsPerMin -
      loanServiceCreditsPerMin
    ).toFixed(1),
  );

  // Build visible 3D Logistics Flow Links between producers, refiners, hubs, and starports
  const logisticsLinks: LogisticsFlowLink[] = [];
  const hub =
    activeBuilt.find((b) => b.type === 'command_spire' || b.catalogId === 'base_core') ??
    activeBuilt[0];

  if (hub && activeBuilt.length > 1) {
    const speedFactor = Math.max(0.35, policyMults.combinedSpeedMult * thermalEfficiency * bw.efficiency);
    for (let i = 0; i < activeBuilt.length && logisticsLinks.length < 48; i++) {
      const b = activeBuilt[i]!;
      if (b.id === hub.id) continue;
      const entry = resolveBuildingCatalogEntry(b);
      const status = perBuildingStatus[b.id];
      const tierColorHex =
        entry.domainId === 'energy_grids'
          ? '#fbbf24'
          : entry.domainId === 'refining_metallurgy' || entry.domainId === 'precision_manufacturing'
            ? '#38bdf8'
            : entry.domainId === 'commerce_markets' || entry.domainId === 'starports_fleets'
              ? '#34d399'
              : '#f59e0b';

      logisticsLinks.push({
        id: `flow-${b.id}-${hub.id}`,
        sourceId: b.id,
        targetId: hub.id,
        sourceX: b.x,
        sourceZ: b.z,
        targetX: hub.x,
        targetZ: hub.z,
        tierColorHex,
        speedFactor: status?.starvedMaterialId ? 0.12 : speedFactor,
        starved: Boolean(status?.starvedMaterialId),
      });
    }
  }

  const topEarners = earnerLines
    .sort((a, b) => b.creditsPerMin - a.creditsPerMin)
    .slice(0, 3);
  const topDrains = drainLines
    .sort((a, b) => b.creditsPerMin - a.creditsPerMin)
    .slice(0, 3);

  const constellationOfflineBonusSec = Math.max(0, input.constellationOfflineBonusHours ?? 0) * 3600;
  const unlockedOfflineCapSec = Math.min(
    LIGHTHOUSE_OFFLINE_CAP_SEC,
    computeUnlockedOfflineCapSec(input.buildings) + constellationOfflineBonusSec,
  );

  const activeWorldCacheEntry: WorldEconomyCacheEntry = {
    sparksPerSec: Number(sparksPerSec.toFixed(2)),
    creditsPerMin: Number(activeWorldCreditsPerMin.toFixed(1)),
    blueprintsPerMin: Number(directBlueprintsPerMin.toFixed(2)),
    buildingCount: activeBuilt.length,
  };

  return {
    powerGen: Math.round(powerGen),
    powerLoad: Math.round(powerLoad),
    powerEfficiency,
    heatGen: Math.round(heatGen),
    coolingCap: Math.round(coolingCap),
    thermalEfficiency,
    bandwidthSupply: Math.round(bandwidthSupply),
    bandwidthDemand: Math.round(bandwidthDemand),
    bandwidthUtilization: bw.utilization,
    bandwidthEfficiency: bw.efficiency,
    cityHappiness,
    happinessMult,
    colonyResonanceLevel: resonanceLevel,
    sparksPerSec: Number((sparksPerSec + multiWorldSparksPerSec).toFixed(2)),
    activeWorldCreditsPerMin: Number(activeWorldCreditsPerMin.toFixed(1)),
    starportCreditsPerMin: Number(starportCreditsPerMin.toFixed(1)),
    multiWorldCreditsPerMin: Number(multiWorldCreditsPerMin.toFixed(1)),
    multiWorldSparksPerSec: Number(multiWorldSparksPerSec.toFixed(2)),
    grossCreditsPerMin,
    payrollCreditsPerMin: Number(payrollCreditsPerMin.toFixed(1)),
    rdReinvestCreditsPerMin,
    loanServiceCreditsPerMin,
    netCreditsPerMin,
    blueprintsPerMin,
    bottleneckIds,
    bottleneckReasons,
    perBuildingStatus,
    topEarners,
    topDrains,
    logisticsLinks,
    unlockedOfflineCapSec,
    activeWorldCacheEntry,
  };
}

export interface MacroTickResult {
  nextCredits: number;
  nextBlueprints: number;
  nextMaterials: Record<string, number>;
  nextLoans: LoanOfferTier[];
  snapshot: MacroEconomySnapshot;
}

/**
 * Pure simulation tick for Layer 1–3 macroeconomy:
 * - Evaluates multi-stage I/O chains, consumes inputs gracefully (never negative), produces outputs.
 * - Accrues Credits & Blueprints (with forgiving <=35% capped loan servicing, never below 0).
 */
export function stepMacroEconomyTick(
  input: MacroEconomyInput,
  credits: number,
  blueprints: number,
  dtSec: number,
): MacroTickResult {
  const snapshot = evaluateMacroEconomy(input);
  const nextMaterials = { ...input.materials };

  const activeBuilt = input.buildings.filter(
    (b) => !b.isGhost && b.worldCode === input.activePortalCode,
  );
  const dtMin = dtSec / 60;

  // Smooth multi-stage material I/O consumption & production
  for (const b of activeBuilt) {
    const entry = resolveBuildingCatalogEntry(b);
    const status = snapshot.perBuildingStatus[b.id];
    if (!status) continue;

    if (entry.inputRecipe.length > 0 && !status.starvedMaterialId) {
      let canConsume = true;
      for (const req of entry.inputRecipe) {
        const canon = normalizeMaterialId(req.materialId);
        const needed = req.perMin * dtMin;
        if ((nextMaterials[canon] ?? 0) < needed) {
          canConsume = false;
          break;
        }
      }
      if (canConsume) {
        for (const req of entry.inputRecipe) {
          const canon = normalizeMaterialId(req.materialId);
          nextMaterials[canon] = Math.max(
            0,
            (nextMaterials[canon] ?? 0) - req.perMin * dtMin,
          );
        }
      }
    }

    if (entry.outputMaterialId && entry.outputPerMin && entry.outputPerMin > 0) {
      const canonOut = normalizeMaterialId(entry.outputMaterialId);
      const gain = entry.outputPerMin * dtMin * status.throttleFactor;
      nextMaterials[canonOut] = (nextMaterials[canonOut] ?? 0) + gain;
    }
  }

  // Loan servicing strictly capped <= 35% of positive gross Credits/min
  const loanRes = computeCappedLoanService(
    input.activeLoans,
    snapshot.grossCreditsPerMin,
    dtSec,
  );

  // Credits delta (payroll + R&D + loan service can never push credits negative)
  const netBeforeLoan =
    ((snapshot.grossCreditsPerMin -
      snapshot.payrollCreditsPerMin -
      snapshot.rdReinvestCreditsPerMin) /
      60) *
    dtSec;
  const nextCredits = Number(
    Math.max(0, credits + netBeforeLoan - loanRes.paidThisStep).toFixed(4),
  );
  const nextBlueprints = Number(
    Math.max(0, blueprints + (snapshot.blueprintsPerMin / 60) * dtSec).toFixed(4),
  );

  return {
    nextCredits,
    nextBlueprints,
    nextMaterials,
    nextLoans: loanRes.nextLoans,
    snapshot,
  };
}

export interface StaggeredGoalItem {
  horizon: 'short' | 'medium' | 'long';
  timeframe: '2m' | '20m' | '2h';
  title: string;
  progressLabel: string;
  completed: boolean;
}

/**
 * Layer 4: Always surfaces 3 simultaneous, plain-English achievable goals (2m · 20m · 2h).
 */
export function computeActiveStaggeredGoals(input: {
  buildings: readonly PlacedBuilding[];
  specialists: readonly Specialist[];
  starportRoutes: readonly StarportTradeRoute[];
  activeContracts: readonly DeliveryContract[];
  snapshot: MacroEconomySnapshot;
  staggeredGoals: StaggeredGoalsProgress;
}): [StaggeredGoalItem, StaggeredGoalItem, StaggeredGoalItem] {
  const built = input.buildings.filter((b) => !b.isGhost);
  const maxLvl = built.reduce((acc, b) => Math.max(acc, b.level), 1);
  const nextBreakpoint = maxLvl < 10 ? 10 : maxLvl < 25 ? 25 : maxLvl < 50 ? 50 : 100;
  const completedContracts = input.activeContracts.filter((c) => c.completed).length;

  const shortGoal: StaggeredGoalItem =
    completedContracts === 0 && input.activeContracts.length > 0
      ? {
          horizon: 'short',
          timeframe: '2m',
          title: 'Deliver a Market contract',
          progressLabel: `${completedContracts}/1 done`,
          completed: false,
        }
      : {
          horizon: 'short',
          timeframe: '2m',
          title: `Reach Lv ${nextBreakpoint} speed tier`,
          progressLabel: `Lv ${maxLvl}/${nextBreakpoint}`,
          completed: maxLvl >= nextBreakpoint,
        };

  const assignedSpecs = input.specialists.filter((s) => s.assignedBuildingId !== null).length;
  const mediumGoal: StaggeredGoalItem =
    assignedSpecs === 0
      ? {
          horizon: 'medium',
          timeframe: '20m',
          title: 'Assign a Specialist',
          progressLabel: `${assignedSpecs}/1 assigned`,
          completed: false,
        }
      : input.snapshot.thermalEfficiency < 0.99
        ? {
            horizon: 'medium',
            timeframe: '20m',
            title: 'Balance thermal grid to 100%',
            progressLabel: `${Math.round(input.snapshot.thermalEfficiency * 100)}%`,
            completed: false,
          }
        : {
            horizon: 'medium',
            timeframe: '20m',
            title: 'Grow colony to 12 modules',
            progressLabel: `${built.length}/12`,
            completed: built.length >= 12,
          };

  const activeRoutes = input.starportRoutes.filter((r) => r.active).length;
  const hasLighthouse = built.some((b) => b.catalogId === 'archive_lighthouse');
  const longGoal: StaggeredGoalItem =
    activeRoutes === 0
      ? {
          horizon: 'long',
          timeframe: '2h',
          title: 'Open a Starport trade route',
          progressLabel: `${activeRoutes}/1 active`,
          completed: false,
        }
      : {
          horizon: 'long',
          timeframe: '2h',
          title: 'Unlock 24h Archive Lighthouse',
          progressLabel: hasLighthouse || built.length >= 25 ? '24h active' : `${built.length}/25`,
          completed: hasLighthouse || built.length >= 25,
        };

  return [shortGoal, mediumGoal, longGoal];
}

export interface AutomatorStepInput {
  enabled: boolean;
  rules: AutomatorRules;
  policies: MacroPolicies;
  snapshot: MacroEconomySnapshot;
  credits: number;
  blueprints: number;
  licenseSeals: number;
  materials: Record<string, number>;
  contracts: readonly DeliveryContract[];
  activeEvent: MarketEvent | null;
  flowRatios: Record<string, number>;
  costBasis: Record<string, number>;
  refinerQueues: readonly RefinerJob[];
}

export interface AutomatorStepOutput {
  changed: boolean;
  actionsTaken: string[];
  nextPolicies: MacroPolicies;
  nextCredits: number;
  nextBlueprints: number;
  nextLicenseSeals: number;
  nextMaterials: Record<string, number>;
  nextContracts: DeliveryContract[];
  nextFlowRatios: Record<string, number>;
  nextCostBasis: Record<string, number>;
  queuedRefinerRecipeId: string | null;
}

/**
 * Layer 4: Safe opt-in Colony Automator (runs once every 5s when enabled).
 */
export function evaluateColonyAutomator(input: AutomatorStepInput): AutomatorStepOutput {
  const result: AutomatorStepOutput = {
    changed: false,
    actionsTaken: [],
    nextPolicies: { ...input.policies },
    nextCredits: input.credits,
    nextBlueprints: input.blueprints,
    nextLicenseSeals: input.licenseSeals,
    nextMaterials: { ...input.materials },
    nextContracts: [...input.contracts],
    nextFlowRatios: { ...input.flowRatios },
    nextCostBasis: { ...input.costBasis },
    queuedRefinerRecipeId: null,
  };

  if (!input.enabled) return result;

  // 1) auto_eco_cool: slide overclockRatio toward -0.5 if thermalEfficiency < 0.85
  if (input.rules.auto_eco_cool) {
    if (input.snapshot.thermalEfficiency < 0.85 && result.nextPolicies.overclockRatio > -0.5) {
      result.nextPolicies.overclockRatio = Number(
        Math.max(-0.5, result.nextPolicies.overclockRatio - 0.5).toFixed(2),
      );
      result.changed = true;
      result.actionsTaken.push('Eco-cool engaged to stabilize thermals');
    } else if (
      input.snapshot.thermalEfficiency >= 0.98 &&
      result.nextPolicies.overclockRatio < 0
    ) {
      result.nextPolicies.overclockRatio = Number(
        Math.min(0, result.nextPolicies.overclockRatio + 0.25).toFixed(2),
      );
      result.changed = true;
    }
  }

  // 2) auto_claim_contracts: deliver completed contracts automatically when stock covers qtyRequired
  if (input.rules.auto_claim_contracts) {
    const policyMults = computePolicyMultipliers(result.nextPolicies);
    for (const c of result.nextContracts) {
      if (c.completed) continue;
      const canon = normalizeMaterialId(c.materialId);
      const needed = Math.max(0, c.qtyRequired - c.qtyDelivered);
      if ((result.nextMaterials[canon] ?? 0) >= needed) {
        const delivered = deliverContractUnits(
          c.id,
          result.nextContracts,
          result.nextMaterials,
          policyMults.qualitySellMult,
        );
        if (delivered.ok) {
          result.nextContracts = delivered.nextContracts;
          result.nextMaterials = delivered.nextMaterials;
          result.nextCredits = Number((result.nextCredits + delivered.creditsEarned).toFixed(2));
          result.nextBlueprints = Number(
            (result.nextBlueprints + delivered.blueprintsEarned).toFixed(2),
          );
          result.nextLicenseSeals += delivered.sealsEarned;
          result.changed = true;
          result.actionsTaken.push(`Auto-delivered ${c.clientName} contract`);
        }
      }
    }
  }

  // 3) auto_buy_dips: invest up to 15% of Credits during a wholesale_dip (<= 0.68x)
  if (
    input.rules.auto_buy_dips &&
    input.activeEvent &&
    input.activeEvent.kind === 'wholesale_dip' &&
    input.activeEvent.priceMultiplier <= 0.68 &&
    result.nextCredits >= 60
  ) {
    const targetMat = input.activeEvent.affectedMaterialIds[0];
    if (targetMat) {
      const budget = result.nextCredits * 0.15;
      const quote = getLiveMaterialMarketQuote(targetMat, result.nextFlowRatios, input.activeEvent);
      const qty = Math.min(20, Math.floor(budget / Math.max(1, quote.marketPrice)));
      if (qty >= 1) {
        const buy = executeMarketBuy(
          targetMat,
          qty,
          result.nextCredits,
          result.nextMaterials,
          result.nextFlowRatios,
          result.nextCostBasis,
          input.activeEvent,
        );
        if (buy.ok) {
          result.nextCredits = buy.nextCredits;
          result.nextMaterials = buy.nextMaterials;
          result.nextFlowRatios = buy.nextFlowRatios;
          result.nextCostBasis = buy.nextCostBasis;
          result.changed = true;
          result.actionsTaken.push(`Bought ${qty}x ${targetMat} on wholesale dip`);
        }
      }
    }
  }

  // 4) auto_queue_bottlenecks: find 1 starved material with a primary Refiner recipe when a slot is free
  if (
    input.rules.auto_queue_bottlenecks &&
    input.refinerQueues.length < 3 &&
    input.snapshot.bottleneckIds.length > 0
  ) {
    for (const bId of input.snapshot.bottleneckIds) {
      const st = input.snapshot.perBuildingStatus[bId];
      if (!st?.starvedMaterialId) continue;
      const recipe = getPrimaryRecipeForOutput(st.starvedMaterialId);
      if (recipe) {
        const canCraft = recipe.inputs.every(
          (inp) => (result.nextMaterials[normalizeMaterialId(inp.materialId)] ?? 0) >= inp.qty,
        );
        if (canCraft) {
          result.queuedRefinerRecipeId = recipe.id;
          result.changed = true;
          result.actionsTaken.push(
            `Queued ${getMaterialDef(recipe.outputId)?.name ?? recipe.id} to clear bottleneck`,
          );
          break;
        }
      }
    }
  }

  return result;
}

/**
 * Unified Monotonic Offline Catch-Up Receipt:
 * Includes multi-world colony income, Starport trade exports, forgiving <=35% loan servicing,
 * and dynamic 4h -> 24h Archive Lighthouse offline cap.
 */
export function calculateMacroOfflineReceipt(
  elapsedSec: number,
  rates: ColonyRatesSnapshot,
  macro: MacroEconomySnapshot,
  activeLoans: readonly LoanOfferTier[],
  unlockedOfflineCapSec: number,
  worldCount: number,
): {
  receipt: OfflineReceipt | null;
  creditsGain: number;
  blueprintsGain: number;
  loanServicePaid: number;
  nextLoans: LoanOfferTier[];
} {
  if (elapsedSec < 30) {
    return {
      receipt: null,
      creditsGain: 0,
      blueprintsGain: 0,
      loanServicePaid: 0,
      nextLoans: [...activeLoans],
    };
  }

  const capSec = Math.max(BASE_OFFLINE_CAP_SEC, Math.min(LIGHTHOUSE_OFFLINE_CAP_SEC, unlockedOfflineCapSec));
  const cappedSec = Math.min(elapsedSec, capSec);
  const offlineFactor = 0.65;
  const gains: Partial<Record<ResourceId, string>> = {};
  let hasAny = false;

  (['regolith', 'alloy', 'energy', 'biogel'] as ResourceId[]).forEach((id) => {
    const amount = rates.perSec[id] * cappedSec * offlineFactor;
    if (amount >= 1) {
      gains[id] = Math.floor(amount).toString();
      hasAny = true;
    }
  });

  const grossCreditsEarned =
    (Math.max(0, macro.grossCreditsPerMin) / 60) * cappedSec * offlineFactor;
  const payrollCost =
    (Math.max(0, macro.payrollCreditsPerMin + macro.rdReinvestCreditsPerMin) / 60) *
    cappedSec *
    offlineFactor;
  const loanRes = computeCappedLoanService(
    activeLoans,
    macro.grossCreditsPerMin * offlineFactor,
    cappedSec,
  );
  const creditsGain = Math.max(
    0,
    Math.floor(grossCreditsEarned - payrollCost - loanRes.paidThisStep),
  );
  const blueprintsGain = Math.max(
    0,
    Math.floor((macro.blueprintsPerMin / 60) * cappedSec * offlineFactor),
  );
  const starportExports = Math.max(
    0,
    Math.floor((macro.starportCreditsPerMin / 60) * cappedSec * offlineFactor),
  );

  if (creditsGain > 0 || blueprintsGain > 0) {
    hasAny = true;
  }

  if (!hasAny) {
    return {
      receipt: null,
      creditsGain: 0,
      blueprintsGain: 0,
      loanServicePaid: 0,
      nextLoans: [...activeLoans],
    };
  }

  return {
    receipt: {
      elapsedSec,
      cappedSec,
      gains,
      wasCapped: elapsedSec > capSec,
      creditsGain,
      blueprintsGain,
      loanServicePaid: Math.round(loanRes.paidThisStep),
      starportExports,
      worldsCount: Math.max(1, worldCount),
      offlineCapHours: Math.round(capSec / 3600),
    },
    creditsGain,
    blueprintsGain,
    loanServicePaid: Math.round(loanRes.paidThisStep),
    nextLoans: loanRes.nextLoans,
  };
}
