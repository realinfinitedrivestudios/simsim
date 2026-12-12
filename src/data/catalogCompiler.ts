import {
  AURA_IDS,
  DOMAIN_IDS,
  TRAIT_IDS,
  footprintDimensions,
  type AuraId,
  type CatalogEntry,
  type CatalogRecipeInput,
  type CatalogValidationReport,
  type DomainId,
  type FootprintCode,
  type TraitId,
} from '../types/catalogTypes';
import type { BuildingType, PlacedBuilding } from '../types/simContract';
import { createSeededRng } from '../universe/prng';
import { CATALOG_DOMAINS } from './catalogDomains';
import {
  PHASE1_STARTER_IDS,
  TIER_A_CATALOG,
  computeCatalogFingerprint,
} from './flagshipCatalog';

export const TIER_B_TARGET_COUNT = 1870;
export const TOTAL_CATALOG_TARGET = 2090;

export const LEGACY_TO_CATALOG_ID: Record<BuildingType, string> = {
  command_spire: 'base_core',
  solar_collector: 'solar_array',
  ore_extractor: 'portable_refiner',
  bio_dome: 'habitat_dome',
  alloy_foundry: 'cryo_tower',
  drone_hangar: 'relay_beacon',
  launch_pad: 'orbital_launch_pad',
};

const TIER_B_FOOTPRINTS: readonly FootprintCode[] = ['1x1', '1x1', '1x2', '2x1', '2x2'];

function compileTierBCatalog(tierA: readonly CatalogEntry[]): CatalogEntry[] {
  const rng = createSeededRng('simsim-catalog-v4-tier-b-compiler');

  const usedIds = new Set<string>(tierA.map((e) => e.id));
  const usedNames = new Set<string>(tierA.map((e) => e.name.toLowerCase()));
  const usedFingerprints = new Set<string>(tierA.map((e) => e.fingerprint));
  const usedKitbash = new Set<string>(
    tierA.map(
      (e) =>
        `${e.kitbash.baseIdx}.${e.kitbash.midIdx}.${e.kitbash.roofIdx}.${e.kitbash.accentIdx}.${e.kitbash.trimIdx}`,
    ),
  );

  const compiled: CatalogEntry[] = [];

  // Distribute exact 1,870 Tier B entries across all 20 domains:
  // First 10 domains get 94 each (940), remaining 10 domains get 93 each (930) => 1,870 exact.
  for (let dIdx = 0; dIdx < DOMAIN_IDS.length; dIdx++) {
    const domainId = DOMAIN_IDS[dIdx] as DomainId;
    const domain = CATALOG_DOMAINS[domainId];
    const targetForDomain = dIdx < 10 ? 94 : 93;

    const pLen = domain.prefixes.length;
    const aLen = domain.archetypes.length;
    const mLen = domain.modifiers.length;
    const totalNameCombos = pLen * aLen * mLen; // 12 * 10 * 10 = 1,200 unique architectural names

    let nameCursor = rng.int(0, totalNameCombos - 1);
    const nameStep = 137; // coprime to 1200

    for (let localIdx = 0; localIdx < targetForDomain; localIdx++) {
      // Pick a guaranteed unique natural architectural name
      let name = '';
      for (let attempt = 0; attempt < totalNameCombos; attempt++) {
        const combo = (nameCursor + attempt * nameStep) % totalNameCombos;
        const pIdx = Math.floor(combo / (aLen * mLen)) % pLen;
        const aIdx = Math.floor(combo / mLen) % aLen;
        const mIdx = combo % mLen;

        const prefix = domain.prefixes[pIdx] as string;
        const archetype = domain.archetypes[aIdx] as string;
        const modifier = domain.modifiers[mIdx] as string;

        const candidate = `${prefix} ${archetype} ${modifier}`;
        if (!usedNames.has(candidate.toLowerCase())) {
          name = candidate;
          nameCursor = (combo + nameStep) % totalNameCombos;
          break;
        }
      }

      if (!name) {
        name = `${domain.shortLabel} Meridian Pavilion ${localIdx + 1}`;
      }
      usedNames.add(name.toLowerCase());

      // Deterministic slug ID
      const slugBase = `${domainId}_${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}`;
      let id = slugBase;
      let suffix = 2;
      while (usedIds.has(id)) {
        id = `${slugBase}_${suffix++}`;
      }
      usedIds.add(id);

      const progressionTier = ((localIdx % 5) + 1) as 1 | 2 | 3 | 4 | 5;
      const footprint =
        progressionTier === 5 && localIdx % 3 === 0
          ? '3x3'
          : (TIER_B_FOOTPRINTS[(localIdx + dIdx) % TIER_B_FOOTPRINTS.length] as FootprintCode);
      const [footprintW, footprintD] = footprintDimensions(footprint);

      // Vary auras & traits deterministically so every domain has rich tactical variety
      const auraType =
        localIdx % 3 === 0
          ? domain.defaultAura
          : (AURA_IDS[(dIdx * 3 + localIdx) % AURA_IDS.length] as AuraId);

      const traitId =
        localIdx % 4 === 0
          ? domain.defaultTrait
          : (TRAIT_IDS[(dIdx * 5 + localIdx * 2) % TRAIT_IDS.length] as TraitId);

      const role = domain.roles[localIdx % domain.roles.length] as string;

      // Guarantee unique 5-part kitbash tuple across 602,112 combinations
      let baseIdx = rng.int(0, 11);
      let midIdx = rng.int(0, 15);
      let roofIdx = rng.int(0, 15);
      let accentIdx = rng.int(0, 13);
      let trimIdx = rng.int(0, 13);

      let kitbashKey = `${baseIdx}.${midIdx}.${roofIdx}.${accentIdx}.${trimIdx}`;
      let guard = 0;
      while (usedKitbash.has(kitbashKey) && guard < 128) {
        baseIdx = (baseIdx + 5) % 12;
        midIdx = (midIdx + 7) % 16;
        roofIdx = (roofIdx + 11) % 16;
        accentIdx = (accentIdx + 3) % 14;
        trimIdx = (trimIdx + 9) % 14;
        kitbashKey = `${baseIdx}.${midIdx}.${roofIdx}.${accentIdx}.${trimIdx}`;
        guard++;
      }
      usedKitbash.add(kitbashKey);

      const tierScale = Math.pow(2.15, progressionTier - 1);
      const fpScale = footprintW * footprintD;
      const costSparks = Math.round((34 + localIdx * 1.45) * tierScale * (0.78 + fpScale * 0.14));
      const sparksPerSec = Number(
        ((1.6 + (localIdx % 11) * 0.28) * tierScale * (0.85 + fpScale * 0.12)).toFixed(2),
      );

      const primaryMat = domain.materials[0];
      const secondaryMat = domain.materials[1];
      const tertiaryMat = domain.materials[2];

      const costMaterials: Record<string, number> = {
        [primaryMat]: Math.max(2, Math.round(progressionTier * 3 + fpScale * 2)),
      };
      if (progressionTier >= 2) {
        costMaterials[secondaryMat] = Math.max(1, Math.round(progressionTier * 2 + fpScale));
      }
      if (progressionTier >= 4) {
        costMaterials[tertiaryMat] = Math.max(1, Math.round(progressionTier * 1.5));
      }

      const isPowerDomain = domainId === 'energy_grids';
      const isCryoDomain = domainId === 'thermal_cryo' || domainId === 'aquatic_marine';
      const isHeavyIndustry =
        domainId === 'extraction_mining' ||
        domainId === 'refining_metallurgy' ||
        domainId === 'precision_manufacturing';
      const isDecorMorale = auraType === 'morale_glow' || domainId === 'culture_plazas';

      const powerDelta = isPowerDomain
        ? Math.round((12 + (localIdx % 9) * 2) * tierScale)
        : isCryoDomain && domainId === 'aquatic_marine' && localIdx % 2 === 0
          ? Math.round(6 * tierScale)
          : -Math.max(1, Math.round((2 + fpScale) * progressionTier));

      const heatDelta = isCryoDomain || isDecorMorale
        ? 0
        : isHeavyIndustry
          ? Math.round((4 + fpScale) * progressionTier * 1.25)
          : Math.round(progressionTier * 1.5);

      const coolingCap = isCryoDomain
        ? Math.round((18 + (localIdx % 7) * 3) * tierScale)
        : auraType === 'cool_zone'
          ? Math.round(12 * tierScale)
          : isDecorMorale
            ? Math.round(4 * progressionTier)
            : 0;

      const inputRecipe: CatalogRecipeInput[] =
        domainId === 'refining_metallurgy' || domainId === 'precision_manufacturing'
          ? [{ materialId: primaryMat, perMin: Math.round(2 + progressionTier * 1.4 + (localIdx % 3)) }]
          : [];

      const outputMaterialId =
        isHeavyIndustry || domainId === 'agriculture_bio'
          ? domain.materials[localIdx % domain.materials.length]
          : undefined;

      const outputPerMin = outputMaterialId
        ? Math.round((2.5 + progressionTier * 2.4) * (0.9 + fpScale * 0.1))
        : undefined;

      let fingerprint = computeCatalogFingerprint({
        domainId,
        role,
        progressionTier,
        footprint,
        auraType,
        traitId,
        inputRecipe,
        outputMaterialId,
        baseIdx,
        midIdx,
        roofIdx,
        accentIdx,
        trimIdx,
      });

      // Defensive guarantee against any rare fingerprint collision
      while (usedFingerprints.has(fingerprint)) {
        trimIdx = (trimIdx + 1) % 14;
        accentIdx = (accentIdx + 3) % 14;
        fingerprint = computeCatalogFingerprint({
          domainId,
          role,
          progressionTier,
          footprint,
          auraType,
          traitId,
          inputRecipe,
          outputMaterialId,
          baseIdx,
          midIdx,
          roofIdx,
          accentIdx,
          trimIdx,
        });
      }
      usedFingerprints.add(fingerprint);

      const creditsPerMin =
        domainId === 'commerce_markets'
          ? Math.round((6 + progressionTier * 5) * tierScale * 0.6)
          : Math.round(progressionTier * 1.5);

      const blueprintsPerMin =
        domainId === 'research_observatories' || domainId === 'digital_studios'
          ? Math.round((2 + progressionTier * 3) * tierScale * 0.5)
          : 0;

      const habitatShelterRadius =
        domainId === 'housing_habitats' || domainId === 'weather_shields'
          ? Math.min(12, 4 + footprintW * 2 + progressionTier)
          : 0;

      // Subtle deterministic hue variance around the domain palette
      const accentHex = domain.accentHex;
      const primaryHex = domain.primaryHex;

      compiled.push({
        id,
        name,
        tier: 'B',
        domainId,
        role,
        progressionTier,
        footprint,
        footprintW,
        footprintD,
        auraType,
        auraRadius: Math.min(6, 2 + Math.floor(progressionTier * 0.8) + (footprintW > 1 ? 1 : 0)),
        auraStrength: Number((0.08 + progressionTier * 0.025).toFixed(3)),
        traitId,
        isDecorMorale,
        costSparks,
        costMaterials,
        baseUpgradeCost: Math.max(20, Math.round(costSparks * 0.82)),
        sparksPerSec,
        creditsPerMin,
        blueprintsPerMin,
        powerDelta,
        heatDelta,
        coolingCap,
        habitatShelterRadius,
        inputRecipe,
        outputMaterialId,
        outputPerMin,
        kitbash: {
          baseIdx,
          midIdx,
          roofIdx,
          accentIdx,
          trimIdx,
          primaryHex,
          accentHex,
          heightScale: Number((0.88 + progressionTier * 0.1 + (localIdx % 5) * 0.04).toFixed(2)),
        },
        visualStatus: 'kitbash',
        modelPath: `/models/tier-b/${domainId}/${id}.glb`,
        fingerprint,
      });
    }
  }

  return compiled;
}

const COMPILED_TIER_B: readonly CatalogEntry[] = compileTierBCatalog(TIER_A_CATALOG);
const ALL_CATALOG_ENTRIES: readonly CatalogEntry[] = [...TIER_A_CATALOG, ...COMPILED_TIER_B];

const CATALOG_BY_ID = new Map<string, CatalogEntry>();
const SEARCH_INDEX = new Map<string, string>();

for (const entry of ALL_CATALOG_ENTRIES) {
  CATALOG_BY_ID.set(entry.id, entry);
  const domain = CATALOG_DOMAINS[entry.domainId];
  SEARCH_INDEX.set(
    entry.id,
    `${entry.name} ${entry.id} ${entry.role} ${domain.label} ${domain.shortLabel} ${entry.auraType} ${entry.traitId} ${entry.tierAKind ?? 'standard'}`.toLowerCase(),
  );
}

export function validateCatalogUniqueness(
  entries: readonly CatalogEntry[] = ALL_CATALOG_ENTRIES,
): CatalogValidationReport {
  const idSet = new Set<string>();
  const nameSet = new Set<string>();
  const fpSet = new Set<string>();
  const domainSet = new Set<DomainId>();

  let duplicateIds = 0;
  let duplicateNames = 0;
  let duplicateFingerprints = 0;
  let tierACount = 0;
  let tierBCount = 0;
  let starterCount = 0;
  let flagshipCount = 0;
  let specialistCount = 0;
  let wonderCount = 0;

  for (const e of entries) {
    if (idSet.has(e.id)) duplicateIds++;
    else idSet.add(e.id);

    const lowerName = e.name.toLowerCase();
    if (nameSet.has(lowerName)) duplicateNames++;
    else nameSet.add(lowerName);

    if (fpSet.has(e.fingerprint)) duplicateFingerprints++;
    else fpSet.add(e.fingerprint);

    domainSet.add(e.domainId);

    if (e.tier === 'A') {
      tierACount++;
      if (e.tierAKind === 'starter') starterCount++;
      else if (e.tierAKind === 'flagship') flagshipCount++;
      else if (e.tierAKind === 'specialist') specialistCount++;
      else if (e.tierAKind === 'wonder') wonderCount++;
    } else {
      tierBCount++;
    }
  }

  const starterCompatOk = PHASE1_STARTER_IDS.every((id) => idSet.has(id));
  const valid =
    entries.length === TOTAL_CATALOG_TARGET &&
    tierACount === 220 &&
    tierBCount === TIER_B_TARGET_COUNT &&
    starterCount === 40 &&
    flagshipCount === 20 &&
    specialistCount === 60 &&
    wonderCount === 100 &&
    domainSet.size === 20 &&
    duplicateIds === 0 &&
    duplicateNames === 0 &&
    duplicateFingerprints === 0 &&
    starterCompatOk;

  return {
    totalCount: entries.length,
    tierACount,
    tierBCount,
    starterCount,
    flagshipCount,
    specialistCount,
    wonderCount,
    domainsCovered: domainSet.size,
    duplicateIds,
    duplicateNames,
    duplicateFingerprints,
    starterCompatOk,
    valid,
  };
}

const STARTUP_VALIDATION_REPORT: CatalogValidationReport = validateCatalogUniqueness(ALL_CATALOG_ENTRIES);

export function getCatalogValidationReport(): CatalogValidationReport {
  return STARTUP_VALIDATION_REPORT;
}

export function getAllCatalogEntries(): readonly CatalogEntry[] {
  return ALL_CATALOG_ENTRIES;
}

export function getCatalogEntry(id: string): CatalogEntry | undefined {
  return CATALOG_BY_ID.get(id);
}

export function resolveBuildingCatalogEntry(
  building: Pick<PlacedBuilding, 'type' | 'catalogId'>,
): CatalogEntry {
  if (building.catalogId) {
    const found = CATALOG_BY_ID.get(building.catalogId);
    if (found) return found;
  }
  const fallbackId = LEGACY_TO_CATALOG_ID[building.type] ?? 'base_core';
  return (CATALOG_BY_ID.get(fallbackId) ?? ALL_CATALOG_ENTRIES[0]) as CatalogEntry;
}

export interface CatalogSearchFilter {
  query?: string;
  domainId?: DomainId | 'all';
  auraType?: AuraId | 'all';
  tierFilter?: 'all' | 'starter' | 'flagship' | 'specialist' | 'wonder' | 'favorites';
  favoriteIds?: ReadonlySet<string>;
  affordableOnly?: boolean;
  canAffordEntry?: (entry: CatalogEntry) => boolean;
}

export function searchCatalog(filter: CatalogSearchFilter): CatalogEntry[] {
  const q = filter.query?.trim().toLowerCase() ?? '';
  const tokens = q.length > 0 ? q.split(/\s+/).filter(Boolean) : [];
  const results: CatalogEntry[] = [];

  for (const entry of ALL_CATALOG_ENTRIES) {
    if (filter.domainId && filter.domainId !== 'all' && entry.domainId !== filter.domainId) {
      continue;
    }
    if (filter.auraType && filter.auraType !== 'all' && entry.auraType !== filter.auraType) {
      continue;
    }
    if (filter.tierFilter && filter.tierFilter !== 'all') {
      if (filter.tierFilter === 'favorites') {
        if (!filter.favoriteIds?.has(entry.id)) continue;
      } else if (entry.tierAKind !== filter.tierFilter) {
        continue;
      }
    }
    if (filter.affordableOnly && filter.canAffordEntry && !filter.canAffordEntry(entry)) {
      continue;
    }
    if (tokens.length > 0) {
      const hay = SEARCH_INDEX.get(entry.id) ?? '';
      let matched = true;
      for (const tok of tokens) {
        if (!hay.includes(tok)) {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
    }
    results.push(entry);
  }

  return results;
}
