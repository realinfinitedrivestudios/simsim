export type MaterialTier = 1 | 2 | 3 | 4 | 5 | 6;

export interface MaterialDef {
  id: string;
  name: string;
  tier: MaterialTier;
  baseValue: number;
  colorHex: string;
  sourceHint: string;
}

type MaterialTuple = readonly [
  id: string,
  name: string,
  baseValue: number,
  colorHex: string,
  sourceHint: string,
];

export const MATERIAL_ALIASES: Readonly<Record<string, string>> = {
  ferrite: 'ferrite_dust',
};

export function normalizeMaterialId(id: string): string {
  const trimmed = id.trim().toLowerCase();
  return MATERIAL_ALIASES[trimmed] ?? trimmed;
}

export function mergeMaterialRecord(
  raw: Record<string, number> | undefined | null,
): Record<string, number> {
  const merged: Record<string, number> = {};
  if (!raw) return merged;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    const canon = normalizeMaterialId(k);
    merged[canon] = (merged[canon] ?? 0) + v;
  }
  return merged;
}

// Tier 1: 24 Raw Planetary Elements (matching Phase 2 archetypes.ts native veins 1:1)
const TIER_1_RAW: readonly MaterialTuple[] = [
  ['carbon', 'Carbon', 6, '#ef4444', 'Harvest planetary flora'],
  ['ferrite_dust', 'Ferrite dust', 6, '#94a3b8', 'Mine boulders and outcrops'],
  ['silicate', 'Silicate', 7, '#cbd5e1', 'Excavate terrain ridges'],
  ['sodium', 'Sodium', 9, '#facc15', 'Harvest yellow meadow flora'],
  ['oxygen', 'Oxygen', 8, '#f87171', 'Collect crimson spore blooms'],
  ['di_hydrogen', 'Di-hydrogen', 10, '#38bdf8', 'Mine blue surface crystal clusters'],
  ['copper', 'Copper', 14, '#f97316', 'Mine starter Lush Meadow veins'],
  ['cadmium', 'Cadmium', 22, '#fb7185', 'Mine Volcanic or Ashfall worlds'],
  ['emeril', 'Emeril', 28, '#34d399', 'Mine Fungal or Lush worlds'],
  ['indium', 'Indium', 36, '#60a5fa', 'Mine Twilight or Stormworld veins'],
  ['cobalt', 'Cobalt', 18, '#3b82f6', 'Mine cave & basin crystal veins'],
  ['pure_quartz', 'Pure quartz', 20, '#e2e8f0', 'Mine Crystalline Spire planets'],
  ['basalt_ore', 'Basalt ore', 16, '#64748b', 'Mine Scorched Volcanic crusts'],
  ['cryo_ice', 'Cryo ice', 15, '#67e8f9', 'Mine Glacial Tundra shelves'],
  ['sulfur_gas', 'Sulfur gas', 19, '#eab308', 'Extract from Toxic Swamp vents'],
  ['bio_resin', 'Bio resin', 17, '#10b981', 'Tap Biotic Canopy groves'],
  ['phosphor', 'Phosphor', 21, '#f59e0b', 'Mine Arid Dune basins'],
  ['uranium', 'Uranium', 26, '#a3e635', 'Mine Irradiated Wastelands'],
  ['magnetite', 'Magnetite', 23, '#818cf8', 'Mine Shattered Basin ridges'],
  ['amber_sap', 'Amber sap', 24, '#d97706', 'Tap ancient meadow canopy'],
  ['deep_kelp', 'Deep kelp', 25, '#14b8a6', 'Harvest underwater with Nautilon'],
  ['void_dust', 'Void dust', 34, '#a855f7', 'Mine Obsidian Void rifts'],
  ['star_salt', 'Star salt', 29, '#f472b6', 'Mine Tidal Archipelago flats'],
  ['geothermal_core', 'Geothermal core', 32, '#fb923c', 'Tap deep volcanic fissures'],
];

// Tier 2: 24 Refined Alloys & Compounds
const TIER_2_REFINED: readonly MaterialTuple[] = [
  ['pure_ferrite', 'Pure ferrite', 24, '#cbd5e1', 'Portable refiner (ferrite dust)'],
  ['magnetized_ferrite', 'Magnetized ferrite', 48, '#a5b4fc', 'Portable refiner (pure ferrite)'],
  ['chromatic_metal', 'Chromatic metal', 56, '#fb923c', 'Refine Copper, Cadmium, Emeril, or Indium'],
  ['ionized_cobalt', 'Ionized cobalt', 52, '#60a5fa', 'Portable refiner (cobalt)'],
  ['condensed_carbon', 'Condensed carbon', 26, '#f87171', 'Portable refiner (carbon)'],
  ['carbon_nanotubes', 'Carbon nanotubes', 44, '#fb7185', 'Refine condensed carbon'],
  ['glass_pane', 'Glass pane', 28, '#bae6fd', 'Portable refiner (silicate)'],
  ['tempered_alloy', 'Tempered alloy', 64, '#94a3b8', 'Medium refiner (pure ferrite + carbon)'],
  ['superconductor_wire', 'Superconductor wire', 82, '#38bdf8', 'Medium refiner (chromatic metal + copper)'],
  ['polymer_weave', 'Polymer weave', 46, '#2dd4bf', 'Medium refiner (bio resin + carbon)'],
  ['cryo_gel', 'Cryo gel', 54, '#67e8f9', 'Portable refiner (cryo ice)'],
  ['plasma_cell', 'Plasma cell', 74, '#f59e0b', 'Medium refiner (di-hydrogen + sodium)'],
  ['silicon_wafer', 'Silicon wafer', 60, '#93c5fd', 'Medium refiner (silicate + pure quartz)'],
  ['optical_fiber', 'Optical fiber', 68, '#7dd3fc', 'Medium refiner (glass pane + chromatic metal)'],
  ['quantum_conduit', 'Quantum conduit', 96, '#c084fc', 'Medium refiner (indium + magnetized ferrite)'],
  ['sodium_nitrate', 'Sodium nitrate', 32, '#fde047', 'Portable refiner (sodium)'],
  ['acidic_solvent', 'Acidic solvent', 48, '#bef264', 'Medium refiner (sulfur gas + bio resin)'],
  ['thermal_paste', 'Thermal paste', 50, '#fdba74', 'Medium refiner (phosphor + cryo ice)'],
  ['ferro_ceramic', 'Ferro ceramic', 62, '#cbd5e1', 'Medium refiner (basalt ore + pure ferrite)'],
  ['star_bronze', 'Star bronze', 78, '#f59e0b', 'Medium refiner (copper + emeril)'],
  ['emeril_ingot', 'Emeril ingot', 84, '#34d399', 'Portable refiner (emeril)'],
  ['indium_ingot', 'Indium ingot', 105, '#3b82f6', 'Portable refiner (indium)'],
  ['cobalt_mirror', 'Cobalt mirror', 76, '#60a5fa', 'Medium refiner (ionized cobalt + glass pane)'],
  ['bio_composite', 'Bio composite', 70, '#10b981', 'Medium refiner (amber sap + polymer weave)'],
];

// Tier 3: 24 Precision Components
const TIER_3_COMPONENTS: readonly MaterialTuple[] = [
  ['microprocessor', 'Microprocessor', 165, '#38bdf8', 'Medium refiner (silicon wafer + chromatic metal)'],
  ['hydraulic_piston', 'Hydraulic piston', 145, '#94a3b8', 'Medium refiner (tempered alloy + carbon nanotubes)'],
  ['servo_actuator', 'Servo actuator', 155, '#fb923c', 'Medium refiner (magnetized ferrite + superconductor wire)'],
  ['holo_lens', 'Holo lens', 170, '#7dd3fc', 'Medium refiner (optical fiber + cobalt mirror)'],
  ['shield_emitter', 'Shield emitter', 210, '#60a5fa', 'Medium refiner (ionized cobalt + plasma cell)'],
  ['gravity_coil', 'Gravity coil', 240, '#a855f7', 'Medium refiner (quantum conduit + magnetite)'],
  ['acoustic_resonator', 'Acoustic resonator', 160, '#2dd4bf', 'Medium refiner (pure quartz + star bronze)'],
  ['neural_core', 'Neural core', 260, '#c084fc', 'Medium refiner (microprocessor + bio composite)'],
  ['warp_stabilizer', 'Warp stabilizer', 280, '#818cf8', 'Medium refiner (indium ingot + quantum conduit)'],
  ['solar_cell_array', 'Solar cell array', 150, '#fbbf24', 'Medium refiner (silicon wafer + glass pane)'],
  ['thermal_sink', 'Thermal sink', 140, '#67e8f9', 'Medium refiner (thermal paste + ferro ceramic)'],
  ['thruster_nozzle', 'Thruster nozzle', 195, '#f97316', 'Medium refiner (ferro ceramic + plasma cell)'],
  ['sensor_matrix', 'Sensor matrix', 185, '#38bdf8', 'Medium refiner (optical fiber + microprocessor)'],
  ['gyro_stabilizer', 'Gyro stabilizer', 175, '#93c5fd', 'Medium refiner (magnetized ferrite + hydraulic piston)'],
  ['capacitor_bank', 'Capacitor bank', 168, '#facc15', 'Medium refiner (sodium nitrate + superconductor wire)'],
  ['photonic_chip', 'Photonic chip', 220, '#38bdf8', 'Medium refiner (holo lens + silicon wafer)'],
  ['pressure_hull_plate', 'Pressure hull plate', 190, '#64748b', 'Medium refiner (tempered alloy + ferro ceramic)'],
  ['magnetic_rail', 'Magnetic rail', 205, '#818cf8', 'Medium refiner (magnetite + magnetized ferrite)'],
  ['plasma_injector', 'Plasma injector', 235, '#fb7185', 'Medium refiner (plasma cell + emeril ingot)'],
  ['cryo_manifold', 'Cryo manifold', 180, '#22d3ee', 'Medium refiner (cryo gel + hydraulic piston)'],
  ['fusion_coupler', 'Fusion coupler', 290, '#f59e0b', 'Medium refiner (geothermal core + uranium)'],
  ['subspace_antenna', 'Subspace antenna', 245, '#a855f7', 'Medium refiner (chromatic metal + optical fiber)'],
  ['nanite_fabricator', 'Nanite fabricator', 275, '#34d399', 'Medium refiner (acidic solvent + microprocessor)'],
  ['kinetic_bearing', 'Kinetic bearing', 135, '#cbd5e1', 'Medium refiner (pure ferrite + carbon nanotubes)'],
];

// Tier 4: 24 Exotic Planetary Harvests
const TIER_4_EXOTICS: readonly MaterialTuple[] = [
  ['storm_crystal', 'Storm crystal', 420, '#38bdf8', 'Harvest during active Stormworld tempests'],
  ['gravitino_orb', 'Gravitino orb', 460, '#e0f2fe', 'Find on high-gravity worlds & expeditions'],
  ['biolume_nectar', 'Biolume nectar', 380, '#34d399', 'Harvest from glowing Biotic Canopy flora'],
  ['ancient_fossil_core', 'Ancient fossil core', 440, '#d97706', 'Excavate Ancient Relic worlds'],
  ['abyssal_pearl', 'Abyssal pearl', 450, '#22d3ee', 'Harvest underwater with Nautilon submarine'],
  ['whispering_shard', 'Whispering shard', 490, '#c084fc', 'Collect on Haunted Twilight planets'],
  ['singularity_seed', 'Singularity seed', 560, '#a855f7', 'Deep frigate exploration & industrial synthesis'],
  ['relic_circuit', 'Relic circuit', 410, '#f59e0b', 'Signal Extractor pulses & monoliths'],
  ['void_mote', 'Void mote', 520, '#818cf8', 'Harvest on Obsidian Void worlds'],
  ['prism_spore', 'Prism spore', 390, '#f472b6', 'Harvest Fungal Bloom caps'],
  ['solar_crystal', 'Solar crystal', 430, '#fbbf24', 'Collect on Scorched Volcanic ridges'],
  ['tectonic_amber', 'Tectonic amber', 400, '#fb923c', 'Excavate Shattered Basin faults'],
  ['frost_diamond', 'Frost diamond', 435, '#67e8f9', 'Mine Glacial Tundra deep cores'],
  ['gamma_isotope', 'Gamma isotope', 455, '#a3e635', 'Extract on Irradiated Wastelands'],
  ['aether_dew', 'Aether dew', 470, '#7dd3fc', 'Collect on Floating Spire clouds'],
  ['monolith_key', 'Monolith key', 510, '#f5c451', 'Signal Extractor buried capsules'],
  ['leviathan_scale', 'Leviathan scale', 540, '#14b8a6', 'Tidal Archipelago & frigate expeditions'],
  ['obsidian_glass', 'Obsidian glass', 415, '#475569', 'Refine void dust + glass pane'],
  ['chrono_dust', 'Chrono dust', 580, '#e879f9', 'Industrial refiner & anomaly expeditions'],
  ['nebula_silk', 'Nebula silk', 465, '#f9a8d4', 'Trade frigate expeditions & refining'],
  ['astral_quartz', 'Astral quartz', 445, '#bae6fd', 'Crystalline Spire high plateaus'],
  ['phase_moss', 'Phase moss', 395, '#4ade80', 'Toxic Swamp twilight canopies'],
  ['plasma_geode', 'Plasma geode', 485, '#fb7185', 'Industrial refiner & volcanic caves'],
  ['starlight_resin', 'Starlight resin', 530, '#fde047', 'Lush Meadow mega-flora & refining'],
];

// Tier 5: 12 Apex Trade Goods
const TIER_5_APEX: readonly MaterialTuple[] = [
  ['stasis_module', 'Stasis module', 2400, '#38bdf8', 'Industrial 3-input refiner'],
  ['fusion_igniter', 'Fusion igniter', 2650, '#f97316', 'Industrial 3-input refiner'],
  ['orbital_beacon', 'Orbital beacon', 2200, '#fbbf24', 'Industrial 3-input refiner'],
  ['quantum_ledger', 'Quantum ledger', 2500, '#818cf8', 'Industrial 3-input refiner'],
  ['sovereign_crown', 'Sovereign crown', 3200, '#f5c451', 'Industrial 3-input refiner'],
  ['terra_seed_pod', 'Terra seed pod', 2350, '#34d399', 'Industrial 3-input refiner'],
  ['hyper_drive_core', 'Hyper drive core', 2900, '#a855f7', 'Industrial 3-input refiner'],
  ['cryo_chamber_suite', 'Cryo chamber suite', 2450, '#22d3ee', 'Industrial 3-input refiner'],
  ['stellar_chronometer', 'Stellar chronometer', 3100, '#e879f9', 'Industrial 3-input refiner'],
  ['aether_turbine', 'Aether turbine', 2700, '#7dd3fc', 'Industrial 3-input refiner'],
  ['galactic_chart_cube', 'Galactic chart cube', 2850, '#60a5fa', 'Industrial 3-input refiner'],
  ['celestial_monolith_core', 'Celestial monolith core', 3600, '#fde047', 'Industrial 3-input refiner'],
];

// Tier 6: 12 Digital-Studio Catalysts
const TIER_6_CATALYSTS: readonly MaterialTuple[] = [
  ['mesh_crystal', 'Mesh crystal', 620, '#38bdf8', 'Medium refiner (pure quartz + optical fiber)'],
  ['shader_prism', 'Shader prism', 680, '#c084fc', 'Medium refiner (holo lens + prism spore)'],
  ['glyph_ink', 'Glyph ink', 540, '#f59e0b', 'Medium refiner (condensed carbon + bio resin)'],
  ['foley_spark', 'Foley spark', 590, '#2dd4bf', 'Medium refiner (acoustic resonator + plasma cell)'],
  ['logic_block', 'Logic block', 640, '#60a5fa', 'Medium refiner (microprocessor + silicon wafer)'],
  ['vector_shard', 'Vector shard', 570, '#7dd3fc', 'Medium refiner (glass pane + photonic chip)'],
  ['palette_core', 'Palette core', 610, '#f472b6', 'Medium refiner (chromatic metal + biolume nectar)'],
  ['motion_coil', 'Motion coil', 660, '#fb923c', 'Medium refiner (servo actuator + gyro stabilizer)'],
  ['voxel_lattice', 'Voxel lattice', 710, '#a855f7', 'Industrial refiner (mesh crystal + tempered alloy)'],
  ['texture_loom', 'Texture loom', 690, '#34d399', 'Industrial refiner (polymer weave + nebula silk)'],
  ['audio_harmonic', 'Audio harmonic', 730, '#22d3ee', 'Industrial refiner (foley spark + astral quartz)'],
  ['blueprint_cipher', 'Blueprint cipher', 820, '#f5c451', 'Industrial refiner (logic block + relic circuit)'],
];

function hydrateMaterialTuple(tuple: MaterialTuple, tier: MaterialTier): MaterialDef {
  return {
    id: tuple[0],
    name: tuple[1],
    tier,
    baseValue: tuple[2],
    colorHex: tuple[3],
    sourceHint: tuple[4],
  };
}

const ALL_MATERIALS: readonly MaterialDef[] = [
  ...TIER_1_RAW.map((t) => hydrateMaterialTuple(t, 1)),
  ...TIER_2_REFINED.map((t) => hydrateMaterialTuple(t, 2)),
  ...TIER_3_COMPONENTS.map((t) => hydrateMaterialTuple(t, 3)),
  ...TIER_4_EXOTICS.map((t) => hydrateMaterialTuple(t, 4)),
  ...TIER_5_APEX.map((t) => hydrateMaterialTuple(t, 5)),
  ...TIER_6_CATALYSTS.map((t) => hydrateMaterialTuple(t, 6)),
];

const MATERIAL_BY_ID = new Map<string, MaterialDef>(
  ALL_MATERIALS.map((m) => [m.id, m]),
);

export const MATERIAL_TIER_LABELS: Record<MaterialTier, string> = {
  1: 'Tier 1 · Raw planetary',
  2: 'Tier 2 · Refined alloys',
  3: 'Tier 3 · Components',
  4: 'Tier 4 · Exotic harvests',
  5: 'Tier 5 · Apex trade',
  6: 'Tier 6 · Studio catalysts',
};

export function getAllMaterials(): readonly MaterialDef[] {
  return ALL_MATERIALS;
}

export function getMaterialDef(id: string): MaterialDef | undefined {
  return MATERIAL_BY_ID.get(normalizeMaterialId(id));
}

export function getMaterialsByTier(tier: MaterialTier): MaterialDef[] {
  return ALL_MATERIALS.filter((m) => m.tier === tier);
}

export function createStarterMaterialStock(): Record<string, number> {
  return {
    carbon: 48,
    ferrite_dust: 60,
    silicate: 32,
    sodium: 24,
    oxygen: 36,
    di_hydrogen: 28,
    copper: 40,
    cobalt: 18,
    pure_quartz: 16,
    cryo_ice: 20,
    bio_resin: 16,
    pure_ferrite: 14,
    chromatic_metal: 12,
    condensed_carbon: 12,
  };
}
