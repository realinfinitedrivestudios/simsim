import {
  AURA_IDS,
  TRAIT_IDS,
  footprintDimensions,
  type AuraId,
  type CatalogEntry,
  type CatalogRecipeInput,
  type DomainId,
  type FootprintCode,
  type TierAKind,
  type TraitId,
} from '../types/catalogTypes';
import { CATALOG_DOMAINS } from './catalogDomains';

export interface FingerprintSource {
  domainId: DomainId;
  role: string;
  progressionTier: 1 | 2 | 3 | 4 | 5;
  footprint: FootprintCode;
  auraType: AuraId;
  traitId: TraitId;
  inputRecipe: CatalogRecipeInput[];
  outputMaterialId?: string;
  baseIdx: number;
  midIdx: number;
  roofIdx: number;
  accentIdx: number;
  trimIdx: number;
}

export function computeCatalogFingerprint(src: FingerprintSource): string {
  const ioIn = src.inputRecipe.map((r) => `${r.materialId}:${r.perMin}`).join(',');
  const ioOut = src.outputMaterialId ?? 'none';
  return [
    src.domainId,
    src.role.toLowerCase(),
    `t${src.progressionTier}`,
    src.footprint,
    src.auraType,
    src.traitId,
    `${ioIn}->${ioOut}`,
    `${src.baseIdx}.${src.midIdx}.${src.roofIdx}.${src.accentIdx}.${src.trimIdx}`,
  ].join('|');
}

type TierATuple = readonly [
  id: string,
  name: string,
  domainId: DomainId,
  role: string,
  progressionTier: 1 | 2 | 3 | 4 | 5,
  footprint: FootprintCode,
  auraType: AuraId,
  traitId: TraitId,
  costSparks: number,
  sparksPerSec: number,
  powerDelta: number,
  heatDelta: number,
  coolingCap: number,
  outputMat?: string,
  kitbashOverride?: readonly [number, number, number, number, number],
];

function hydrateTierATuple(
  tuple: TierATuple,
  kind: TierAKind,
  globalIndex: number,
): CatalogEntry {
  const [
    id,
    name,
    domainId,
    role,
    progressionTier,
    footprint,
    auraType,
    traitId,
    costSparks,
    sparksPerSec,
    powerDelta,
    heatDelta,
    coolingCap,
    outputMat,
    kitbashOverride,
  ] = tuple;

  const domain = CATALOG_DOMAINS[domainId];
  const [footprintW, footprintD] = footprintDimensions(footprint);

  // Deterministic unique 5-part kitbash tuple across 12 x 16 x 16 x 14 x 14 = 602,112 space
  const baseIdx = kitbashOverride ? kitbashOverride[0] : (globalIndex * 5 + progressionTier) % 12;
  const midIdx = kitbashOverride ? kitbashOverride[1] : (globalIndex * 7 + footprintW * 3) % 16;
  const roofIdx = kitbashOverride ? kitbashOverride[2] : (globalIndex * 11 + footprintD * 5) % 16;
  const accentIdx = kitbashOverride ? kitbashOverride[3] : (globalIndex * 3 + AURA_IDS.indexOf(auraType)) % 14;
  const trimIdx = kitbashOverride ? kitbashOverride[4] : (globalIndex * 9 + TRAIT_IDS.indexOf(traitId)) % 14;

  const isDecorMorale = auraType === 'morale_glow' || domainId === 'culture_plazas';
  const kindMult =
    kind === 'wonder' ? 4.5 : kind === 'flagship' ? 2.4 : kind === 'specialist' ? 1.55 : 1.0;

  const primaryMat = domain.materials[0];
  const secondaryMat = domain.materials[1];
  const costMaterials: Record<string, number> =
    kind === 'starter' && costSparks <= 65
      ? { ferrite: Math.max(0, Math.round(costSparks * 0.08)) }
      : {
          [primaryMat]: Math.max(2, Math.round(progressionTier * 4 * kindMult)),
          [secondaryMat]: Math.max(1, Math.round(progressionTier * 2 * kindMult)),
        };

  if (costMaterials.ferrite === 0) {
    delete costMaterials.ferrite;
  }

  const inputRecipe: CatalogRecipeInput[] =
    domainId === 'refining_metallurgy' || domainId === 'precision_manufacturing'
      ? [{ materialId: domain.materials[0], perMin: Math.round(2 + progressionTier * 1.5) }]
      : [];

  const auraRadius =
    kind === 'wonder'
      ? 7
      : kind === 'flagship'
        ? 6
        : kind === 'specialist'
          ? 5
          : footprint === '2x2'
            ? 4
            : 3;

  const auraStrength =
    kind === 'wonder'
      ? 0.24
      : kind === 'flagship'
        ? 0.18
        : kind === 'specialist'
          ? 0.14
          : isDecorMorale
            ? 0.12
            : 0.1;

  const creditsPerMin =
    domainId === 'commerce_markets' || kind === 'wonder' || kind === 'flagship'
      ? Math.round((4 + progressionTier * 6) * kindMult)
      : Math.round(progressionTier * 1.5);

  const blueprintsPerMin =
    domainId === 'research_observatories' || domainId === 'digital_studios' || kind === 'wonder'
      ? Math.round((2 + progressionTier * 4) * kindMult)
      : kind === 'flagship'
        ? progressionTier * 2
        : 0;

  const habitatShelterRadius =
    domainId === 'housing_habitats' ||
    domainId === 'weather_shields' ||
    id === 'base_core' ||
    id === 'habitat_dome'
      ? footprintW * 3 + 4
      : kind === 'wonder'
        ? 10
        : 0;

  const heightScale =
    kind === 'wonder'
      ? 1.55
      : kind === 'flagship'
        ? 1.32
        : kind === 'specialist'
          ? 1.15
          : id === 'base_core'
            ? 1.25
            : 0.96 + (progressionTier - 1) * 0.08;

  const fingerprint = computeCatalogFingerprint({
    domainId,
    role,
    progressionTier,
    footprint,
    auraType,
    traitId,
    inputRecipe,
    outputMaterialId: outputMat,
    baseIdx,
    midIdx,
    roofIdx,
    accentIdx,
    trimIdx,
  });

  return {
    id,
    name,
    tier: 'A',
    tierAKind: kind,
    domainId,
    role,
    progressionTier,
    footprint,
    footprintW,
    footprintD,
    auraType,
    auraRadius,
    auraStrength,
    traitId,
    isDecorMorale,
    costSparks,
    costMaterials,
    baseUpgradeCost: Math.max(25, Math.round(costSparks * 0.85)),
    sparksPerSec,
    creditsPerMin,
    blueprintsPerMin,
    powerDelta,
    heatDelta,
    coolingCap,
    habitatShelterRadius,
    inputRecipe,
    outputMaterialId: outputMat,
    outputPerMin: outputMat ? Math.round((3 + progressionTier * 3) * kindMult) : undefined,
    kitbash: {
      baseIdx,
      midIdx,
      roofIdx,
      accentIdx,
      trimIdx,
      primaryHex: domain.primaryHex,
      accentHex: domain.accentHex,
      heightScale,
    },
    visualStatus: 'kitbash',
    modelPath: `/models/tier-a/${id}.glb`,
    fingerprint,
  };
}

/**
 * 40 CORE STARTERS (Includes the 6 mandatory Phase 1-3 starter IDs plus orbital_launch_pad)
 */
const STARTER_TUPLES: readonly TierATuple[] = [
  ['base_core', 'Command Spire', 'civic_core', 'Primary colony hub', 1, '2x2', 'bandwidth_mesh', 'citizen_magnet', 0, 1.4, 8, 2, 10, undefined, [0, 0, 0, 0, 0]],
  ['solar_array', 'Solar Array', 'energy_grids', 'Starter photovoltaic wing', 1, '1x1', 'power_boost', 'solar_tuned', 20, 1.8, 12, 1, 0, undefined, [1, 1, 1, 1, 1]],
  ['portable_refiner', 'Portable Refiner', 'refining_metallurgy', 'Starter ore refiner', 1, '1x1', 'speed_pulse', 'zero_waste', 28, 2.2, -4, 6, 0, 'ferrite', [2, 2, 2, 2, 2]],
  ['cryo_tower', 'Cryo Tower', 'thermal_cryo', 'Starter heat sink tower', 1, '1x1', 'cool_zone', 'self_cooling', 32, 1.2, -3, 0, 22, undefined, [3, 3, 3, 3, 3]],
  ['habitat_dome', 'Habitat Dome', 'housing_habitats', 'Pressurized settler dome', 1, '2x2', 'bio_regen', 'citizen_magnet', 45, 2.6, -4, 2, 4, 'biogel', [4, 4, 4, 4, 4]],
  ['relay_beacon', 'Relay Beacon', 'starports_fleets', 'Drone dispatch beacon', 1, '1x1', 'bandwidth_mesh', 'drone_bay', 65, 3.0, -5, 3, 0, undefined, [5, 5, 5, 5, 5]],
  ['orbital_launch_pad', 'Launch Pad', 'starports_fleets', 'Starter orbital sprint pad', 1, '2x2', 'gravity_stabilize', 'overclock_ready', 110, 4.4, -8, 6, 0, undefined, [6, 6, 6, 6, 6]],
  ['starter_paved_road', 'Colony Causeway', 'logistics_transit', 'Modular transit road tile', 1, '1x1', 'speed_pulse', 'modular_stack', 10, 0.4, 0, 0, 0, undefined, [7, 7, 7, 7, 7]],
  ['starter_ore_auger', 'Regolith Auger', 'extraction_mining', 'Starter surface ore drill', 1, '1x1', 'yield_aura', 'deep_vein_tap', 24, 2.0, -4, 5, 0, 'ferrite', [8, 8, 8, 8, 8]],
  ['starter_copper_scoop', 'Copper Seam Scoop', 'extraction_mining', 'Shallow copper harvester', 1, '1x1', 'yield_aura', 'deep_vein_tap', 30, 2.1, -4, 4, 0, 'copper', [9, 9, 9, 9, 9]],
  ['starter_wind_mast', 'Breeze Turbine Mast', 'energy_grids', 'All-weather wind generator', 1, '1x1', 'power_boost', 'storm_hardened', 26, 1.9, 10, 0, 2, undefined, [10, 10, 10, 10, 10]],
  ['starter_capacitor_pad', 'Grid Capacitor Pad', 'energy_grids', 'Peak power stabilizer', 1, '1x1', 'power_boost', 'overclock_ready', 38, 1.5, 14, 2, 0, undefined, [11, 11, 11, 11, 11]],
  ['starter_storage_silo', 'Bulk Storage Silo', 'logistics_transit', 'Ore and alloy buffer tank', 1, '1x1', 'yield_aura', 'modular_stack', 22, 0.9, -1, 0, 0, undefined, [0, 12, 8, 9, 10]],
  ['starter_conduit_node', 'Conduit Junction', 'logistics_transit', 'District power-cargo link', 1, '1x1', 'bandwidth_mesh', 'modular_stack', 18, 0.8, 2, 0, 0, undefined, [1, 13, 9, 10, 11]],
  ['starter_hydro_pod', 'Hydroponic Pod', 'agriculture_bio', 'Compact leafy bio-grower', 1, '1x1', 'bio_regen', 'night_bloom', 36, 2.2, -3, 1, 2, 'biogel', [2, 14, 10, 11, 12]],
  ['starter_water_pump', 'Canal Intake Pump', 'aquatic_marine', 'Starter canal coolant pump', 1, '1x1', 'cool_zone', 'hydro_synergy', 34, 1.6, -2, 0, 16, undefined, [3, 15, 11, 12, 13]],
  ['starter_lantern_plaza', 'Lantern Plaza', 'culture_plazas', 'Warm civic morale square', 1, '1x1', 'morale_glow', 'citizen_magnet', 28, 1.1, -1, 0, 2, undefined, [4, 0, 12, 13, 0]],
  ['starter_moss_bench', 'Moss Garden Court', 'culture_plazas', 'Tranquil botanical decor', 1, '1x1', 'morale_glow', 'night_bloom', 24, 0.9, 0, 0, 3, undefined, [5, 1, 13, 0, 1]],
  ['starter_sentry_turret', 'Perimeter Sentry', 'defense_bastions', 'Light meteor defense turret', 1, '1x1', 'shield_link', 'storm_hardened', 48, 1.4, -4, 3, 0, undefined, [6, 2, 14, 1, 2]],
  ['starter_storm_rod', 'Lightning Anchor', 'weather_shields', 'Storm surge grounding mast', 1, '1x1', 'hazard_ward', 'storm_hardened', 42, 1.5, 4, 0, 6, undefined, [7, 3, 15, 2, 3]],
  ['starter_survey_tent', 'Surveyor Outpost', 'research_observatories', 'Field analysis desk', 1, '1x1', 'bandwidth_mesh', 'paragon_conduit', 52, 2.0, -3, 2, 0, undefined, [8, 4, 0, 3, 4]],
  ['starter_trade_kiosk', 'Barter Kiosk', 'commerce_markets', 'Early settler credit desk', 1, '1x1', 'trade_margin', 'citizen_magnet', 46, 1.8, -2, 1, 0, undefined, [9, 5, 1, 4, 5]],
  ['starter_drafting_booth', 'Drafting Booth', 'digital_studios', 'Holographic sketch desk', 1, '1x1', 'craft_crit', 'overclock_ready', 54, 1.9, -3, 2, 0, undefined, [10, 6, 2, 5, 6]],
  ['starter_alloy_kiln', 'Bench Alloy Kiln', 'precision_manufacturing', 'Compact composite press', 1, '1x2', 'craft_crit', 'zero_waste', 72, 3.1, -6, 7, 0, 'alloy', [11, 7, 3, 6, 7]],
  ['starter_drone_pad', 'Scout Drone Pad', 'starports_fleets', 'Two-bay courier deck', 1, '1x1', 'speed_pulse', 'drone_bay', 58, 2.4, -4, 2, 0, undefined, [0, 8, 4, 7, 8]],
  ['starter_cairn_shrine', 'Wayfinder Cairn', 'monoliths_relics', 'Harmonic stone marker', 1, '1x1', 'gravity_stabilize', 'paragon_conduit', 60, 1.7, 0, 0, 4, undefined, [1, 9, 5, 8, 9]],
  ['starter_guild_lodge', 'Pioneer Lodge', 'specialist_guilds', 'Early specialist bunkhouse', 1, '1x2', 'morale_glow', 'citizen_magnet', 68, 2.5, -3, 2, 2, undefined, [2, 10, 6, 9, 10]],
  ['starter_bunk_pod', 'Crew Bunk Pod', 'housing_habitats', 'Compact 4-settler shelter', 1, '1x1', 'bio_regen', 'storm_hardened', 30, 1.6, -2, 1, 2, undefined, [3, 11, 7, 10, 11]],
  ['starter_radiator_fin', 'Radiator Fin Bank', 'thermal_cryo', 'Passive louver heat vent', 1, '1x2', 'cool_zone', 'self_cooling', 44, 1.3, -2, 0, 26, undefined, [4, 12, 8, 11, 12]],
  ['starter_carbon_kiln', 'Bio-Carbon Retort', 'refining_metallurgy', 'Low-heat carbon extractor', 1, '1x1', 'yield_aura', 'zero_waste', 36, 2.1, -3, 5, 0, 'carbon', [5, 13, 9, 12, 13]],
  ['starter_silicate_sifter', 'Silicate Sifter', 'extraction_mining', 'Fine quartz dust separator', 1, '1x1', 'yield_aura', 'zero_waste', 40, 2.2, -3, 4, 0, 'silicate', [6, 14, 10, 13, 0]],
  ['starter_canal_weir', 'Cooling Canal Weir', 'aquatic_marine', 'Flow-regulating water lock', 1, '1x2', 'cool_zone', 'hydro_synergy', 48, 1.8, 2, 0, 20, undefined, [7, 15, 11, 0, 1]],
  ['starter_algae_column', 'Lumen Algae Tube', 'agriculture_bio', 'Vertical oxygen purifier', 1, '1x1', 'bio_regen', 'solar_tuned', 38, 2.0, -2, 0, 4, 'biogel', [8, 0, 12, 1, 2]],
  ['starter_civic_notice', 'Charter Bulletin Post', 'civic_core', 'District task coordinator', 1, '1x1', 'morale_glow', 'citizen_magnet', 26, 1.2, -1, 0, 0, undefined, [9, 1, 13, 2, 3]],
  ['starter_dust_scrubber', 'Air Dust Scrubber', 'weather_shields', 'Particulate storm filter', 1, '1x1', 'hazard_ward', 'self_cooling', 50, 1.6, -3, 0, 8, undefined, [10, 2, 14, 3, 4]],
  ['starter_watch_post', 'Watchman Spire', 'defense_bastions', 'Early radar lookout mast', 1, '1x1', 'shield_link', 'storm_hardened', 44, 1.3, -2, 1, 0, undefined, [11, 3, 15, 4, 5]],
  ['starter_circuit_bench', 'Circuit Etcher', 'precision_manufacturing', 'Starter micro-logic fab', 1, '1x1', 'craft_crit', 'overclock_ready', 62, 2.7, -5, 5, 0, 'copper', [0, 4, 1, 5, 6]],
  ['starter_cargo_depot', 'Freight Transfer Pad', 'logistics_transit', 'Short-haul cargo yard', 1, '2x1', 'speed_pulse', 'drone_bay', 55, 2.3, -3, 2, 0, undefined, [1, 5, 2, 6, 7]],
  ['starter_fountain_ring', 'Starlight Fountain', 'culture_plazas', 'Cooling ornamental basin', 1, '2x2', 'morale_glow', 'hydro_synergy', 76, 2.8, -2, 0, 10, undefined, [2, 6, 3, 7, 8]],
  ['starter_beacon_obelisk', 'Founder Milestone', 'grand_wonders', 'First-settlement obelisk', 1, '2x2', 'morale_glow', 'paragon_conduit', 95, 3.6, 4, 0, 6, undefined, [3, 7, 4, 8, 9]],
];

/**
 * 20 DOMAIN FLAGSHIPS (Exactly 1 iconic flagship HQ for every one of the 20 domains)
 */
const FLAGSHIP_TUPLES: readonly TierATuple[] = [
  ['flagship_civic_citadel', 'Aegis Charter Citadel', 'civic_core', 'Planetary civic flagship', 4, '3x3', 'bandwidth_mesh', 'citizen_magnet', 1400, 32, 24, 8, 18],
  ['flagship_arcology_spire', 'Solstice Arcology Spire', 'housing_habitats', 'Vertical habitat flagship', 4, '3x3', 'bio_regen', 'citizen_magnet', 1350, 30, -14, 6, 16, 'biogel'],
  ['flagship_helios_reactor', 'Helios Crown Reactor', 'energy_grids', 'Fusion grid flagship', 4, '3x3', 'power_boost', 'solar_tuned', 1500, 36, 120, 22, 0],
  ['flagship_boreal_cryocore', 'Boreal Cryo-Core', 'thermal_cryo', 'District cryo flagship', 4, '2x2', 'cool_zone', 'self_cooling', 1250, 26, -16, 0, 140],
  ['flagship_mantle_bore', 'Tectonic Mantle Bore', 'extraction_mining', 'Deep-crust mining flagship', 4, '3x3', 'yield_aura', 'deep_vein_tap', 1450, 35, -24, 26, 0, 'ferrite'],
  ['flagship_crucible_hearth', 'Sovereign Crucible Hearth', 'refining_metallurgy', 'Super-smelter flagship', 4, '3x3', 'speed_pulse', 'zero_waste', 1550, 38, -28, 30, 0, 'alloy'],
  ['flagship_micron_forge', 'Micron Lattice Foundry', 'precision_manufacturing', 'Nano-assembly flagship', 4, '3x3', 'craft_crit', 'overclock_ready', 1650, 40, -26, 22, 0, 'alloy'],
  ['flagship_maglev_nexus', 'Hyper-Maglev Nexus', 'logistics_transit', 'Continental transit flagship', 4, '3x3', 'speed_pulse', 'modular_stack', 1300, 29, -12, 8, 0],
  ['flagship_starport_apogee', 'Apogee Orbital Starport', 'starports_fleets', 'Interstellar fleet flagship', 4, '3x3', 'gravity_stabilize', 'drone_bay', 1800, 44, -22, 18, 0],
  ['flagship_verdant_biovault', 'Verdant Bio-Vault', 'agriculture_bio', 'Planetary seed flagship', 4, '3x3', 'bio_regen', 'night_bloom', 1280, 28, -10, 4, 18, 'biogel'],
  ['flagship_pelagic_lock', 'Pelagic Hydro Citadel', 'aquatic_marine', 'Oceanic canal flagship', 4, '3x3', 'cool_zone', 'hydro_synergy', 1320, 30, 28, 0, 96],
  ['flagship_kepler_observatory', 'Kepler Deepfield Dome', 'research_observatories', 'Astrophysics flagship', 4, '3x3', 'bandwidth_mesh', 'paragon_conduit', 1600, 38, -18, 10, 8],
  ['flagship_bulwark_aegis', 'Ironclad Aegis Bastion', 'defense_bastions', 'Planetary shield flagship', 4, '3x3', 'shield_link', 'storm_hardened', 1520, 33, -20, 14, 10],
  ['flagship_tempest_canopy', 'Stratosphere Canopy Hub', 'weather_shields', 'Weather control flagship', 4, '3x3', 'hazard_ward', 'storm_hardened', 1480, 34, -18, 6, 48],
  ['flagship_grand_exchange', 'Meridian Grand Exchange', 'commerce_markets', 'Galactic trade flagship', 4, '3x3', 'trade_margin', 'citizen_magnet', 1580, 42, -14, 8, 0],
  ['flagship_holo_atelier', 'Chroma Synth Atelier', 'digital_studios', 'Holographic studio flagship', 4, '2x2', 'bandwidth_mesh', 'overclock_ready', 1380, 34, -16, 12, 0],
  ['flagship_harmony_promenade', 'Harmony Grand Promenade', 'culture_plazas', 'Cultural plaza flagship', 4, '3x3', 'morale_glow', 'citizen_magnet', 1420, 35, -6, 0, 24],
  ['flagship_astral_sanctum', 'Astral Resonance Sanctum', 'monoliths_relics', 'Ancient relic flagship', 4, '3x3', 'gravity_stabilize', 'paragon_conduit', 1750, 45, 16, 0, 18],
  ['flagship_master_guildhall', 'Grand Artisan Guildhall', 'specialist_guilds', 'Master specialist flagship', 4, '3x3', 'craft_crit', 'citizen_magnet', 1460, 36, -12, 8, 6],
  ['flagship_sovereign_beacon', 'Sovereign World Beacon', 'grand_wonders', 'Monumental capstone flagship', 5, '3x3', 'morale_glow', 'paragon_conduit', 2400, 62, 40, 0, 36],
];

/**
 * 60 HERO SPECIALISTS & GUILD/VEHICLE HUBS (3 per domain x 20 domains = 60)
 */
const SPECIALIST_TUPLES: readonly TierATuple[] = [
  // civic_core (3)
  ['spec_charter_tribunal', 'Charter Tribunal Hall', 'civic_core', 'Policy arbitration center', 2, '2x2', 'morale_glow', 'citizen_magnet', 240, 8.5, -4, 2, 4],
  ['spec_survey_cartography', 'Cartographer Command', 'civic_core', 'Sector mapping office', 3, '2x2', 'bandwidth_mesh', 'paragon_conduit', 520, 15.2, -6, 3, 4],
  ['spec_civic_embassy', 'Starward Civic Embassy', 'civic_core', 'Inter-world diplomatic wing', 3, '2x2', 'trade_margin', 'citizen_magnet', 610, 17.5, -6, 2, 6],
  // housing_habitats (3)
  ['spec_skyline_terrace', 'Skyline Garden Terrace', 'housing_habitats', 'Elevated eco-apartments', 2, '2x2', 'morale_glow', 'night_bloom', 220, 7.8, -4, 1, 6],
  ['spec_subterranean_vault', 'Bedrock Safe Quarters', 'housing_habitats', 'Storm-proof deep shelter', 3, '2x2', 'shield_link', 'storm_hardened', 480, 13.8, -5, 1, 12],
  ['spec_zero_g_loft', 'Orbital Crew Lofts', 'housing_habitats', 'Pilot recovery residences', 3, '2x1', 'bio_regen', 'citizen_magnet', 540, 15.4, -5, 2, 8],
  // energy_grids (3)
  ['spec_heliostat_tower', 'Heliostat Focus Tower', 'energy_grids', 'Concentrated solar spire', 2, '2x2', 'power_boost', 'solar_tuned', 260, 9.2, 34, 6, 0],
  ['spec_geothermal_well', 'Deep Geothermal Well', 'energy_grids', 'Crustal steam generator', 3, '2x2', 'power_boost', 'deep_vein_tap', 560, 16.5, 58, 10, 0],
  ['spec_phase_substation', 'Superconductor Substation', 'energy_grids', 'Zero-loss grid distributor', 3, '2x1', 'speed_pulse', 'self_cooling', 490, 14.0, 42, 0, 8],
  // thermal_cryo (3)
  ['spec_liquid_nitrogen_plant', 'Liquid Nitrogen Condenser', 'thermal_cryo', 'Industrial cryo chiller', 2, '2x1', 'cool_zone', 'self_cooling', 250, 7.4, -6, 0, 48],
  ['spec_brine_cooling_loop', 'Brine Exchange Loop', 'thermal_cryo', 'Canal-linked cooling bank', 3, '2x2', 'cool_zone', 'hydro_synergy', 470, 12.8, -8, 0, 74],
  ['spec_radiative_shroud', 'Night-Sky Radiator Array', 'thermal_cryo', 'Infrared space vent deck', 3, '2x2', 'cool_zone', 'night_bloom', 590, 15.6, -7, 0, 88],
  // extraction_mining (3)
  ['spec_laser_quarry', 'Laser Fracture Quarry', 'extraction_mining', 'Precision basalt cutter', 2, '2x2', 'yield_aura', 'deep_vein_tap', 280, 9.6, -8, 9, 0, 'ferrite'],
  ['spec_cryo_salt_dredge', 'Cryo-Salt Brine Dredge', 'extraction_mining', 'Frozen mineral harvester', 3, '2x2', 'yield_aura', 'hydro_synergy', 510, 14.8, -10, 6, 6, 'cryo_salt'],
  ['spec_seismic_extractor', 'Resonance Core Siphon', 'extraction_mining', 'Acoustic deep-ore rig', 3, '2x2', 'yield_aura', 'overclock_ready', 640, 18.4, -12, 12, 0, 'copper'],
  // refining_metallurgy (3)
  ['spec_vacuum_smelter', 'Vacuum Arc Smelter', 'refining_metallurgy', 'Pure titanium-alloy kiln', 2, '2x2', 'speed_pulse', 'zero_waste', 290, 10.2, -9, 11, 0, 'alloy'],
  ['spec_catalytic_cracker', 'Catalytic Carbon Cracker', 'refining_metallurgy', 'High-yield polymer refiner', 3, '2x1', 'craft_crit', 'zero_waste', 530, 15.8, -10, 10, 0, 'carbon'],
  ['spec_plasma_purifier', 'Plasma Slag Purifier', 'refining_metallurgy', 'Zero-waste ore recycler', 3, '2x2', 'yield_aura', 'overclock_ready', 660, 19.2, -13, 14, 0, 'silicate'],
  // precision_manufacturing (3)
  ['spec_optics_lathe', 'Laser Optics Lathe', 'precision_manufacturing', 'Mirror and lens mill', 2, '2x1', 'craft_crit', 'solar_tuned', 310, 10.8, -8, 7, 0, 'silicate'],
  ['spec_servo_assembler', 'Autonomous Servo Line', 'precision_manufacturing', 'Drone chassis factory', 3, '2x2', 'speed_pulse', 'drone_bay', 580, 17.4, -12, 11, 0, 'alloy'],
  ['spec_quantum_etcher', 'Quantum Wafer Fab', 'precision_manufacturing', 'Telemetry processor lab', 4, '2x2', 'craft_crit', 'paragon_conduit', 890, 24.5, -16, 13, 0, 'alloy'],
  // logistics_transit (3)
  ['spec_maglev_depot', 'Maglev Freight Station', 'logistics_transit', 'High-speed rail depot', 2, '2x2', 'speed_pulse', 'modular_stack', 240, 8.2, -5, 3, 0],
  ['spec_automated_silo', 'Smart Sorting Silo', 'logistics_transit', 'Auto-routed bulk vault', 2, '2x1', 'yield_aura', 'modular_stack', 320, 9.8, -4, 2, 0],
  ['spec_pneumatic_tube', 'Pneumatic Conduit Hub', 'logistics_transit', 'Pressurized express relay', 3, '2x2', 'bandwidth_mesh', 'overclock_ready', 550, 15.2, -6, 3, 0],
  // starports_fleets (3)
  ['spec_courier_hangar', 'Courier Wing Hangar', 'starports_fleets', 'Fast fleet dispatch bay', 2, '2x2', 'speed_pulse', 'drone_bay', 340, 11.4, -8, 5, 0],
  ['spec_fuel_gantry', 'Cryo-Fuel Launch Gantry', 'starports_fleets', 'Sprint thruster refueler', 3, '2x2', 'gravity_stabilize', 'overclock_ready', 620, 18.0, -10, 6, 10],
  ['spec_repair_cradle', 'Starship Repair Cradle', 'starports_fleets', 'Automated hull drydock', 3, '2x2', 'shield_link', 'drone_bay', 700, 19.6, -11, 6, 0],
  // agriculture_bio (3)
  ['spec_mycelial_vat', 'Mycelial Protein Vault', 'agriculture_bio', 'Dark-cycle bio-cultivator', 2, '2x1', 'bio_regen', 'night_bloom', 230, 8.0, -4, 1, 4, 'biogel'],
  ['spec_canopy_orchard', 'Vertical Citrus Orchard', 'agriculture_bio', 'Stacked sunlit greenhouse', 3, '2x2', 'morale_glow', 'solar_tuned', 460, 13.6, -5, 1, 8, 'biogel'],
  ['spec_seed_gene_bank', 'Planetary Seed Vault', 'agriculture_bio', 'Biome flora preservative', 3, '2x2', 'bio_regen', 'self_cooling', 570, 16.0, -6, 0, 12, 'biogel'],
  // aquatic_marine (3)
  ['spec_tidal_turbine', 'Tidal Current Turbine', 'aquatic_marine', 'Submerged hydro generator', 2, '2x1', 'power_boost', 'hydro_synergy', 270, 9.0, 28, 0, 18],
  ['spec_desalination_deck', 'Osmosis Desalinator', 'aquatic_marine', 'Pure coolant water plant', 3, '2x2', 'cool_zone', 'hydro_synergy', 490, 14.2, -6, 0, 56],
  ['spec_bathy_research_pier', 'Bathysphere Launch Pier', 'aquatic_marine', 'Deep-sea probe dock', 3, '2x2', 'bandwidth_mesh', 'hydro_synergy', 610, 16.8, -7, 2, 22],
  // research_observatories (3)
  ['spec_dna_sequencer', 'Xenobiology Sequencer', 'research_observatories', 'Fauna genetics analyzer', 2, '2x2', 'bio_regen', 'paragon_conduit', 310, 10.6, -7, 4, 2],
  ['spec_radio_telescope', 'Deep-Sky Radio Dish', 'research_observatories', 'Galactic signal listener', 3, '2x2', 'bandwidth_mesh', 'storm_hardened', 580, 16.8, -9, 5, 0],
  ['spec_particle_loop', 'Micro-Particle Collider', 'research_observatories', 'High-energy physics ring', 4, '3x3', 'craft_crit', 'overclock_ready', 920, 26.2, -18, 16, 0],
  // defense_bastions (3)
  ['spec_flak_battery', 'Orbital Flak Battery', 'defense_bastions', 'Meteor shower interceptor', 2, '2x1', 'shield_link', 'storm_hardened', 290, 9.2, -7, 6, 0],
  ['spec_radar_spire', 'Early-Warning Radar Spire', 'defense_bastions', 'Long-range threat scanner', 3, '1x2', 'bandwidth_mesh', 'storm_hardened', 480, 13.5, -6, 4, 0],
  ['spec_bunker_redoubt', 'Armored Garrison Redoubt', 'defense_bastions', 'Hardened district bastion', 3, '2x2', 'hazard_ward', 'storm_hardened', 630, 17.6, -8, 4, 8],
  // weather_shields (3)
  ['spec_ion_projector', 'Ion Barrier Projector', 'weather_shields', 'Localized storm dome', 2, '2x2', 'hazard_ward', 'storm_hardened', 300, 9.8, -9, 3, 12],
  ['spec_cloud_condenser', 'Aerosol Cloud Condenser', 'weather_shields', 'Atmospheric rain harvester', 3, '2x1', 'cool_zone', 'hydro_synergy', 510, 14.4, -7, 0, 38],
  ['spec_static_harvester', 'Tempest Arc Harvester', 'weather_shields', 'Converts lightning to power', 3, '2x2', 'power_boost', 'storm_hardened', 650, 18.2, 46, 4, 14],
  // commerce_markets (3)
  ['spec_caravan_arcade', 'Caravan Merchant Arcade', 'commerce_markets', 'Covered settler market', 2, '2x2', 'trade_margin', 'citizen_magnet', 260, 9.4, -4, 2, 0],
  ['spec_commodity_clearing', 'Off-World Clearing Desk', 'commerce_markets', 'Automated export broker', 3, '2x1', 'trade_margin', 'overclock_ready', 540, 16.4, -6, 3, 0],
  ['spec_bullion_depository', 'Credit Bullion Vault', 'commerce_markets', 'High-security reserve bank', 3, '2x2', 'shield_link', 'citizen_magnet', 680, 20.0, -7, 3, 0],
  // digital_studios (3)
  ['spec_acoustic_stage', 'Bio-Acoustic Sound Stage', 'digital_studios', 'Species vocal archive lab', 2, '2x1', 'morale_glow', 'citizen_magnet', 270, 9.2, -5, 3, 0],
  ['spec_voxel_foundry', 'Holo-Blueprint Studio', 'digital_studios', '3D architecture simulator', 3, '2x2', 'craft_crit', 'overclock_ready', 520, 15.8, -8, 5, 0],
  ['spec_broadcast_spire', 'Colony Broadcast Spire', 'digital_studios', 'Planetary culture uplink', 3, '1x2', 'bandwidth_mesh', 'citizen_magnet', 610, 17.8, -9, 5, 0],
  // culture_plazas (3)
  ['spec_amphitheater_bowl', 'Starlight Amphitheater', 'culture_plazas', 'Open-air civic concert bowl', 2, '2x2', 'morale_glow', 'night_bloom', 280, 9.6, -3, 0, 8],
  ['spec_tea_pergola', 'Botanical Tea Pavilion', 'culture_plazas', 'Restorative garden house', 2, '2x1', 'bio_regen', 'citizen_magnet', 340, 11.0, -2, 0, 10],
  ['spec_sculpture_walk', 'Kinetic Sculpture Mall', 'culture_plazas', 'Wind-lit art promenade', 3, '2x2', 'morale_glow', 'solar_tuned', 560, 16.6, -2, 0, 12],
  // monoliths_relics (3)
  ['spec_echo_obelisk', 'Harmonic Echo Obelisk', 'monoliths_relics', 'Resonance tuning pillar', 2, '1x1', 'gravity_stabilize', 'paragon_conduit', 350, 11.8, 6, 0, 6],
  ['spec_glyph_stele', 'Ancient Glyph Archive', 'monoliths_relics', 'Portal cipher repository', 3, '2x2', 'bandwidth_mesh', 'paragon_conduit', 640, 19.0, 8, 0, 8],
  ['spec_solstice_dial', 'Solstice Alignment Dial', 'monoliths_relics', 'Celestial ritual sundial', 3, '2x2', 'power_boost', 'solar_tuned', 720, 21.4, 24, 0, 10],
  // specialist_guilds (3)
  ['spec_pathfinder_chapter', 'Pathfinder Scout Chapter', 'specialist_guilds', 'Explorer vehicle depot', 2, '2x2', 'speed_pulse', 'drone_bay', 290, 10.0, -5, 2, 0],
  ['spec_alchemist_house', 'Cryo-Alchemist House', 'specialist_guilds', 'Thermal specialist guild', 3, '2x2', 'cool_zone', 'self_cooling', 550, 16.2, -6, 0, 42],
  ['spec_navigator_academy', 'Orbital Navigator Academy', 'specialist_guilds', 'Fleet commander school', 3, '2x2', 'gravity_stabilize', 'citizen_magnet', 670, 19.4, -7, 3, 4],
  // grand_wonders (3)
  ['spec_founders_arch', 'Founders Triumph Arch', 'grand_wonders', 'Early monumental gateway', 3, '2x2', 'morale_glow', 'citizen_magnet', 840, 24.0, 10, 0, 14],
  ['spec_starlight_sundial', 'Aurelian Sundial Plaza', 'grand_wonders', 'Radiant milestone monument', 3, '2x2', 'power_boost', 'solar_tuned', 960, 27.5, 32, 0, 12],
  ['spec_harmony_belltower', 'Resonance Chime Tower', 'grand_wonders', 'Colony-wide harmony spire', 4, '2x2', 'morale_glow', 'paragon_conduit', 1280, 34.0, 14, 0, 20],
];

/**
 * 100 GRAND MONUMENTS & WORLD WONDERS (Exact count = 100 uniquely named capstones)
 */
const WONDER_TUPLES: readonly TierATuple[] = [
  ['wonder_archive_lighthouse', 'Archive Lighthouse', 'grand_wonders', 'Beacon of planetary knowledge', 5, '3x3', 'bandwidth_mesh', 'paragon_conduit', 3200, 84, 30, 0, 28],
  ['wonder_synthesis_forge', 'Synthesis Forge', 'refining_metallurgy', 'Zero-loss matter converter', 5, '3x3', 'craft_crit', 'zero_waste', 3400, 88, -20, 18, 0, 'alloy'],
  ['wonder_orbital_space_elevator', 'Orbital Space Elevator', 'starports_fleets', 'Tethered sky-to-orbit lift', 5, '3x3', 'gravity_stabilize', 'overclock_ready', 4800, 124, -30, 12, 20],
  ['wonder_aether_arboretum', 'Aether Arboretum', 'agriculture_bio', 'Glass cathedral of living flora', 5, '3x3', 'bio_regen', 'night_bloom', 3100, 80, 10, 0, 42, 'biogel'],
  ['wonder_chrono_observatory', 'Chrono Observatory', 'research_observatories', 'Deep-time cosmic telescope', 5, '3x3', 'bandwidth_mesh', 'paragon_conduit', 3600, 94, -14, 6, 16],
  ['wonder_sovereign_spire', 'Sovereign Spire', 'civic_core', 'Apex seat of planetary charters', 5, '3x3', 'morale_glow', 'citizen_magnet', 4200, 110, 36, 0, 32],
  ['wonder_abyssal_trench_vault', 'Abyssal Trench Vault', 'aquatic_marine', 'Deep-ocean cooling sanctuary', 5, '3x3', 'cool_zone', 'hydro_synergy', 3300, 86, 40, 0, 180],
  ['wonder_dyson_heliostat_ring', 'Helios Crown Ring', 'energy_grids', 'Focused starlight power halo', 5, '3x3', 'power_boost', 'solar_tuned', 3900, 102, 260, 16, 0],
  ['wonder_absolute_zero_cathedral', 'Kelvin Cathedral', 'thermal_cryo', 'Supercooled atmospheric spire', 5, '3x3', 'cool_zone', 'self_cooling', 3500, 90, -18, 0, 240],
  ['wonder_planetary_mantle_tap', 'Worldcore Mantle Tap', 'extraction_mining', 'Sub-crust mineral monolith', 5, '3x3', 'yield_aura', 'deep_vein_tap', 3700, 96, -24, 24, 0, 'ferrite'],
  ['wonder_celestial_citadel', 'Celestial Citadel', 'grand_wonders', 'Gilded skyward colony crown', 5, '3x3', 'morale_glow', 'paragon_conduit', 4600, 118, 44, 0, 38],
  ['wonder_meridian_colossus', 'Meridian Colossus', 'grand_wonders', 'Monumental star-guided guardian', 5, '3x3', 'shield_link', 'storm_hardened', 4100, 106, 28, 0, 30],
  ['wonder_veridian_hanging_gardens', 'Veridian Hanging Gardens', 'culture_plazas', 'Terraced paradise of waterfalls', 5, '3x3', 'morale_glow', 'hydro_synergy', 3450, 92, 8, 0, 48],
  ['wonder_astral_orrery', 'Grand Astral Orrery', 'monoliths_relics', 'Rotating celestial map chamber', 5, '3x3', 'gravity_stabilize', 'paragon_conduit', 3850, 100, 24, 0, 22],
  ['wonder_starlight_bazaar', 'Starlight Grand Bazaar', 'commerce_markets', 'Cross-galaxy mercantile palace', 5, '3x3', 'trade_margin', 'citizen_magnet', 3550, 95, -10, 6, 10],
  ['wonder_quantum_atelier', 'Infinity Synth Conservatory', 'digital_studios', 'Living holographic wonder hall', 5, '3x3', 'craft_crit', 'overclock_ready', 3350, 88, -12, 8, 12],
  ['wonder_tempest_crown', 'Tempest Tamer Crown', 'weather_shields', 'Planetary storm-calming halo', 5, '3x3', 'hazard_ward', 'storm_hardened', 3750, 98, 22, 0, 90],
  ['wonder_aegis_fortress', 'Aegis Bastion Monolith', 'defense_bastions', 'Orbital meteor defense citadel', 5, '3x3', 'shield_link', 'storm_hardened', 3650, 94, -14, 10, 20],
  ['wonder_hyperloop_rotunda', 'Continental Rail Rotunda', 'logistics_transit', 'Zero-friction world hub', 5, '3x3', 'speed_pulse', 'modular_stack', 3250, 85, -10, 6, 10],
  ['wonder_masterwork_pantheon', 'Pantheon of Artisans', 'specialist_guilds', 'Hall of supreme craft mastery', 5, '3x3', 'craft_crit', 'citizen_magnet', 3450, 91, 12, 0, 16],
  ['wonder_solstice_sanctuary', 'Solstice Sanctuary', 'housing_habitats', 'Utopian glass arcology dome', 5, '3x3', 'bio_regen', 'citizen_magnet', 3300, 86, 6, 0, 34],
  ['wonder_precision_loom', 'Nano-Lattice Basilica', 'precision_manufacturing', 'Molecular assembly cathedral', 5, '3x3', 'craft_crit', 'zero_waste', 3800, 99, -18, 14, 0, 'alloy'],
  ['wonder_opal_lighthouse', 'Opal Horizon Beacon', 'grand_wonders', 'Iridescent coastal guide spire', 5, '3x3', 'bandwidth_mesh', 'solar_tuned', 3150, 82, 26, 0, 20],
  ['wonder_aurora_prism', 'Aurora Refraction Prism', 'grand_wonders', 'Splits polar light into energy', 5, '3x3', 'power_boost', 'night_bloom', 3600, 94, 190, 0, 26],
  ['wonder_echo_colosseum', 'Harmonic Echo Colosseum', 'culture_plazas', 'Acoustic festival amphitheater', 5, '3x3', 'morale_glow', 'citizen_magnet', 3200, 84, 4, 0, 22],
  ['wonder_crystal_aqueduct', 'Crystal Aqueduct Crown', 'aquatic_marine', 'Elevated luminous canal arches', 5, '3x3', 'cool_zone', 'hydro_synergy', 3400, 89, 20, 0, 130],
  ['wonder_starforge_anvil', 'Stellar Core Anvil', 'refining_metallurgy', 'Magnetic levitation forge', 5, '3x3', 'speed_pulse', 'overclock_ready', 3950, 104, -22, 20, 0, 'alloy'],
  ['wonder_zenith_library', 'Zenith Codex Library', 'research_observatories', 'Immortal archive of worlds', 5, '3x3', 'bandwidth_mesh', 'paragon_conduit', 3700, 96, 8, 0, 18],
  ['wonder_zephyr_skyport', 'Zephyr Cloud Skyport', 'starports_fleets', 'High-altitude cruiser harbor', 5, '3x3', 'gravity_stabilize', 'drone_bay', 4150, 108, -16, 10, 16],
  ['wonder_lumen_conservatory', 'Lumen Spore Conservatory', 'agriculture_bio', 'Bioluminescent rainforest dome', 5, '3x3', 'bio_regen', 'night_bloom', 3180, 83, 6, 0, 36, 'biogel'],
  ['wonder_obsidian_gate', 'Obsidian Star Gate', 'monoliths_relics', 'Ancient portal resonance arch', 5, '3x3', 'gravity_stabilize', 'paragon_conduit', 4400, 114, 34, 0, 26],
  ['wonder_aurelian_forum', 'Aurelian Charter Forum', 'civic_core', 'Golden colonnade of governance', 5, '3x3', 'morale_glow', 'citizen_magnet', 3500, 92, 18, 0, 24],
  ['wonder_glacier_monolith', 'Glacier Heart Monolith', 'thermal_cryo', 'Perpetual frost stabilizer', 5, '3x3', 'cool_zone', 'self_cooling', 3620, 94, -14, 0, 210],
  ['wonder_basalt_ziggurat', 'Basalt Quarry Ziggurat', 'extraction_mining', 'Stepped mineral pyramid', 5, '3x3', 'yield_aura', 'deep_vein_tap', 3480, 91, -18, 16, 0, 'copper'],
  ['wonder_corona_spire', 'Corona Plasma Spire', 'energy_grids', 'Magnetically bottled sun core', 5, '3x3', 'power_boost', 'overclock_ready', 4250, 112, 290, 22, 0],
  ['wonder_skybridge_arch', 'Horizon Skybridge Arch', 'logistics_transit', 'Sweeping transit suspension span', 5, '3x3', 'speed_pulse', 'modular_stack', 3320, 87, 0, 4, 10],
  ['wonder_emerald_dome', 'Emerald Canopy Arcology', 'housing_habitats', 'Self-sustaining forest city', 5, '3x3', 'bio_regen', 'solar_tuned', 3580, 93, 14, 0, 38],
  ['wonder_sentinel_bastion', 'Star-Watch Citadel', 'defense_bastions', 'Orbital laser defense keep', 5, '3x3', 'shield_link', 'storm_hardened', 3820, 99, -16, 12, 14],
  ['wonder_nimbus_halo', 'Nimbus Weather Halo', 'weather_shields', 'Floating electrostatic ring', 5, '3x3', 'hazard_ward', 'storm_hardened', 3680, 95, 16, 0, 72],
  ['wonder_emporium_rotunda', 'Galactic Emporium Dome', 'commerce_markets', 'Vaulted hall of free trade', 5, '3x3', 'trade_margin', 'citizen_magnet', 3640, 95, -8, 6, 12],
  ['wonder_symphony_hall', 'Harmonic Synth Basilica', 'digital_studios', 'Resonant sound-light palace', 5, '3x3', 'morale_glow', 'night_bloom', 3280, 86, -6, 4, 14],
  ['wonder_lotus_plaza', 'Crystal Lotus Plaza', 'culture_plazas', 'Reflective civic water court', 5, '3x3', 'morale_glow', 'hydro_synergy', 3220, 85, 6, 0, 32],
  ['wonder_navigator_hall', 'Star-Chart Guild Citadel', 'specialist_guilds', 'Hall of master wayfinders', 5, '3x3', 'bandwidth_mesh', 'paragon_conduit', 3520, 92, 10, 0, 16],
  ['wonder_vector_cathedral', 'Vector Precision Hall', 'precision_manufacturing', 'Zero-tolerance optic foundry', 5, '3x3', 'craft_crit', 'overclock_ready', 3760, 98, -16, 12, 0, 'silicate'],
  ['wonder_eternity_obelisk', 'Eternity Resonance Pillar', 'grand_wonders', 'Singing quartz tower of ages', 5, '3x3', 'morale_glow', 'paragon_conduit', 4350, 113, 32, 0, 30],
  ['wonder_titan_dock', 'Titan Freight Drydock', 'starports_fleets', 'Colossal orbital shipwright bay', 5, '3x3', 'gravity_stabilize', 'drone_bay', 4050, 106, -18, 12, 12],
  ['wonder_pelagic_spire', 'Pelagic Mirror Spire', 'aquatic_marine', 'Tidal resonance lighthouse', 5, '3x3', 'cool_zone', 'hydro_synergy', 3360, 88, 36, 0, 118],
  ['wonder_kepler_ring', 'Parallax Astrolabe Ring', 'research_observatories', 'Precision gravitational array', 5, '3x3', 'bandwidth_mesh', 'solar_tuned', 3880, 101, -10, 6, 14],
  ['wonder_mythic_menhir', 'Celestial Menhir Circle', 'monoliths_relics', 'Ring of hovering star-stones', 5, '3x3', 'gravity_stabilize', 'paragon_conduit', 3920, 102, 28, 0, 24],
  ['wonder_solar_lotus', 'Solaris Blossom Reactor', 'energy_grids', 'Petal-mirror solar collector', 5, '3x3', 'power_boost', 'solar_tuned', 3780, 99, 240, 12, 0],
  ['wonder_frost_sanctum', 'Subzero Crystal Sanctum', 'thermal_cryo', 'Geodesic cryo-mist palace', 5, '3x3', 'cool_zone', 'self_cooling', 3540, 92, -12, 0, 195],
  ['wonder_deep_lode_spire', 'Bedrock Crown Derrick', 'extraction_mining', 'Automated abyssal ore spire', 5, '3x3', 'yield_aura', 'deep_vein_tap', 3660, 95, -20, 18, 0, 'cryo_salt'],
  ['wonder_crucible_monolith', 'Pyro-Catalyst Monolith', 'refining_metallurgy', 'Clean plasma refinery tower', 5, '3x3', 'speed_pulse', 'zero_waste', 3720, 97, -18, 16, 0, 'carbon'],
  ['wonder_harmony_pavilion', 'Pavilion of Quiet Stars', 'culture_plazas', 'Tranquil twilight meditation hall', 5, '3x3', 'morale_glow', 'night_bloom', 3160, 82, 4, 0, 28],
  ['wonder_civic_rotunda', 'Concord World Rotunda', 'civic_core', 'Grand assembly of colonists', 5, '3x3', 'bandwidth_mesh', 'citizen_magnet', 3620, 94, 20, 0, 22],
  ['wonder_terrace_citadel', 'Cloud-Crest Arcology', 'housing_habitats', 'Towering terraced living spire', 5, '3x3', 'bio_regen', 'citizen_magnet', 3460, 90, 8, 0, 30],
  ['wonder_conveyor_nexus', 'Express Orbital Causeway', 'logistics_transit', 'Elevated maglev cloverleaf', 5, '3x3', 'speed_pulse', 'modular_stack', 3380, 88, -6, 4, 8],
  ['wonder_botanic_spire', 'Canopy Spire Conservatory', 'agriculture_bio', 'Vertical cloud-forest tower', 5, '3x3', 'bio_regen', 'hydro_synergy', 3420, 89, 10, 0, 44, 'biogel'],
  ['wonder_ion_citadel', 'Ion Canopy Citadel', 'weather_shields', 'Atmospheric shield cathedral', 5, '3x3', 'hazard_ward', 'storm_hardened', 3740, 97, 18, 0, 68],
  ['wonder_iron_watch', 'Ironclad Horizon Keep', 'defense_bastions', 'Hardened planetary watchtower', 5, '3x3', 'shield_link', 'storm_hardened', 3590, 93, -12, 8, 16],
  ['wonder_guild_observatory', 'Archivist Guild Tower', 'specialist_guilds', 'Citadel of master scholars', 5, '3x3', 'craft_crit', 'paragon_conduit', 3560, 93, 12, 0, 18],
  ['wonder_mercantile_arch', 'Golden Charter Arcade', 'commerce_markets', 'Sky-lit exchange colonnade', 5, '3x3', 'trade_margin', 'citizen_magnet', 3510, 91, -6, 4, 10],
  ['wonder_holo_dome', 'Chroma Mirror Rotunda', 'digital_studios', 'Omnidirectional cinema dome', 5, '3x3', 'bandwidth_mesh', 'overclock_ready', 3340, 87, -10, 6, 12],
  ['wonder_nano_crown', 'Micron Spire Fab', 'precision_manufacturing', 'Automated crystal weaver', 5, '3x3', 'craft_crit', 'zero_waste', 3840, 100, -16, 12, 0, 'alloy'],
  ['wonder_prime_lighthouse', 'Prime Horizon Lighthouse', 'grand_wonders', 'Guiding star of the sector', 5, '3x3', 'morale_glow', 'solar_tuned', 4180, 109, 36, 0, 26],
  ['wonder_infinite_arch', 'Infinite Portal Archway', 'grand_wonders', 'Monument to quintillion worlds', 5, '3x3', 'gravity_stabilize', 'paragon_conduit', 4720, 122, 42, 0, 34],
  ['wonder_stellar_crown', 'Stellar Resonance Crown', 'grand_wonders', 'Levitating paragon diadem', 5, '3x3', 'power_boost', 'paragon_conduit', 4950, 128, 220, 0, 40],
  ['wonder_radiant_spire', 'Radiant Dawn Obelisk', 'grand_wonders', 'Solar-charged crystal needle', 5, '3x3', 'power_boost', 'solar_tuned', 4020, 105, 195, 0, 24],
  ['wonder_mythic_sanctuary', 'Sanctuary of First Light', 'grand_wonders', 'Peaceful reflective monument', 5, '3x3', 'morale_glow', 'night_bloom', 3890, 101, 20, 0, 36],
  ['wonder_apex_citadel', 'Apex Paragon Citadel', 'grand_wonders', 'Crowning monument of Sim Sim', 5, '3x3', 'morale_glow', 'paragon_conduit', 5200, 136, 60, 0, 48],
  ['wonder_tidal_cathedral', 'Tidal Resonance Vault', 'aquatic_marine', 'Hydro-acoustic power palace', 5, '3x3', 'power_boost', 'hydro_synergy', 3490, 91, 140, 0, 95],
  ['wonder_nebula_dome', 'Nebula Optics Pavilion', 'research_observatories', 'Multi-mirror starlight dome', 5, '3x3', 'bandwidth_mesh', 'night_bloom', 3710, 96, -8, 4, 18],
  ['wonder_vesper_shrine', 'Vesper Starlight Altar', 'monoliths_relics', 'Twilight harmonic monolith', 5, '3x3', 'morale_glow', 'paragon_conduit', 3810, 99, 22, 0, 24],
  ['wonder_apogee_gantry', 'Apogee Slipstream Spire', 'starports_fleets', 'Interstellar launch tower', 5, '3x3', 'gravity_stabilize', 'overclock_ready', 4280, 111, -18, 12, 16],
  ['wonder_kinetic_dynamo', 'Kinetic Gravity Dynamo', 'energy_grids', 'Flywheel megawatt cathedral', 5, '3x3', 'power_boost', 'overclock_ready', 3980, 104, 250, 14, 0],
  ['wonder_rime_needle', 'Rime-Spire Heat Sink', 'thermal_cryo', 'Ultra-tall frost tower', 5, '3x3', 'cool_zone', 'self_cooling', 3570, 93, -12, 0, 205],
  ['wonder_strata_monument', 'Strata Core Colossus', 'extraction_mining', 'Deep-earth seismic extractor', 5, '3x3', 'yield_aura', 'deep_vein_tap', 3690, 96, -18, 16, 0, 'silicate'],
  ['wonder_bessemer_dome', 'Tempered Crucible Dome', 'refining_metallurgy', 'Grand zero-slag refinery', 5, '3x3', 'speed_pulse', 'zero_waste', 3730, 97, -16, 14, 0, 'ferrite'],
  ['wonder_servo_palace', 'Kinematic Assembly Spire', 'precision_manufacturing', 'Robotic precision tower', 5, '3x3', 'craft_crit', 'drone_bay', 3860, 100, -16, 12, 0, 'copper'],
  ['wonder_freight_crown', 'Gantry Sky-Rail Crown', 'logistics_transit', 'Multi-tier freight interchange', 5, '3x3', 'speed_pulse', 'drone_bay', 3410, 89, -8, 4, 10],
  ['wonder_haven_tower', 'Haven Atrium Arcology', 'housing_habitats', 'Sunlit multi-tier sanctuary', 5, '3x3', 'bio_regen', 'citizen_magnet', 3530, 92, 10, 0, 32],
  ['wonder_sylvan_vault', 'Sylvan Seed Cathedral', 'agriculture_bio', 'Living biome seed archive', 5, '3x3', 'bio_regen', 'night_bloom', 3390, 88, 8, 0, 40, 'biogel'],
  ['wonder_cyclone_ward', 'Cyclone Calm Tower', 'weather_shields', 'Barometric stabilizer spire', 5, '3x3', 'hazard_ward', 'storm_hardened', 3670, 95, 14, 0, 64],
  ['wonder_phalanx_keep', 'Phalanx Shield Keep', 'defense_bastions', 'Perimeter defense monument', 5, '3x3', 'shield_link', 'storm_hardened', 3610, 94, -12, 8, 14],
  ['wonder_venture_exchange', 'Venture Star Exchange', 'commerce_markets', 'Planetary credit clearing tower', 5, '3x3', 'trade_margin', 'overclock_ready', 3580, 93, -8, 4, 10],
  ['wonder_pixel_lighthouse', 'Signal Wave Conservatory', 'digital_studios', 'Acoustic-visual arts spire', 5, '3x3', 'morale_glow', 'citizen_magnet', 3310, 86, -6, 4, 14],
  ['wonder_festival_pavilion', 'Grand Festival Rotunda', 'culture_plazas', 'Radiant celebration square', 5, '3x3', 'morale_glow', 'citizen_magnet', 3260, 85, 4, 0, 26],
  ['wonder_warden_citadel', 'Warden Guild Citadel', 'specialist_guilds', 'Academy of planetary masters', 5, '3x3', 'shield_link', 'citizen_magnet', 3540, 92, 10, 0, 18],
  ['wonder_charter_palace', 'Keystone Charter Palace', 'civic_core', 'Monumental hall of pioneers', 5, '3x3', 'bandwidth_mesh', 'citizen_magnet', 3680, 96, 22, 0, 24],
  ['wonder_astral_beacon', 'Astral Horizon Beacon', 'grand_wonders', 'Luminous interstellar lighthouse', 5, '3x3', 'bandwidth_mesh', 'paragon_conduit', 4320, 112, 34, 0, 28],
  ['wonder_imperial_sun_arch', 'Aurelian Sun Arch', 'grand_wonders', 'Golden gateway of dawn', 5, '3x3', 'power_boost', 'solar_tuned', 4120, 107, 180, 0, 24],
  ['wonder_world_tree_dome', 'World-Tree Bio Spire', 'grand_wonders', 'Towering glass arboretum', 5, '3x3', 'bio_regen', 'night_bloom', 4460, 116, 24, 0, 62, 'biogel'],
  ['wonder_chrono_pillar', 'Chrono Echo Pillar', 'grand_wonders', 'Time-calibrated paragon spire', 5, '3x3', 'speed_pulse', 'paragon_conduit', 4520, 117, 28, 0, 30],
  ['wonder_oceanic_crown', 'Oceanic Mirror Crown', 'grand_wonders', 'Floating hydro-crystal halo', 5, '3x3', 'cool_zone', 'hydro_synergy', 4080, 106, 40, 0, 160],
  ['wonder_starlight_colossus', 'Starlight Wayfarer Colossus', 'grand_wonders', 'Monument to cosmic voyagers', 5, '3x3', 'morale_glow', 'paragon_conduit', 4680, 121, 38, 0, 34],
  ['wonder_prism_citadel', 'Iridescent Prism Citadel', 'grand_wonders', 'Refractive crystal stronghold', 5, '3x3', 'shield_link', 'paragon_conduit', 4420, 115, 30, 0, 32],
  ['wonder_harmony_nexus', 'Universal Harmony Nexus', 'grand_wonders', 'Unifies all 12 colony auras', 5, '3x3', 'morale_glow', 'paragon_conduit', 4880, 126, 48, 0, 42],
  ['wonder_zenith_crown', 'Zenith Star-Crown', 'grand_wonders', 'Floating crystalline observatory', 5, '3x3', 'bandwidth_mesh', 'paragon_conduit', 4760, 123, 36, 0, 36],
  ['wonder_eternal_hearth', 'Eternal Colony Hearth', 'grand_wonders', 'Warm timeless heart of home', 5, '3x3', 'bio_regen', 'citizen_magnet', 4580, 119, 32, 0, 44],
  ['wonder_paragon_monolith', 'First Paragon Monolith', 'grand_wonders', 'Ultimate capstone of Sim Sim', 5, '3x3', 'gravity_stabilize', 'paragon_conduit', 5400, 142, 72, 0, 56],
];

export const TIER_A_CATALOG: readonly CatalogEntry[] = [
  ...STARTER_TUPLES.map((t, idx) => hydrateTierATuple(t, 'starter', idx)),
  ...FLAGSHIP_TUPLES.map((t, idx) => hydrateTierATuple(t, 'flagship', 40 + idx)),
  ...SPECIALIST_TUPLES.map((t, idx) => hydrateTierATuple(t, 'specialist', 60 + idx)),
  ...WONDER_TUPLES.map((t, idx) => hydrateTierATuple(t, 'wonder', 120 + idx)),
];

export const PHASE1_STARTER_IDS = [
  'base_core',
  'solar_array',
  'portable_refiner',
  'cryo_tower',
  'habitat_dome',
  'relay_beacon',
] as const;
