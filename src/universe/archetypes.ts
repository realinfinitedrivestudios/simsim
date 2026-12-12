import { STARTER_PORTAL_CODE, type PortalCoords } from '../types/simContract';
import { createSeededRng } from './prng';
import {
  decodePortalCode,
  getGalaxyType,
  getSystemInfo,
  STARTER_COORDS,
  type GalaxyType,
} from './seedEngine';

export type ArchetypeId =
  | 'lush_meadow'
  | 'oceanic_archipelago'
  | 'desert_canyon'
  | 'volcanic_basalt'
  | 'frozen_tundra'
  | 'toxic_fungal_marsh'
  | 'irradiated_crystal_wastes'
  | 'bioluminescent_twilight'
  | 'shattered_low_grav'
  | 'floating_sky_isles'
  | 'verdant_rainforest'
  | 'obsidian_stormworld'
  | 'relic_ruin_world'
  | 'gas_giant_floating_rim';

export interface ArchetypeModifiers {
  solarMult: number;
  coolingBonus: number;
  yieldMult: number;
  auraRadiusMult: number;
  stormSparksMult: number;
  baseHeatLoad: number;
  hazardDrainMult: number;
}

export interface ArchetypeAtmosphere {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  companionSunColor: string;
  hemiSky: string;
  hemiGround: string;
  waterColor: string;
  strataColors: [string, string, string, string]; // [underwater silt, shoreline sand, flat turf, cliff rock]
  floraColors: [string, string, string];
  particleColor: string;
  stormWeatherType: 'rain' | 'ash' | 'blizzard' | 'spores' | 'lightning' | 'dust';
}

export interface PlanetaryArchetype {
  id: ArchetypeId;
  name: string;
  seaLevel: number;
  flatness: number; // phi
  terraceSteps: number; // S
  reliefMeters: number;
  gravityG: number;
  weatherLabel: string;
  hazardTier: 'Mild' | 'Moderate' | 'Severe' | 'Extreme';
  veins: [string, string, string, string];
  ruleSummary: string;
  modifiers: ArchetypeModifiers;
  atmosphere: ArchetypeAtmosphere;
}

export const ARCHETYPE_IDS: readonly ArchetypeId[] = [
  'lush_meadow',
  'oceanic_archipelago',
  'desert_canyon',
  'volcanic_basalt',
  'frozen_tundra',
  'toxic_fungal_marsh',
  'irradiated_crystal_wastes',
  'bioluminescent_twilight',
  'shattered_low_grav',
  'floating_sky_isles',
  'verdant_rainforest',
  'obsidian_stormworld',
  'relic_ruin_world',
  'gas_giant_floating_rim',
];

export const PLANETARY_ARCHETYPES: Record<ArchetypeId, PlanetaryArchetype> = {
  lush_meadow: {
    id: 'lush_meadow',
    name: 'Lush meadow',
    seaLevel: 0.28,
    flatness: 0.72,
    terraceSteps: 4,
    reliefMeters: 14,
    gravityG: 1.0,
    weatherLabel: 'Mild squalls',
    hazardTier: 'Mild',
    veins: ['Carbon', 'Copper', 'Amber sap', 'Bio-resin'],
    ruleSummary: '+15% bio & food output · balanced starter world',
    modifiers: {
      solarMult: 1.0,
      coolingBonus: 5,
      yieldMult: 1.15,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.0,
      baseHeatLoad: 0,
      hazardDrainMult: 0.55,
    },
    atmosphere: {
      skyTop: '#0d1b2e',
      skyHorizon: '#1d324c',
      fogColor: '#16273c',
      fogDensity: 0.0085,
      sunColor: '#ffe2b4',
      companionSunColor: '#7dd3fc',
      hemiSky: '#86c5f4',
      hemiGround: '#3d4c3b',
      waterColor: '#1e6e8c',
      strataColors: ['#2a4654', '#b89f74', '#4d7a56', '#4a505c'],
      floraColors: ['#34d399', '#4ade80', '#2dd4bf'],
      particleColor: '#fde68a',
      stormWeatherType: 'rain',
    },
  },
  oceanic_archipelago: {
    id: 'oceanic_archipelago',
    name: 'Oceanic archipelago',
    seaLevel: 0.56,
    flatness: 0.68,
    terraceSteps: 3,
    reliefMeters: 11,
    gravityG: 0.95,
    weatherLabel: 'Monsoon surges',
    hazardTier: 'Moderate',
    veins: ['Deep kelp', 'Star salt', 'Abyssal pearl', 'Cobalt'],
    ruleSummary: '+30% hydro-cooling · compact island chains',
    modifiers: {
      solarMult: 0.95,
      coolingBonus: 30,
      yieldMult: 1.08,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.15,
      baseHeatLoad: -5,
      hazardDrainMult: 0.9,
    },
    atmosphere: {
      skyTop: '#0b1e33',
      skyHorizon: '#1a4261',
      fogColor: '#15364f',
      fogDensity: 0.009,
      sunColor: '#fff0cc',
      companionSunColor: '#38bdf8',
      hemiSky: '#7dd3fc',
      hemiGround: '#244d5c',
      waterColor: '#0e7490',
      strataColors: ['#164457', '#d8c398', '#3c7a72', '#3f4e5c'],
      floraColors: ['#2dd4bf', '#38bdf8', '#5eead4'],
      particleColor: '#bae6fd',
      stormWeatherType: 'rain',
    },
  },
  desert_canyon: {
    id: 'desert_canyon',
    name: 'Desert canyon',
    seaLevel: 0.14,
    flatness: 0.78,
    terraceSteps: 5,
    reliefMeters: 22,
    gravityG: 1.05,
    weatherLabel: 'Thermal heatwaves',
    hazardTier: 'Moderate',
    veins: ['Silicate', 'Pure quartz', 'Copper', 'Solar crystal'],
    ruleSummary: '+40% solar power · +15% daytime heat load',
    modifiers: {
      solarMult: 1.4,
      coolingBonus: 0,
      yieldMult: 1.05,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.1,
      baseHeatLoad: 15,
      hazardDrainMult: 1.1,
    },
    atmosphere: {
      skyTop: '#231618',
      skyHorizon: '#593326',
      fogColor: '#3d241f',
      fogDensity: 0.0082,
      sunColor: '#ffcf86',
      companionSunColor: '#fb923c',
      hemiSky: '#f5b982',
      hemiGround: '#5c3b2c',
      waterColor: '#2d6a6e',
      strataColors: ['#574337', '#cfa174', '#a86e48', '#613c32'],
      floraColors: ['#f59e0b', '#fbbf24', '#84cc16'],
      particleColor: '#fcd34d',
      stormWeatherType: 'dust',
    },
  },
  volcanic_basalt: {
    id: 'volcanic_basalt',
    name: 'Volcanic basalt',
    seaLevel: 0.22,
    flatness: 0.62,
    terraceSteps: 6,
    reliefMeters: 24,
    gravityG: 1.25,
    weatherLabel: 'Superheated ash storms',
    hazardTier: 'Severe',
    veins: ['Basalt ore', 'Geothermal core', 'Sulfur gas', 'Cadmium'],
    ruleSummary: '+50% refiner output · +20 baseline heat load',
    modifiers: {
      solarMult: 0.9,
      coolingBonus: -10,
      yieldMult: 1.35,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.25,
      baseHeatLoad: 20,
      hazardDrainMult: 1.45,
    },
    atmosphere: {
      skyTop: '#170e12',
      skyHorizon: '#421d1a',
      fogColor: '#291516',
      fogDensity: 0.0095,
      sunColor: '#ff9d6e',
      companionSunColor: '#f97316',
      hemiSky: '#e87f5a',
      hemiGround: '#2d1c1b',
      waterColor: '#c2410c',
      strataColors: ['#4a251c', '#57362e', '#3c3438', '#252129'],
      floraColors: ['#fb923c', '#f59e0b', '#ef4444'],
      particleColor: '#fb923c',
      stormWeatherType: 'ash',
    },
  },
  frozen_tundra: {
    id: 'frozen_tundra',
    name: 'Frozen tundra',
    seaLevel: 0.3,
    flatness: 0.74,
    terraceSteps: 4,
    reliefMeters: 18,
    gravityG: 1.1,
    weatherLabel: 'Sub-zero blizzards',
    hazardTier: 'Severe',
    veins: ['Cryo-ice', 'Di-hydrogen', 'Ferrite dust', 'Pure quartz'],
    ruleSummary: '+30% passive cooling · intense storm shield drain',
    modifiers: {
      solarMult: 0.85,
      coolingBonus: 30,
      yieldMult: 1.05,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.2,
      baseHeatLoad: -15,
      hazardDrainMult: 1.5,
    },
    atmosphere: {
      skyTop: '#0d1829',
      skyHorizon: '#2a4563',
      fogColor: '#1f334a',
      fogDensity: 0.0092,
      sunColor: '#e0f2fe',
      companionSunColor: '#93c5fd',
      hemiSky: '#bae6fd',
      hemiGround: '#3e536b',
      waterColor: '#1d4ed8',
      strataColors: ['#2a4259', '#94b2cc', '#cbdce8', '#4e6073'],
      floraColors: ['#7dd3fc', '#bae6fd', '#67e8f9'],
      particleColor: '#e0f2fe',
      stormWeatherType: 'blizzard',
    },
  },
  toxic_fungal_marsh: {
    id: 'toxic_fungal_marsh',
    name: 'Toxic fungal marsh',
    seaLevel: 0.42,
    flatness: 0.66,
    terraceSteps: 3,
    reliefMeters: 13,
    gravityG: 0.9,
    weatherLabel: 'Acidic spore rain',
    hazardTier: 'Severe',
    veins: ['Bio-resin', 'Phosphor', 'Sulfur gas', 'Emeril'],
    ruleSummary: '+25% chemical refining · acid storms test habitats',
    modifiers: {
      solarMult: 0.85,
      coolingBonus: 10,
      yieldMult: 1.25,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.15,
      baseHeatLoad: 5,
      hazardDrainMult: 1.35,
    },
    atmosphere: {
      skyTop: '#121e19',
      skyHorizon: '#2c4230',
      fogColor: '#1e3023',
      fogDensity: 0.0102,
      sunColor: '#d9f99d',
      companionSunColor: '#86efac',
      hemiSky: '#a3e635',
      hemiGround: '#2f3d28',
      waterColor: '#4d7c0f',
      strataColors: ['#2d4026', '#748248', '#4f6b40', '#394238'],
      floraColors: ['#a3e635', '#34d399', '#bef264'],
      particleColor: '#bef264',
      stormWeatherType: 'spores',
    },
  },
  irradiated_crystal_wastes: {
    id: 'irradiated_crystal_wastes',
    name: 'Irradiated crystal wastes',
    seaLevel: 0.18,
    flatness: 0.7,
    terraceSteps: 5,
    reliefMeters: 20,
    gravityG: 1.15,
    weatherLabel: 'Gamma bursts',
    hazardTier: 'Severe',
    veins: ['Uranium', 'Phosphor', 'Magnetite', 'Storm crystal'],
    ruleSummary: '+35% ore & crystal yield · radiation storms',
    modifiers: {
      solarMult: 1.1,
      coolingBonus: 0,
      yieldMult: 1.35,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.3,
      baseHeatLoad: 10,
      hazardDrainMult: 1.45,
    },
    atmosphere: {
      skyTop: '#141914',
      skyHorizon: '#38452a',
      fogColor: '#252e1f',
      fogDensity: 0.009,
      sunColor: '#fef08a',
      companionSunColor: '#a3e635',
      hemiSky: '#d9f99d',
      hemiGround: '#3d3f2e',
      waterColor: '#65a30d',
      strataColors: ['#3b402c', '#8f8959', '#6e7350', '#40453c'],
      floraColors: ['#fde047', '#a3e635', '#facc15'],
      particleColor: '#fef08a',
      stormWeatherType: 'spores',
    },
  },
  bioluminescent_twilight: {
    id: 'bioluminescent_twilight',
    name: 'Bioluminescent twilight',
    seaLevel: 0.36,
    flatness: 0.72,
    terraceSteps: 4,
    reliefMeters: 16,
    gravityG: 0.85,
    weatherLabel: 'Ionized fog',
    hazardTier: 'Moderate',
    veins: ['Biolume nectar', 'Cobalt', 'Indium', 'Whispering shard'],
    ruleSummary: '-25% solar · +35% beacon & twilight output',
    modifiers: {
      solarMult: 0.75,
      coolingBonus: 15,
      yieldMult: 1.25,
      auraRadiusMult: 1.15,
      stormSparksMult: 1.35,
      baseHeatLoad: -5,
      hazardDrainMult: 0.95,
    },
    atmosphere: {
      skyTop: '#0a0d1f',
      skyHorizon: '#1c244d',
      fogColor: '#131936',
      fogDensity: 0.0105,
      sunColor: '#a5b4fc',
      companionSunColor: '#38bdf8',
      hemiSky: '#818cf8',
      hemiGround: '#242747',
      waterColor: '#1d4ed8',
      strataColors: ['#1b2142', '#475580', '#31426b', '#262b47'],
      floraColors: ['#c084fc', '#38bdf8', '#2dd4bf'],
      particleColor: '#c084fc',
      stormWeatherType: 'spores',
    },
  },
  shattered_low_grav: {
    id: 'shattered_low_grav',
    name: 'Shattered low-grav',
    seaLevel: 0.08,
    flatness: 0.76,
    terraceSteps: 5,
    reliefMeters: 26,
    gravityG: 0.45,
    weatherLabel: 'Micro-meteors',
    hazardTier: 'Moderate',
    veins: ['Void dust', 'Gravitino orb', 'Magnetite', 'Indium'],
    ruleSummary: '+20% adjacency aura radius · low-gravity vistas',
    modifiers: {
      solarMult: 1.15,
      coolingBonus: 12,
      yieldMult: 1.18,
      auraRadiusMult: 1.2,
      stormSparksMult: 1.2,
      baseHeatLoad: 0,
      hazardDrainMult: 1.05,
    },
    atmosphere: {
      skyTop: '#090b12',
      skyHorizon: '#1d2233',
      fogColor: '#141826',
      fogDensity: 0.0076,
      sunColor: '#f1f5f9',
      companionSunColor: '#c084fc',
      hemiSky: '#94a3b8',
      hemiGround: '#2d3142',
      waterColor: '#312e81',
      strataColors: ['#292d3b', '#6d7387', '#53586b', '#333747'],
      floraColors: ['#e2e8f0', '#c084fc', '#93c5fd'],
      particleColor: '#e2e8f0',
      stormWeatherType: 'dust',
    },
  },
  floating_sky_isles: {
    id: 'floating_sky_isles',
    name: 'Floating sky isles',
    seaLevel: 0.48,
    flatness: 0.75,
    terraceSteps: 6,
    reliefMeters: 28,
    gravityG: 0.65,
    weatherLabel: 'High-altitude crosswinds',
    hazardTier: 'Moderate',
    veins: ['Pure quartz', 'Emeril', 'Gravitino orb', 'Oxygen'],
    ruleSummary: '+35% wind & relay power · high sky terraces',
    modifiers: {
      solarMult: 1.35,
      coolingBonus: 20,
      yieldMult: 1.12,
      auraRadiusMult: 1.1,
      stormSparksMult: 1.25,
      baseHeatLoad: -8,
      hazardDrainMult: 1.0,
    },
    atmosphere: {
      skyTop: '#0f2338',
      skyHorizon: '#356085',
      fogColor: '#234663',
      fogDensity: 0.008,
      sunColor: '#fef3c7',
      companionSunColor: '#7dd3fc',
      hemiSky: '#bae6fd',
      hemiGround: '#3d5866',
      waterColor: '#0284c7',
      strataColors: ['#2c4f66', '#b8c4c9', '#5a8f7b', '#4b5b6b'],
      floraColors: ['#34d399', '#7dd3fc', '#fde68a'],
      particleColor: '#e0f2fe',
      stormWeatherType: 'rain',
    },
  },
  verdant_rainforest: {
    id: 'verdant_rainforest',
    name: 'Verdant rainforest',
    seaLevel: 0.38,
    flatness: 0.64,
    terraceSteps: 4,
    reliefMeters: 17,
    gravityG: 1.0,
    weatherLabel: 'Humid super-storms',
    hazardTier: 'Moderate',
    veins: ['Carbon', 'Amber sap', 'Bio-resin', 'Sodium'],
    ruleSummary: '+25% harvest yields · frequent storm cycles',
    modifiers: {
      solarMult: 0.92,
      coolingBonus: 14,
      yieldMult: 1.25,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.2,
      baseHeatLoad: 6,
      hazardDrainMult: 1.0,
    },
    atmosphere: {
      skyTop: '#0c1f1c',
      skyHorizon: '#1f473e',
      fogColor: '#16362f',
      fogDensity: 0.0098,
      sunColor: '#fde68a',
      companionSunColor: '#34d399',
      hemiSky: '#6ee7b7',
      hemiGround: '#244234',
      waterColor: '#0f766e',
      strataColors: ['#1c3d35', '#878c62', '#2f6e49', '#354a3f'],
      floraColors: ['#10b981', '#34d399', '#84cc16'],
      particleColor: '#a7f3d0',
      stormWeatherType: 'rain',
    },
  },
  obsidian_stormworld: {
    id: 'obsidian_stormworld',
    name: 'Obsidian stormworld',
    seaLevel: 0.24,
    flatness: 0.6,
    terraceSteps: 6,
    reliefMeters: 25,
    gravityG: 1.45,
    weatherLabel: 'Perpetual lightning',
    hazardTier: 'Extreme',
    veins: ['Storm crystal', 'Magnetite', 'Indium', 'Uranium'],
    ruleSummary: '+60% storm surge output · extreme shield drain',
    modifiers: {
      solarMult: 0.8,
      coolingBonus: 5,
      yieldMult: 1.2,
      auraRadiusMult: 1.0,
      stormSparksMult: 1.6,
      baseHeatLoad: 10,
      hazardDrainMult: 1.75,
    },
    atmosphere: {
      skyTop: '#090a14',
      skyHorizon: '#23203d',
      fogColor: '#161529',
      fogDensity: 0.0102,
      sunColor: '#c4b5fd',
      companionSunColor: '#38bdf8',
      hemiSky: '#818cf8',
      hemiGround: '#1d1b2e',
      waterColor: '#3730a3',
      strataColors: ['#1b1a29', '#3f3e59', '#2c2c40', '#181826'],
      floraColors: ['#38bdf8', '#a855f7', '#60a5fa'],
      particleColor: '#93c5fd',
      stormWeatherType: 'lightning',
    },
  },
  relic_ruin_world: {
    id: 'relic_ruin_world',
    name: 'Relic ruin world',
    seaLevel: 0.26,
    flatness: 0.78,
    terraceSteps: 4,
    reliefMeters: 15,
    gravityG: 1.0,
    weatherLabel: 'Anomaly pulses',
    hazardTier: 'Moderate',
    veins: ['Ancient fossil core', 'Relic circuit', 'Pure ferrite', 'Copper'],
    ruleSummary: '+30% research & crafting speed · wide plateaus',
    modifiers: {
      solarMult: 1.05,
      coolingBonus: 8,
      yieldMult: 1.3,
      auraRadiusMult: 1.1,
      stormSparksMult: 1.25,
      baseHeatLoad: 0,
      hazardDrainMult: 0.9,
    },
    atmosphere: {
      skyTop: '#141521',
      skyHorizon: '#3d394f',
      fogColor: '#282638',
      fogDensity: 0.0086,
      sunColor: '#fde68a',
      companionSunColor: '#e879f9',
      hemiSky: '#cbd5e1',
      hemiGround: '#4a423e',
      waterColor: '#0e7490',
      strataColors: ['#3a3640', '#ab9d85', '#786e63', '#494552'],
      floraColors: ['#fbbf24', '#38bdf8', '#c084fc'],
      particleColor: '#fde68a',
      stormWeatherType: 'dust',
    },
  },
  gas_giant_floating_rim: {
    id: 'gas_giant_floating_rim',
    name: 'Gas giant floating rim',
    seaLevel: 0.6,
    flatness: 0.8,
    terraceSteps: 3,
    reliefMeters: 19,
    gravityG: 1.65,
    weatherLabel: 'Pressure gales',
    hazardTier: 'Extreme',
    veins: ['Singularity seed', 'Sulfur gas', 'Indium', 'Di-hydrogen'],
    ruleSummary: '+45% alloy & wind output · apex frontier',
    modifiers: {
      solarMult: 1.45,
      coolingBonus: 20,
      yieldMult: 1.45,
      auraRadiusMult: 1.05,
      stormSparksMult: 1.5,
      baseHeatLoad: 12,
      hazardDrainMult: 1.65,
    },
    atmosphere: {
      skyTop: '#1c1026',
      skyHorizon: '#59335c',
      fogColor: '#3b2140',
      fogDensity: 0.0094,
      sunColor: '#fdba74',
      companionSunColor: '#e879f9',
      hemiSky: '#f0abfc',
      hemiGround: '#452747',
      waterColor: '#7e22ce',
      strataColors: ['#40234a', '#b38b96', '#7d5b7a', '#4a3552'],
      floraColors: ['#f472b6', '#fbbf24', '#c084fc'],
      particleColor: '#f5d0fe',
      stormWeatherType: 'lightning',
    },
  },
};

const GALAXY_WEIGHT_BIAS: Record<GalaxyType, ArchetypeId[]> = {
  normal: [...ARCHETYPE_IDS],
  lush: [
    'lush_meadow',
    'lush_meadow',
    'verdant_rainforest',
    'verdant_rainforest',
    'oceanic_archipelago',
    'floating_sky_isles',
    'bioluminescent_twilight',
    'relic_ruin_world',
    'desert_canyon',
  ],
  harsh: [
    'volcanic_basalt',
    'volcanic_basalt',
    'frozen_tundra',
    'frozen_tundra',
    'obsidian_stormworld',
    'obsidian_stormworld',
    'toxic_fungal_marsh',
    'irradiated_crystal_wastes',
    'gas_giant_floating_rim',
  ],
  exotic: [
    'bioluminescent_twilight',
    'floating_sky_isles',
    'shattered_low_grav',
    'gas_giant_floating_rim',
    'irradiated_crystal_wastes',
    'relic_ruin_world',
    'obsidian_stormworld',
  ],
  ancient_relic: [
    'relic_ruin_world',
    'relic_ruin_world',
    'relic_ruin_world',
    'shattered_low_grav',
    'desert_canyon',
    'bioluminescent_twilight',
    'lush_meadow',
  ],
  shattered: [
    'shattered_low_grav',
    'shattered_low_grav',
    'floating_sky_isles',
    'obsidian_stormworld',
    'volcanic_basalt',
    'gas_giant_floating_rim',
    'irradiated_crystal_wastes',
  ],
};

export interface PlanetProfile {
  portalCode: string;
  coords: PortalCoords;
  planetName: string;
  systemName: string;
  galaxyType: GalaxyType;
  archetype: PlanetaryArchetype;
  isStarterWorld: boolean;
  terrainSeed: string;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI'];

export function resolvePlanetProfile(portalCodeOrCoords: string | PortalCoords): PlanetProfile {
  let coords: PortalCoords;
  let canonicalCode: string;

  if (typeof portalCodeOrCoords === 'string') {
    const decoded = decodePortalCode(portalCodeOrCoords);
    if (decoded.ok) {
      coords = decoded.coords;
      canonicalCode = decoded.canonicalCode;
    } else {
      coords = STARTER_COORDS;
      canonicalCode = STARTER_PORTAL_CODE;
    }
  } else {
    coords = portalCodeOrCoords;
    canonicalCode =
      coords.galaxy === STARTER_COORDS.galaxy &&
      coords.sectorX === STARTER_COORDS.sectorX &&
      coords.sectorY === STARTER_COORDS.sectorY &&
      coords.sectorZ === STARTER_COORDS.sectorZ &&
      coords.systemIdx === STARTER_COORDS.systemIdx &&
      coords.planetIdx === STARTER_COORDS.planetIdx &&
      coords.tileX === STARTER_COORDS.tileX &&
      coords.tileZ === STARTER_COORDS.tileZ
        ? STARTER_PORTAL_CODE
        : `${coords.galaxy}:${coords.sectorX}:${coords.sectorY}:${coords.sectorZ}:${coords.systemIdx}:${coords.planetIdx}`;
  }

  const isStarterWorld =
    canonicalCode === STARTER_PORTAL_CODE ||
    (coords.galaxy === STARTER_COORDS.galaxy &&
      coords.sectorX === STARTER_COORDS.sectorX &&
      coords.sectorY === STARTER_COORDS.sectorY &&
      coords.sectorZ === STARTER_COORDS.sectorZ &&
      coords.systemIdx === STARTER_COORDS.systemIdx &&
      coords.planetIdx === STARTER_COORDS.planetIdx);

  const sys = getSystemInfo(
    coords.galaxy,
    coords.sectorX,
    coords.sectorY,
    coords.sectorZ,
    coords.systemIdx,
  );
  const galaxyType = getGalaxyType(coords.galaxy);

  let archetypeId: ArchetypeId;
  if (isStarterWorld) {
    archetypeId = 'lush_meadow';
  } else {
    const rng = createSeededRng(
      `planet-arch:${coords.galaxy}:${coords.sectorX}:${coords.sectorY}:${coords.sectorZ}:${coords.systemIdx}:${coords.planetIdx}`,
    );
    const pool = GALAXY_WEIGHT_BIAS[galaxyType];
    archetypeId = rng.pick(pool);
  }

  const archetype = PLANETARY_ARCHETYPES[archetypeId];
  const numeral = ROMAN[coords.planetIdx % ROMAN.length] ?? 'I';
  const terrainSeed = `terrain:${coords.galaxy}:${coords.sectorX}:${coords.sectorY}:${coords.sectorZ}:${coords.systemIdx}:${coords.planetIdx}`;

  return {
    portalCode: canonicalCode,
    coords,
    planetName: isStarterWorld ? 'Aurelia Prime' : `${sys.name} ${numeral}`,
    systemName: sys.name,
    galaxyType,
    archetype,
    isStarterWorld,
    terrainSeed,
  };
}
