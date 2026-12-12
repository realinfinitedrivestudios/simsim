import {
  type SprintDeathRecapContext,
  buildSprintDeathRecapCopy,
} from '../data/narrativeTemplates';
import {
  type EvoTurretId,
  type RelicDef,
  type RelicModifiers,
  checkActiveEvoTurrets,
  getDoctrineById,
  getRelicById,
} from '../data/relicCatalog';
import type {
  CommanderDoctrineId,
  MidRunCheckpoint,
  SprintRecap,
} from '../types/simContract';
import { type SeededRng, createSeededRng } from '../universe/prng';

export type SprintEnemyKind = 'swarmer' | 'hulk' | 'splitter' | 'drainer';

export type BossSilhouetteKind =
  | 'titan'
  | 'hydra'
  | 'core'
  | 'monolith'
  | 'leviathan'
  | 'gatekeeper';

export interface SprintBossTemplate {
  id: string;
  waveIndex: number; // 1..6 corresponding to waves 5, 10, 15, 20, 25, 30
  name: string;
  subtitle: string;
  silhouette: BossSilhouetteKind;
  primaryColorHex: string;
  accentColorHex: string;
  phase2Title: string;
  phase2DamageMult: number;
  phase2SpeedMult: number;
  tacticalCounterTip: string;
}

export const SPRINT_BOSS_ROSTER: readonly SprintBossTemplate[] = [
  {
    id: 'tectonic_rift_titan',
    waveIndex: 1,
    name: 'Tectonic Rift Titan',
    subtitle: 'Wave 5 Seismic Colossus',
    silhouette: 'titan',
    primaryColorHex: '#f97316',
    accentColorHex: '#fbbf24',
    phase2Title: 'Seismic Core Overdrive',
    phase2DamageMult: 1.35,
    phase2SpeedMult: 1.22,
    tacticalCounterTip: 'Upgrading Cryo Field or saving Cryo Lockdown slows the Titan during Seismic Overdrive.',
  },
  {
    id: 'prism_hydra',
    waveIndex: 2,
    name: 'Prism Hydra',
    subtitle: 'Wave 10 Refractive Tri-Sentinel',
    silhouette: 'hydra',
    primaryColorHex: '#38bdf8',
    accentColorHex: '#818cf8',
    phase2Title: 'Tri-Beam Refraction',
    phase2DamageMult: 1.4,
    phase2SpeedMult: 1.28,
    tacticalCounterTip: 'Chain-Lightning Storm or Arc Coil relics shatter Prism Hydra decoys rapidly.',
  },
  {
    id: 'thermal_meltdown_core',
    waveIndex: 3,
    name: 'Thermal Meltdown Core',
    subtitle: 'Wave 15 Supercritical Reactor',
    silhouette: 'core',
    primaryColorHex: '#ef4444',
    accentColorHex: '#fb923c',
    phase2Title: 'Supercritical Venting',
    phase2DamageMult: 1.45,
    phase2SpeedMult: 1.25,
    tacticalCounterTip: 'Bring Cryo Singularity Core or Shieldwright mitigation to weather Supercritical Venting.',
  },
  {
    id: 'obsidian_monolith',
    waveIndex: 4,
    name: 'Obsidian Monolith',
    subtitle: 'Wave 20 Gravitic Citadel',
    silhouette: 'monolith',
    primaryColorHex: '#8b5cf6',
    accentColorHex: '#c084fc',
    phase2Title: 'Gravitic Pulse Ring',
    phase2DamageMult: 1.42,
    phase2SpeedMult: 1.18,
    tacticalCounterTip: 'Solar Lance Beam and Boss-damage relics pierce the Monolith armor in Phase 2.',
  },
  {
    id: 'vortex_leviathan',
    waveIndex: 5,
    name: 'Vortex Leviathan',
    subtitle: 'Wave 25 Atmospheric Sovereign',
    silhouette: 'leviathan',
    primaryColorHex: '#14b8a6',
    accentColorHex: '#2dd4bf',
    phase2Title: 'Cyclone Surge',
    phase2DamageMult: 1.48,
    phase2SpeedMult: 1.32,
    tacticalCounterTip: 'Trigger Overdrive Surge right as the Leviathan drops below 50% HP to burn through Cyclone Surge.',
  },
  {
    id: 'singularity_gatekeeper',
    waveIndex: 6,
    name: 'Singularity Gatekeeper',
    subtitle: 'Wave 30 Event Horizon Warden',
    silhouette: 'gatekeeper',
    primaryColorHex: '#f472b6',
    accentColorHex: '#facc15',
    phase2Title: 'Event Horizon Collapse',
    phase2DamageMult: 1.55,
    phase2SpeedMult: 1.3,
    tacticalCounterTip: 'Combine at least two EVO Turrets and Hotfix Defy fuses before engaging the Gatekeeper.',
  },
] as const;

export type InRunCombatUpgradeId =
  | 'bastion_damage'
  | 'cryo_field'
  | 'arc_coil'
  | 'gravity_well'
  | 'hull_patch';

export interface InRunCombatUpgradeSpec {
  id: InRunCombatUpgradeId;
  name: string;
  shortLabel: string;
  summary: string;
  maxLevel: number;
  evoTargetName?: string;
}

export const IN_RUN_COMBAT_UPGRADES: Record<InRunCombatUpgradeId, InRunCombatUpgradeSpec> = {
  bastion_damage: {
    id: 'bastion_damage',
    name: 'Bastion Optics',
    shortLabel: 'Optics',
    summary: '+24% turret damage per tier (Lv 3 + Helios Prism → Solar Lance Beam)',
    maxLevel: 8,
    evoTargetName: 'Solar Lance Beam',
  },
  cryo_field: {
    id: 'cryo_field',
    name: 'Cryo Field',
    shortLabel: 'Cryo',
    summary: '+12% slow & frost burst (Lv 3 + Cryo Core → Absolute Zero Nova)',
    maxLevel: 8,
    evoTargetName: 'Absolute Zero Nova',
  },
  arc_coil: {
    id: 'arc_coil',
    name: 'Arc Coil',
    shortLabel: 'Arc Coil',
    summary: '+1 chain target & +14% fire rate (Lv 3 + Storm Capacitor → Chain-Lightning Storm)',
    maxLevel: 8,
    evoTargetName: 'Chain-Lightning Storm',
  },
  gravity_well: {
    id: 'gravity_well',
    name: 'Gravity Well',
    shortLabel: 'Gravity',
    summary: '+22% Boss & splash damage (Lv 3 + Event Horizon Lens → Singularity Cannon)',
    maxLevel: 8,
    evoTargetName: 'Singularity Cannon',
  },
  hull_patch: {
    id: 'hull_patch',
    name: 'Hull Patch',
    shortLabel: 'Repair',
    summary: 'Restores +25 colony HP and adds +15 max hull stability',
    maxLevel: 10,
  },
};

export interface SprintEnemyEntity {
  id: string;
  kind: SprintEnemyKind;
  x: number;
  z: number;
  angleRad: number;
  distance: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  hitFlashSec: number;
  chilledSec: number;
  shardValue: number;
}

export interface SprintBossEntity {
  templateId: string;
  name: string;
  silhouette: BossSilhouetteKind;
  primaryColorHex: string;
  accentColorHex: string;
  phase: 1 | 2;
  phase2Title: string;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  orbitAngleRad: number;
  orbitRadius: number;
  attackTimerSec: number;
  hitFlashSec: number;
  telegraphSec: number;
}

export interface SprintBeamVisual {
  id: string;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  colorHex: string;
  ttlSec: number;
  maxTtlSec: number;
  isEvo: boolean;
}

export interface GoldenCometEntity {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  ttlSec: number;
  rewardShards: number;
  rewardCredits: number;
}

export interface SprintCombatState {
  active: boolean;
  runSeed: string;
  worldCode: string;
  wave: number;
  waveDurationSec: number;
  waveProgressSec: number;
  isBossWave: boolean;
  enemiesRemainingToSpawn: number;
  spawnAccumSec: number;
  fireAccumSec: number;
  colonyHp: number;
  colonyMaxHp: number;
  inRunShards: number;
  inRunUpgradeLevels: Record<string, number>;
  draftedRelicIds: string[];
  evolvedTurretIds: EvoTurretId[];
  pendingDraftChoices: string[];
  rerollsRemaining: number;
  heatLevel: number;
  doctrineId: CommanderDoctrineId;
  hotfixDefyUsedCount: number;
  invulnSec: number;
  overdriveActiveSec: number;
  overdriveCooldownSec: number;
  cryoLockdownActiveSec: number;
  cryoLockdownCooldownSec: number;
  cometFrenzySec: number;
  cometCooldownSec: number;
  comet: GoldenCometEntity;
  waveSkipBonusMult: number;
  bossesDefeated: number;
  shipStarsEarnedThisRun: number;
  starlightEarnedThisRun: number;
  creditsEarnedThisRun: number;
  elapsedSec: number;
  tickIndex: number;
  lastHitCause: string;
  enemies: SprintEnemyEntity[];
  boss: SprintBossEntity | null;
  beams: SprintBeamVisual[];
}

export interface SprintExternalBonuses {
  colonyTurretCount: number;
  constellationDmgMult: number;
  constellationHpBonus: number;
  constellationStartShards: number;
  constellationHotfixBonus: number;
  constellationStarMult: number;
  constellationRerollBonus: number;
  constellationCometFrenzyBonusSec: number;
  tuningCritBonus: number;
  tuningRangeBonus: number;
  paragonTier: number;
  vaultTurretDmgPct?: number;
  vaultFireRatePct?: number;
  vaultCritChancePct?: number;
  vaultColonyHpBonus?: number;
  vaultCreditsBonusPct?: number;
}

export const DEFAULT_EXTERNAL_BONUSES: SprintExternalBonuses = {
  colonyTurretCount: 4,
  constellationDmgMult: 1,
  constellationHpBonus: 0,
  constellationStartShards: 0,
  constellationHotfixBonus: 0,
  constellationStarMult: 1,
  constellationRerollBonus: 0,
  constellationCometFrenzyBonusSec: 0,
  tuningCritBonus: 0,
  tuningRangeBonus: 0,
  paragonTier: 0,
  vaultTurretDmgPct: 0,
  vaultFireRatePct: 0,
  vaultCritChancePct: 0,
  vaultColonyHpBonus: 0,
  vaultCreditsBonusPct: 0,
};

/**
 * Exact Phase 7 Boss HP formula:
 * round(1500 * 1.42^(wave - 1) * (1 + 0.35 * heatLevel))
 */
export function computeBossHp(wave: number, heatLevel: number): number {
  const safeWave = Math.max(1, Math.floor(wave));
  const safeHeat = Math.max(0, Math.min(10, Math.floor(heatLevel)));
  return Math.round(1500 * Math.pow(1.42, safeWave - 1) * (1 + 0.35 * safeHeat));
}

/**
 * Exact Phase 7 Boss Ship Stars formula:
 * round(3 * 1.35^(wave / 5 - 1) * (1 + 0.25 * heatLevel))
 * Yields 3, 4, 5, 7, 10, 13 at Heat 0 for waves 5, 10, 15, 20, 25, 30.
 */
export function computeBossShipStars(wave: number, heatLevel: number): number {
  const bossTier = Math.max(1, Math.floor(wave / 5));
  const safeHeat = Math.max(0, Math.min(10, Math.floor(heatLevel)));
  return Math.round(3 * Math.pow(1.35, bossTier - 1) * (1 + 0.25 * safeHeat));
}

/**
 * Exact Phase 7 In-Run Shard Upgrade Cost formula:
 * round(25 * 1.38^inRunLevel) — strictly decoupled from permanent meta upgrades.
 */
export function computeInRunUpgradeCost(inRunLevel: number): number {
  const lvl = Math.max(0, Math.floor(inRunLevel));
  return Math.round(25 * Math.pow(1.38, lvl));
}

/**
 * Exact Phase 7 Hotfix Defy decaying geometric survival rescue:
 * p_k = min(0.65, baseChance) * 0.72^k
 * Restores 30 HP + 2.5s invulnerability when triggered.
 * Empirical mean triggers per run is strictly <= 1.09 even at max baseChance.
 */
export function rollHotfixDefy(
  baseChance: number,
  triggersSoFar: number,
  rng: SeededRng,
): { triggered: boolean; chance: number; restoredHp: number; invulnSec: number } {
  const cappedBase = Math.min(0.65, Math.max(0, baseChance));
  const k = Math.max(0, Math.floor(triggersSoFar));
  const chance = cappedBase * Math.pow(0.72, k);
  const triggered = rng.next() < chance;
  return {
    triggered,
    chance,
    restoredHp: triggered ? 30 : 0,
    invulnSec: triggered ? 2.5 : 0,
  };
}

export function getBossTemplateForWave(wave: number): SprintBossTemplate {
  const bossNumber = Math.max(1, Math.floor(wave / 5));
  const idx = (bossNumber - 1) % SPRINT_BOSS_ROSTER.length;
  return SPRINT_BOSS_ROSTER[idx]!;
}

export function aggregateRelicModifiers(draftedRelicIds: readonly string[]): Required<RelicModifiers> {
  const totals: Required<RelicModifiers> = {
    turretDmgPct: 0,
    fireRatePct: 0,
    critChancePct: 0,
    critMultBonus: 0,
    rangePct: 0,
    slowPct: 0,
    chainCount: 0,
    splashRadiusBonus: 0,
    colonyMaxHpBonus: 0,
    colonyRegenPerSec: 0,
    shardGainPct: 0,
    bossDmgPct: 0,
    hotfixDefyBonus: 0,
    enemyHpPctDelta: 0,
    enemySpeedPctDelta: 0,
    ultimateCooldownPct: 0,
    starBonusPct: 0,
    solarDamageBonus: 0,
    cryoDamageBonus: 0,
    shieldDamageReductionPct: 0,
  };

  for (const id of draftedRelicIds) {
    const relic = getRelicById(id);
    if (!relic) continue;
    const m = relic.modifiers;
    totals.turretDmgPct += m.turretDmgPct ?? 0;
    totals.fireRatePct += m.fireRatePct ?? 0;
    totals.critChancePct += m.critChancePct ?? 0;
    totals.critMultBonus += m.critMultBonus ?? 0;
    totals.rangePct += m.rangePct ?? 0;
    totals.slowPct += m.slowPct ?? 0;
    totals.chainCount += m.chainCount ?? 0;
    totals.splashRadiusBonus += m.splashRadiusBonus ?? 0;
    totals.colonyMaxHpBonus += m.colonyMaxHpBonus ?? 0;
    totals.colonyRegenPerSec += m.colonyRegenPerSec ?? 0;
    totals.shardGainPct += m.shardGainPct ?? 0;
    totals.bossDmgPct += m.bossDmgPct ?? 0;
    totals.hotfixDefyBonus += m.hotfixDefyBonus ?? 0;
    totals.enemyHpPctDelta += m.enemyHpPctDelta ?? 0;
    totals.enemySpeedPctDelta += m.enemySpeedPctDelta ?? 0;
    totals.ultimateCooldownPct += m.ultimateCooldownPct ?? 0;
    totals.starBonusPct += m.starBonusPct ?? 0;
    totals.solarDamageBonus += m.solarDamageBonus ?? 0;
    totals.cryoDamageBonus += m.cryoDamageBonus ?? 0;
    totals.shieldDamageReductionPct += m.shieldDamageReductionPct ?? 0;
  }

  return totals;
}

export function createIdleSprintCombatState(
  worldCode: string,
  doctrineId: CommanderDoctrineId = 'architect',
  heatLevel = 0,
): SprintCombatState {
  return {
    active: false,
    runSeed: 'SIM-RUN-001',
    worldCode,
    wave: 1,
    waveDurationSec: 18,
    waveProgressSec: 0,
    isBossWave: false,
    enemiesRemainingToSpawn: 0,
    spawnAccumSec: 0,
    fireAccumSec: 0,
    colonyHp: 120,
    colonyMaxHp: 120,
    inRunShards: 0,
    inRunUpgradeLevels: {
      bastion_damage: 0,
      cryo_field: 0,
      arc_coil: 0,
      gravity_well: 0,
      hull_patch: 0,
    },
    draftedRelicIds: [],
    evolvedTurretIds: [],
    pendingDraftChoices: [],
    rerollsRemaining: 2,
    heatLevel,
    doctrineId,
    hotfixDefyUsedCount: 0,
    invulnSec: 0,
    overdriveActiveSec: 0,
    overdriveCooldownSec: 0,
    cryoLockdownActiveSec: 0,
    cryoLockdownCooldownSec: 0,
    cometFrenzySec: 0,
    cometCooldownSec: 32,
    comet: {
      active: false,
      x: 0,
      y: 16,
      z: 0,
      vx: 0,
      vz: 0,
      ttlSec: 0,
      rewardShards: 35,
      rewardCredits: 120,
    },
    waveSkipBonusMult: 1,
    bossesDefeated: 0,
    shipStarsEarnedThisRun: 0,
    starlightEarnedThisRun: 0,
    creditsEarnedThisRun: 0,
    elapsedSec: 0,
    tickIndex: 0,
    lastHitCause: 'Anomaly vanguard breach',
    enemies: [],
    boss: null,
    beams: [],
  };
}

export function createBossEntity(wave: number, heatLevel: number): SprintBossEntity {
  const tpl = getBossTemplateForWave(wave);
  const maxHp = computeBossHp(wave, heatLevel);
  return {
    templateId: tpl.id,
    name: tpl.name,
    silhouette: tpl.silhouette,
    primaryColorHex: tpl.primaryColorHex,
    accentColorHex: tpl.accentColorHex,
    phase: 1,
    phase2Title: tpl.phase2Title,
    hp: maxHp,
    maxHp,
    x: 0,
    z: -24,
    orbitAngleRad: -Math.PI / 2,
    orbitRadius: 21,
    attackTimerSec: 2.2,
    hitFlashSec: 0,
    telegraphSec: 0,
  };
}

export function startSprintCombatRun(params: {
  worldCode: string;
  runSeed: string;
  doctrineId: CommanderDoctrineId;
  heatLevel: number;
  startWave?: number;
  bonuses?: Partial<SprintExternalBonuses>;
}): SprintCombatState {
  const b: SprintExternalBonuses = { ...DEFAULT_EXTERNAL_BONUSES, ...(params.bonuses ?? {}) };
  const doctrine = getDoctrineById(params.doctrineId);
  const baseMaxHp = Math.max(
    60,
    Math.round((120 + b.constellationHpBonus + (b.vaultColonyHpBonus ?? 0)) * doctrine.colonyHpMult),
  );
  const wave = Math.max(1, Math.floor(params.startWave ?? 1));
  const isBossWave = wave % 5 === 0;

  return {
    ...createIdleSprintCombatState(params.worldCode, params.doctrineId, params.heatLevel),
    active: true,
    runSeed: params.runSeed,
    worldCode: params.worldCode,
    wave,
    waveDurationSec: isBossWave ? 42 : 16 + Math.min(12, Math.floor(wave * 0.6)),
    isBossWave,
    enemiesRemainingToSpawn: isBossWave ? 8 + Math.min(8, Math.floor(wave / 2)) : 9 + wave * 2,
    colonyHp: baseMaxHp,
    colonyMaxHp: baseMaxHp,
    inRunShards: 30 + b.constellationStartShards,
    rerollsRemaining: 2 + b.constellationRerollBonus,
    boss: isBossWave ? createBossEntity(wave, params.heatLevel) : null,
    cometCooldownSec: 28,
  };
}

export function rollRelicDraftChoices(
  runSeed: string,
  wave: number,
  rerollIndex: number,
  unlockedPool: readonly RelicDef[],
  draftedRelicIds: readonly string[],
): string[] {
  const rng = createSeededRng(`relic-draft:${runSeed}:w${wave}:r${rerollIndex}`);
  const draftedSet = new Set(draftedRelicIds);
  const candidates = unlockedPool.filter((r) => !draftedSet.has(r.id));
  const working = candidates.length >= 3 ? [...candidates] : [...unlockedPool];
  const chosen: string[] = [];

  for (let i = 0; i < 3 && working.length > 0; i++) {
    const idx = Math.floor(rng.next() * working.length);
    const picked = working.splice(idx, 1)[0];
    if (picked) {
      chosen.push(picked.id);
    }
  }
  return chosen;
}

export function applyDraftedRelic(
  state: SprintCombatState,
  relicId: string,
): { nextState: SprintCombatState; newlyEvolved: EvoTurretId[] } {
  const relic = getRelicById(relicId);
  if (!relic) {
    return {
      nextState: { ...state, pendingDraftChoices: [] },
      newlyEvolved: [],
    };
  }

  const nextDrafted = state.draftedRelicIds.includes(relicId)
    ? state.draftedRelicIds
    : [...state.draftedRelicIds, relicId];
  const nextEvos = checkActiveEvoTurrets(state.inRunUpgradeLevels, nextDrafted);
  const newlyEvolved = nextEvos.filter((id) => !state.evolvedTurretIds.includes(id));

  const hpDelta = relic.modifiers.colonyMaxHpBonus ?? 0;
  const nextMaxHp = Math.max(50, state.colonyMaxHp + hpDelta);
  const nextHp = Math.max(1, Math.min(nextMaxHp, state.colonyHp + Math.max(0, hpDelta)));

  return {
    nextState: {
      ...state,
      draftedRelicIds: nextDrafted,
      evolvedTurretIds: nextEvos,
      pendingDraftChoices: [],
      colonyMaxHp: nextMaxHp,
      colonyHp: nextHp,
    },
    newlyEvolved,
  };
}

export function purchaseInRunCombatUpgrade(
  state: SprintCombatState,
  upgradeId: InRunCombatUpgradeId,
): { ok: boolean; nextState: SprintCombatState; cost: number; newlyEvolved: EvoTurretId[] } {
  if (!state.active) {
    return { ok: false, nextState: state, cost: 0, newlyEvolved: [] };
  }
  const spec = IN_RUN_COMBAT_UPGRADES[upgradeId];
  const currentLvl = state.inRunUpgradeLevels[upgradeId] ?? 0;
  if (currentLvl >= spec.maxLevel) {
    return { ok: false, nextState: state, cost: 0, newlyEvolved: [] };
  }
  const cost = computeInRunUpgradeCost(currentLvl);
  if (state.inRunShards < cost) {
    return { ok: false, nextState: state, cost, newlyEvolved: [] };
  }

  const nextLevels = {
    ...state.inRunUpgradeLevels,
    [upgradeId]: currentLvl + 1,
  };
  const nextEvos = checkActiveEvoTurrets(nextLevels, state.draftedRelicIds);
  const newlyEvolved = nextEvos.filter((id) => !state.evolvedTurretIds.includes(id));

  let nextHp = state.colonyHp;
  let nextMaxHp = state.colonyMaxHp;
  if (upgradeId === 'hull_patch') {
    nextMaxHp += 15;
    nextHp = Math.min(nextMaxHp, nextHp + 25);
  }

  return {
    ok: true,
    cost,
    newlyEvolved,
    nextState: {
      ...state,
      inRunShards: Math.max(0, state.inRunShards - cost),
      inRunUpgradeLevels: nextLevels,
      evolvedTurretIds: nextEvos,
      colonyHp: nextHp,
      colonyMaxHp: nextMaxHp,
    },
  };
}

export function spawnGoldenIdeaComet(
  state: SprintCombatState,
  rng?: SeededRng,
): SprintCombatState {
  const r = rng ?? createSeededRng(`comet:${state.runSeed}:${state.wave}:${state.tickIndex}`);
  const side = r.next() < 0.5 ? -1 : 1;
  const startX = side * 34;
  const startZ = -18 + r.next() * 24;
  const vx = -side * (8.5 + r.next() * 3.5);
  const vz = (r.next() - 0.5) * 3.2;

  return {
    ...state,
    cometCooldownSec: 52,
    comet: {
      active: true,
      x: startX,
      y: 15 + r.next() * 4,
      z: startZ,
      vx,
      vz,
      ttlSec: 12,
      rewardShards: Math.round(35 + state.wave * 7),
      rewardCredits: Math.round(110 + state.wave * 24),
    },
  };
}

export function triggerGoldenCometReward(
  state: SprintCombatState,
  frenzyBonusSec = 0,
): { claimed: boolean; nextState: SprintCombatState; shardsEarned: number; creditsEarned: number } {
  if (!state.comet.active) {
    return { claimed: false, nextState: state, shardsEarned: 0, creditsEarned: 0 };
  }
  const shardsEarned = state.comet.rewardShards;
  const creditsEarned = state.comet.rewardCredits;
  return {
    claimed: true,
    shardsEarned,
    creditsEarned,
    nextState: {
      ...state,
      inRunShards: state.inRunShards + shardsEarned,
      creditsEarnedThisRun: state.creditsEarnedThisRun + creditsEarned,
      cometFrenzySec: Math.max(state.cometFrenzySec, 25 + frenzyBonusSec),
      comet: {
        ...state.comet,
        active: false,
        ttlSec: 0,
      },
    },
  };
}

export function activateUltimate(
  state: SprintCombatState,
  kind: 'overdrive' | 'cryo_lockdown',
): { activated: boolean; nextState: SprintCombatState } {
  if (!state.active || state.pendingDraftChoices.length > 0) {
    return { activated: false, nextState: state };
  }
  const mods = aggregateRelicModifiers(state.draftedRelicIds);
  const cdMult = Math.max(0.45, 1 - mods.ultimateCooldownPct);

  if (kind === 'overdrive') {
    if (state.overdriveCooldownSec > 0) return { activated: false, nextState: state };
    return {
      activated: true,
      nextState: {
        ...state,
        overdriveActiveSec: 8,
        overdriveCooldownSec: Number((30 * cdMult).toFixed(1)),
      },
    };
  }

  if (state.cryoLockdownCooldownSec > 0) return { activated: false, nextState: state };
  return {
    activated: true,
    nextState: {
      ...state,
      cryoLockdownActiveSec: 5,
      cryoLockdownCooldownSec: Number((35 * cdMult).toFixed(1)),
    },
  };
}

export function skipToNextWave(
  state: SprintCombatState,
  unlockedPool: readonly RelicDef[],
): { skipped: boolean; nextState: SprintCombatState; bonusMult: number } {
  if (!state.active || state.pendingDraftChoices.length > 0) {
    return { skipped: false, nextState: state, bonusMult: 1 };
  }
  const nextWave = state.wave + 1;
  const isBossWave = nextWave % 5 === 0;
  const bonusMult = isBossWave ? 2.15 : 1.65;
  const skipShardGrant = Math.round((16 + state.wave * 5) * bonusMult);
  const draftChoices =
    state.wave % 2 === 1
      ? rollRelicDraftChoices(state.runSeed, nextWave, 0, unlockedPool, state.draftedRelicIds)
      : [];

  return {
    skipped: true,
    bonusMult,
    nextState: {
      ...state,
      wave: nextWave,
      waveDurationSec: isBossWave ? 42 : 16 + Math.min(12, Math.floor(nextWave * 0.6)),
      waveProgressSec: 0,
      isBossWave,
      enemiesRemainingToSpawn: isBossWave ? 8 + Math.min(8, Math.floor(nextWave / 2)) : 9 + nextWave * 2,
      enemies: [],
      boss: isBossWave ? createBossEntity(nextWave, state.heatLevel) : null,
      inRunShards: state.inRunShards + skipShardGrant,
      waveSkipBonusMult: bonusMult,
      pendingDraftChoices: draftChoices,
    },
  };
}

export function buildSprintRecap(
  state: SprintCombatState,
  outcome: 'victory' | 'defeat' | 'extracted',
  killerCtx?: Partial<Pick<
    SprintDeathRecapContext,
    'bossTemplateId' | 'bossName' | 'bossPhase' | 'bossPhase2Title' | 'killerKind'
  >>,
): SprintRecap {
  const bossTemplate = getBossTemplateForWave(Math.max(5, Math.ceil(state.wave / 5) * 5));
  const inferredKiller: SprintEnemyKind | undefined =
    killerCtx?.killerKind ??
    (state.lastHitCause.includes('Hulk')
      ? 'hulk'
      : state.lastHitCause.includes('Drainer')
        ? 'drainer'
        : state.lastHitCause.includes('Splitter') || state.lastHitCause.includes('Splitting')
          ? 'splitter'
          : state.lastHitCause.includes('Swarm')
            ? 'swarmer'
            : undefined);

  const recapCopy = buildSprintDeathRecapCopy({
    outcome,
    waveReached: state.wave,
    heatLevel: state.heatLevel,
    isBossWave: state.isBossWave,
    bossTemplateId: killerCtx?.bossTemplateId ?? state.boss?.templateId ?? bossTemplate.id,
    bossName: killerCtx?.bossName ?? state.boss?.name ?? bossTemplate.name,
    bossPhase: killerCtx?.bossPhase ?? state.boss?.phase ?? (state.lastHitCause.includes('(') ? 2 : 1),
    bossPhase2Title: killerCtx?.bossPhase2Title ?? state.boss?.phase2Title ?? bossTemplate.phase2Title,
    killerKind: inferredKiller,
    lastHitCause: state.lastHitCause,
    evolvedTurretCount: state.evolvedTurretIds.length,
  });

  return {
    runSeed: state.runSeed,
    worldCode: state.worldCode,
    waveReached: state.wave,
    heatLevel: state.heatLevel,
    doctrineId: state.doctrineId,
    outcome,
    causeOfLoss: recapCopy.cause,
    tacticalTip: recapCopy.tip,
    shipStarsEarned: state.shipStarsEarnedThisRun,
    starlightEarned: Math.max(1, state.starlightEarnedThisRun + Math.floor(state.wave * 0.8)),
    creditsEarned: Math.round(state.creditsEarnedThisRun),
    draftedRelicIds: [...state.draftedRelicIds],
    evolvedTurretIds: [...state.evolvedTurretIds],
    durationSec: Math.round(state.elapsedSec),
    bossesDefeated: state.bossesDefeated,
  };
}

export function serializeRunCheckpoint(state: SprintCombatState): MidRunCheckpoint {
  return {
    runSeed: state.runSeed,
    worldCode: state.worldCode,
    wave: state.wave,
    waveProgressSec: Number(state.waveProgressSec.toFixed(2)),
    colonyHp: Number(state.colonyHp.toFixed(1)),
    colonyMaxHp: Number(state.colonyMaxHp.toFixed(1)),
    inRunShards: Math.round(state.inRunShards),
    inRunUpgradeLevels: { ...state.inRunUpgradeLevels },
    draftedRelicIds: [...state.draftedRelicIds],
    evolvedTurretIds: [...state.evolvedTurretIds],
    pendingDraftChoices: [...state.pendingDraftChoices],
    heatLevel: state.heatLevel,
    doctrineId: state.doctrineId,
    hotfixDefyUsedCount: state.hotfixDefyUsedCount,
    bossesDefeated: state.bossesDefeated,
    shipStarsEarnedThisRun: state.shipStarsEarnedThisRun,
    elapsedSec: Number(state.elapsedSec.toFixed(2)),
    savedAtMs: Date.now(),
  };
}

export function hydrateRunFromCheckpoint(
  cp: MidRunCheckpoint,
  bonuses?: Partial<SprintExternalBonuses>,
): SprintCombatState {
  const base = startSprintCombatRun({
    worldCode: cp.worldCode,
    runSeed: cp.runSeed,
    doctrineId: cp.doctrineId,
    heatLevel: cp.heatLevel,
    startWave: cp.wave,
    bonuses,
  });
  return {
    ...base,
    waveProgressSec: cp.waveProgressSec,
    colonyHp: Math.max(1, Math.min(cp.colonyMaxHp, cp.colonyHp)),
    colonyMaxHp: cp.colonyMaxHp,
    inRunShards: cp.inRunShards,
    inRunUpgradeLevels: { ...base.inRunUpgradeLevels, ...cp.inRunUpgradeLevels },
    draftedRelicIds: [...cp.draftedRelicIds],
    evolvedTurretIds: checkActiveEvoTurrets(cp.inRunUpgradeLevels, cp.draftedRelicIds),
    pendingDraftChoices: [...cp.pendingDraftChoices],
    hotfixDefyUsedCount: cp.hotfixDefyUsedCount,
    bossesDefeated: cp.bossesDefeated,
    shipStarsEarnedThisRun: cp.shipStarsEarnedThisRun,
    elapsedSec: cp.elapsedSec,
  };
}

export interface SprintStepResult {
  nextState: SprintCombatState;
  pausedForDraft: boolean;
  waveCleared: number | null;
  bossDefeatedWave: number | null;
  bossPhase2Triggered: boolean;
  hotfixDefyTriggered: boolean;
  cometSpawned: boolean;
  recap: SprintRecap | null;
}

/**
 * Pure 60 Hz deterministic Semi-Idle Sprint combat tick.
 * - Pauses cleanly when `pendingDraftChoices.length > 0`.
 * - Runs auto-targeting Colony Bastions + EVO Turrets, enemy movement/attacks,
 *   multi-phase 3D Boss transitions (Phase 2 at 50% HP), Hotfix Defy, and Golden Comets.
 */
export function stepSprintCombatTick(
  state: SprintCombatState,
  dt: number,
  unlockedPool: readonly RelicDef[],
  bonuses: Partial<SprintExternalBonuses> = {},
  autoStartWaves = true,
): SprintStepResult {
  if (!state.active || dt <= 0) {
    return {
      nextState: state,
      pausedForDraft: false,
      waveCleared: null,
      bossDefeatedWave: null,
      bossPhase2Triggered: false,
      hotfixDefyTriggered: false,
      cometSpawned: false,
      recap: null,
    };
  }

  // Strictly pause combat simulation while Choice-of-3 Relic Draft is open
  if (state.pendingDraftChoices.length > 0) {
    return {
      nextState: state,
      pausedForDraft: true,
      waveCleared: null,
      bossDefeatedWave: null,
      bossPhase2Triggered: false,
      hotfixDefyTriggered: false,
      cometSpawned: false,
      recap: null,
    };
  }

  const ext: SprintExternalBonuses = { ...DEFAULT_EXTERNAL_BONUSES, ...bonuses };
  const doctrine = getDoctrineById(state.doctrineId);
  const mods = aggregateRelicModifiers(state.draftedRelicIds);
  const rng = createSeededRng(`tick:${state.runSeed}:w${state.wave}:t${state.tickIndex}`);

  let nextHp = state.colonyHp;
  const nextMaxHp = state.colonyMaxHp;
  let nextShards = state.inRunShards;
  let nextCredits = state.creditsEarnedThisRun;
  let nextShipStars = state.shipStarsEarnedThisRun;
  let nextStarlight = state.starlightEarnedThisRun;
  let nextBossesDefeated = state.bossesDefeated;
  let nextHotfixCount = state.hotfixDefyUsedCount;
  let nextInvuln = Math.max(0, state.invulnSec - dt);
  let nextOverdriveActive = Math.max(0, state.overdriveActiveSec - dt);
  let nextOverdriveCd = Math.max(0, state.overdriveCooldownSec - dt);
  let nextCryoActive = Math.max(0, state.cryoLockdownActiveSec - dt);
  let nextCryoCd = Math.max(0, state.cryoLockdownCooldownSec - dt);
  let nextFrenzy = Math.max(0, state.cometFrenzySec - dt);
  let nextCometCd = Math.max(0, state.cometCooldownSec - dt);
  let nextComet = { ...state.comet };
  let cometSpawned = false;
  let hotfixDefyTriggered = false;
  let bossPhase2Triggered = false;
  let bossDefeatedWave: number | null = null;
  let waveCleared: number | null = null;
  let lastHitCause = state.lastHitCause;
  let lastKillerKind: SprintEnemyKind | undefined;

  // Hull passive regen
  if (mods.colonyRegenPerSec > 0 && nextHp < nextMaxHp) {
    nextHp = Math.min(nextMaxHp, nextHp + mods.colonyRegenPerSec * dt);
  }

  // Golden Idea Comet lifecycle
  if (nextComet.active) {
    nextComet.x += nextComet.vx * dt;
    nextComet.z += nextComet.vz * dt;
    nextComet.ttlSec -= dt;
    if (nextComet.ttlSec <= 0) {
      nextComet.active = false;
    }
  } else if (nextCometCd <= 0) {
    const withComet = spawnGoldenIdeaComet(state, rng);
    nextComet = withComet.comet;
    nextCometCd = withComet.cometCooldownSec;
    cometSpawned = true;
  }

  // Spawn wave enemies from orbital perimeter (radius 27..32 m)
  let enemiesRemainingToSpawn = state.enemiesRemainingToSpawn;
  let spawnAccumSec = state.spawnAccumSec + dt;
  const enemies: SprintEnemyEntity[] = state.enemies.map((e) => ({
    ...e,
    hitFlashSec: Math.max(0, e.hitFlashSec - dt),
    chilledSec: Math.max(0, e.chilledSec - dt),
  }));

  const spawnInterval = Math.max(0.32, 1.15 - state.wave * 0.03 - state.heatLevel * 0.03);
  while (enemiesRemainingToSpawn > 0 && spawnAccumSec >= spawnInterval && enemies.length < 36) {
    spawnAccumSec -= spawnInterval;
    enemiesRemainingToSpawn -= 1;
    const roll = rng.next();
    const kind: SprintEnemyKind =
      roll < 0.48 ? 'swarmer' : roll < 0.72 ? 'hulk' : roll < 0.88 ? 'splitter' : 'drainer';
    const angleRad = rng.next() * Math.PI * 2;
    const dist = 28 + rng.next() * 4;
    const heatMult = 1 + state.heatLevel * 0.25;
    const waveScale = Math.pow(1.24, state.wave - 1);
    const relicHpMult = Math.max(0.7, 1 + mods.enemyHpPctDelta);
    const relicSpdMult = Math.max(0.65, 1 + mods.enemySpeedPctDelta);

    const baseHp =
      kind === 'hulk' ? 120 : kind === 'drainer' ? 75 : kind === 'splitter' ? 62 : 38;
    const baseSpeed =
      kind === 'swarmer' ? 4.4 : kind === 'hulk' ? 2.1 : kind === 'splitter' ? 3.4 : 2.9;
    const baseDmg =
      kind === 'hulk' ? 12 : kind === 'drainer' ? 9 : kind === 'splitter' ? 7 : 5;
    const hp = Math.round(baseHp * waveScale * heatMult * relicHpMult);

    enemies.push({
      id: `en-${state.wave}-${state.tickIndex}-${enemiesRemainingToSpawn}`,
      kind,
      x: Math.cos(angleRad) * dist,
      z: Math.sin(angleRad) * dist,
      angleRad,
      distance: dist,
      hp,
      maxHp: hp,
      speed: baseSpeed * (1 + state.heatLevel * 0.04) * relicSpdMult,
      damage: Math.round(baseDmg * (1 + state.heatLevel * 0.14)),
      hitFlashSec: 0,
      chilledSec: 0,
      shardValue: kind === 'hulk' ? 9 : kind === 'drainer' ? 7 : 4,
    });
  }

  // Update active beams TTL
  const beams: SprintBeamVisual[] = state.beams
    .map((b) => ({ ...b, ttlSec: b.ttlSec - dt }))
    .filter((b) => b.ttlSec > 0);

  // Clone boss if present
  let boss: SprintBossEntity | null = state.boss
    ? {
        ...state.boss,
        hitFlashSec: Math.max(0, state.boss.hitFlashSec - dt),
        telegraphSec: Math.max(0, state.boss.telegraphSec - dt),
      }
    : null;

  // Compute Bastion DPS & fire cadence
  const opticsLvl = state.inRunUpgradeLevels.bastion_damage ?? 0;
  const cryoLvl = state.inRunUpgradeLevels.cryo_field ?? 0;
  const arcLvl = state.inRunUpgradeLevels.arc_coil ?? 0;
  const gravLvl = state.inRunUpgradeLevels.gravity_well ?? 0;

  const evoMult = 1 + state.evolvedTurretIds.length * 0.65;
  const overdriveMult = nextOverdriveActive > 0 ? 2.25 : 1;
  const frenzyMult = nextFrenzy > 0 ? 3.0 : 1;
  const heatBerserkMult = 1 + doctrine.heatDamageScale * state.heatLevel;
  const turretCountScale = 1 + Math.min(12, ext.colonyTurretCount) * 0.09;
  const paragonScale = 1 + ext.paragonTier * 0.15;

  const damagePerShot =
    34 *
    (1 + opticsLvl * 0.24) *
    (1 + mods.turretDmgPct + mods.solarDamageBonus * 0.5 + (ext.vaultTurretDmgPct ?? 0)) *
    doctrine.turretDmgMult *
    heatBerserkMult *
    ext.constellationDmgMult *
    turretCountScale *
    paragonScale *
    evoMult *
    overdriveMult *
    frenzyMult;

  const fireRatePerSec =
    2.4 *
    (1 + arcLvl * 0.14 + mods.fireRatePct + (ext.vaultFireRatePct ?? 0)) *
    (nextOverdriveActive > 0 ? 1.85 : 1) *
    (nextFrenzy > 0 ? 1.35 : 1);

  const critChance = Math.min(
    0.85,
    0.1 + doctrine.critChanceBonus + mods.critChancePct + ext.tuningCritBonus + (ext.vaultCritChancePct ?? 0),
  );
  const critMult = 1.75 + mods.critMultBonus;
  const slowStrength = Math.min(0.7, cryoLvl * 0.12 + mods.slowPct);
  const maxChains = 1 + arcLvl + mods.chainCount + (state.evolvedTurretIds.includes('chain_lightning_storm') ? 3 : 0);
  const bossBonusMult = 1 + gravLvl * 0.22 + mods.bossDmgPct + (state.evolvedTurretIds.includes('singularity_cannon') ? 0.55 : 0);
  const shardMult =
    (1 + mods.shardGainPct) *
    doctrine.shardGainMult *
    state.waveSkipBonusMult *
    (nextFrenzy > 0 ? 1.6 : 1);

  // Fire bastion volleys
  let fireAccumSec = state.fireAccumSec + dt;
  const shotInterval = 1 / Math.max(0.5, fireRatePerSec);
  const spawnedSplits: SprintEnemyEntity[] = [];

  while (fireAccumSec >= shotInterval) {
    fireAccumSec -= shotInterval;
    if (enemies.length === 0 && !boss) break;

    const isCrit = rng.next() < critChance;
    const cryoAmp = nextCryoActive > 0 ? 1.35 : 1;
    const shotDmg = damagePerShot * (isCrit ? critMult : 1) * cryoAmp;
    const hasEvo = state.evolvedTurretIds.length > 0;
    const beamColor = state.evolvedTurretIds.includes('solar_lance_beam')
      ? '#fbbf24'
      : state.evolvedTurretIds.includes('singularity_cannon')
        ? '#f472b6'
        : state.evolvedTurretIds.includes('chain_lightning_storm')
          ? '#a78bfa'
          : state.evolvedTurretIds.includes('absolute_zero_nova')
            ? '#38bdf8'
            : isCrit
              ? '#fde047'
              : '#38bdf8';

    // Prioritize nearest enemy or active Boss
    let targetBossFirst = Boolean(boss && (enemies.length === 0 || rng.next() < 0.55));
    if (targetBossFirst && boss) {
      const bossDmg = shotDmg * bossBonusMult;
      boss.hp = Math.max(0, boss.hp - bossDmg);
      boss.hitFlashSec = 0.14;
      if (beams.length < 24) {
        beams.push({
          id: `bm-${state.tickIndex}-${beams.length}`,
          fromX: (rng.next() - 0.5) * 4,
          fromZ: (rng.next() - 0.5) * 4,
          toX: boss.x,
          toZ: boss.z,
          colorHex: beamColor,
          ttlSec: 0.18,
          maxTtlSec: 0.18,
          isEvo: hasEvo,
        });
      }
      // Phase 2 transition at 50% HP!
      if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
        boss.phase = 2;
        boss.telegraphSec = 1.6;
        bossPhase2Triggered = true;
      }
    } else if (enemies.length > 0) {
      // Sort closest first for targeting
      enemies.sort((a, b) => a.distance - b.distance);
      const targetsCount = Math.min(enemies.length, Math.max(1, maxChains));
      for (let t = 0; t < targetsCount; t++) {
        const target = enemies[t]!;
        const chainDecay = t === 0 ? 1 : 0.62;
        const chillMult = target.chilledSec > 0 ? 1 + mods.cryoDamageBonus : 1;
        target.hp -= shotDmg * chainDecay * chillMult;
        target.hitFlashSec = 0.12;
        if (slowStrength > 0 || nextCryoActive > 0) {
          target.chilledSec = Math.max(target.chilledSec, 1.8);
        }
        if (beams.length < 24) {
          beams.push({
            id: `bm-${state.tickIndex}-${t}-${beams.length}`,
            fromX: t === 0 ? 0 : enemies[t - 1]!.x,
            fromZ: t === 0 ? 0 : enemies[t - 1]!.z,
            toX: target.x,
            toZ: target.z,
            colorHex: beamColor,
            ttlSec: 0.16,
            maxTtlSec: 0.16,
            isEvo: hasEvo,
          });
        }
      }
    }
  }

  // Filter killed enemies & collect Shards + Splitter spawns
  const aliveEnemies: SprintEnemyEntity[] = [];
  for (const en of enemies) {
    if (en.hp <= 0) {
      nextShards += Math.max(1, Math.round(en.shardValue * shardMult));
      nextCredits += Math.round(4 * shardMult * (1 + (ext.vaultCreditsBonusPct ?? 0)));
      if (en.kind === 'splitter' && spawnedSplits.length < 6) {
        for (let s = 0; s < 2; s++) {
          const offsetAngle = en.angleRad + (s === 0 ? -0.18 : 0.18);
          const dist = Math.max(6, en.distance + 1.2);
          spawnedSplits.push({
            id: `${en.id}-sp${s}`,
            kind: 'swarmer',
            x: Math.cos(offsetAngle) * dist,
            z: Math.sin(offsetAngle) * dist,
            angleRad: offsetAngle,
            distance: dist,
            hp: Math.max(12, Math.round(en.maxHp * 0.38)),
            maxHp: Math.max(12, Math.round(en.maxHp * 0.38)),
            speed: en.speed * 1.15,
            damage: Math.max(3, Math.round(en.damage * 0.6)),
            hitFlashSec: 0,
            chilledSec: en.chilledSec,
            shardValue: 2,
          });
        }
      }
    } else {
      aliveEnemies.push(en);
    }
  }
  aliveEnemies.push(...spawnedSplits);

  // Move enemies toward colony core (0, 0) & apply perimeter attacks
  const mitigation = Math.min(0.65, doctrine.shieldMitigation + mods.shieldDamageReductionPct);
  let incomingDamage = 0;

  for (const en of aliveEnemies) {
    const cryoFreezeMult = nextCryoActive > 0 ? 0.15 : en.chilledSec > 0 ? 1 - slowStrength : 1;
    const stepDist = en.speed * cryoFreezeMult * dt;
    en.distance = Math.max(3.4, en.distance - stepDist);
    en.x = Math.cos(en.angleRad) * en.distance;
    en.z = Math.sin(en.angleRad) * en.distance;

    if (en.distance <= 3.6) {
      incomingDamage += en.damage * (1 - mitigation) * dt * 0.9;
      lastKillerKind = en.kind;
      lastHitCause = `${en.kind === 'hulk' ? 'Armored Hulk' : en.kind === 'drainer' ? 'Shield Drainer' : en.kind === 'splitter' ? 'Splitting Cluster' : 'Anomaly Swarm'} breached the inner perimeter`;
    }
  }

  // Boss orbit movement & telegraphed attack
  if (boss) {
    if (boss.hp <= 0) {
      bossDefeatedWave = state.wave;
      nextBossesDefeated += 1;
      const baseStars = computeBossShipStars(state.wave, state.heatLevel);
      const starMult = (1 + mods.starBonusPct) * ext.constellationStarMult;
      nextShipStars += Math.max(1, Math.round(baseStars * starMult));
      nextStarlight += Math.max(2, Math.round(baseStars * 0.75));
      nextShards += Math.round((45 + state.wave * 9) * shardMult);
      nextCredits += Math.round(180 + state.wave * 35);
      boss = null;
    } else {
      const tpl = getBossTemplateForWave(state.wave);
      const cryoBossMult = nextCryoActive > 0 ? 0.28 : 1 - slowStrength * 0.45;
      const spd = (boss.phase === 2 ? tpl.phase2SpeedMult : 1) * 0.42 * cryoBossMult;
      boss.orbitAngleRad += spd * dt;
      boss.orbitRadius = Math.max(12.5, boss.orbitRadius - dt * 0.18 * cryoBossMult);
      boss.x = Math.cos(boss.orbitAngleRad) * boss.orbitRadius;
      boss.z = Math.sin(boss.orbitAngleRad) * boss.orbitRadius;

      boss.attackTimerSec -= dt * cryoBossMult;
      if (boss.attackTimerSec <= 0.8 && boss.telegraphSec <= 0) {
        boss.telegraphSec = 0.8;
      }
      if (boss.attackTimerSec <= 0) {
        const phaseMult = boss.phase === 2 ? tpl.phase2DamageMult : 1;
        const bossStrike = (14 + state.wave * 1.4) * phaseMult * (1 + state.heatLevel * 0.15) * (1 - mitigation);
        incomingDamage += bossStrike;
        boss.attackTimerSec = boss.phase === 2 ? 2.4 : 3.2;
        lastHitCause = `${boss.name}${boss.phase === 2 ? ` (${boss.phase2Title})` : ''} overwhelmed colony shields`;
      }
    }
  }

  // Apply damage with invulnerability window & Hotfix Defy rescue
  if (incomingDamage > 0 && nextInvuln <= 0) {
    nextHp = Math.max(0, nextHp - incomingDamage);
    if (nextHp <= 0) {
      const baseDefy = doctrine.hotfixDefyBase + mods.hotfixDefyBonus + ext.constellationHotfixBonus;
      const defy = rollHotfixDefy(baseDefy, nextHotfixCount, rng);
      if (defy.triggered) {
        nextHp = Math.min(nextMaxHp, defy.restoredHp);
        nextInvuln = defy.invulnSec;
        nextHotfixCount += 1;
        hotfixDefyTriggered = true;
      }
    }
  }

  const nextWaveProgress = state.waveProgressSec + dt;
  const nextElapsed = state.elapsedSec + dt;

  // Check Ethical Defeat (zero permadeath)
  if (nextHp <= 0) {
    const defeatedState: SprintCombatState = {
      ...state,
      active: false,
      colonyHp: 0,
      inRunShards: nextShards,
      creditsEarnedThisRun: nextCredits,
      shipStarsEarnedThisRun: nextShipStars,
      starlightEarnedThisRun: nextStarlight,
      bossesDefeated: nextBossesDefeated,
      hotfixDefyUsedCount: nextHotfixCount,
      elapsedSec: nextElapsed,
      tickIndex: state.tickIndex + 1,
      lastHitCause,
      enemies: [],
      boss: null,
      beams: [],
    };
    return {
      nextState: defeatedState,
      pausedForDraft: false,
      waveCleared: null,
      bossDefeatedWave,
      bossPhase2Triggered,
      hotfixDefyTriggered,
      cometSpawned,
      recap: buildSprintRecap(defeatedState, 'defeat', {
        bossTemplateId: boss?.templateId,
        bossName: boss?.name,
        bossPhase: boss?.phase,
        bossPhase2Title: boss?.phase2Title,
        killerKind: boss ? undefined : lastKillerKind,
      }),
    };
  }

  // Check Wave Clear condition
  const normalWaveDone =
    !state.isBossWave &&
    ((enemiesRemainingToSpawn === 0 && aliveEnemies.length === 0) ||
      nextWaveProgress >= state.waveDurationSec);
  const bossWaveDone = state.isBossWave && boss === null && aliveEnemies.length <= 2;

  let nextWave = state.wave;
  let nextWaveDuration = state.waveDurationSec;
  let nextProgress = nextWaveProgress;
  let nextIsBossWave = state.isBossWave;
  let nextRemainingToSpawn = enemiesRemainingToSpawn;
  let nextPendingDraft = state.pendingDraftChoices;
  let nextSkipMult = state.waveSkipBonusMult;
  let nextEnemies = aliveEnemies;
  let nextBoss = boss;

  if (normalWaveDone || bossWaveDone) {
    waveCleared = state.wave;
    nextShards += Math.round((20 + state.wave * 6) * shardMult);
    nextStarlight += state.isBossWave ? 2 : 1;
    nextCredits += Math.round(45 + state.wave * 15);
    nextSkipMult = 1;

    // Trigger Choice-of-3 Relic Draft after every odd wave and every Boss wave
    if (state.isBossWave || state.wave % 2 === 1) {
      nextPendingDraft = rollRelicDraftChoices(
        state.runSeed,
        state.wave + 1,
        0,
        unlockedPool,
        state.draftedRelicIds,
      );
    }

    if (autoStartWaves) {
      nextWave = state.wave + 1;
      nextIsBossWave = nextWave % 5 === 0;
      nextWaveDuration = nextIsBossWave ? 42 : 16 + Math.min(12, Math.floor(nextWave * 0.6));
      nextProgress = 0;
      nextRemainingToSpawn = nextIsBossWave
        ? 8 + Math.min(8, Math.floor(nextWave / 2))
        : 9 + nextWave * 2;
      nextEnemies = [];
      nextBoss = nextIsBossWave ? createBossEntity(nextWave, state.heatLevel) : null;
    } else {
      nextProgress = state.waveDurationSec;
    }
  }

  return {
    nextState: {
      ...state,
      wave: nextWave,
      waveDurationSec: nextWaveDuration,
      waveProgressSec: nextProgress,
      isBossWave: nextIsBossWave,
      enemiesRemainingToSpawn: nextRemainingToSpawn,
      spawnAccumSec,
      fireAccumSec,
      colonyHp: nextHp,
      colonyMaxHp: nextMaxHp,
      inRunShards: nextShards,
      pendingDraftChoices: nextPendingDraft,
      hotfixDefyUsedCount: nextHotfixCount,
      invulnSec: nextInvuln,
      overdriveActiveSec: nextOverdriveActive,
      overdriveCooldownSec: nextOverdriveCd,
      cryoLockdownActiveSec: nextCryoActive,
      cryoLockdownCooldownSec: nextCryoCd,
      cometFrenzySec: nextFrenzy,
      cometCooldownSec: nextCometCd,
      comet: nextComet,
      waveSkipBonusMult: nextSkipMult,
      bossesDefeated: nextBossesDefeated,
      shipStarsEarnedThisRun: nextShipStars,
      starlightEarnedThisRun: nextStarlight,
      creditsEarnedThisRun: nextCredits,
      elapsedSec: nextElapsed,
      tickIndex: state.tickIndex + 1,
      lastHitCause,
      enemies: nextEnemies,
      boss: nextBoss,
      beams,
    },
    pausedForDraft: false,
    waveCleared,
    bossDefeatedWave,
    bossPhase2Triggered,
    hotfixDefyTriggered,
    cometSpawned,
    recap: null,
  };
}
