import type {
  BuildingType,
  CraftRecipeId,
  InRunUpgradeId,
  MetaRelicId,
  ResourceId,
  SprintAnomalyChoice,
} from '../types/simContract';

export interface ResourceSpec {
  id: ResourceId;
  name: string;
  unit: string;
  accentVar: string;
}

export const RESOURCE_ATLAS: Record<ResourceId, ResourceSpec> = {
  regolith: {
    id: 'regolith',
    name: 'Regolith',
    unit: 't',
    accentVar: 'var(--color-accent-regolith)',
  },
  alloy: {
    id: 'alloy',
    name: 'Alloy',
    unit: 'u',
    accentVar: 'var(--color-accent-alloy)',
  },
  energy: {
    id: 'energy',
    name: 'Energy',
    unit: 'MW',
    accentVar: 'var(--color-accent-solar)',
  },
  biogel: {
    id: 'biogel',
    name: 'Bio-gel',
    unit: 'L',
    accentVar: 'var(--color-accent-bio)',
  },
  starlight: {
    id: 'starlight',
    name: 'Starlight',
    unit: 'sh',
    accentVar: 'var(--color-accent-starlight)',
  },
};

export interface BuildingSpec {
  type: BuildingType;
  name: string;
  role: string;
  footprintRadius: number;
  baseCost: Partial<Record<ResourceId, number>>;
  costGrowth: number;
  powerOutput: number;
  powerDraw: number;
  productionPerSec: Partial<Record<ResourceId, number>>;
  adjacencyTag: 'power' | 'mining' | 'bio' | 'industrial' | 'orbital';
  synergyWith: BuildingType[];
  synergyBonus: number;
  buildable: boolean;
  maxCount?: number;
}

export const BUILDING_CATALOG: Record<BuildingType, BuildingSpec> = {
  command_spire: {
    type: 'command_spire',
    name: 'Command spire',
    role: 'Central colony relay and baseline power core',
    footprintRadius: 3.1,
    baseCost: {},
    costGrowth: 1,
    powerOutput: 12,
    powerDraw: 0,
    productionPerSec: { regolith: 1.5, energy: 1.0 },
    adjacencyTag: 'orbital',
    synergyWith: ['solar_collector', 'drone_hangar'],
    synergyBonus: 0.15,
    buildable: false,
    maxCount: 1,
  },
  solar_collector: {
    type: 'solar_collector',
    name: 'Solar collector',
    role: 'Tracks twin-sun light to expand grid capacity',
    footprintRadius: 2.1,
    baseCost: { regolith: 25 },
    costGrowth: 1.24,
    powerOutput: 14,
    powerDraw: 0,
    productionPerSec: { energy: 2.4 },
    adjacencyTag: 'power',
    synergyWith: ['solar_collector', 'command_spire'],
    synergyBonus: 0.12,
    buildable: true,
  },
  ore_extractor: {
    type: 'ore_extractor',
    name: 'Ore extractor',
    role: 'Drills deep basalt seams for raw regolith',
    footprintRadius: 2.3,
    baseCost: { regolith: 35 },
    costGrowth: 1.26,
    powerOutput: 0,
    powerDraw: 5,
    productionPerSec: { regolith: 4.5 },
    adjacencyTag: 'mining',
    synergyWith: ['alloy_foundry', 'drone_hangar'],
    synergyBonus: 0.18,
    buildable: true,
  },
  bio_dome: {
    type: 'bio_dome',
    name: 'Bio-dome',
    role: 'Cultivates luminous moss into rich bio-gel',
    footprintRadius: 2.5,
    baseCost: { regolith: 55, alloy: 6 },
    costGrowth: 1.28,
    powerOutput: 0,
    powerDraw: 6,
    productionPerSec: { biogel: 2.2 },
    adjacencyTag: 'bio',
    synergyWith: ['solar_collector', 'command_spire'],
    synergyBonus: 0.2,
    buildable: true,
  },
  alloy_foundry: {
    type: 'alloy_foundry',
    name: 'Alloy foundry',
    role: 'Smelts regolith into structural hull plates',
    footprintRadius: 2.6,
    baseCost: { regolith: 75, energy: 20 },
    costGrowth: 1.3,
    powerOutput: 0,
    powerDraw: 9,
    productionPerSec: { alloy: 1.6 },
    adjacencyTag: 'industrial',
    synergyWith: ['ore_extractor', 'solar_collector'],
    synergyBonus: 0.22,
    buildable: true,
  },
  drone_hangar: {
    type: 'drone_hangar',
    name: 'Drone hangar',
    role: 'Recharges harvesters and boosts fleet haul speed',
    footprintRadius: 2.5,
    baseCost: { regolith: 85, alloy: 10 },
    costGrowth: 1.32,
    powerOutput: 0,
    powerDraw: 7,
    productionPerSec: { regolith: 2.0 },
    adjacencyTag: 'mining',
    synergyWith: ['ore_extractor', 'command_spire'],
    synergyBonus: 0.2,
    buildable: true,
  },
  launch_pad: {
    type: 'launch_pad',
    name: 'Launch pad',
    role: 'Prepares orbital freighters for launch sprints',
    footprintRadius: 3.3,
    baseCost: { regolith: 120, alloy: 18, biogel: 12 },
    costGrowth: 1.45,
    powerOutput: 0,
    powerDraw: 12,
    productionPerSec: { alloy: 0.8, energy: 1.2 },
    adjacencyTag: 'orbital',
    synergyWith: ['alloy_foundry', 'bio_dome'],
    synergyBonus: 0.25,
    buildable: true,
    maxCount: 2,
  },
};

export const BUILDABLE_ORDER: BuildingType[] = [
  'solar_collector',
  'ore_extractor',
  'alloy_foundry',
  'bio_dome',
  'drone_hangar',
  'launch_pad',
];

export interface CraftRecipeSpec {
  id: CraftRecipeId;
  name: string;
  summary: string;
  durationSec: number;
  inputs: Partial<Record<ResourceId, number>>;
  outputs: Partial<Record<ResourceId, number>>;
}

export const CRAFT_RECIPES: Record<CraftRecipeId, CraftRecipeSpec> = {
  smelt_alloy: {
    id: 'smelt_alloy',
    name: 'Alloy plate',
    summary: 'Press 24 regolith into 8 structural alloy',
    durationSec: 4,
    inputs: { regolith: 24, energy: 6 },
    outputs: { alloy: 8 },
  },
  refine_cell: {
    id: 'refine_cell',
    name: 'Solar cell pack',
    summary: 'Charge 4 alloy into 36 stored energy',
    durationSec: 3.5,
    inputs: { alloy: 4, regolith: 10 },
    outputs: { energy: 36 },
  },
  brew_biogel: {
    id: 'brew_biogel',
    name: 'Bio-gel canister',
    summary: 'Cultivate 18 regolith and energy into 10 bio-gel',
    durationSec: 5,
    inputs: { regolith: 18, energy: 10 },
    outputs: { biogel: 10 },
  },
  forge_starcore: {
    id: 'forge_starcore',
    name: 'Star-core prism',
    summary: 'Distill alloy and bio-gel into 3 permanent starlight',
    durationSec: 8,
    inputs: { alloy: 18, biogel: 14, energy: 30 },
    outputs: { starlight: 3 },
  },
};

export const CRAFT_RECIPE_ORDER: CraftRecipeId[] = [
  'smelt_alloy',
  'refine_cell',
  'brew_biogel',
  'forge_starcore',
];

export interface InRunUpgradeSpec {
  id: InRunUpgradeId;
  name: string;
  effectText: string;
  baseRegolithCost: number;
  costFactor: number;
  maxLevel: number;
  yieldBonusPerLevel: number;
}

export const IN_RUN_UPGRADES: Record<InRunUpgradeId, InRunUpgradeSpec> = {
  overclock_extractors: {
    id: 'overclock_extractors',
    name: 'Drill overclock',
    effectText: '+28% sprint quota rate per tier',
    baseRegolithCost: 30,
    costFactor: 1.55,
    maxLevel: 8,
    yieldBonusPerLevel: 0.28,
  },
  solar_amplifiers: {
    id: 'solar_amplifiers',
    name: 'Mirror focus',
    effectText: '+24% solar power and sprint surge',
    baseRegolithCost: 42,
    costFactor: 1.6,
    maxLevel: 8,
    yieldBonusPerLevel: 0.24,
  },
  drone_afterburners: {
    id: 'drone_afterburners',
    name: 'Drone thrusters',
    effectText: '+35% drone haul contribution',
    baseRegolithCost: 55,
    costFactor: 1.65,
    maxLevel: 6,
    yieldBonusPerLevel: 0.35,
  },
  foundry_catalyst: {
    id: 'foundry_catalyst',
    name: 'Smelter flux',
    effectText: '+40% orbital alloy shipment credit',
    baseRegolithCost: 75,
    costFactor: 1.7,
    maxLevel: 6,
    yieldBonusPerLevel: 0.4,
  },
};

export const IN_RUN_UPGRADE_ORDER: InRunUpgradeId[] = [
  'overclock_extractors',
  'solar_amplifiers',
  'drone_afterburners',
  'foundry_catalyst',
];

export interface MetaRelicSpec {
  id: MetaRelicId;
  name: string;
  effectText: string;
  baseStarlightCost: number;
  costFactor: number;
  maxLevel: number;
  bonusPerLevel: number;
}

export const META_RELICS: Record<MetaRelicId, MetaRelicSpec> = {
  orbital_blueprint: {
    id: 'orbital_blueprint',
    name: 'Orbital blueprint',
    effectText: '+20% global resource output permanently',
    baseStarlightCost: 4,
    costFactor: 1.75,
    maxLevel: 10,
    bonusPerLevel: 0.2,
  },
  cryo_capacitor: {
    id: 'cryo_capacitor',
    name: 'Cryo capacitor',
    effectText: '+18% grid power capacity permanently',
    baseStarlightCost: 5,
    costFactor: 1.8,
    maxLevel: 10,
    bonusPerLevel: 0.18,
  },
  swarm_coordination: {
    id: 'swarm_coordination',
    name: 'Swarm link',
    effectText: '+25% autonomous drone haul yield',
    baseStarlightCost: 6,
    costFactor: 1.85,
    maxLevel: 8,
    bonusPerLevel: 0.25,
  },
  stellar_compass: {
    id: 'stellar_compass',
    name: 'Stellar compass',
    effectText: '+22% starlight earned from launch sprints',
    baseStarlightCost: 8,
    costFactor: 1.9,
    maxLevel: 8,
    bonusPerLevel: 0.22,
  },
};

export const META_RELIC_ORDER: MetaRelicId[] = [
  'orbital_blueprint',
  'cryo_capacitor',
  'swarm_coordination',
  'stellar_compass',
];

export interface SprintAnomalySpec {
  id: string;
  title: string;
  description: string;
  choices: [SprintAnomalyChoice, SprintAnomalyChoice];
}

export const SPRINT_ANOMALIES: SprintAnomalySpec[] = [
  {
    id: 'solar_flare',
    title: 'Twin-sun solar flare',
    description: 'High radiation is sweeping the ridge. Channel it into the array or shield the grid.',
    choices: [
      {
        id: 'channel_flare',
        label: 'Channel surge',
        summary: '+35% sprint yield · -10% grid margin',
        yieldMultiplierDelta: 0.35,
        powerMultiplierDelta: -0.1,
        instantQuotaBonus: 18,
      },
      {
        id: 'stabilize_grid',
        label: 'Stabilize grid',
        summary: '+25% grid capacity · +12% steady yield',
        yieldMultiplierDelta: 0.12,
        powerMultiplierDelta: 0.25,
        instantQuotaBonus: 10,
      },
    ],
  },
  {
    id: 'meteor_seam',
    title: 'Rich nickel meteoroid',
    description: 'A slow iron-rich boulder skimmed the rim and exposed fresh regolith seams.',
    choices: [
      {
        id: 'rush_excavation',
        label: 'Rush harvest',
        summary: '+45 instant orbital quota · +10% yield',
        yieldMultiplierDelta: 0.1,
        powerMultiplierDelta: 0,
        instantQuotaBonus: 45,
      },
      {
        id: 'calibrate_drills',
        label: 'Calibrate drills',
        summary: '+28% sustained sprint output',
        yieldMultiplierDelta: 0.28,
        powerMultiplierDelta: 0.05,
        instantQuotaBonus: 8,
      },
    ],
  },
  {
    id: 'orbital_window',
    title: 'Clear orbital window',
    description: 'Upper atmospheric winds calmed ahead of schedule, cutting freighter drag.',
    choices: [
      {
        id: 'launch_early',
        label: 'Dispatch freighter',
        summary: '+60 instant orbital quota',
        yieldMultiplierDelta: 0.05,
        powerMultiplierDelta: 0,
        instantQuotaBonus: 60,
      },
      {
        id: 'supercharge_tether',
        label: 'Charge tether',
        summary: '+30% yield and +15% power',
        yieldMultiplierDelta: 0.3,
        powerMultiplierDelta: 0.15,
        instantQuotaBonus: 12,
      },
    ],
  },
];
