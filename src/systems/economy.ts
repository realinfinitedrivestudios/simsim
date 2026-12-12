import Decimal from 'break_eternity.js';
import {
  BUILDING_CATALOG,
  META_RELICS,
} from '../data/catalog';
import {
  resolveBuildingCatalogEntry,
} from '../data/catalogCompiler';
import type {
  AdjacencyLink,
  CatalogEntry,
  DomainId,
} from '../types/catalogTypes';
import { computeBuildingVisualStage } from '../types/catalogTypes';
import type {
  ActiveSprintState,
  BuildingType,
  OfflineReceipt,
  PlacedBuilding,
  ResourceId,
  WeatherState,
} from '../types/simContract';
import type { ArchetypeModifiers } from '../universe/archetypes';
import { TILE_SIZE } from '../universe/chunkManager';
import { BUILDABLE_RADIUS } from '../universe/worldGen';

export type ResourceBag = Record<ResourceId, string>;

export type BulkUpgradeMode = 'x1' | 'x10' | 'max' | 'next';

export const INITIAL_RESOURCES: ResourceBag = {
  regolith: '95',
  alloy: '14',
  energy: '45',
  biogel: '6',
  starlight: '0',
};

export interface EconomyWorldContext {
  activePortalCode?: string;
  modifiers?: ArchetypeModifiers;
  weatherState?: WeatherState;
  carvedCanalCount?: number;
  completedPlanetFaunaCount?: number;
  vaultEconomyMult?: number;
}

/**
 * Every 100%-scanned planet permanently adds +5% stacking global output multiplier.
 */
export function planetDiscoveryBonusMult(completedPlanetFaunaCount: number): number {
  const safeCount = Math.max(0, Math.floor(completedPlanetFaunaCount));
  return Number((1 + 0.05 * safeCount).toFixed(4));
}

export function toDecimal(value: string | number | undefined): Decimal {
  if (value === undefined) return new Decimal(0);
  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
}

export function formatDecimal(value: string | number | Decimal): string {
  const d = value instanceof Decimal ? value : toDecimal(value);
  if (d.lt(0)) return '0';
  if (d.lt(1000)) return Math.floor(d.toNumber()).toString();
  if (d.lt(1e6)) return `${(d.toNumber() / 1e3).toFixed(1)}K`;
  if (d.lt(1e9)) return `${(d.toNumber() / 1e6).toFixed(2)}M`;
  if (d.lt(1e12)) return `${(d.toNumber() / 1e9).toFixed(2)}B`;
  if (d.lt(1e15)) return `${(d.toNumber() / 1e12).toFixed(2)}T`;
  return d.toExponential(2);
}

export function formatRate(perSec: number): string {
  if (Math.abs(perSec) < 0.05) return '+0/s';
  const sign = perSec >= 0 ? '+' : '-';
  const abs = Math.abs(perSec);
  if (abs < 10) return `${sign}${abs.toFixed(1)}/s`;
  if (abs < 1000) return `${sign}${Math.round(abs)}/s`;
  return `${sign}${formatDecimal(abs)}/s`;
}

export function getBuildingCost(
  type: BuildingType,
  existingCount: number,
): Partial<Record<ResourceId, number>> {
  const spec = BUILDING_CATALOG[type];
  const scale = Math.pow(spec.costGrowth, existingCount);
  const result: Partial<Record<ResourceId, number>> = {};
  for (const [resKey, baseAmount] of Object.entries(spec.baseCost)) {
    if (typeof baseAmount === 'number') {
      result[resKey as ResourceId] = Math.round(baseAmount * scale);
    }
  }
  return result;
}

/**
 * Translates any of the 2,090 CatalogEntry blueprints into live colony resource costs.
 */
export function getCatalogPlacementCost(
  entry: CatalogEntry,
  existingCount: number,
): Partial<Record<ResourceId, number>> {
  const scale = Math.pow(1.18, Math.max(0, existingCount));
  const result: Partial<Record<ResourceId, number>> = {};

  const regolithBase = Math.max(10, Math.round(entry.costSparks * 0.92));
  result.regolith = Math.round(regolithBase * scale);

  if (entry.progressionTier >= 2 || entry.costSparks >= 60) {
    const alloyBase = Math.max(2, Math.round(entry.costSparks * 0.14));
    result.alloy = Math.round(alloyBase * scale);
  }
  if (entry.domainId === 'agriculture_bio' || entry.domainId === 'housing_habitats' || entry.domainId === 'culture_plazas') {
    if (entry.costSparks >= 45) {
      result.biogel = Math.max(1, Math.round(entry.progressionTier * 2 * scale));
    }
  }
  if (entry.tierAKind === 'wonder' || entry.progressionTier >= 5) {
    result.energy = Math.max(15, Math.round(entry.costSparks * 0.25 * scale));
  }

  return result;
}

export function getUpgradeCostForLevel(
  building: PlacedBuilding,
  atLevel: number,
): Partial<Record<ResourceId, number>> {
  const safeLevel = Math.max(1, Math.floor(atLevel));
  // Smooth exponential growth that stays finite up through Lv 100+ Paragon evolution
  const mult = Math.pow(1.36, Math.min(safeLevel, 160));
  const result: Partial<Record<ResourceId, number>> = {};

  if (building.catalogId) {
    const entry = resolveBuildingCatalogEntry(building);
    const baseRegolith = Math.max(18, Math.round(entry.baseUpgradeCost * 0.85));
    result.regolith = Math.max(5, Math.round(baseRegolith * mult));
    if (entry.progressionTier >= 2 || safeLevel >= 5) {
      result.alloy = Math.max(2, Math.round(Math.max(4, entry.baseUpgradeCost * 0.12) * mult));
    }
    return result;
  }

  const spec = BUILDING_CATALOG[building.type];
  const legacyMult = Math.pow(1.65, safeLevel);
  const entries = Object.entries(spec.baseCost);
  if (entries.length === 0) {
    result.regolith = Math.round(60 * legacyMult);
    result.alloy = Math.round(12 * legacyMult);
    return result;
  }
  for (const [resKey, baseAmount] of entries) {
    if (typeof baseAmount === 'number') {
      result[resKey as ResourceId] = Math.max(5, Math.round(baseAmount * 0.9 * legacyMult));
    }
  }
  return result;
}

export function getUpgradeCost(building: PlacedBuilding): Partial<Record<ResourceId, number>> {
  return getUpgradeCostForLevel(building, building.level);
}

export function getNextEvolutionTargetLevel(currentLevel: number): number {
  if (currentLevel < 10) return 10;
  if (currentLevel < 25) return 25;
  if (currentLevel < 50) return 50;
  if (currentLevel < 100) return 100;
  return Math.ceil((currentLevel + 1) / 25) * 25;
}

export interface BulkUpgradePlan {
  levels: number;
  targetLevel: number;
  cost: Partial<Record<ResourceId, number>>;
  affordable: boolean;
}

export function getBulkUpgradePlan(
  building: PlacedBuilding,
  mode: BulkUpgradeMode,
  resources: ResourceBag,
): BulkUpgradePlan {
  const sumCost = (count: number): Partial<Record<ResourceId, number>> => {
    const acc: Partial<Record<ResourceId, number>> = {};
    for (let i = 0; i < count; i++) {
      const step = getUpgradeCostForLevel(building, building.level + i);
      for (const [k, v] of Object.entries(step)) {
        if (typeof v === 'number' && v > 0) {
          const key = k as ResourceId;
          acc[key] = (acc[key] ?? 0) + v;
        }
      }
    }
    return acc;
  };

  if (mode === 'x1') {
    const cost = sumCost(1);
    return {
      levels: 1,
      targetLevel: building.level + 1,
      cost,
      affordable: canAfford(resources, cost),
    };
  }

  if (mode === 'x10') {
    const cost = sumCost(10);
    return {
      levels: 10,
      targetLevel: building.level + 10,
      cost,
      affordable: canAfford(resources, cost),
    };
  }

  if (mode === 'next') {
    const target = getNextEvolutionTargetLevel(building.level);
    const delta = Math.max(1, target - building.level);
    const cost = sumCost(delta);
    return {
      levels: delta,
      targetLevel: target,
      cost,
      affordable: canAfford(resources, cost),
    };
  }

  // mode === 'max': purchase as many consecutive levels as affordable (up to 100 per click)
  const runningCost: Partial<Record<ResourceId, number>> = {};
  let levels = 0;
  for (let i = 0; i < 100; i++) {
    const step = getUpgradeCostForLevel(building, building.level + i);
    const candidate: Partial<Record<ResourceId, number>> = { ...runningCost };
    for (const [k, v] of Object.entries(step)) {
      if (typeof v === 'number' && v > 0) {
        const key = k as ResourceId;
        candidate[key] = (candidate[key] ?? 0) + v;
      }
    }
    if (!canAfford(resources, candidate)) {
      break;
    }
    Object.assign(runningCost, candidate);
    levels++;
  }

  if (levels === 0) {
    const single = sumCost(1);
    return {
      levels: 1,
      targetLevel: building.level + 1,
      cost: single,
      affordable: false,
    };
  }

  return {
    levels,
    targetLevel: building.level + levels,
    cost: runningCost,
    affordable: true,
  };
}

export function canAfford(
  resources: ResourceBag,
  cost: Partial<Record<ResourceId, number>>,
): boolean {
  for (const [resKey, amount] of Object.entries(cost)) {
    if (typeof amount !== 'number' || amount <= 0) continue;
    const current = toDecimal(resources[resKey as ResourceId]);
    if (current.lt(amount)) return false;
  }
  return true;
}

export function spendResources(
  resources: ResourceBag,
  cost: Partial<Record<ResourceId, number>>,
): ResourceBag | null {
  if (!canAfford(resources, cost)) return null;
  const next: ResourceBag = { ...resources };
  for (const [resKey, amount] of Object.entries(cost)) {
    if (typeof amount !== 'number' || amount <= 0) continue;
    const key = resKey as ResourceId;
    next[key] = toDecimal(next[key]).sub(amount).max(0).toString();
  }
  return next;
}

export function addResources(
  resources: ResourceBag,
  gains: Partial<Record<ResourceId, number>>,
): ResourceBag {
  const next: ResourceBag = { ...resources };
  for (const [resKey, amount] of Object.entries(gains)) {
    if (typeof amount !== 'number' || amount <= 0) continue;
    const key = resKey as ResourceId;
    next[key] = toDecimal(next[key]).add(amount).toString();
  }
  return next;
}

export function buildingFootprintRadius(building: Pick<PlacedBuilding, 'type' | 'catalogId' | 'footprintW' | 'footprintD'>): number {
  if (building.footprintW && building.footprintD) {
    return Math.max(building.footprintW, building.footprintD) * TILE_SIZE * 0.48;
  }
  if (building.catalogId) {
    const entry = resolveBuildingCatalogEntry(building);
    return Math.max(entry.footprintW, entry.footprintD) * TILE_SIZE * 0.48;
  }
  return BUILDING_CATALOG[building.type].footprintRadius;
}

export function canPlaceCatalogBuildingAt(
  entry: CatalogEntry,
  x: number,
  z: number,
  buildings: readonly PlacedBuilding[],
  activeWorldCode?: string,
  allowExtendedWorld = false,
  ignoreBuildingId?: string,
): { ok: boolean; reason?: 'rim' | 'overlap' | 'max' } {
  const worldBuildings = activeWorldCode
    ? buildings.filter((b) => b.worldCode === activeWorldCode && b.id !== ignoreBuildingId)
    : buildings.filter((b) => b.id !== ignoreBuildingId);

  const radius = Math.max(entry.footprintW, entry.footprintD) * TILE_SIZE * 0.48;

  if (!allowExtendedWorld) {
    const distFromCenter = Math.hypot(x, z);
    if (distFromCenter > BUILDABLE_RADIUS - radius) {
      return { ok: false, reason: 'rim' };
    }
  }

  for (const existing of worldBuildings) {
    const otherRadius = buildingFootprintRadius(existing);
    const minDist = radius + otherRadius + 0.55;
    if (Math.hypot(x - existing.x, z - existing.z) < minDist) {
      return { ok: false, reason: 'overlap' };
    }
  }

  return { ok: true };
}

export function canPlaceBuildingAt(
  type: BuildingType,
  x: number,
  z: number,
  buildings: readonly PlacedBuilding[],
  activeWorldCode?: string,
  allowExtendedWorld = false,
): { ok: boolean; reason?: 'rim' | 'overlap' | 'max' } {
  const spec = BUILDING_CATALOG[type];
  const worldBuildings = activeWorldCode
    ? buildings.filter((b) => b.worldCode === activeWorldCode)
    : buildings;

  if (spec.maxCount !== undefined) {
    const count = worldBuildings.filter((b) => b.type === type).length;
    if (count >= spec.maxCount) {
      return { ok: false, reason: 'max' };
    }
  }

  if (!allowExtendedWorld) {
    const distFromCenter = Math.hypot(x, z);
    if (distFromCenter > BUILDABLE_RADIUS - spec.footprintRadius) {
      return { ok: false, reason: 'rim' };
    }
  }

  for (const existing of worldBuildings) {
    const otherRadius = buildingFootprintRadius(existing);
    const minDist = spec.footprintRadius + otherRadius + 0.9;
    if (Math.hypot(x - existing.x, z - existing.z) < minDist) {
      return { ok: false, reason: 'overlap' };
    }
  }

  return { ok: true };
}

/**
 * Finds the nearest valid buildable spot in a deterministic spiral around a world anchor
 * so touch/keyboard users can quick-place cleanly without precision friction.
 */
export function findNearestClearSpot(
  type: BuildingType,
  buildings: readonly PlacedBuilding[],
  activeWorldCode?: string,
  anchorX = 0,
  anchorZ = 0,
): { x: number; z: number } | null {
  for (let ring = 1; ring <= 6; ring++) {
    const r = 6.2 + ring * 3.4;
    const steps = 10 + ring * 4;
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2 + ring * 0.45;
      const x = anchorX + Math.cos(angle) * r;
      const z = anchorZ + Math.sin(angle) * r;
      if (canPlaceBuildingAt(type, x, z, buildings, activeWorldCode, Math.hypot(anchorX, anchorZ) > 8).ok) {
        return { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) };
      }
    }
  }
  return null;
}

export function findNearestClearCatalogSpot(
  entry: CatalogEntry,
  buildings: readonly PlacedBuilding[],
  activeWorldCode?: string,
  anchorX = 0,
  anchorZ = 0,
): { x: number; z: number } | null {
  for (let ring = 1; ring <= 8; ring++) {
    const r = 5.4 + ring * 3.4;
    const steps = 12 + ring * 4;
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2 + ring * 0.37;
      const x = anchorX + Math.cos(angle) * r;
      const z = anchorZ + Math.sin(angle) * r;
      if (
        canPlaceCatalogBuildingAt(
          entry,
          x,
          z,
          buildings,
          activeWorldCode,
          Math.hypot(anchorX, anchorZ) > 8 || ring >= 6,
        ).ok
      ) {
        return { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) };
      }
    }
  }
  return null;
}

/**
 * Logarithmic soft-cap beyond 5 identical copies on the same world to encourage
 * diverse multi-domain architecture instead of monotonous single-building spam.
 */
export function computeSoftCapFactor(copyCount: number, hasModularStack: boolean): number {
  if (copyCount <= 5) return 1;
  const logBonus = Math.log2(copyCount - 4);
  const effective = hasModularStack ? 5 + logBonus * 1.35 : 5 + logBonus;
  return Number(Math.min(1, effective / copyCount).toFixed(4));
}

export interface AdjacencyNetworkResult {
  links: AdjacencyLink[];
  perBuildingBonusMult: Record<string, number>;
  perBuildingIncoming: Record<string, AdjacencyLink[]>;
  perBuildingOutgoing: Record<string, AdjacencyLink[]>;
  decorMoraleMult: number;
  totalHeat: number;
  totalCoolingCap: number;
  thermalBalance: number;
  colonyResonanceLevel: number;
}

export function computeAdjacencyNetwork(
  buildings: readonly PlacedBuilding[],
  activePortalCode?: string,
): AdjacencyNetworkResult {
  const activeBuildings = buildings.filter(
    (b) => !b.isGhost && (!activePortalCode || b.worldCode === activePortalCode),
  );

  const links: AdjacencyLink[] = [];
  const perBuildingBonusMult: Record<string, number> = {};
  const perBuildingIncoming: Record<string, AdjacencyLink[]> = {};
  const perBuildingOutgoing: Record<string, AdjacencyLink[]> = {};

  const resolved = activeBuildings.map((b) => ({
    building: b,
    entry: resolveBuildingCatalogEntry(b),
  }));

  const uniqueDomains = new Set<DomainId>();
  let decorCount = 0;
  let totalHeat = 0;
  let totalCoolingCap = 0;
  let stagePoints = 0;

  for (const item of resolved) {
    perBuildingBonusMult[item.building.id] = 1;
    perBuildingIncoming[item.building.id] = [];
    perBuildingOutgoing[item.building.id] = [];
    uniqueDomains.add(item.entry.domainId);
    if (item.entry.isDecorMorale) decorCount++;

    const lvlScale = 1 + (item.building.level - 1) * 0.14;
    totalHeat += item.entry.heatDelta * lvlScale;
    totalCoolingCap += item.entry.coolingCap * lvlScale;
    stagePoints += computeBuildingVisualStage(item.building.level, item.building.paragonStage ?? 0);
  }

  for (let i = 0; i < resolved.length; i++) {
    const src = resolved[i]!;
    const auraRangeM = Math.max(6, src.entry.auraRadius * TILE_SIZE);

    for (let j = 0; j < resolved.length; j++) {
      if (i === j) continue;
      const dst = resolved[j]!;
      const dist = Math.hypot(
        src.building.x - dst.building.x,
        src.building.z - dst.building.z,
      );
      if (dist > auraRangeM) continue;

      // Every building benefits from complementary spatial auras in range
      const sameAuraPenalty = src.entry.auraType === dst.entry.auraType ? 0.55 : 1.0;
      const stageScale =
        1 + (computeBuildingVisualStage(src.building.level, src.building.paragonStage ?? 0) - 1) * 0.12;
      const bonusFraction = src.entry.auraStrength * sameAuraPenalty * stageScale;
      const bonusPct = Math.max(4, Math.round(bonusFraction * 100));

      const link: AdjacencyLink = {
        sourceId: src.building.id,
        targetId: dst.building.id,
        auraType: src.entry.auraType,
        bonusPct,
        sourceName: src.entry.name,
        targetName: dst.entry.name,
      };
      links.push(link);
      perBuildingOutgoing[src.building.id]!.push(link);
      perBuildingIncoming[dst.building.id]!.push(link);
      perBuildingBonusMult[dst.building.id] = Math.min(
        3.25,
        (perBuildingBonusMult[dst.building.id] ?? 1) + bonusFraction,
      );
    }
  }

  // Physical decor (morale_glow / culture_plazas) grants tangible colony-wide morale multiplier
  const decorMoraleMult = Number(
    (1 + Math.min(0.65, decorCount * 0.06 + (decorCount > 0 ? 0.03 : 0))).toFixed(4),
  );

  const thermalBalance = Math.round(totalCoolingCap - totalHeat);
  const colonyResonanceLevel = Math.max(
    1,
    Math.floor(1 + uniqueDomains.size * 0.6 + links.length * 0.15 + stagePoints * 0.12),
  );

  return {
    links,
    perBuildingBonusMult,
    perBuildingIncoming,
    perBuildingOutgoing,
    decorMoraleMult,
    totalHeat: Math.round(totalHeat),
    totalCoolingCap: Math.round(totalCoolingCap),
    thermalBalance,
    colonyResonanceLevel,
  };
}

export interface ColonyRatesSnapshot {
  powerOutput: number;
  powerDraw: number;
  powerEfficiency: number;
  perSec: Record<ResourceId, number>;
  synergyCount: number;
  coolingBonus: number;
  decorMoraleMult: number;
  totalHeat: number;
  totalCoolingCap: number;
  thermalBalance: number;
  colonyResonanceLevel: number;
}

export function computeColonyRates(
  buildings: readonly PlacedBuilding[],
  metaUpgradeLevels: Record<string, number>,
  sprint: ActiveSprintState,
  worldContext?: EconomyWorldContext,
): ColonyRatesSnapshot {
  const blueprintLvl = metaUpgradeLevels.orbital_blueprint ?? 0;
  const capacitorLvl = metaUpgradeLevels.cryo_capacitor ?? 0;

  const mods = worldContext?.modifiers;
  const weatherState = worldContext?.weatherState ?? 'clear';
  const carvedCanals = worldContext?.carvedCanalCount ?? 0;

  const weatherSolarMult =
    weatherState === 'storm' ? 0.72 : weatherState === 'gathering' ? 0.88 : 1.0;
  const stormOutputBonus =
    weatherState === 'storm' && mods && mods.stormSparksMult > 1
      ? 1 + (mods.stormSparksMult - 1) * 0.25
      : 1;

  const solarBiomeMult = (mods?.solarMult ?? 1) * weatherSolarMult;
  const yieldBiomeMult = (mods?.yieldMult ?? 1) * stormOutputBonus;
  const coolingBonus = (mods?.coolingBonus ?? 0) + Math.min(24, carvedCanals * 8);

  const discoveryMult = planetDiscoveryBonusMult(worldContext?.completedPlanetFaunaCount ?? 0);

  // Filter out unbuilt Ghost Blueprints so ghosts never generate free resources or power
  const builtBuildings = buildings.filter((b) => !b.isGhost);

  const adjacencyNet = computeAdjacencyNetwork(builtBuildings, worldContext?.activePortalCode);
  const thermalBoost =
    adjacencyNet.thermalBalance >= 0
      ? Math.min(0.18, adjacencyNet.thermalBalance * 0.002)
      : Math.max(-0.18, adjacencyNet.thermalBalance * 0.0025);

  const coolingEfficiencyBoost =
    1 + Math.max(-0.12, Math.min(0.35, coolingBonus * 0.01)) + thermalBoost;

  const vaultMult = Math.max(1, Math.min(3.5, worldContext?.vaultEconomyMult ?? 1));

  const globalOutputMult =
    (1 + blueprintLvl * META_RELICS.orbital_blueprint.bonusPerLevel) *
    (sprint.active ? sprint.yieldMultiplier : 1) *
    yieldBiomeMult *
    Math.max(0.6, coolingEfficiencyBoost) *
    discoveryMult *
    adjacencyNet.decorMoraleMult *
    vaultMult;

  const powerCapMult =
    (1 + capacitorLvl * META_RELICS.cryo_capacitor.bonusPerLevel) *
    (sprint.active ? sprint.powerMultiplier : 1);

  // Track duplicate counts per catalogId/world for logarithmic soft-cap beyond 5 copies
  const copyCounts = new Map<string, number>();
  for (const b of builtBuildings) {
    const entry = resolveBuildingCatalogEntry(b);
    const key = `${b.worldCode}::${entry.id}`;
    copyCounts.set(key, (copyCounts.get(key) ?? 0) + 1);
  }

  let powerOutput = 0;
  let powerDraw = 0;
  let synergyCount = 0;

  for (const b of builtBuildings) {
    const spec = BUILDING_CATALOG[b.type];
    const entry = resolveBuildingCatalogEntry(b);
    const levelMult = 1 + (b.level - 1) * 0.42;
    const isActiveWorld =
      !worldContext?.activePortalCode || b.worldCode === worldContext.activePortalCode;
    const isSolar = b.type === 'solar_collector' || entry.traitId === 'solar_tuned';
    const worldSolarScale = isActiveWorld && isSolar ? solarBiomeMult : 1;

    if (b.catalogId && entry.id !== 'base_core' && entry.id !== 'solar_array') {
      if (entry.powerDelta >= 0) {
        powerOutput += entry.powerDelta * levelMult * powerCapMult * worldSolarScale;
      } else {
        powerDraw += Math.abs(entry.powerDelta) * (1 + (b.level - 1) * 0.2);
      }
    } else {
      powerOutput += spec.powerOutput * levelMult * powerCapMult * worldSolarScale;
      powerDraw += spec.powerDraw * (1 + (b.level - 1) * 0.2);
    }
  }

  const powerEfficiency =
    powerDraw <= 0 ? 1 : Math.min(1, Math.max(0.35, powerOutput / powerDraw));

  const perSec: Record<ResourceId, number> = {
    regolith: 0,
    alloy: 0,
    energy: 0,
    biogel: 0,
    starlight: 0,
  };

  for (const b of builtBuildings) {
    const spec = BUILDING_CATALOG[b.type];
    const entry = resolveBuildingCatalogEntry(b);
    const stage = computeBuildingVisualStage(b.level, b.paragonStage ?? 0);
    const stageBonus = 1 + (stage - 1) * 0.12;
    const levelMult = (1 + (b.level - 1) * 0.48) * stageBonus;

    const countKey = `${b.worldCode}::${entry.id}`;
    const softCap = computeSoftCapFactor(
      copyCounts.get(countKey) ?? 1,
      entry.traitId === 'modular_stack',
    );

    // Combine legacy Phase 1-3 adjacency and Pillar 4 12-aura spatial adjacency
    let adjacencyMult = adjacencyNet.perBuildingBonusMult[b.id] ?? 1;
    const incomingLinks = adjacencyNet.perBuildingIncoming[b.id];
    if (incomingLinks && incomingLinks.length > 0) {
      synergyCount += incomingLinks.length;
    } else {
      for (const other of builtBuildings) {
        if (other.id === b.id) continue;
        if (other.worldCode !== b.worldCode) continue;
        if (!spec.synergyWith.includes(other.type)) continue;
        const dist = Math.hypot(b.x - other.x, b.z - other.z);
        if (dist <= 9.5) {
          adjacencyMult += spec.synergyBonus;
          synergyCount += 1;
        }
      }
    }

    const drawsPower = b.catalogId ? entry.powerDelta < 0 : spec.powerDraw > 0;
    const eff = drawsPower ? powerEfficiency : 1;
    const isActiveWorld =
      !worldContext?.activePortalCode || b.worldCode === worldContext.activePortalCode;
    const isSolar = b.type === 'solar_collector' || entry.traitId === 'solar_tuned';
    const solarRateScale = isActiveWorld && isSolar ? solarBiomeMult : 1;

    if (b.catalogId) {
      // Scale catalog blueprint sparksPerSec across primary colony resources by domain
      const baseRate = entry.sparksPerSec * levelMult * adjacencyMult * eff * globalOutputMult * softCap;
      perSec.regolith += baseRate * 0.55;
      if (entry.domainId === 'energy_grids' || entry.powerDelta > 0) {
        perSec.energy += baseRate * 0.45 * solarRateScale;
      }
      if (
        entry.domainId === 'refining_metallurgy' ||
        entry.domainId === 'precision_manufacturing' ||
        entry.outputMaterialId === 'alloy'
      ) {
        perSec.alloy += baseRate * 0.22;
      }
      if (
        entry.domainId === 'agriculture_bio' ||
        entry.domainId === 'housing_habitats' ||
        entry.outputMaterialId === 'biogel'
      ) {
        perSec.biogel += baseRate * 0.22;
      }
      if (entry.tierAKind === 'wonder' || entry.traitId === 'paragon_conduit') {
        perSec.starlight += baseRate * 0.008;
      }
    } else {
      for (const [resKey, rate] of Object.entries(spec.productionPerSec)) {
        if (typeof rate === 'number') {
          const key = resKey as ResourceId;
          const rateMult = key === 'energy' ? solarRateScale : 1;
          perSec[key] += rate * levelMult * adjacencyMult * eff * globalOutputMult * rateMult * softCap;
        }
      }
    }
  }

  return {
    powerOutput: Math.round(powerOutput),
    powerDraw: Math.round(powerDraw),
    powerEfficiency,
    perSec,
    synergyCount,
    coolingBonus,
    decorMoraleMult: adjacencyNet.decorMoraleMult,
    totalHeat: adjacencyNet.totalHeat,
    totalCoolingCap: adjacencyNet.totalCoolingCap,
    thermalBalance: adjacencyNet.thermalBalance,
    colonyResonanceLevel: adjacencyNet.colonyResonanceLevel,
  };
}

export const MAX_OFFLINE_SECONDS = 8 * 3600;

export function calculateOfflineReceipt(
  elapsedSec: number,
  rates: ColonyRatesSnapshot,
): OfflineReceipt | null {
  if (elapsedSec < 30) return null;
  const cappedSec = Math.min(elapsedSec, MAX_OFFLINE_SECONDS);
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

  if (!hasAny) return null;

  return {
    elapsedSec,
    cappedSec,
    gains,
    wasCapped: elapsedSec > MAX_OFFLINE_SECONDS,
  };
}
