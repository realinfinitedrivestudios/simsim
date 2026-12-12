import {
  getMaterialDef,
  normalizeMaterialId,
} from '../data/materialMatrix';
import type { RefinerJob } from '../types/simContract';

export type RefinerTier = 1 | 2 | 3;

export interface RefinerIngredient {
  materialId: string;
  qty: number;
}

export interface RefinerRecipe {
  id: string;
  tier: RefinerTier;
  inputs: readonly RefinerIngredient[];
  outputId: string;
  outputQty: number;
  secPerBatch: number;
  isPrimary: boolean;
  label: string;
}

type R1Tuple = readonly [
  id: string,
  in1: string,
  q1: number,
  outId: string,
  outQty: number,
  sec: number,
  isPrimary: boolean,
];

type R2Tuple = readonly [
  id: string,
  in1: string,
  q1: number,
  in2: string,
  q2: number,
  outId: string,
  outQty: number,
  sec: number,
  isPrimary: boolean,
];

type R3Tuple = readonly [
  id: string,
  in1: string,
  q1: number,
  in2: string,
  q2: number,
  in3: string,
  q3: number,
  outId: string,
  outQty: number,
  sec: number,
  isPrimary: boolean,
];

// 60 x 1-Input Portable Refiner Recipes (tier: 1)
const TIER_1_RECIPES: readonly R1Tuple[] = [
  ['r1_pure_ferrite', 'ferrite_dust', 2, 'pure_ferrite', 1, 3, true],
  ['r1_mag_ferrite', 'pure_ferrite', 2, 'magnetized_ferrite', 1, 4, true],
  ['r1_chromatic_copper', 'copper', 2, 'chromatic_metal', 1, 4, true],
  ['r1_chromatic_cadmium', 'cadmium', 1, 'chromatic_metal', 1, 4, false],
  ['r1_chromatic_emeril', 'emeril', 1, 'chromatic_metal', 2, 4, false],
  ['r1_chromatic_indium', 'indium', 1, 'chromatic_metal', 3, 5, false],
  ['r1_ionized_cobalt', 'cobalt', 2, 'ionized_cobalt', 1, 4, true],
  ['r1_condensed_carbon', 'carbon', 2, 'condensed_carbon', 1, 3, true],
  ['r1_carbon_nanotubes', 'condensed_carbon', 2, 'carbon_nanotubes', 1, 5, true],
  ['r1_glass_pane', 'silicate', 2, 'glass_pane', 1, 3, true],
  ['r1_cryo_gel', 'cryo_ice', 2, 'cryo_gel', 1, 4, true],
  ['r1_sodium_nitrate', 'sodium', 2, 'sodium_nitrate', 1, 3, true],
  ['r1_emeril_ingot', 'emeril', 2, 'emeril_ingot', 1, 5, true],
  ['r1_indium_ingot', 'indium', 2, 'indium_ingot', 1, 5, true],
  ['r1_reclaim_ferrite', 'pure_ferrite', 1, 'ferrite_dust', 2, 2, false],
  ['r1_reclaim_pure_ferrite', 'magnetized_ferrite', 1, 'pure_ferrite', 2, 3, false],
  ['r1_reclaim_carbon', 'condensed_carbon', 1, 'carbon', 2, 2, false],
  ['r1_reclaim_cobalt', 'ionized_cobalt', 1, 'cobalt', 2, 3, false],
  ['r1_reclaim_sodium', 'sodium_nitrate', 1, 'sodium', 2, 2, false],
  ['r1_oxygen_to_carbon', 'oxygen', 2, 'carbon', 1, 3, false],
  ['r1_bio_to_carbon', 'bio_resin', 1, 'carbon', 2, 3, false],
  ['r1_kelp_to_oxygen', 'deep_kelp', 1, 'oxygen', 2, 3, false],
  ['r1_amber_to_bio', 'amber_sap', 1, 'bio_resin', 2, 3, false],
  ['r1_basalt_to_ferrite', 'basalt_ore', 1, 'ferrite_dust', 2, 3, false],
  ['r1_quartz_to_glass', 'pure_quartz', 1, 'glass_pane', 2, 4, false],
  ['r1_quartz_to_silicate', 'pure_quartz', 1, 'silicate', 2, 2, false],
  ['r1_mag_to_ferrite', 'magnetite', 1, 'magnetized_ferrite', 1, 4, false],
  ['r1_phosphor_to_ferrite', 'phosphor', 2, 'ferrite_dust', 1, 3, false],
  ['r1_uranium_to_ferrite', 'uranium', 2, 'pure_ferrite', 1, 4, false],
  ['r1_sulfur_to_sodium', 'sulfur_gas', 2, 'sodium', 1, 3, false],
  ['r1_dihydrogen_to_plasma', 'di_hydrogen', 3, 'plasma_cell', 1, 5, false],
  ['r1_salt_to_sodium', 'star_salt', 1, 'sodium_nitrate', 1, 4, false],
  ['r1_geothermal_to_paste', 'geothermal_core', 1, 'thermal_paste', 2, 4, false],
  ['r1_void_to_carbon', 'void_dust', 1, 'condensed_carbon', 2, 4, false],
  ['r1_storm_to_plasma', 'storm_crystal', 1, 'plasma_cell', 3, 5, false],
  ['r1_gravitino_to_quantum', 'gravitino_orb', 1, 'quantum_conduit', 2, 6, false],
  ['r1_nectar_to_bio', 'biolume_nectar', 1, 'bio_composite', 2, 5, false],
  ['r1_fossil_to_ceramic', 'ancient_fossil_core', 1, 'ferro_ceramic', 2, 5, false],
  ['r1_pearl_to_mirror', 'abyssal_pearl', 1, 'cobalt_mirror', 2, 5, false],
  ['r1_shard_to_void', 'whispering_shard', 1, 'void_dust', 3, 5, false],
  ['r1_seed_to_indium', 'singularity_seed', 1, 'indium_ingot', 2, 6, false],
  ['r1_relic_to_micro', 'relic_circuit', 1, 'microprocessor', 2, 5, false],
  ['r1_mote_to_chromatic', 'void_mote', 1, 'chromatic_metal', 4, 5, false],
  ['r1_spore_to_polymer', 'prism_spore', 1, 'polymer_weave', 2, 5, false],
  ['r1_solar_crys_to_wafer', 'solar_crystal', 1, 'silicon_wafer', 2, 5, false],
  ['r1_amber_ex_to_alloy', 'tectonic_amber', 1, 'tempered_alloy', 2, 5, false],
  ['r1_frost_to_cryo', 'frost_diamond', 1, 'cryo_gel', 3, 5, false],
  ['r1_gamma_to_uranium', 'gamma_isotope', 1, 'uranium', 3, 5, false],
  ['r1_dew_to_oxygen', 'aether_dew', 1, 'oxygen', 4, 4, false],
  ['r1_key_to_bronze', 'monolith_key', 1, 'star_bronze', 3, 5, false],
  ['r1_scale_to_hull', 'leviathan_scale', 1, 'pressure_hull_plate', 2, 6, false],
  ['r1_obsidian_to_glass', 'obsidian_glass', 1, 'glass_pane', 3, 4, false],
  ['r1_chrono_to_quantum', 'chrono_dust', 1, 'quantum_conduit', 3, 6, false],
  ['r1_silk_to_polymer', 'nebula_silk', 1, 'polymer_weave', 3, 5, false],
  ['r1_astral_to_fiber', 'astral_quartz', 1, 'optical_fiber', 3, 5, false],
  ['r1_moss_to_solvent', 'phase_moss', 1, 'acidic_solvent', 2, 5, false],
  ['r1_geode_to_wire', 'plasma_geode', 1, 'superconductor_wire', 2, 5, false],
  ['r1_starlight_to_nanotube', 'starlight_resin', 1, 'carbon_nanotubes', 3, 5, false],
  ['r1_nanotube_to_carbon', 'carbon_nanotubes', 1, 'condensed_carbon', 2, 3, false],
  ['r1_ceramic_to_ferrite', 'ferro_ceramic', 1, 'pure_ferrite', 2, 3, false],
];

// 72 x 2-Input Medium Refiner Recipes (tier: 2)
const TIER_2_RECIPES: readonly R2Tuple[] = [
  // Primary Tier 2 synthesis (remaining 15)
  ['r2_tempered_alloy', 'pure_ferrite', 2, 'carbon', 2, 'tempered_alloy', 1, 5, true],
  ['r2_superconductor_wire', 'chromatic_metal', 1, 'copper', 2, 'superconductor_wire', 1, 6, true],
  ['r2_polymer_weave', 'bio_resin', 2, 'carbon', 2, 'polymer_weave', 1, 5, true],
  ['r2_plasma_cell', 'di_hydrogen', 2, 'sodium', 2, 'plasma_cell', 1, 5, true],
  ['r2_silicon_wafer', 'silicate', 2, 'pure_quartz', 1, 'silicon_wafer', 1, 5, true],
  ['r2_optical_fiber', 'glass_pane', 2, 'chromatic_metal', 1, 'optical_fiber', 1, 6, true],
  ['r2_quantum_conduit', 'indium', 1, 'magnetized_ferrite', 2, 'quantum_conduit', 1, 7, true],
  ['r2_acidic_solvent', 'sulfur_gas', 2, 'bio_resin', 1, 'acidic_solvent', 1, 5, true],
  ['r2_thermal_paste', 'phosphor', 2, 'cryo_ice', 1, 'thermal_paste', 1, 5, true],
  ['r2_ferro_ceramic', 'basalt_ore', 2, 'pure_ferrite', 2, 'ferro_ceramic', 1, 6, true],
  ['r2_star_bronze', 'copper', 2, 'emeril', 1, 'star_bronze', 1, 6, true],
  ['r2_cobalt_mirror', 'ionized_cobalt', 1, 'glass_pane', 2, 'cobalt_mirror', 1, 6, true],
  ['r2_bio_composite', 'amber_sap', 1, 'polymer_weave', 1, 'bio_composite', 1, 6, true],
  // Primary Tier 3 Precision Components (all 24)
  ['r2_microprocessor', 'silicon_wafer', 1, 'chromatic_metal', 1, 'microprocessor', 1, 7, true],
  ['r2_hydraulic_piston', 'tempered_alloy', 1, 'carbon_nanotubes', 1, 'hydraulic_piston', 1, 7, true],
  ['r2_servo_actuator', 'magnetized_ferrite', 1, 'superconductor_wire', 1, 'servo_actuator', 1, 7, true],
  ['r2_holo_lens', 'optical_fiber', 1, 'cobalt_mirror', 1, 'holo_lens', 1, 8, true],
  ['r2_shield_emitter', 'ionized_cobalt', 2, 'plasma_cell', 1, 'shield_emitter', 1, 8, true],
  ['r2_gravity_coil', 'quantum_conduit', 1, 'magnetite', 2, 'gravity_coil', 1, 9, true],
  ['r2_acoustic_resonator', 'pure_quartz', 2, 'star_bronze', 1, 'acoustic_resonator', 1, 7, true],
  ['r2_neural_core', 'microprocessor', 1, 'bio_composite', 1, 'neural_core', 1, 9, true],
  ['r2_warp_stabilizer', 'indium_ingot', 1, 'quantum_conduit', 1, 'warp_stabilizer', 1, 10, true],
  ['r2_solar_cell_array', 'silicon_wafer', 1, 'glass_pane', 2, 'solar_cell_array', 1, 7, true],
  ['r2_thermal_sink', 'thermal_paste', 1, 'ferro_ceramic', 1, 'thermal_sink', 1, 7, true],
  ['r2_thruster_nozzle', 'ferro_ceramic', 1, 'plasma_cell', 1, 'thruster_nozzle', 1, 8, true],
  ['r2_sensor_matrix', 'optical_fiber', 1, 'microprocessor', 1, 'sensor_matrix', 1, 8, true],
  ['r2_gyro_stabilizer', 'magnetized_ferrite', 1, 'hydraulic_piston', 1, 'gyro_stabilizer', 1, 8, true],
  ['r2_capacitor_bank', 'sodium_nitrate', 2, 'superconductor_wire', 1, 'capacitor_bank', 1, 8, true],
  ['r2_photonic_chip', 'holo_lens', 1, 'silicon_wafer', 1, 'photonic_chip', 1, 9, true],
  ['r2_pressure_hull_plate', 'tempered_alloy', 1, 'ferro_ceramic', 1, 'pressure_hull_plate', 1, 8, true],
  ['r2_magnetic_rail', 'magnetite', 2, 'magnetized_ferrite', 1, 'magnetic_rail', 1, 8, true],
  ['r2_plasma_injector', 'plasma_cell', 1, 'emeril_ingot', 1, 'plasma_injector', 1, 9, true],
  ['r2_cryo_manifold', 'cryo_gel', 1, 'hydraulic_piston', 1, 'cryo_manifold', 1, 8, true],
  ['r2_fusion_coupler', 'geothermal_core', 1, 'uranium', 2, 'fusion_coupler', 1, 10, true],
  ['r2_subspace_antenna', 'chromatic_metal', 2, 'optical_fiber', 1, 'subspace_antenna', 1, 9, true],
  ['r2_nanite_fabricator', 'acidic_solvent', 1, 'microprocessor', 1, 'nanite_fabricator', 1, 9, true],
  ['r2_kinetic_bearing', 'pure_ferrite', 2, 'carbon_nanotubes', 1, 'kinetic_bearing', 1, 6, true],
  // Tier 6 Digital-Studio Catalysts (first 8 primary)
  ['r2_mesh_crystal', 'pure_quartz', 2, 'optical_fiber', 1, 'mesh_crystal', 1, 9, true],
  ['r2_shader_prism', 'holo_lens', 1, 'prism_spore', 1, 'shader_prism', 1, 10, true],
  ['r2_glyph_ink', 'condensed_carbon', 2, 'bio_resin', 2, 'glyph_ink', 1, 8, true],
  ['r2_foley_spark', 'acoustic_resonator', 1, 'plasma_cell', 1, 'foley_spark', 1, 9, true],
  ['r2_logic_block', 'microprocessor', 1, 'silicon_wafer', 2, 'logic_block', 1, 9, true],
  ['r2_vector_shard', 'glass_pane', 2, 'photonic_chip', 1, 'vector_shard', 1, 9, true],
  ['r2_palette_core', 'chromatic_metal', 2, 'biolume_nectar', 1, 'palette_core', 1, 9, true],
  ['r2_motion_coil', 'servo_actuator', 1, 'gyro_stabilizer', 1, 'motion_coil', 1, 10, true],
  // Primary Exotic Refinements (select craftable Tier 4 exotics)
  ['r2_obsidian_glass', 'void_dust', 1, 'glass_pane', 2, 'obsidian_glass', 1, 8, true],
  ['r2_plasma_geode', 'plasma_cell', 1, 'pure_quartz', 2, 'plasma_geode', 1, 9, true],
  ['r2_nebula_silk', 'polymer_weave', 2, 'star_salt', 1, 'nebula_silk', 1, 9, true],
  ['r2_astral_quartz', 'pure_quartz', 2, 'chromatic_metal', 1, 'astral_quartz', 1, 9, true],
  ['r2_starlight_resin', 'amber_sap', 2, 'bio_resin', 2, 'starlight_resin', 1, 9, true],
  // Multiplication Alchemy (isPrimary: false — intentional cycle loops guarded by DAG solver!)
  ['r2_alc_condensed_carbon', 'condensed_carbon', 1, 'oxygen', 2, 'condensed_carbon', 6, 6, false],
  ['r2_alc_ionized_cobalt', 'ionized_cobalt', 1, 'oxygen', 2, 'ionized_cobalt', 6, 7, false],
  ['r2_alc_sodium_nitrate', 'sodium_nitrate', 1, 'oxygen', 1, 'sodium_nitrate', 4, 6, false],
  ['r2_alc_copper_mult', 'chromatic_metal', 1, 'copper', 1, 'copper', 4, 6, false],
  ['r2_alc_cadmium_mult', 'chromatic_metal', 1, 'cadmium', 1, 'cadmium', 4, 6, false],
  ['r2_alc_emeril_mult', 'chromatic_metal', 1, 'emeril', 1, 'emeril', 4, 7, false],
  ['r2_alc_indium_mult', 'chromatic_metal', 1, 'indium', 1, 'indium', 4, 7, false],
  ['r2_alc_ferrite_oxygen', 'pure_ferrite', 1, 'oxygen', 1, 'pure_ferrite', 3, 5, false],
  ['r2_alc_mag_carbon', 'magnetized_ferrite', 1, 'carbon', 1, 'magnetized_ferrite', 3, 6, false],
  ['r2_alc_dihydrogen_salt', 'di_hydrogen', 1, 'star_salt', 1, 'di_hydrogen', 4, 5, false],
  ['r2_alc_cryo_oxygen', 'cryo_ice', 1, 'oxygen', 1, 'cryo_gel', 2, 5, false],
  ['r2_alc_phosphor_oxygen', 'phosphor', 1, 'oxygen', 1, 'phosphor', 3, 5, false],
  ['r2_alc_uranium_ferrite', 'uranium', 1, 'ferrite_dust', 1, 'uranium', 3, 6, false],
  ['r2_alc_sulfur_oxygen', 'sulfur_gas', 1, 'oxygen', 1, 'sulfur_gas', 3, 5, false],
  ['r2_alc_bio_oxygen', 'bio_resin', 1, 'oxygen', 1, 'bio_resin', 3, 5, false],
  ['r2_alc_kelp_salt', 'deep_kelp', 1, 'star_salt', 1, 'deep_kelp', 3, 5, false],
  ['r2_alc_cobalt_ferrite', 'cobalt', 1, 'ferrite_dust', 1, 'cobalt', 3, 5, false],
  ['r2_alc_silicate_carbon', 'silicate', 1, 'carbon', 1, 'glass_pane', 2, 5, false],
  ['r2_alc_quartz_oxygen', 'pure_quartz', 1, 'oxygen', 1, 'pure_quartz', 3, 6, false],
  ['r2_alc_basalt_oxygen', 'basalt_ore', 1, 'oxygen', 1, 'basalt_ore', 3, 5, false],
  ['r2_alc_magnetite_ferrite', 'magnetite', 1, 'pure_ferrite', 1, 'magnetite', 3, 6, false],
  ['r2_alc_void_oxygen', 'void_dust', 1, 'oxygen', 2, 'void_dust', 3, 7, false],
];

// 56 x 3-Input Industrial Refiner Recipes (tier: 3)
const TIER_3_RECIPES: readonly R3Tuple[] = [
  // All 12 Tier 5 Apex Trade Goods (isPrimary: true)
  ['r3_stasis_module', 'cryo_manifold', 1, 'quantum_conduit', 1, 'neural_core', 1, 'stasis_module', 1, 16, true],
  ['r3_fusion_igniter', 'fusion_coupler', 1, 'plasma_injector', 1, 'thermal_sink', 1, 'fusion_igniter', 1, 16, true],
  ['r3_orbital_beacon', 'subspace_antenna', 1, 'solar_cell_array', 1, 'sensor_matrix', 1, 'orbital_beacon', 1, 14, true],
  ['r3_quantum_ledger', 'photonic_chip', 1, 'microprocessor', 2, 'quantum_conduit', 1, 'quantum_ledger', 1, 15, true],
  ['r3_sovereign_crown', 'star_bronze', 2, 'indium_ingot', 1, 'astral_quartz', 1, 'sovereign_crown', 1, 18, true],
  ['r3_terra_seed_pod', 'bio_composite', 2, 'cryo_manifold', 1, 'starlight_resin', 1, 'terra_seed_pod', 1, 15, true],
  ['r3_hyper_drive_core', 'warp_stabilizer', 1, 'gravity_coil', 1, 'thruster_nozzle', 1, 'hyper_drive_core', 1, 18, true],
  ['r3_cryo_chamber_suite', 'cryo_manifold', 2, 'pressure_hull_plate', 1, 'shield_emitter', 1, 'cryo_chamber_suite', 1, 16, true],
  ['r3_stellar_chronometer', 'holo_lens', 1, 'warp_stabilizer', 1, 'acoustic_resonator', 1, 'stellar_chronometer', 1, 18, true],
  ['r3_aether_turbine', 'gyro_stabilizer', 1, 'magnetic_rail', 1, 'capacitor_bank', 1, 'aether_turbine', 1, 16, true],
  ['r3_galactic_chart_cube', 'sensor_matrix', 1, 'photonic_chip', 1, 'subspace_antenna', 1, 'galactic_chart_cube', 1, 16, true],
  ['r3_celestial_monolith', 'gravity_coil', 1, 'neural_core', 1, 'obsidian_glass', 1, 'celestial_monolith_core', 1, 20, true],
  // Remaining 4 Tier 6 Studio Catalysts (isPrimary: true)
  ['r3_voxel_lattice', 'mesh_crystal', 1, 'tempered_alloy', 1, 'quantum_conduit', 1, 'voxel_lattice', 1, 13, true],
  ['r3_texture_loom', 'polymer_weave', 2, 'nebula_silk', 1, 'palette_core', 1, 'texture_loom', 1, 13, true],
  ['r3_audio_harmonic', 'foley_spark', 1, 'astral_quartz', 1, 'acoustic_resonator', 1, 'audio_harmonic', 1, 14, true],
  ['r3_blueprint_cipher', 'logic_block', 1, 'relic_circuit', 1, 'photonic_chip', 1, 'blueprint_cipher', 1, 15, true],
  // High-Yield 3-Input Chromatic & Exotic Alchemy (40 recipes, isPrimary: false)
  ['r3_alc_chromatic_tri', 'copper', 1, 'cadmium', 1, 'indium', 1, 'chromatic_metal', 18, 10, false],
  ['r3_alc_chromatic_emeril', 'copper', 1, 'emeril', 1, 'pure_ferrite', 1, 'chromatic_metal', 12, 9, false],
  ['r3_alc_chromatic_gold', 'cadmium', 1, 'emeril', 1, 'indium', 1, 'chromatic_metal', 24, 11, false],
  ['r3_alc_alloy_surge', 'ferrite_dust', 2, 'carbon', 2, 'oxygen', 2, 'tempered_alloy', 4, 8, false],
  ['r3_alc_super_wire', 'copper', 2, 'cobalt', 1, 'chromatic_metal', 1, 'superconductor_wire', 4, 9, false],
  ['r3_alc_quantum_surge', 'indium', 1, 'magnetite', 1, 'oxygen', 2, 'quantum_conduit', 3, 10, false],
  ['r3_alc_plasma_surge', 'di_hydrogen', 2, 'sodium', 2, 'oxygen', 2, 'plasma_cell', 4, 8, false],
  ['r3_alc_wafer_surge', 'silicate', 2, 'pure_quartz', 1, 'carbon', 1, 'silicon_wafer', 4, 8, false],
  ['r3_alc_fiber_surge', 'silicate', 2, 'copper', 1, 'sodium', 1, 'optical_fiber', 4, 8, false],
  ['r3_alc_ceramic_surge', 'basalt_ore', 2, 'ferrite_dust', 2, 'silicate', 2, 'ferro_ceramic', 4, 8, false],
  ['r3_alc_bronze_surge', 'copper', 2, 'emeril', 1, 'sodium', 1, 'star_bronze', 4, 9, false],
  ['r3_alc_mirror_surge', 'cobalt', 2, 'silicate', 2, 'oxygen', 1, 'cobalt_mirror', 4, 9, false],
  ['r3_alc_bio_comp_surge', 'amber_sap', 1, 'bio_resin', 2, 'carbon', 2, 'bio_composite', 4, 9, false],
  ['r3_alc_cryo_surge', 'cryo_ice', 2, 'di_hydrogen', 1, 'oxygen', 1, 'cryo_gel', 5, 8, false],
  ['r3_alc_solvent_surge', 'sulfur_gas', 2, 'bio_resin', 1, 'deep_kelp', 1, 'acidic_solvent', 5, 8, false],
  ['r3_alc_paste_surge', 'phosphor', 2, 'cryo_ice', 1, 'geothermal_core', 1, 'thermal_paste', 5, 8, false],
  ['r3_alc_micro_batch', 'silicon_wafer', 1, 'copper', 2, 'carbon_nanotubes', 1, 'microprocessor', 3, 10, false],
  ['r3_alc_piston_batch', 'pure_ferrite', 2, 'carbon_nanotubes', 1, 'sodium_nitrate', 1, 'hydraulic_piston', 3, 10, false],
  ['r3_alc_servo_batch', 'magnetized_ferrite', 1, 'copper', 2, 'plasma_cell', 1, 'servo_actuator', 3, 10, false],
  ['r3_alc_lens_batch', 'glass_pane', 2, 'ionized_cobalt', 1, 'chromatic_metal', 1, 'holo_lens', 3, 10, false],
  ['r3_alc_shield_batch', 'ionized_cobalt', 2, 'sodium_nitrate', 1, 'di_hydrogen', 2, 'shield_emitter', 3, 11, false],
  ['r3_alc_gravity_batch', 'magnetite', 2, 'indium_ingot', 1, 'void_dust', 1, 'gravity_coil', 3, 12, false],
  ['r3_alc_neural_batch', 'microprocessor', 1, 'bio_composite', 1, 'amber_sap', 1, 'neural_core', 3, 12, false],
  ['r3_alc_warp_batch', 'indium_ingot', 1, 'emeril_ingot', 1, 'quantum_conduit', 1, 'warp_stabilizer', 3, 12, false],
  ['r3_alc_solar_batch', 'silicon_wafer', 1, 'glass_pane', 2, 'phosphor', 1, 'solar_cell_array', 3, 10, false],
  ['r3_alc_thruster_batch', 'ferro_ceramic', 1, 'plasma_cell', 1, 'geothermal_core', 1, 'thruster_nozzle', 3, 11, false],
  ['r3_alc_sensor_batch', 'optical_fiber', 1, 'microprocessor', 1, 'pure_quartz', 1, 'sensor_matrix', 3, 11, false],
  ['r3_alc_gyro_batch', 'magnetized_ferrite', 1, 'kinetic_bearing', 1, 'star_bronze', 1, 'gyro_stabilizer', 3, 11, false],
  ['r3_alc_capacitor_batch', 'sodium_nitrate', 2, 'superconductor_wire', 1, 'di_hydrogen', 2, 'capacitor_bank', 3, 10, false],
  ['r3_alc_photonic_batch', 'holo_lens', 1, 'silicon_wafer', 1, 'astral_quartz', 1, 'photonic_chip', 3, 12, false],
  ['r3_alc_hull_batch', 'tempered_alloy', 1, 'ferro_ceramic', 1, 'basalt_ore', 2, 'pressure_hull_plate', 3, 10, false],
  ['r3_alc_rail_batch', 'magnetite', 2, 'pure_ferrite', 2, 'superconductor_wire', 1, 'magnetic_rail', 3, 11, false],
  ['r3_alc_injector_batch', 'plasma_cell', 1, 'emeril_ingot', 1, 'uranium', 1, 'plasma_injector', 3, 12, false],
  ['r3_alc_cryo_man_batch', 'cryo_gel', 2, 'hydraulic_piston', 1, 'cryo_ice', 2, 'cryo_manifold', 3, 11, false],
  ['r3_alc_fusion_batch', 'geothermal_core', 1, 'uranium', 2, 'plasma_cell', 1, 'fusion_coupler', 3, 12, false],
  ['r3_alc_antenna_batch', 'chromatic_metal', 2, 'optical_fiber', 1, 'star_salt', 1, 'subspace_antenna', 3, 11, false],
  ['r3_alc_nanite_batch', 'acidic_solvent', 1, 'microprocessor', 1, 'void_dust', 1, 'nanite_fabricator', 3, 12, false],
  ['r3_alc_storm_synth', 'plasma_cell', 1, 'cryo_gel', 1, 'indium', 1, 'storm_crystal', 1, 14, false],
  ['r3_alc_chrono_synth', 'void_dust', 2, 'quantum_conduit', 1, 'star_salt', 2, 'chrono_dust', 1, 15, false],
  ['r3_alc_singularity_synth', 'void_dust', 2, 'indium_ingot', 1, 'gravity_coil', 1, 'singularity_seed', 1, 16, false],
];

function hydrateR1(t: R1Tuple): RefinerRecipe {
  const outName = getMaterialDef(t[3])?.name ?? t[3];
  return {
    id: t[0],
    tier: 1,
    inputs: [{ materialId: normalizeMaterialId(t[1]), qty: t[2] }],
    outputId: normalizeMaterialId(t[3]),
    outputQty: t[4],
    secPerBatch: t[5],
    isPrimary: t[6],
    label: `${outName} ×${t[4]}`,
  };
}

function hydrateR2(t: R2Tuple): RefinerRecipe {
  const outName = getMaterialDef(t[5])?.name ?? t[5];
  return {
    id: t[0],
    tier: 2,
    inputs: [
      { materialId: normalizeMaterialId(t[1]), qty: t[2] },
      { materialId: normalizeMaterialId(t[3]), qty: t[4] },
    ],
    outputId: normalizeMaterialId(t[5]),
    outputQty: t[6],
    secPerBatch: t[7],
    isPrimary: t[8],
    label: `${outName} ×${t[6]}`,
  };
}

function hydrateR3(t: R3Tuple): RefinerRecipe {
  const outName = getMaterialDef(t[7])?.name ?? t[7];
  return {
    id: t[0],
    tier: 3,
    inputs: [
      { materialId: normalizeMaterialId(t[1]), qty: t[2] },
      { materialId: normalizeMaterialId(t[3]), qty: t[4] },
      { materialId: normalizeMaterialId(t[5]), qty: t[6] },
    ],
    outputId: normalizeMaterialId(t[7]),
    outputQty: t[8],
    secPerBatch: t[9],
    isPrimary: t[10],
    label: `${outName} ×${t[8]}`,
  };
}

const ALL_REFINER_RECIPES: readonly RefinerRecipe[] = [
  ...TIER_1_RECIPES.map(hydrateR1),
  ...TIER_2_RECIPES.map(hydrateR2),
  ...TIER_3_RECIPES.map(hydrateR3),
];

const RECIPE_BY_ID = new Map<string, RefinerRecipe>(
  ALL_REFINER_RECIPES.map((r) => [r.id, r]),
);

const PRIMARY_RECIPE_BY_OUTPUT = new Map<string, RefinerRecipe>();
for (const r of ALL_REFINER_RECIPES) {
  if (r.isPrimary && !PRIMARY_RECIPE_BY_OUTPUT.has(r.outputId)) {
    PRIMARY_RECIPE_BY_OUTPUT.set(r.outputId, r);
  }
}

export function getAllRefinerRecipes(): readonly RefinerRecipe[] {
  return ALL_REFINER_RECIPES;
}

export function getRefinerRecipesByTier(tier: RefinerTier): RefinerRecipe[] {
  return ALL_REFINER_RECIPES.filter((r) => r.tier === tier);
}

export function getRefinerRecipe(recipeId: string): RefinerRecipe | undefined {
  return RECIPE_BY_ID.get(recipeId);
}

export function getPrimaryRecipeForOutput(materialId: string): RefinerRecipe | undefined {
  return PRIMARY_RECIPE_BY_OUTPUT.get(normalizeMaterialId(materialId));
}

export interface MissingCraftStep {
  recipeId: string;
  outputId: string;
  batches: number;
  inputsNeeded: Record<string, number>;
}

export interface MissingCraftPlan {
  targetId: string;
  qtyNeeded: number;
  canCraftNow: boolean;
  steps: MissingCraftStep[];
  missingRawMaterials: Record<string, number>;
}

/**
 * Cycle-safe DAG dependency solver for 1-tap "Craft missing" chains.
 * Strictly traverses ONLY isPrimary === true synthesis recipes with a visiting Set & maxDepth = 8,
 * guaranteeing multiplication alchemy loops never infinite-recurse.
 */
export function planMissingCraftChain(
  rawTargetId: string,
  qtyNeeded: number,
  currentStock: Record<string, number>,
): MissingCraftPlan {
  const targetId = normalizeMaterialId(rawTargetId);
  const need = Math.max(1, Math.ceil(qtyNeeded));

  // Work on a normalized mutable stock copy so sibling branches share stock accurately
  const virtualStock: Record<string, number> = {};
  for (const [k, v] of Object.entries(currentStock)) {
    const canon = normalizeMaterialId(k);
    virtualStock[canon] = (virtualStock[canon] ?? 0) + Math.max(0, Math.floor(v));
  }

  const steps: MissingCraftStep[] = [];
  const missingRawMaterials: Record<string, number> = {};
  const maxDepth = 8;

  const resolveItem = (
    itemId: string,
    amount: number,
    visiting: Set<string>,
    depth: number,
  ): void => {
    const available = virtualStock[itemId] ?? 0;
    if (available >= amount) {
      virtualStock[itemId] = available - amount;
      return;
    }

    const deficit = amount - available;
    virtualStock[itemId] = 0;

    if (depth >= maxDepth || visiting.has(itemId)) {
      missingRawMaterials[itemId] = (missingRawMaterials[itemId] ?? 0) + deficit;
      return;
    }

    const primary = PRIMARY_RECIPE_BY_OUTPUT.get(itemId);
    if (!primary) {
      missingRawMaterials[itemId] = (missingRawMaterials[itemId] ?? 0) + deficit;
      return;
    }

    const batches = Math.ceil(deficit / primary.outputQty);
    const nextVisiting = new Set(visiting);
    nextVisiting.add(itemId);

    const inputsNeeded: Record<string, number> = {};
    for (const ing of primary.inputs) {
      const totalReq = ing.qty * batches;
      inputsNeeded[ing.materialId] = (inputsNeeded[ing.materialId] ?? 0) + totalReq;
      resolveItem(ing.materialId, totalReq, nextVisiting, depth + 1);
    }

    // Record step in topological order (inputs resolved before parent)
    const existingStep = steps.find((s) => s.recipeId === primary.id);
    if (existingStep) {
      existingStep.batches += batches;
      for (const [k, v] of Object.entries(inputsNeeded)) {
        existingStep.inputsNeeded[k] = (existingStep.inputsNeeded[k] ?? 0) + v;
      }
    } else {
      steps.push({
        recipeId: primary.id,
        outputId: primary.outputId,
        batches,
        inputsNeeded,
      });
    }

    const produced = batches * primary.outputQty;
    const surplus = produced - deficit;
    if (surplus > 0) {
      virtualStock[itemId] = (virtualStock[itemId] ?? 0) + surplus;
    }
  };

  resolveItem(targetId, need, new Set<string>(), 0);

  return {
    targetId,
    qtyNeeded: need,
    canCraftNow: Object.keys(missingRawMaterials).length === 0,
    steps,
    missingRawMaterials,
  };
}

/**
 * Executes a planned craft chain atomically in topological order against a material stock record.
 */
export function executeCraftPlanOnStock(
  plan: MissingCraftPlan,
  currentStock: Record<string, number>,
): { ok: boolean; nextStock: Record<string, number>; craftedCount: number } {
  if (!plan.canCraftNow) {
    return { ok: false, nextStock: { ...currentStock }, craftedCount: 0 };
  }

  const nextStock: Record<string, number> = {};
  for (const [k, v] of Object.entries(currentStock)) {
    const canon = normalizeMaterialId(k);
    nextStock[canon] = (nextStock[canon] ?? 0) + v;
  }

  let craftedCount = 0;
  for (const step of plan.steps) {
    const recipe = RECIPE_BY_ID.get(step.recipeId);
    if (!recipe) {
      return { ok: false, nextStock: { ...currentStock }, craftedCount: 0 };
    }
    for (const ing of recipe.inputs) {
      const req = ing.qty * step.batches;
      const have = nextStock[ing.materialId] ?? 0;
      if (have < req) {
        return { ok: false, nextStock: { ...currentStock }, craftedCount: 0 };
      }
      nextStock[ing.materialId] = have - req;
    }
    const produced = recipe.outputQty * step.batches;
    nextStock[recipe.outputId] = (nextStock[recipe.outputId] ?? 0) + produced;
    craftedCount += produced;
  }

  return { ok: true, nextStock, craftedCount };
}

export interface RefinerAdvanceResult {
  nextQueues: RefinerJob[];
  producedMaterials: Record<string, number>;
  completedRecipeIds: string[];
}

/**
 * Pure simulation stepper for 1/2/3-input Refiner queues.
 * Used both at 60 Hz inside simClock and during monotonic offline AFK catch-up.
 */
export function advanceRefinerQueues(
  queues: readonly RefinerJob[],
  dtSec: number,
): RefinerAdvanceResult {
  if (queues.length === 0 || dtSec <= 0) {
    return { nextQueues: [...queues], producedMaterials: {}, completedRecipeIds: [] };
  }

  const nextQueues: RefinerJob[] = [];
  const producedMaterials: Record<string, number> = {};
  const completedRecipeIds: string[] = [];

  for (const job of queues) {
    const recipe = RECIPE_BY_ID.get(job.recipeId);
    if (!recipe) continue;

    const remainingBatches = Math.max(0, job.batchesTotal - job.batchesDone);
    if (remainingBatches === 0) continue;

    const totalSec = job.progressSec + dtSec;
    const newlyCompleted = Math.min(
      remainingBatches,
      Math.floor(totalSec / job.secPerBatch),
    );
    const nextDone = job.batchesDone + newlyCompleted;
    const leftoverSec = totalSec - newlyCompleted * job.secPerBatch;

    if (newlyCompleted > 0) {
      const outQty = newlyCompleted * recipe.outputQty;
      producedMaterials[recipe.outputId] =
        (producedMaterials[recipe.outputId] ?? 0) + outQty;
      completedRecipeIds.push(recipe.id);
    }

    if (nextDone < job.batchesTotal) {
      nextQueues.push({
        ...job,
        batchesDone: nextDone,
        progressSec: leftoverSec,
      });
    }
  }

  return { nextQueues, producedMaterials, completedRecipeIds };
}
