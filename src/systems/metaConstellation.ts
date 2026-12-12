import type {
  DailyBounty,
  PlacedBuilding,
  ShowcaseBiomeId,
  TuningSubStat,
  TuningSubStatKind,
} from '../types/simContract';
import { type SeededRng, createSeededRng } from '../universe/prng';

export type ConstellationBranchId =
  | 'architecture'
  | 'alchemy'
  | 'sprint'
  | 'worldcraft';

export interface ConstellationNodeDef {
  id: string;
  branch: ConstellationBranchId;
  tier: number; // 1..6
  name: string;
  summary: string;
  maxRank: number;
  baseStarCost: number;
  costStep: number;
  prereqNodeId: string | null;
  effectPerRank: {
    colonyOutputPct?: number;
    powerGridPct?: number;
    coolingBonus?: number;
    creditsPct?: number;
    blueprintsPct?: number;
    refinerSpeedPct?: number;
    offlineBonusHours?: number;
    turretDmgPct?: number;
    colonyHpBonus?: number;
    startShards?: number;
    hotfixDefyBonus?: number;
    shipStarMultPct?: number;
    rerollBonus?: number;
    cometFrenzySec?: number;
    scanBonusPct?: number;
    unlockShowcaseBiome?: ShowcaseBiomeId;
  };
}

type NodeTuple = readonly [
  id: string,
  branch: ConstellationBranchId,
  tier: number,
  name: string,
  summary: string,
  maxRank: number,
  baseStarCost: number,
  costStep: number,
  prereqNodeId: string | null,
  effectPerRank: ConstellationNodeDef['effectPerRank'],
];

/**
 * 24-Node Permanent Constellation Tree across 4 branches (6 nodes per branch).
 */
const CONSTELLATION_TUPLES: readonly NodeTuple[] = [
  // === BRANCH 1: ARCHITECTURE (6 nodes) ===
  ['arc_foundations', 'architecture', 1, 'Basalt Foundations', '+10% colony output per rank.', 5, 2, 2, null, { colonyOutputPct: 0.1 }],
  ['arc_solar_lattice', 'architecture', 2, 'Heliostat Lattice', '+12% power grid capacity per rank.', 4, 3, 2, 'arc_foundations', { powerGridPct: 0.12 }],
  ['arc_cryo_ducts', 'architecture', 3, 'Sub-Surface Cryo Ducts', '+12 cooling capacity per rank.', 4, 4, 3, 'arc_solar_lattice', { coolingBonus: 12 }],
  ['arc_civic_harmony', 'architecture', 4, 'Civic Spire Harmony', '+14% colony output & +8 cooling per rank.', 4, 6, 3, 'arc_cryo_ducts', { colonyOutputPct: 0.14, coolingBonus: 8 }],
  ['arc_sovereign_alloy', 'architecture', 5, 'Sovereign Alloy Gilding', '+18% colony output & +10% power grid per rank.', 3, 8, 4, 'arc_civic_harmony', { colonyOutputPct: 0.18, powerGridPct: 0.1 }],
  ['arc_paragon_crown', 'architecture', 6, 'Paragon Crown Blueprint', '+25% colony output & unlocks Blueprint Archipelago theme.', 1, 14, 0, 'arc_sovereign_alloy', { colonyOutputPct: 0.25, unlockShowcaseBiome: 'blueprint_archipelago' }],

  // === BRANCH 2: ASSET ALCHEMY (6 nodes) ===
  ['alc_refiner_flux', 'alchemy', 1, 'Catalytic Refiner Flux', '+15% Refiner processing speed per rank.', 5, 2, 2, null, { refinerSpeedPct: 0.15 }],
  ['alc_trade_charter', 'alchemy', 2, 'Frontier Trade Charter', '+14% Credits income per rank.', 5, 3, 2, 'alc_refiner_flux', { creditsPct: 0.14 }],
  ['alc_blueprint_press', 'alchemy', 3, 'Orbital Blueprint Press', '+16% Blueprint yield per rank.', 4, 4, 3, 'alc_trade_charter', { blueprintsPct: 0.16 }],
  ['alc_comet_prism', 'alchemy', 4, 'Golden Comet Prism', '+6s Golden Comet Frenzy duration per rank.', 3, 5, 3, 'alc_blueprint_press', { cometFrenzySec: 6 }],
  ['alc_archive_vault', 'alchemy', 5, 'Archive Vault Expansion', '+2h offline collection cap per rank.', 3, 7, 4, 'alc_comet_prism', { offlineBonusHours: 2 }],
  ['alc_transmute_apex', 'alchemy', 6, 'Celestial Alchemy Matrix', '+28% Credits & +25% Blueprints permanently.', 1, 14, 0, 'alc_archive_vault', { creditsPct: 0.28, blueprintsPct: 0.25 }],

  // === BRANCH 3: SPRINT MASTERY (6 nodes) ===
  ['spr_shard_cache', 'sprint', 1, 'Orbital Shard Cache', '+20 starting Sprint Shards per rank.', 5, 2, 2, null, { startShards: 20 }],
  ['spr_bastion_bore', 'sprint', 2, 'Hyper-Velocity Bores', '+14% Sprint turret damage per rank.', 5, 3, 2, 'spr_shard_cache', { turretDmgPct: 0.14 }],
  ['spr_hull_bulwark', 'sprint', 3, 'Orbital Hull Bulwark', '+30 starting colony stability HP per rank.', 4, 4, 3, 'spr_bastion_bore', { colonyHpBonus: 30 }],
  ['spr_hotfix_relay', 'sprint', 4, 'Hotfix Defy Relay', '+6% base Hotfix Defy chance per rank.', 3, 6, 3, 'spr_hull_bulwark', { hotfixDefyBonus: 0.06 }],
  ['spr_draft_reroll', 'sprint', 5, 'Tactical Relic Rerolls', '+1 Relic Draft reroll per run per rank.', 2, 8, 5, 'spr_hotfix_relay', { rerollBonus: 1 }],
  ['spr_star_harvest', 'sprint', 6, 'Singularity Star Harvester', '+25% Ship Stars from all 3D Boss defeats.', 2, 12, 8, 'spr_draft_reroll', { shipStarMultPct: 0.25 }],

  // === BRANCH 4: WORLDCRAFT (6 nodes) ===
  ['wld_visor_optics', 'worldcraft', 1, 'Xenobiology Optics', '+18% Discovery Atlas scan reward per rank.', 5, 2, 2, null, { scanBonusPct: 0.18 }],
  ['wld_colony_harmony', 'worldcraft', 2, 'Planetary Leylines', '+10% colony output & +10% Credits per rank.', 4, 3, 2, 'wld_visor_optics', { colonyOutputPct: 0.1, creditsPct: 0.1 }],
  ['wld_sakura_biome', 'worldcraft', 3, 'Zen Sakura Terrariums', 'Unlocks Zen Sakura Showcase Theme & +12% output.', 1, 8, 0, 'wld_colony_harmony', { colonyOutputPct: 0.12, unlockShowcaseBiome: 'zen_sakura' }],
  ['wld_orbital_neon', 'worldcraft', 4, 'Orbital Neon Grid', 'Unlocks Orbital Neon Showcase Theme & +15% power.', 1, 10, 0, 'wld_sakura_biome', { powerGridPct: 0.15, unlockShowcaseBiome: 'orbital_neon' }],
  ['wld_comet_beacon', 'worldcraft', 5, 'Astral Comet Beacon', '+10s Golden Comet Frenzy & +15% Ship Stars.', 2, 10, 6, 'wld_orbital_neon', { cometFrenzySec: 10, shipStarMultPct: 0.15 }],
  ['wld_paragon_zenith', 'worldcraft', 6, 'Paragon Zenith Pact', '+30% colony output & +20% Sprint turret damage.', 1, 16, 0, 'wld_comet_beacon', { colonyOutputPct: 0.3, turretDmgPct: 0.2 }],
];

export const CONSTELLATION_NODES: readonly ConstellationNodeDef[] = CONSTELLATION_TUPLES.map(
  ([id, branch, tier, name, summary, maxRank, baseStarCost, costStep, prereqNodeId, effectPerRank]) => ({
    id,
    branch,
    tier,
    name,
    summary,
    maxRank,
    baseStarCost,
    costStep,
    prereqNodeId,
    effectPerRank,
  }),
);

export const CONSTELLATION_BRANCHES: readonly {
  id: ConstellationBranchId;
  name: string;
  accentHex: string;
  summary: string;
}[] = [
  { id: 'architecture', name: 'Architecture', accentHex: '#fbbf24', summary: 'Colony output, solar power, cooling & Blueprint theme' },
  { id: 'alchemy', name: 'Asset Alchemy', accentHex: '#34d399', summary: 'Refiner speed, Credits, Blueprints & offline vault' },
  { id: 'sprint', name: 'Sprint Mastery', accentHex: '#38bdf8', summary: 'Shards, turret DPS, hull stability & Hotfix Defy' },
  { id: 'worldcraft', name: 'Worldcraft', accentHex: '#c084fc', summary: 'Discovery rewards, Paragon boost & Showcase Themes' },
] as const;

export function getConstellationNodeCost(node: ConstellationNodeDef, currentRank: number): number {
  return node.baseStarCost + currentRank * node.costStep;
}

export function canPurchaseConstellationNode(
  nodeId: string,
  nodeRanks: Record<string, number>,
  shipStars: number,
): { ok: boolean; reason?: string; cost: number } {
  const node = CONSTELLATION_NODES.find((n) => n.id === nodeId);
  if (!node) return { ok: false, reason: 'Node not found', cost: 0 };
  const currentRank = nodeRanks[nodeId] ?? 0;
  if (currentRank >= node.maxRank) {
    return { ok: false, reason: 'Maximum rank reached', cost: 0 };
  }
  if (node.prereqNodeId && (nodeRanks[node.prereqNodeId] ?? 0) < 1) {
    const prereq = CONSTELLATION_NODES.find((n) => n.id === node.prereqNodeId);
    return {
      ok: false,
      reason: `Requires ${prereq?.name ?? node.prereqNodeId} Lv 1`,
      cost: getConstellationNodeCost(node, currentRank),
    };
  }
  const cost = getConstellationNodeCost(node, currentRank);
  if (shipStars < cost) {
    return { ok: false, reason: `Needs ${cost} Ship Stars`, cost };
  }
  return { ok: true, cost };
}

export interface ConstellationBonuses {
  colonyOutputMult: number;
  powerGridMult: number;
  coolingBonus: number;
  creditsMult: number;
  blueprintsMult: number;
  refinerSpeedMult: number;
  offlineBonusHours: number;
  turretDmgMult: number;
  colonyHpBonus: number;
  startShards: number;
  hotfixDefyBonus: number;
  shipStarMult: number;
  rerollBonus: number;
  cometFrenzyBonusSec: number;
  scanBonusMult: number;
  unlockedShowcaseBiomes: ShowcaseBiomeId[];
}

export function computeConstellationBonuses(
  nodeRanks: Record<string, number>,
): ConstellationBonuses {
  let colonyOutputPct = 0;
  let powerGridPct = 0;
  let coolingBonus = 0;
  let creditsPct = 0;
  let blueprintsPct = 0;
  let refinerSpeedPct = 0;
  let offlineBonusHours = 0;
  let turretDmgPct = 0;
  let colonyHpBonus = 0;
  let startShards = 0;
  let hotfixDefyBonus = 0;
  let shipStarMultPct = 0;
  let rerollBonus = 0;
  let cometFrenzyBonusSec = 0;
  let scanBonusPct = 0;
  const unlockedBiomes = new Set<ShowcaseBiomeId>();

  for (const node of CONSTELLATION_NODES) {
    const rank = Math.min(node.maxRank, Math.max(0, Math.floor(nodeRanks[node.id] ?? 0)));
    if (rank <= 0) continue;
    const e = node.effectPerRank;
    colonyOutputPct += (e.colonyOutputPct ?? 0) * rank;
    powerGridPct += (e.powerGridPct ?? 0) * rank;
    coolingBonus += (e.coolingBonus ?? 0) * rank;
    creditsPct += (e.creditsPct ?? 0) * rank;
    blueprintsPct += (e.blueprintsPct ?? 0) * rank;
    refinerSpeedPct += (e.refinerSpeedPct ?? 0) * rank;
    offlineBonusHours += (e.offlineBonusHours ?? 0) * rank;
    turretDmgPct += (e.turretDmgPct ?? 0) * rank;
    colonyHpBonus += (e.colonyHpBonus ?? 0) * rank;
    startShards += (e.startShards ?? 0) * rank;
    hotfixDefyBonus += (e.hotfixDefyBonus ?? 0) * rank;
    shipStarMultPct += (e.shipStarMultPct ?? 0) * rank;
    rerollBonus += (e.rerollBonus ?? 0) * rank;
    cometFrenzyBonusSec += (e.cometFrenzySec ?? 0) * rank;
    scanBonusPct += (e.scanBonusPct ?? 0) * rank;
    if (e.unlockShowcaseBiome && e.unlockShowcaseBiome !== 'none') {
      unlockedBiomes.add(e.unlockShowcaseBiome);
    }
  }

  return {
    colonyOutputMult: Number((1 + colonyOutputPct).toFixed(4)),
    powerGridMult: Number((1 + powerGridPct).toFixed(4)),
    coolingBonus,
    creditsMult: Number((1 + creditsPct).toFixed(4)),
    blueprintsMult: Number((1 + blueprintsPct).toFixed(4)),
    refinerSpeedMult: Number((1 + refinerSpeedPct).toFixed(4)),
    offlineBonusHours,
    turretDmgMult: Number((1 + turretDmgPct).toFixed(4)),
    colonyHpBonus,
    startShards,
    hotfixDefyBonus,
    shipStarMult: Number((1 + shipStarMultPct).toFixed(4)),
    rerollBonus,
    cometFrenzyBonusSec,
    scanBonusMult: Number((1 + scanBonusPct).toFixed(4)),
    unlockedShowcaseBiomes: Array.from(unlockedBiomes),
  };
}

/**
 * Nested Per-Planet Paragon Ascension:
 * - Requires >= 8 built structures on `worldCode` AND Wave 5 Boss defeated on `worldCode`.
 * - Resets ONLY `worldCode`'s non-Wonder building levels to Lv 1 (leaving Wonders, terrain deltas,
 *   Atlas, fleet, materials, and ALL other colonized planets 100% untouched).
 * - Grants permanent stacking +75% output multiplier per tier on that world + Paragon Architectural Stage (1..5).
 */
export function isWonderBuilding(b: PlacedBuilding): boolean {
  const cid = b.catalogId ?? '';
  return cid.startsWith('wonder_') || cid === 'archive_lighthouse' || b.type === 'command_spire';
}

export function computeWorldParagonOutputMult(tier: number): number {
  const safeTier = Math.max(0, Math.min(5, Math.floor(tier)));
  return Number((1 + 0.75 * safeTier).toFixed(2));
}

export function canAscendWorld(
  worldCode: string,
  buildings: readonly PlacedBuilding[],
  bossWavesClearedByWorld: Record<string, number>,
  planetAscensionTiers: Record<string, number>,
): {
  eligible: boolean;
  currentTier: number;
  nextTier: number;
  builtCount: number;
  bossClearedOnWorld: boolean;
  reason: string;
} {
  const currentTier = planetAscensionTiers[worldCode] ?? 0;
  const nextTier = Math.min(5, currentTier + 1);
  const builtCount = buildings.filter((b) => !b.isGhost && b.worldCode === worldCode).length;
  const bossClearedOnWorld = (bossWavesClearedByWorld[worldCode] ?? 0) >= 5;

  if (currentTier >= 5) {
    return {
      eligible: false,
      currentTier,
      nextTier: 5,
      builtCount,
      bossClearedOnWorld,
      reason: 'Planet already reached maximum Paragon Tier 5 (Iridescent Crystal)',
    };
  }
  if (builtCount < 8) {
    return {
      eligible: false,
      currentTier,
      nextTier,
      builtCount,
      bossClearedOnWorld,
      reason: `Build at least 8 structures on this planet (${builtCount}/8)`,
    };
  }
  if (!bossClearedOnWorld) {
    return {
      eligible: false,
      currentTier,
      nextTier,
      builtCount,
      bossClearedOnWorld,
      reason: 'Defeat the Wave 5 Boss on this planet first',
    };
  }
  return {
    eligible: true,
    currentTier,
    nextTier,
    builtCount,
    bossClearedOnWorld,
    reason: `Ready to ascend to Paragon Tier ${nextTier} (+${nextTier * 75}% permanent output)`,
  };
}

export function executeWorldAscension(
  worldCode: string,
  buildings: readonly PlacedBuilding[],
  planetAscensionTiers: Record<string, number>,
  paragonRank: number,
): {
  nextBuildings: PlacedBuilding[];
  nextPlanetAscensionTiers: Record<string, number>;
  nextParagonRank: number;
  newTier: number;
  shipStarsAwarded: number;
  resetCount: number;
} {
  const currentTier = planetAscensionTiers[worldCode] ?? 0;
  const newTier = Math.min(5, currentTier + 1);
  let resetCount = 0;

  const nextBuildings = buildings.map((b) => {
    // Strictly preserve ALL other worlds untouched!
    if (b.worldCode !== worldCode) {
      return b;
    }
    if (isWonderBuilding(b)) {
      return {
        ...b,
        paragonStage: Math.max(b.paragonStage ?? 0, newTier),
      };
    }
    resetCount += 1;
    return {
      ...b,
      level: 1,
      paragonStage: newTier,
    };
  });

  const nextPlanetAscensionTiers = {
    ...planetAscensionTiers,
    [worldCode]: newTier,
  };
  const nextParagonRank = paragonRank + 1;
  const shipStarsAwarded = 8 + newTier * 6;

  return {
    nextBuildings,
    nextPlanetAscensionTiers,
    nextParagonRank,
    newTier,
    shipStarsAwarded,
    resetCount,
  };
}

export const PARAGON_STAGE_META: readonly {
  stage: number;
  name: string;
  materialLabel: string;
  accentHex: string;
}[] = [
  { stage: 0, name: 'Frontier Base', materialLabel: 'Standard Composite', accentHex: '#94a3b8' },
  { stage: 1, name: 'Stone Studio', materialLabel: 'Carved Basalt & Warm Trim', accentHex: '#d6c7b2' },
  { stage: 2, name: 'Brushed Steel', materialLabel: 'Machined Titanium Sheen', accentHex: '#cbd5e1' },
  { stage: 3, name: 'Polished Glass', materialLabel: 'Crystal Atrium Glazing', accentHex: '#38bdf8' },
  { stage: 4, name: 'Sovereign Gold', materialLabel: 'Gilded Orbital Trim', accentHex: '#f59e0b' },
  { stage: 5, name: 'Iridescent Paragon', materialLabel: 'Prismatic Crystal Halo', accentHex: '#e879f9' },
] as const;

export const SHOWCASE_BIOME_THEMES: Record<
  ShowcaseBiomeId,
  { id: ShowcaseBiomeId; name: string; summary: string; skyTint: string; fogTint: string; terrainTint: string }
> = {
  none: {
    id: 'none',
    name: 'Natural Planet Biome',
    summary: 'Uses the planet’s seeded geological palette.',
    skyTint: '#0f172a',
    fogTint: '#1e293b',
    terrainTint: '#ffffff',
  },
  blueprint_archipelago: {
    id: 'blueprint_archipelago',
    name: 'Blueprint Archipelago',
    summary: 'Crisp drafting-table cerulean sky and drafting-line strata.',
    skyTint: '#0c2340',
    fogTint: '#133a63',
    terrainTint: '#7dd3fc',
  },
  zen_sakura: {
    id: 'zen_sakura',
    name: 'Zen Sakura Sanctuary',
    summary: 'Soft blossom twilight sky and warm rose-stone terraces.',
    skyTint: '#3b1d36',
    fogTint: '#6b365e',
    terrainTint: '#fbcfe8',
  },
  orbital_neon: {
    id: 'orbital_neon',
    name: 'Orbital Neon Grid',
    summary: 'Deep synthwave horizon with glowing cyan-violet strata.',
    skyTint: '#120829',
    fogTint: '#25104d',
    terrainTint: '#a78bfa',
  },
};

const TUNING_STAT_POOL: readonly {
  stat: TuningSubStatKind;
  label: string;
  min: number;
  max: number;
}[] = [
  { stat: 'output_pct', label: 'Colony Output', min: 5, max: 22 },
  { stat: 'power_pct', label: 'Solar Grid Yield', min: 5, max: 20 },
  { stat: 'cooling_pct', label: 'Thermal Cooling', min: 6, max: 24 },
  { stat: 'crit_pct', label: 'Bastion Crit Rate', min: 3, max: 14 },
  { stat: 'credit_pct', label: 'Trade Credits', min: 6, max: 24 },
  { stat: 'range_pct', label: 'Turret Sightline', min: 5, max: 18 },
] as const;

/**
 * Flagship / Wonder Sub-Stat Tuning:
 * Rerolls all unlocked sub-stat slots deterministically while strictly preserving locked slots.
 */
export function rerollTuningSubStats(
  currentStats: readonly TuningSubStat[],
  maxSlots: number,
  rng: SeededRng,
): TuningSubStat[] {
  const slotCount = Math.max(1, Math.min(3, Math.floor(maxSlots)));
  const usedStats = new Set<TuningSubStatKind>(
    currentStats.slice(0, slotCount).filter((s) => s.locked).map((s) => s.stat),
  );
  const result: TuningSubStat[] = [];

  for (let i = 0; i < slotCount; i++) {
    const existing = currentStats[i];
    if (existing && existing.locked) {
      result.push({ ...existing });
      continue;
    }
    const candidates = TUNING_STAT_POOL.filter((item) => !usedStats.has(item.stat));
    const pool = candidates.length > 0 ? candidates : TUNING_STAT_POOL;
    const pick = pool[Math.floor(rng.next() * pool.length)] ?? TUNING_STAT_POOL[0]!;
    usedStats.add(pick.stat);
    const value = Math.round(pick.min + rng.next() * (pick.max - pick.min));
    result.push({
      id: existing?.id ?? `tune-slot-${i + 1}`,
      stat: pick.stat,
      label: pick.label,
      value,
      locked: false,
    });
  }

  return result;
}

export function getLocalDateString(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Offline Date-Seeded Daily Bounties:
 * Deterministically hashes `YYYY-MM-DD` via cyrb128 + xoshiro128** to yield 3 daily bounties.
 */
export function generateDailyBounties(dateStr: string): DailyBounty[] {
  const rng = createSeededRng(`simsim-daily-bounty:${dateStr}`);
  const templates: readonly {
    kind: DailyBounty['kind'];
    title: (target: number) => string;
    minTarget: number;
    maxTarget: number;
    stars: number;
    credits: number;
  }[] = [
    {
      kind: 'clear_waves',
      title: (n) => `Clear ${n} Sprint waves`,
      minTarget: 3,
      maxTarget: 7,
      stars: 4,
      credits: 240,
    },
    {
      kind: 'scan_species',
      title: (n) => `Scan ${n} alien species`,
      minTarget: 2,
      maxTarget: 4,
      stars: 3,
      credits: 180,
    },
    {
      kind: 'refine_batches',
      title: (n) => `Complete ${n} Refiner batches`,
      minTarget: 2,
      maxTarget: 5,
      stars: 3,
      credits: 220,
    },
    {
      kind: 'place_buildings',
      title: (n) => `Construct ${n} colony modules`,
      minTarget: 3,
      maxTarget: 6,
      stars: 3,
      credits: 200,
    },
  ];

  const pool = [...templates];
  const bounties: DailyBounty[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(rng.next() * pool.length);
    const tpl = pool.splice(idx, 1)[0]!;
    const target = Math.round(tpl.minTarget + rng.next() * (tpl.maxTarget - tpl.minTarget));
    bounties.push({
      id: `bounty-${dateStr}-${tpl.kind}`,
      dateStr,
      kind: tpl.kind,
      title: tpl.title(target),
      target,
      progress: 0,
      rewardShipStars: tpl.stars,
      rewardCredits: tpl.credits,
      claimed: false,
    });
  }
  return bounties;
}

export interface FrontierEventDef {
  cycleId: number;
  eventId: string;
  title: string;
  subtitle: string;
  bonusLabel: string;
  endsAtMs: number;
  remainingHours: number;
  tierTargets: readonly [number, number, number];
  tierStarRewards: readonly [number, number, number];
}

const FRONTIER_EVENT_CATALOG = [
  {
    eventId: 'meteor_harvest',
    title: 'Golden Meteor Shower',
    subtitle: 'Comets streak across frontier skies more frequently.',
    bonusLabel: '+35% Shard & Comet yield',
    tierTargets: [5, 15, 30] as const,
    tierStarRewards: [4, 7, 12] as const,
  },
  {
    eventId: 'starport_expo',
    title: 'Galactic Starport Expo',
    subtitle: 'High orbital demand rewards active builders and sprinters.',
    bonusLabel: '+25% Credits & Sprint Boss rewards',
    tierTargets: [6, 16, 32] as const,
    tierStarRewards: [4, 8, 12] as const,
  },
  {
    eventId: 'xenobiology_week',
    title: 'Xenobiology Field Week',
    subtitle: 'Log planetary wildlife and push Anomaly Sprints for archive bounties.',
    bonusLabel: '+30% Discovery & Boss Star bonus',
    tierTargets: [4, 12, 24] as const,
    tierStarRewards: [5, 8, 14] as const,
  },
  {
    eventId: 'paragon_festival',
    title: 'Paragon Builders Festival',
    subtitle: 'Celebrate colony craftsmanship with extra Ship Stars per milestone.',
    bonusLabel: '+20% Colony output & Sprint damage',
    tierTargets: [5, 14, 28] as const,
    tierStarRewards: [5, 9, 15] as const,
  },
] as const;

const FOUR_DAYS_MS = 4 * 86_400 * 1000;

export function getActiveFrontierEvent(nowMs = Date.now()): FrontierEventDef {
  const cycleId = Math.max(0, Math.floor(nowMs / FOUR_DAYS_MS));
  const event = FRONTIER_EVENT_CATALOG[cycleId % FRONTIER_EVENT_CATALOG.length]!;
  const endsAtMs = (cycleId + 1) * FOUR_DAYS_MS;
  const remainingHours = Math.max(1, Math.ceil((endsAtMs - nowMs) / 3_600_000));

  return {
    cycleId,
    eventId: event.eventId,
    title: event.title,
    subtitle: event.subtitle,
    bonusLabel: event.bonusLabel,
    endsAtMs,
    remainingHours,
    tierTargets: event.tierTargets,
    tierStarRewards: event.tierStarRewards,
  };
}
