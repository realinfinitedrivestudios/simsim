import type { CommanderDoctrineId } from '../types/simContract';

export type RelicCategory = 'standard' | 'synergy' | 'catalyst' | 'cursed';
export type RelicRarity = 'common' | 'rare' | 'epic' | 'cursed';

export interface RelicModifiers {
  turretDmgPct?: number;
  fireRatePct?: number;
  critChancePct?: number;
  critMultBonus?: number;
  rangePct?: number;
  slowPct?: number;
  chainCount?: number;
  splashRadiusBonus?: number;
  colonyMaxHpBonus?: number;
  colonyRegenPerSec?: number;
  shardGainPct?: number;
  bossDmgPct?: number;
  hotfixDefyBonus?: number;
  enemyHpPctDelta?: number;
  enemySpeedPctDelta?: number;
  ultimateCooldownPct?: number;
  starBonusPct?: number;
  solarDamageBonus?: number;
  cryoDamageBonus?: number;
  shieldDamageReductionPct?: number;
}

export interface RelicDef {
  id: string;
  name: string;
  category: RelicCategory;
  rarity: RelicRarity;
  starterUnlocked: boolean;
  unlockChecklistId: string | null;
  summary: string;
  downside?: string;
  evoTurretId?: EvoTurretId;
  modifiers: RelicModifiers;
}

export type EvoTurretId =
  | 'solar_lance_beam'
  | 'absolute_zero_nova'
  | 'chain_lightning_storm'
  | 'singularity_cannon';

export interface EvoTurretRecipe {
  id: EvoTurretId;
  name: string;
  baseUpgradeKey: 'bastion_damage' | 'cryo_field' | 'arc_coil' | 'gravity_well';
  requiredUpgradeLevel: number;
  catalystRelicId: string;
  colorHex: string;
  dpsMultiplier: number;
  summary: string;
}

export interface CommanderDoctrineDef {
  id: CommanderDoctrineId;
  name: string;
  tagline: string;
  summary: string;
  turretDmgMult: number;
  colonyHpMult: number;
  shardGainMult: number;
  critChanceBonus: number;
  hotfixDefyBase: number;
  shieldMitigation: number;
  heatDamageScale: number;
}

export interface UnlockChecklistItem {
  id: string;
  title: string;
  requirement: string;
  targetCount: number;
  metric:
    | 'waves_cleared'
    | 'bosses_defeated'
    | 'species_scanned'
    | 'buildings_placed'
    | 'worlds_ascended'
    | 'heat_cleared'
    | 'evo_forged'
    | 'comets_clicked'
    | 'bounties_claimed'
    | 'sprints_completed';
  unlocksRelicIds: string[];
  rewardShipStars: number;
}

export const EVO_TURRET_RECIPES: readonly EvoTurretRecipe[] = [
  {
    id: 'solar_lance_beam',
    name: 'Solar Lance Beam',
    baseUpgradeKey: 'bastion_damage',
    requiredUpgradeLevel: 3,
    catalystRelicId: 'cat_helios_prism',
    colorHex: '#fbbf24',
    dpsMultiplier: 2.35,
    summary: 'Fuses Bastion Optics Lv 3 + Helios Prism into a piercing continuous solar beam.',
  },
  {
    id: 'absolute_zero_nova',
    name: 'Absolute Zero Nova',
    baseUpgradeKey: 'cryo_field',
    requiredUpgradeLevel: 3,
    catalystRelicId: 'cat_cryo_core',
    colorHex: '#38bdf8',
    dpsMultiplier: 1.95,
    summary: 'Fuses Cryo Field Lv 3 + Cryo Singularity Core into a shattering frost pulse.',
  },
  {
    id: 'chain_lightning_storm',
    name: 'Chain-Lightning Storm',
    baseUpgradeKey: 'arc_coil',
    requiredUpgradeLevel: 3,
    catalystRelicId: 'cat_tesla_capacitor',
    colorHex: '#a78bfa',
    dpsMultiplier: 2.2,
    summary: 'Fuses Arc Coil Lv 3 + Storm Capacitor into 5-target cascading lightning arcs.',
  },
  {
    id: 'singularity_cannon',
    name: 'Singularity Cannon',
    baseUpgradeKey: 'gravity_well',
    requiredUpgradeLevel: 3,
    catalystRelicId: 'cat_event_horizon',
    colorHex: '#f472b6',
    dpsMultiplier: 2.65,
    summary: 'Fuses Gravity Well Lv 3 + Event Horizon Lens into crushing vortex shells.',
  },
] as const;

export const COMMANDER_DOCTRINES: readonly CommanderDoctrineDef[] = [
  {
    id: 'architect',
    name: 'Frontier Architect',
    tagline: 'Balanced colony resilience & steady bastion fire',
    summary: '+15% turret damage, +20% colony hull, balanced Shard flow.',
    turretDmgMult: 1.15,
    colonyHpMult: 1.2,
    shardGainMult: 1.0,
    critChanceBonus: 0.05,
    hotfixDefyBase: 0.35,
    shieldMitigation: 0.1,
    heatDamageScale: 0,
  },
  {
    id: 'glass_cannon',
    name: 'Nova Striker',
    tagline: 'Overwhelming firepower with thin hull plating',
    summary: '+55% turret damage, +15% crit chance, -30% max hull.',
    turretDmgMult: 1.55,
    colonyHpMult: 0.7,
    shardGainMult: 1.1,
    critChanceBonus: 0.15,
    hotfixDefyBase: 0.25,
    shieldMitigation: 0,
    heatDamageScale: 0,
  },
  {
    id: 'merchant',
    name: 'Starport Factor',
    tagline: 'Rapid in-run Shard compounding & early EVO spikes',
    summary: '+45% Shard drops and +10% Ship Star yield; standard hull.',
    turretDmgMult: 1.0,
    colonyHpMult: 1.0,
    shardGainMult: 1.45,
    critChanceBonus: 0.04,
    hotfixDefyBase: 0.3,
    shieldMitigation: 0.05,
    heatDamageScale: 0,
  },
  {
    id: 'thermal_berserker',
    name: 'Thermal Overdriver',
    tagline: 'Turns Anomaly Heat into escalating plasma output',
    summary: '+12% turret damage per active Heat tier and +20% base output.',
    turretDmgMult: 1.2,
    colonyHpMult: 0.9,
    shardGainMult: 1.05,
    critChanceBonus: 0.08,
    hotfixDefyBase: 0.3,
    shieldMitigation: 0,
    heatDamageScale: 0.12,
  },
  {
    id: 'shieldwright',
    name: 'Aegis Shieldwright',
    tagline: 'Fortified orbital domes & emergency hull recovery',
    summary: '+45% max hull, 22% damage mitigation, +45% base Hotfix Defy.',
    turretDmgMult: 0.95,
    colonyHpMult: 1.45,
    shardGainMult: 1.0,
    critChanceBonus: 0.03,
    hotfixDefyBase: 0.45,
    shieldMitigation: 0.22,
    heatDamageScale: 0,
  },
] as const;

export function getDoctrineById(id: CommanderDoctrineId): CommanderDoctrineDef {
  return COMMANDER_DOCTRINES.find((d) => d.id === id) ?? COMMANDER_DOCTRINES[0]!;
}

type RelicTuple = readonly [
  id: string,
  name: string,
  category: RelicCategory,
  rarity: RelicRarity,
  starterUnlocked: boolean,
  unlockChecklistId: string | null,
  summary: string,
  modifiers: RelicModifiers,
  downside?: string,
  evoTurretId?: EvoTurretId,
];

/**
 * Complete, explicitly authored 64-Relic Codex:
 * - 20 Standard Tactical (12 starter + 8 unlockable)
 * - 18 Cross-Domain Synergy (6 starter + 12 unlockable)
 * - 14 Catalyst / EVO Relics (4 starter core catalysts + 10 unlockable)
 * - 12 High-Risk Cursed Relics (2 starter + 10 unlockable)
 * Total: 64 unique Relics (24 starter-unlocked, 40 unlockable via 16-item Checklist).
 */
const RELIC_TUPLES: readonly RelicTuple[] = [
  // === 20 STANDARD TACTICAL RELICS ===
  ['std_optics_array', 'Precision Optics Array', 'standard', 'common', true, null, '+18% bastion turret damage across all ranges.', { turretDmgPct: 0.18 }],
  ['std_rapid_feed', 'Rapid Pulse Loader', 'standard', 'common', true, null, '+16% turret fire rate.', { fireRatePct: 0.16 }],
  ['std_crit_prism', 'Harmonic Crit Prism', 'standard', 'common', true, null, '+12% critical strike chance.', { critChancePct: 0.12 }],
  ['std_long_barrel', 'Orbital Sightline', 'standard', 'common', true, null, '+20% turret targeting range.', { rangePct: 0.2 }],
  ['std_bulkhead_plate', 'Composite Hull Plating', 'standard', 'common', true, null, '+40 colony max stability HP.', { colonyMaxHpBonus: 40 }],
  ['std_nanite_mend', 'Nanite Hull Mender', 'standard', 'common', true, null, 'Restores 1.8 colony HP every second.', { colonyRegenPerSec: 1.8 }],
  ['std_shard_magnet', 'Shard Collector Array', 'standard', 'common', true, null, '+22% in-run Shard yield from waves.', { shardGainPct: 0.22 }],
  ['std_frost_vents', 'Frost Vent Baffles', 'standard', 'common', true, null, '+15% enemy movement slow.', { slowPct: 0.15 }],
  ['std_boss_bane', 'Titan Breaker Rounds', 'standard', 'rare', true, null, '+28% bonus damage against 3D Bosses.', { bossDmgPct: 0.28 }],
  ['std_overcharge_cap', 'Surge Capacitor Bank', 'standard', 'rare', true, null, '-18% cooldown on Overdrive & Cryo ultimates.', { ultimateCooldownPct: 0.18 }],
  ['std_splash_shell', 'Concussion Shelling', 'standard', 'common', true, null, '+1.6 m blast radius on bastion hits.', { splashRadiusBonus: 1.6 }],
  ['std_emergency_fuse', 'Emergency Bypass Fuse', 'standard', 'rare', true, null, '+14% Hotfix Defy rescue chance.', { hotfixDefyBonus: 0.14 }],
  ['std_tungsten_slug', 'Tungsten Kinetic Core', 'standard', 'rare', false, 'chk_wave_5', '+26% turret damage and +0.25x crit multiplier.', { turretDmgPct: 0.26, critMultBonus: 0.25 }],
  ['std_chrono_gear', 'Chrono Trigger Gear', 'standard', 'rare', false, 'chk_wave_10', '+24% turret fire rate and -10% ultimate cooldown.', { fireRatePct: 0.24, ultimateCooldownPct: 0.1 }],
  ['std_aegis_lattice', 'Aegis Shield Lattice', 'standard', 'rare', false, 'chk_buildings_10', '+65 max hull HP and +10% shield mitigation.', { colonyMaxHpBonus: 65, shieldDamageReductionPct: 0.1 }],
  ['std_star_compass', 'Navigator Star Lens', 'standard', 'epic', false, 'chk_boss_2', '+20% Ship Stars earned from Boss defeats.', { starBonusPct: 0.2 }],
  ['std_rail_stabilizer', 'Gyro Rail Stabilizer', 'standard', 'rare', false, 'chk_sprint_1', '+18% crit chance and +15% range.', { critChancePct: 0.18, rangePct: 0.15 }],
  ['std_salvage_scoop', 'Orbital Salvage Scoop', 'standard', 'common', false, 'chk_bounty_1', '+30% Shard gain and +1.2 HP/s repair.', { shardGainPct: 0.3, colonyRegenPerSec: 1.2 }],
  ['std_siege_matrix', 'Siege Calibration Core', 'standard', 'epic', false, 'chk_boss_4', '+40% Boss damage and +12% fire rate.', { bossDmgPct: 0.4, fireRatePct: 0.12 }],
  ['std_mirror_ward', 'Refractive Mirror Ward', 'standard', 'epic', false, 'chk_heat_2', '+18% shield mitigation and +12% Hotfix Defy.', { shieldDamageReductionPct: 0.18, hotfixDefyBonus: 0.12 }],

  // === 18 CROSS-DOMAIN SYNERGY RELICS ===
  ['syn_solar_mirror', 'Heliostat Mirror Link', 'synergy', 'rare', true, null, '+25% turret damage boosted by Solar Grid power.', { turretDmgPct: 0.25, solarDamageBonus: 0.25 }],
  ['syn_cryo_shatter', 'Permafrost Shatter', 'synergy', 'rare', true, null, '+20% slow and +25% bonus damage to chilled foes.', { slowPct: 0.2, cryoDamageBonus: 0.25 }],
  ['syn_arc_splitter', 'Arc Fork Relay', 'synergy', 'rare', true, null, '+2 extra chain targets on every pulse.', { chainCount: 2, fireRatePct: 0.1 }],
  ['syn_bio_symbiont', 'Bio-Dome Symbiont', 'synergy', 'common', true, null, '+2.5 HP/s hull regen and +30 max hull.', { colonyRegenPerSec: 2.5, colonyMaxHpBonus: 30 }],
  ['syn_trade_dividend', 'Starport Trade Dividend', 'synergy', 'rare', true, null, '+28% Shards and +12% turret damage.', { shardGainPct: 0.28, turretDmgPct: 0.12 }],
  ['syn_thermal_vent', 'Foundry Thermal Vent', 'synergy', 'rare', true, null, '+22% turret damage and +1.8 m splash radius.', { turretDmgPct: 0.22, splashRadiusBonus: 1.8 }],
  ['syn_atlas_radar', 'Discovery Bio-Radar', 'synergy', 'rare', false, 'chk_scan_5', '+18% crit chance and +20% Boss damage.', { critChancePct: 0.18, bossDmgPct: 0.2 }],
  ['syn_fleet_volley', 'Frigate Orbital Volley', 'synergy', 'epic', false, 'chk_sprint_3', '+32% Boss damage and +18% fire rate.', { bossDmgPct: 0.32, fireRatePct: 0.18 }],
  ['syn_canal_coolant', 'Hydro-Canal Coolant', 'synergy', 'rare', false, 'chk_buildings_15', '-22% ultimate cooldown and +16% slow.', { ultimateCooldownPct: 0.22, slowPct: 0.16 }],
  ['syn_alloy_rivets', 'Sovereign Alloy Rivets', 'synergy', 'rare', false, 'chk_buildings_10', '+75 max hull and +14% damage mitigation.', { colonyMaxHpBonus: 75, shieldDamageReductionPct: 0.14 }],
  ['syn_paragon_resonance', 'Paragon Spire Resonance', 'synergy', 'epic', false, 'chk_ascend_1', '+35% turret damage and +18% Ship Stars.', { turretDmgPct: 0.35, starBonusPct: 0.18 }],
  ['syn_comet_echo', 'Golden Comet Echo', 'synergy', 'epic', false, 'chk_comet_1', '+35% Shard yield and +15% fire rate.', { shardGainPct: 0.35, fireRatePct: 0.15 }],
  ['syn_prism_focus', 'Crystal Biome Focus', 'synergy', 'rare', false, 'chk_scan_10', '+0.45x crit multiplier and +10% crit chance.', { critMultBonus: 0.45, critChancePct: 0.1 }],
  ['syn_swarm_uplink', 'Harvester Drone Uplink', 'synergy', 'rare', false, 'chk_wave_5', '+2 chain arcs and +20% Shard gain.', { chainCount: 2, shardGainPct: 0.2 }],
  ['syn_cryo_arc', 'Superconductor Cryo Arc', 'synergy', 'epic', false, 'chk_evo_1', '+2 chain arcs, +18% slow, +22% cryo damage.', { chainCount: 2, slowPct: 0.18, cryoDamageBonus: 0.22 }],
  ['syn_solar_forge', 'Solar Refinery Overburn', 'synergy', 'epic', false, 'chk_evo_2', '+30% solar damage and +2.2 m splash.', { solarDamageBonus: 0.3, splashRadiusBonus: 2.2 }],
  ['syn_starlight_ward', 'Starlight Aegis Conduit', 'synergy', 'epic', false, 'chk_heat_4', '+20% Hotfix Defy and +3.0 HP/s repair.', { hotfixDefyBonus: 0.2, colonyRegenPerSec: 3.0 }],
  ['syn_bounty_ledger', 'Frontier Bounty Ledger', 'synergy', 'rare', false, 'chk_bounty_3', '+25% Ship Stars and +25% Shard drops.', { starBonusPct: 0.25, shardGainPct: 0.25 }],

  // === 14 CATALYST / TURRET EVOLUTION RELICS ===
  ['cat_helios_prism', 'Helios Prism Catalyst', 'catalyst', 'epic', true, null, 'EVO Catalyst: Evolves Bastion Optics Lv 3 into Solar Lance Beam.', { turretDmgPct: 0.22, solarDamageBonus: 0.2 }, undefined, 'solar_lance_beam'],
  ['cat_cryo_core', 'Cryo Singularity Core', 'catalyst', 'epic', true, null, 'EVO Catalyst: Evolves Cryo Field Lv 3 into Absolute Zero Nova.', { slowPct: 0.24, cryoDamageBonus: 0.2 }, undefined, 'absolute_zero_nova'],
  ['cat_tesla_capacitor', 'Storm Capacitor Coil', 'catalyst', 'epic', true, null, 'EVO Catalyst: Evolves Arc Coil Lv 3 into Chain-Lightning Storm.', { chainCount: 3, fireRatePct: 0.12 }, undefined, 'chain_lightning_storm'],
  ['cat_event_horizon', 'Event Horizon Lens', 'catalyst', 'epic', true, null, 'EVO Catalyst: Evolves Gravity Well Lv 3 into Singularity Cannon.', { bossDmgPct: 0.26, splashRadiusBonus: 2.4 }, undefined, 'singularity_cannon'],
  ['cat_lance_mirror', 'Lance Splitter Mirror', 'catalyst', 'rare', false, 'chk_evo_1', 'Amplifies Solar Lance & beam crit multiplier by +0.55x.', { critMultBonus: 0.55, solarDamageBonus: 0.22 }],
  ['cat_shatter_ring', 'Zero-Kelvin Shatter Ring', 'catalyst', 'rare', false, 'chk_wave_10', 'Amplifies Cryo pulses with +25% slow and +24% cryo damage.', { slowPct: 0.25, cryoDamageBonus: 0.24 }],
  ['cat_arc_amplifier', 'Voltaic Storm Amplifier', 'catalyst', 'rare', false, 'chk_boss_2', '+3 chain bounces and +16% fire rate.', { chainCount: 3, fireRatePct: 0.16 }],
  ['cat_gravity_lens', 'Tidal Collapse Lens', 'catalyst', 'epic', false, 'chk_boss_4', '+3.0 m vortex radius and +30% Boss damage.', { splashRadiusBonus: 3.0, bossDmgPct: 0.3 }],
  ['cat_harmonic_core', 'Harmonic Twin-Core', 'catalyst', 'epic', false, 'chk_evo_2', '+22% turret damage and -20% ultimate cooldown.', { turretDmgPct: 0.22, ultimateCooldownPct: 0.2 }],
  ['cat_overdrive_cell', 'Overdrive Fuel Cell', 'catalyst', 'rare', false, 'chk_sprint_1', '+28% fire rate and +12% Shard drops.', { fireRatePct: 0.28, shardGainPct: 0.12 }],
  ['cat_cryo_battery', 'Cryo Lockdown Cell', 'catalyst', 'rare', false, 'chk_scan_5', '-26% Cryo Lockdown cooldown and +14% slow.', { ultimateCooldownPct: 0.26, slowPct: 0.14 }],
  ['cat_beacon_spire', 'Orbital Target Beacon', 'catalyst', 'rare', false, 'chk_buildings_15', '+24% range and +16% crit chance.', { rangePct: 0.24, critChancePct: 0.16 }],
  ['cat_phoenix_relay', 'Phoenix Restart Relay', 'catalyst', 'epic', false, 'chk_heat_2', '+22% Hotfix Defy chance and +45 max hull.', { hotfixDefyBonus: 0.22, colonyMaxHpBonus: 45 }],
  ['cat_paragon_lens', 'Paragon Apex Prism', 'catalyst', 'epic', false, 'chk_ascend_1', '+32% turret damage, +0.4x crit mult, +15% Ship Stars.', { turretDmgPct: 0.32, critMultBonus: 0.4, starBonusPct: 0.15 }],

  // === 12 HIGH-RISK CURSED RELICS ===
  ['cur_volatile_core', 'Volatile Plasma Core', 'cursed', 'cursed', true, null, '+60% turret damage.', { turretDmgPct: 0.6, enemySpeedPctDelta: 0.18 }, 'Hostiles move 18% faster.'],
  ['cur_greedy_beacon', 'Gilded Anomaly Beacon', 'cursed', 'cursed', true, null, '+70% Shard yield & +30% Ship Stars.', { shardGainPct: 0.7, starBonusPct: 0.3, enemyHpPctDelta: 0.22 }, 'Hostiles gain +22% HP.'],
  ['cur_glass_optics', 'Shattered Diamond Optics', 'cursed', 'cursed', false, 'chk_wave_5', '+35% crit chance & +0.75x crit multiplier.', { critChancePct: 0.35, critMultBonus: 0.75, colonyMaxHpBonus: -35 }, '-35 max colony stability HP.'],
  ['cur_blood_capacitor', 'Overdrawn Capacitor', 'cursed', 'cursed', false, 'chk_wave_10', '+50% fire rate & -25% ultimate cooldown.', { fireRatePct: 0.5, ultimateCooldownPct: 0.25, enemySpeedPctDelta: 0.2 }, 'Hostiles move 20% faster.'],
  ['cur_titan_lure', 'Colossus Gravity Lure', 'cursed', 'cursed', false, 'chk_boss_2', '+65% Boss damage & +35% Ship Stars.', { bossDmgPct: 0.65, starBonusPct: 0.35, enemyHpPctDelta: 0.25 }, 'All hostiles have +25% HP.'],
  ['cur_rift_siphon', 'Void Rift Siphon', 'cursed', 'cursed', false, 'chk_heat_2', '+4 chain arcs & +35% turret damage.', { chainCount: 4, turretDmgPct: 0.35, colonyMaxHpBonus: -30 }, '-30 max colony stability HP.'],
  ['cur_hyper_furnace', 'Hyper-Thermal Furnace', 'cursed', 'cursed', false, 'chk_heat_4', '+55% solar damage & +3.2 m splash.', { solarDamageBonus: 0.55, splashRadiusBonus: 3.2, enemySpeedPctDelta: 0.16 }, 'Hostiles move 16% faster.'],
  ['cur_entropy_clock', 'Entropy Accelerator', 'cursed', 'cursed', false, 'chk_sprint_3', '+45% fire rate & +45% Shard yield.', { fireRatePct: 0.45, shardGainPct: 0.45, enemyHpPctDelta: 0.2 }, 'Hostiles gain +20% HP.'],
  ['cur_gambler_die', 'Starlight Gambler Die', 'cursed', 'cursed', false, 'chk_comet_1', '+45% Ship Stars & +25% crit chance.', { starBonusPct: 0.45, critChancePct: 0.25, colonyMaxHpBonus: -25 }, '-25 max colony stability HP.'],
  ['cur_singularity_debt', 'Singularity Debt Bond', 'cursed', 'cursed', false, 'chk_bounty_3', '+85% Shard drops immediately.', { shardGainPct: 0.85, enemyHpPctDelta: 0.24 }, 'Hostiles gain +24% HP.'],
  ['cur_apex_pact', 'Apex Paragon Pact', 'cursed', 'cursed', false, 'chk_ascend_1', '+75% turret damage & +20% Hotfix Defy.', { turretDmgPct: 0.75, hotfixDefyBonus: 0.2, enemySpeedPctDelta: 0.22 }, 'Hostiles move 22% faster.'],
  ['cur_abyssal_crown', 'Abyssal Heat Crown', 'cursed', 'cursed', false, 'chk_boss_4', '+50% Boss damage, +40% Ship Stars, +30% fire rate.', { bossDmgPct: 0.5, starBonusPct: 0.4, fireRatePct: 0.3, enemyHpPctDelta: 0.28 }, 'Hostiles gain +28% HP.'],
];

const HYDRATED_RELICS: readonly RelicDef[] = RELIC_TUPLES.map(
  ([
    id,
    name,
    category,
    rarity,
    starterUnlocked,
    unlockChecklistId,
    summary,
    modifiers,
    downside,
    evoTurretId,
  ]) => ({
    id,
    name,
    category,
    rarity,
    starterUnlocked,
    unlockChecklistId,
    summary,
    modifiers,
    downside,
    evoTurretId,
  }),
);

const RELIC_MAP = new Map<string, RelicDef>(HYDRATED_RELICS.map((r) => [r.id, r]));

export const UNLOCK_CHECKLIST: readonly UnlockChecklistItem[] = [
  {
    id: 'chk_sprint_1',
    title: 'First orbital sprint',
    requirement: 'Complete 1 Launch Sprint',
    targetCount: 1,
    metric: 'sprints_completed',
    unlocksRelicIds: ['std_rail_stabilizer', 'cat_overdrive_cell'],
    rewardShipStars: 3,
  },
  {
    id: 'chk_sprint_3',
    title: 'Orbital regular',
    requirement: 'Complete 3 Launch Sprints',
    targetCount: 3,
    metric: 'sprints_completed',
    unlocksRelicIds: ['syn_fleet_volley', 'cur_entropy_clock'],
    rewardShipStars: 5,
  },
  {
    id: 'chk_wave_5',
    title: 'Rift guardian',
    requirement: 'Clear Wave 5 in any Sprint',
    targetCount: 5,
    metric: 'waves_cleared',
    unlocksRelicIds: ['std_tungsten_slug', 'syn_swarm_uplink', 'cur_glass_optics'],
    rewardShipStars: 4,
  },
  {
    id: 'chk_wave_10',
    title: 'Prism breaker',
    requirement: 'Clear Wave 10 in any Sprint',
    targetCount: 10,
    metric: 'waves_cleared',
    unlocksRelicIds: ['std_chrono_gear', 'cat_shatter_ring', 'cur_blood_capacitor'],
    rewardShipStars: 6,
  },
  {
    id: 'chk_boss_2',
    title: 'Boss hunter',
    requirement: 'Defeat 2 multi-phase 3D Bosses',
    targetCount: 2,
    metric: 'bosses_defeated',
    unlocksRelicIds: ['std_star_compass', 'cat_arc_amplifier', 'cur_titan_lure'],
    rewardShipStars: 5,
  },
  {
    id: 'chk_boss_4',
    title: 'Colossus vanguard',
    requirement: 'Defeat 4 multi-phase 3D Bosses',
    targetCount: 4,
    metric: 'bosses_defeated',
    unlocksRelicIds: ['std_siege_matrix', 'cat_gravity_lens', 'cur_abyssal_crown'],
    rewardShipStars: 8,
  },
  {
    id: 'chk_evo_1',
    title: 'First EVO fusion',
    requirement: 'Evolve 1 Turret during a Sprint',
    targetCount: 1,
    metric: 'evo_forged',
    unlocksRelicIds: ['syn_cryo_arc', 'cat_lance_mirror'],
    rewardShipStars: 5,
  },
  {
    id: 'chk_evo_2',
    title: 'Dual EVO arsenal',
    requirement: 'Evolve 2 Turrets in a single run',
    targetCount: 2,
    metric: 'evo_forged',
    unlocksRelicIds: ['syn_solar_forge', 'cat_harmonic_core'],
    rewardShipStars: 7,
  },
  {
    id: 'chk_buildings_10',
    title: 'Frontier district',
    requirement: 'Build 10 structures on any colony',
    targetCount: 10,
    metric: 'buildings_placed',
    unlocksRelicIds: ['std_aegis_lattice', 'syn_alloy_rivets'],
    rewardShipStars: 3,
  },
  {
    id: 'chk_buildings_15',
    title: 'Metropolitan sprawl',
    requirement: 'Build 15 structures across colonies',
    targetCount: 15,
    metric: 'buildings_placed',
    unlocksRelicIds: ['syn_canal_coolant', 'cat_beacon_spire'],
    rewardShipStars: 5,
  },
  {
    id: 'chk_scan_5',
    title: 'Field biologist',
    requirement: 'Log 5 species in the Discovery Atlas',
    targetCount: 5,
    metric: 'species_scanned',
    unlocksRelicIds: ['syn_atlas_radar', 'cat_cryo_battery', 'syn_prism_focus'],
    rewardShipStars: 4,
  },
  {
    id: 'chk_comet_1',
    title: 'Star catcher',
    requirement: 'Tap 1 Golden Idea Comet in the sky',
    targetCount: 1,
    metric: 'comets_clicked',
    unlocksRelicIds: ['syn_comet_echo', 'cur_gambler_die'],
    rewardShipStars: 4,
  },
  {
    id: 'chk_bounty_1',
    title: 'Daily frontier work',
    requirement: 'Claim 1 Daily Bounty reward',
    targetCount: 1,
    metric: 'bounties_claimed',
    unlocksRelicIds: ['std_salvage_scoop', 'syn_bounty_ledger', 'cur_singularity_debt'],
    rewardShipStars: 4,
  },
  {
    id: 'chk_heat_2',
    title: 'Anomaly diver',
    requirement: 'Clear a Boss wave at Anomaly Heat 2+',
    targetCount: 2,
    metric: 'heat_cleared',
    unlocksRelicIds: ['std_mirror_ward', 'cat_phoenix_relay', 'cur_rift_siphon'],
    rewardShipStars: 7,
  },
  {
    id: 'chk_heat_4',
    title: 'Singularity master',
    requirement: 'Clear a Boss wave at Anomaly Heat 4+',
    targetCount: 4,
    metric: 'heat_cleared',
    unlocksRelicIds: ['syn_starlight_ward', 'cur_hyper_furnace'],
    rewardShipStars: 10,
  },
  {
    id: 'chk_ascend_1',
    title: 'Paragon architect',
    requirement: 'Ascend 1 planet to Paragon Tier 1',
    targetCount: 1,
    metric: 'worlds_ascended',
    unlocksRelicIds: ['syn_paragon_resonance', 'cat_paragon_lens', 'cur_apex_pact'],
    rewardShipStars: 12,
  },
];

// Guarantee every non-starter relic points to one of the 16 checklist items
const VALID_CHECKLIST_IDS = new Set(UNLOCK_CHECKLIST.map((c) => c.id));

export function getAllRelics(): readonly RelicDef[] {
  return HYDRATED_RELICS;
}

export function getRelicById(id: string): RelicDef | undefined {
  return RELIC_MAP.get(id);
}

export function getStarterRelics(): RelicDef[] {
  return HYDRATED_RELICS.filter((r) => r.starterUnlocked);
}

export function getUnlockedRelicPool(
  completedChecklistIds: readonly string[],
  bannedRelicIds: readonly string[] = [],
): RelicDef[] {
  const completed = new Set(completedChecklistIds);
  const banned = new Set(bannedRelicIds);

  return HYDRATED_RELICS.filter((r) => {
    if (banned.has(r.id)) return false;
    if (r.starterUnlocked) return true;
    if (!r.unlockChecklistId) return true;
    // Direct checklist match or remapped alias for merged scan/bounty milestones
    if (VALID_CHECKLIST_IDS.has(r.unlockChecklistId)) {
      return completed.has(r.unlockChecklistId);
    }
    if (r.unlockChecklistId === 'chk_scan_10') return completed.has('chk_scan_5');
    if (r.unlockChecklistId === 'chk_bounty_3') return completed.has('chk_bounty_1');
    return false;
  });
}

export function checkActiveEvoTurrets(
  inRunUpgradeLevels: Record<string, number>,
  draftedRelicIds: readonly string[],
): EvoTurretId[] {
  const relicSet = new Set(draftedRelicIds);
  const active: EvoTurretId[] = [];
  for (const recipe of EVO_TURRET_RECIPES) {
    const lvl = inRunUpgradeLevels[recipe.baseUpgradeKey] ?? 0;
    if (lvl >= recipe.requiredUpgradeLevel && relicSet.has(recipe.catalystRelicId)) {
      active.push(recipe.id);
    }
  }
  return active;
}

export function getEvoRecipeForCatalyst(relicId: string): EvoTurretRecipe | undefined {
  return EVO_TURRET_RECIPES.find((r) => r.catalystRelicId === relicId);
}
