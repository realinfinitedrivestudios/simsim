import type {
  CorvetteBuild,
  CorvetteSlotType,
  ExocraftId,
  ExocraftPos,
  FreighterState,
  Frigate,
  FrigateExpedition,
  FrigateSpecialty,
  GearGrade,
  StarshipClass,
  StarshipDna,
  StarshipInstance,
  TechGridSlot,
} from '../types/simContract';
import { resolvePlanetProfile } from '../universe/archetypes';
import { createSeededRng } from '../universe/prng';
import { sampleWorldSurface } from '../universe/terrainGenerator';
import { SUPERCHARGED_SLOTS_BY_GRADE, computeTechGridStats } from './multiToolEngine';

// ---------------------------------------------------------------------------
// 1. 6 STARSHIP CLASSES (23,224,320 COMBINATORIAL DNA > 10M VERIFIED)
// ---------------------------------------------------------------------------

export const STARSHIP_DNA_DIMENSIONS = {
  classes: 6,
  cockpits: 12,
  fuselages: 12,
  wings: 14,
  thrusters: 12,
  fins: 10,
  palettes: 16,
} as const;

export function computeStarshipCombinatorialCount(): number {
  const d = STARSHIP_DNA_DIMENSIONS;
  return (
    d.classes *
    d.cockpits *
    d.fuselages *
    d.wings *
    d.thrusters *
    d.fins *
    d.palettes
  );
}

export interface StarshipClassMeta {
  id: StarshipClass;
  label: string;
  role: string;
  baseCargo: number;
  baseWarp: number;
  baseShield: number;
}

export const STARSHIP_CLASSES: Record<StarshipClass, StarshipClassMeta> = {
  fighter: {
    id: 'fighter',
    label: 'Fighter',
    role: 'High agility & plasma interception',
    baseCargo: 16,
    baseWarp: 145,
    baseShield: 160,
  },
  hauler: {
    id: 'hauler',
    label: 'Hauler',
    role: 'Heavy industrial cargo & shields',
    baseCargo: 42,
    baseWarp: 120,
    baseShield: 210,
  },
  explorer: {
    id: 'explorer',
    label: 'Explorer',
    role: 'Extended hyperdrive warp range',
    baseCargo: 22,
    baseWarp: 240,
    baseShield: 130,
  },
  shuttle: {
    id: 'shuttle',
    label: 'Shuttle',
    role: 'Balanced all-purpose colony craft',
    baseCargo: 26,
    baseWarp: 155,
    baseShield: 145,
  },
  solar_sail: {
    id: 'solar_sail',
    label: 'Solar Sail',
    role: 'Zero-fuel solar sails & swift cruise',
    baseCargo: 20,
    baseWarp: 210,
    baseShield: 150,
  },
  exotic_living: {
    id: 'exotic_living',
    label: 'Exotic Living',
    role: 'Symbiotic apex stats across all systems',
    baseCargo: 30,
    baseWarp: 265,
    baseShield: 220,
  },
};

export const STARSHIP_CLASS_LIST: readonly StarshipClass[] = [
  'fighter',
  'hauler',
  'explorer',
  'shuttle',
  'solar_sail',
  'exotic_living',
];

export const STARSHIP_PALETTES: readonly [string, string, string][] = [
  ['#e2e8f0', '#38bdf8', '#f59e0b'],
  ['#f8fafc', '#ef4444', '#fbbf24'],
  ['#1e293b', '#f5c451', '#38bdf8'],
  ['#334155', '#34d399', '#e2e8f0'],
  ['#312e81', '#c084fc', '#7cf7ff'],
  ['#7c2d12', '#fb923c', '#fde047'],
  ['#0f766e', '#2dd4bf', '#f8fafc'],
  ['#4c1d95', '#f472b6', '#38bdf8'],
  ['#1e3a8a', '#60a5fa', '#f59e0b'],
  ['#3f6212', '#a3e635', '#fef08a'],
  ['#881337', '#fb7185', '#e2e8f0'],
  ['#27272a', '#22d3ee', '#f97316'],
  ['#d97706', '#fef3c7', '#1e293b'],
  ['#0369a1', '#bae6fd', '#f5c451'],
  ['#065f46', '#6ee7b7', '#fbbf24'],
  ['#581c87', '#e0b0ff', '#7cf7ff'],
];

const SHIP_PREFIXES = [
  'Aurelia',
  'Vanguard',
  'Solstice',
  'Meridian',
  'Helios',
  'Zephyr',
  'Nova',
  'Astral',
  'Valkyrie',
  'Horizon',
  'Cinder',
  'Obsidian',
];

const SHIP_SUFFIXES = [
  'Lance',
  'Drifter',
  'Hopper',
  'Sovereign',
  'Strider',
  'Kestrel',
  'Beacon',
  'Nomad',
  'Wing',
  'Spear',
  'Galleon',
  'Falcon',
];

const GRADE_STAT_MULT: Record<GearGrade, number> = {
  C: 1.0,
  B: 1.18,
  A: 1.38,
  S: 1.65,
  X: 1.82,
};

export function generateDeterministicStarship(
  seedStr: string,
  gradeOverride?: GearGrade,
  classOverride?: StarshipClass,
): StarshipInstance {
  const rng = createSeededRng(`ship:${seedStr}`);
  const shipClass =
    classOverride ?? STARSHIP_CLASS_LIST[rng.int(0, STARSHIP_CLASS_LIST.length - 1)]!;
  const gradeRoll = rng.next();
  const grade: GearGrade =
    gradeOverride ??
    (gradeRoll > 0.94 ? 'S' : gradeRoll > 0.78 ? 'A' : gradeRoll > 0.45 ? 'B' : 'C');

  const dna: StarshipDna = {
    shipClass,
    cockpitIdx: rng.int(0, STARSHIP_DNA_DIMENSIONS.cockpits - 1),
    fuselageIdx: rng.int(0, STARSHIP_DNA_DIMENSIONS.fuselages - 1),
    wingIdx: rng.int(0, STARSHIP_DNA_DIMENSIONS.wings - 1),
    thrusterIdx: rng.int(0, STARSHIP_DNA_DIMENSIONS.thrusters - 1),
    finIdx: rng.int(0, STARSHIP_DNA_DIMENSIONS.fins - 1),
    paletteIdx: rng.int(0, STARSHIP_DNA_DIMENSIONS.palettes - 1),
  };

  const meta = STARSHIP_CLASSES[shipClass];
  const mult = GRADE_STAT_MULT[grade];
  const prefix = SHIP_PREFIXES[rng.int(0, SHIP_PREFIXES.length - 1)]!;
  const suffix = SHIP_SUFFIXES[rng.int(0, SHIP_SUFFIXES.length - 1)]!;

  const superCount = SUPERCHARGED_SLOTS_BY_GRADE[grade];
  const superIndices = new Set<number>();
  let guard = 0;
  while (superIndices.size < superCount && guard < 40) {
    superIndices.add(rng.int(0, 11));
    guard++;
  }

  const slots: TechGridSlot[] = Array.from({ length: 12 }, (_, idx) => ({
    slotIdx: idx,
    supercharged: superIndices.has(idx),
    moduleId: idx === 0 ? 'pulse_drive_mk1' : idx === 1 ? 'shield_matrix_mk1' : null,
  }));

  return {
    id: `ship-${shipClass}-${rng.int(10000, 99999)}`,
    name: `${prefix} ${suffix}`,
    grade,
    dna,
    cargoBonus: Math.round(meta.baseCargo * mult),
    warpRange: Math.round(meta.baseWarp * mult),
    shieldPower: Math.round(meta.baseShield * mult),
    slots,
  };
}

export function computeStarshipEffectiveStats(ship: StarshipInstance): {
  cargoBonus: number;
  warpRange: number;
  shieldPower: number;
  adjacencyBonusCount: number;
} {
  const grid = computeTechGridStats(4, 3, ship.slots);
  return {
    cargoBonus: Math.round(ship.cargoBonus + grid.groupTotals.extractor * 0.45),
    warpRange: Math.round(ship.warpRange + grid.groupTotals.builder * 2.2),
    shieldPower: Math.round(ship.shieldPower + grid.groupTotals.defense * 1.4),
    adjacencyBonusCount: grid.adjacentLinkCount,
  };
}

export function salvageStarshipToParts(ship: StarshipInstance): {
  parts: Record<string, number>;
  materials: Record<string, number>;
} {
  const bonus = ship.grade === 'S' || ship.grade === 'X' ? 2 : 1;
  return {
    parts: {
      cockpit_core: 1,
      fuselage_frame: 1,
      wing_assembly: bonus,
      thruster_pack: 1,
    },
    materials: {
      tempered_alloy: 3 * bonus,
      chromatic_metal: 4 * bonus,
      microprocessor: bonus,
    },
  };
}

export const CUSTOM_SHIP_PART_COST: Readonly<Record<string, number>> = {
  cockpit_core: 1,
  fuselage_frame: 1,
  wing_assembly: 1,
  thruster_pack: 1,
};

export function assembleCustomStarship(
  dna: StarshipDna,
  name: string,
  grade: GearGrade,
  partsStock: Record<string, number>,
): { ok: boolean; ship?: StarshipInstance; nextParts: Record<string, number>; reason?: string } {
  const nextParts = { ...partsStock };
  for (const [partId, req] of Object.entries(CUSTOM_SHIP_PART_COST)) {
    const have = nextParts[partId] ?? 0;
    if (have < req) {
      return { ok: false, nextParts: partsStock, reason: `Missing ${partId.replace('_', ' ')}` };
    }
    nextParts[partId] = have - req;
  }

  const seedStr = `${dna.shipClass}-${dna.cockpitIdx}-${dna.fuselageIdx}-${dna.wingIdx}-${dna.thrusterIdx}-${dna.finIdx}-${dna.paletteIdx}`;
  const base = generateDeterministicStarship(seedStr, grade, dna.shipClass);
  const ship: StarshipInstance = {
    ...base,
    name: name.trim().slice(0, 48) || base.name,
    dna: { ...dna },
  };

  return { ok: true, ship, nextParts };
}

// ---------------------------------------------------------------------------
// 2. 8-SLOT MODULAR CORVETTE BUILDER & INTEGRITY VALIDATOR
// ---------------------------------------------------------------------------

export const CORVETTE_SLOT_ORDER: readonly CorvetteSlotType[] = [
  'cockpit',
  'hab_bay',
  'reactor',
  'shield_core',
  'cargo_pod',
  'wing_left',
  'wing_right',
  'thruster',
];

export const CORVETTE_SLOT_LABELS: Record<CorvetteSlotType, string> = {
  cockpit: 'Command cockpit',
  hab_bay: 'Habitat bay',
  reactor: 'Fusion reactor',
  shield_core: 'Shield core',
  cargo_pod: 'Cargo pod',
  wing_left: 'Port wing',
  wing_right: 'Starboard wing',
  thruster: 'Main thruster',
};

export const CORVETTE_REQUIRED_SLOTS: readonly CorvetteSlotType[] = [
  'cockpit',
  'reactor',
  'thruster',
];

export interface CorvetteValidationResult {
  flightReady: boolean;
  missingRequired: CorvetteSlotType[];
  cargoCapacity: number;
  habitatRadiusM: number;
  warpEfficiencyPct: number;
  shieldRating: number;
}

export function validateAndScoreCorvette(build: CorvetteBuild): CorvetteValidationResult {
  const present = new Set(build.modules.map((m) => m.slotType));
  const missingRequired = CORVETTE_REQUIRED_SLOTS.filter((req) => !present.has(req));

  let cargoCapacity = 24;
  let habitatRadiusM = 0;
  let warpEfficiencyPct = 100;
  let shieldRating = 80;

  for (const mod of build.modules) {
    const tierMult = 1 + mod.variantIdx * 0.18;
    switch (mod.slotType) {
      case 'cockpit':
        warpEfficiencyPct += Math.round(12 * tierMult);
        break;
      case 'hab_bay':
        habitatRadiusM = Math.max(habitatRadiusM, 5);
        break;
      case 'reactor':
        warpEfficiencyPct += Math.round(20 * tierMult);
        shieldRating += Math.round(24 * tierMult);
        break;
      case 'shield_core':
        shieldRating += Math.round(65 * tierMult);
        break;
      case 'cargo_pod':
        cargoCapacity += Math.round(36 * tierMult);
        break;
      case 'wing_left':
      case 'wing_right':
        warpEfficiencyPct += Math.round(8 * tierMult);
        shieldRating += Math.round(12 * tierMult);
        break;
      case 'thruster':
        warpEfficiencyPct += Math.round(18 * tierMult);
        break;
    }
  }

  return {
    flightReady: missingRequired.length === 0,
    missingRequired,
    cargoCapacity,
    habitatRadiusM,
    warpEfficiencyPct,
    shieldRating,
  };
}

// ---------------------------------------------------------------------------
// 3. CAPITAL FREIGHTER & UP TO 30 FRIGATES (OFFLINE TIMED EXPEDITIONS)
// ---------------------------------------------------------------------------

export const MAX_FRIGATES = 30;

export const FRIGATE_SPECIALTIES: readonly FrigateSpecialty[] = [
  'combat',
  'exploration',
  'industrial',
  'trade',
  'support',
];

export interface ExpeditionTemplate {
  id: string;
  title: string;
  specialty: FrigateSpecialty;
  durationSec: number;
  minPower: number;
  baseCredits: number;
  rewardPool: readonly string[];
}

export const EXPEDITION_TEMPLATES: readonly ExpeditionTemplate[] = [
  {
    id: 'exp_frontier_survey',
    title: 'Deep Rim Cartography',
    specialty: 'exploration',
    durationSec: 900, // 15 min
    minPower: 25,
    baseCredits: 220,
    rewardPool: ['chromatic_metal', 'astral_quartz', 'relic_circuit', 'warp_stabilizer'],
  },
  {
    id: 'exp_asteroid_strip',
    title: 'Belt Foundry Extraction',
    specialty: 'industrial',
    durationSec: 1800, // 30 min
    minPower: 35,
    baseCredits: 340,
    rewardPool: ['pure_ferrite', 'tempered_alloy', 'indium_ingot', 'hydraulic_piston'],
  },
  {
    id: 'exp_guild_convoy',
    title: 'Nebula Trade Convoy',
    specialty: 'trade',
    durationSec: 3600, // 1 hr
    minPower: 45,
    baseCredits: 580,
    rewardPool: ['nebula_silk', 'quantum_conduit', 'stasis_module', 'sovereign_crown'],
  },
  {
    id: 'exp_pirate_sweep',
    title: 'Orbital Sector Patrol',
    specialty: 'combat',
    durationSec: 5400, // 1.5 hr
    minPower: 60,
    baseCredits: 720,
    rewardPool: ['plasma_cell', 'shield_emitter', 'magnetic_rail', 'fusion_igniter'],
  },
  {
    id: 'exp_void_expedition',
    title: 'Singularity Long Haul',
    specialty: 'support',
    durationSec: 14400, // 4 hr
    minPower: 80,
    baseCredits: 1450,
    rewardPool: ['singularity_seed', 'chrono_dust', 'hyper_drive_core', 'blueprint_cipher'],
  },
];

export function createRecruitedFrigate(
  existingCount: number,
  specialty: FrigateSpecialty,
  seedStr: string,
): Frigate | null {
  if (existingCount >= MAX_FRIGATES) return null;
  const rng = createSeededRng(`frigate:${existingCount}:${specialty}:${seedStr}`);
  const roll = rng.next();
  const grade: 'C' | 'B' | 'A' | 'S' =
    roll > 0.9 ? 'S' : roll > 0.68 ? 'A' : roll > 0.35 ? 'B' : 'C';
  const basePower = grade === 'S' ? 72 : grade === 'A' ? 56 : grade === 'B' ? 42 : 30;
  const prefix = SHIP_PREFIXES[rng.int(0, SHIP_PREFIXES.length - 1)]!;
  const suffix = SHIP_SUFFIXES[rng.int(0, SHIP_SUFFIXES.length - 1)]!;
  return {
    id: `frig-${existingCount + 1}-${rng.int(100, 999)}`,
    name: `FSV ${prefix} ${suffix}`,
    specialty,
    grade,
    power: basePower + rng.int(0, 12),
    missionId: null,
  };
}

export function dispatchFrigateExpedition(
  freighter: FreighterState,
  templateId: string,
  frigateIds: string[],
  nowMs: number,
): { ok: boolean; nextFreighter: FreighterState; expedition?: FrigateExpedition; reason?: string } {
  const template = EXPEDITION_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return { ok: false, nextFreighter: freighter, reason: 'Unknown expedition' };
  const selectedIds = frigateIds.slice(0, 5);
  if (selectedIds.length === 0) {
    return { ok: false, nextFreighter: freighter, reason: 'Select 1–5 idle frigates' };
  }

  const squad: Frigate[] = [];
  for (const id of selectedIds) {
    const f = freighter.frigates.find((item) => item.id === id && item.missionId === null);
    if (!f) {
      return { ok: false, nextFreighter: freighter, reason: 'Frigate is already deployed' };
    }
    squad.push(f);
  }

  const totalPower = squad.reduce(
    (sum, f) => sum + f.power * (f.specialty === template.specialty ? 1.35 : 1.0),
    0,
  );
  const powerMult = Math.max(0.85, Math.min(2.6, totalPower / Math.max(20, template.minPower)));
  const rng = createSeededRng(`exp:${template.id}:${selectedIds.join(',')}:${Math.floor(nowMs / 1000)}`);

  const rewardMaterials: Record<string, number> = {};
  const primaryMat = template.rewardPool[0]!;
  const secondaryMat = template.rewardPool[rng.int(1, template.rewardPool.length - 1)]!;
  rewardMaterials[primaryMat] = Math.max(2, Math.round(3 * powerMult));
  rewardMaterials[secondaryMat] = Math.max(1, Math.round(1.5 * powerMult));

  const expedition: FrigateExpedition = {
    id: `mission-${template.id}-${Math.floor(nowMs)}`,
    title: template.title,
    specialty: template.specialty,
    frigateIds: selectedIds,
    startedAtMs: nowMs,
    durationSec: template.durationSec,
    rewardCredits: Math.round(template.baseCredits * powerMult),
    rewardMaterials,
    claimed: false,
  };

  const assignedSet = new Set(selectedIds);
  const nextFrigates = freighter.frigates.map((f) =>
    assignedSet.has(f.id) ? { ...f, missionId: expedition.id } : f,
  );

  return {
    ok: true,
    expedition,
    nextFreighter: {
      ...freighter,
      frigates: nextFrigates,
      activeExpeditions: [...freighter.activeExpeditions, expedition],
    },
  };
}

export function isExpeditionReady(exp: FrigateExpedition, nowMs: number): boolean {
  if (exp.claimed) return false;
  return (nowMs - exp.startedAtMs) / 1000 >= exp.durationSec;
}

export function debriefFrigateExpedition(
  freighter: FreighterState,
  expeditionId: string,
  nowMs: number,
): {
  ok: boolean;
  nextFreighter: FreighterState;
  rewardCredits: number;
  rewardMaterials: Record<string, number>;
  salvagedPartAwarded: string | null;
} {
  const exp = freighter.activeExpeditions.find((e) => e.id === expeditionId);
  if (!exp || !isExpeditionReady(exp, nowMs)) {
    return {
      ok: false,
      nextFreighter: freighter,
      rewardCredits: 0,
      rewardMaterials: {},
      salvagedPartAwarded: null,
    };
  }

  const releasedSet = new Set(exp.frigateIds);
  const nextFrigates = freighter.frigates.map((f) =>
    releasedSet.has(f.id) ? { ...f, missionId: null } : f,
  );
  const nextExpeditions = freighter.activeExpeditions.filter((e) => e.id !== expeditionId);

  const partKeys = ['cockpit_core', 'fuselage_frame', 'wing_assembly', 'thruster_pack'];
  const rng = createSeededRng(`debrief:${exp.id}`);
  const salvagedPartAwarded = partKeys[rng.int(0, partKeys.length - 1)]!;

  return {
    ok: true,
    nextFreighter: {
      ...freighter,
      frigates: nextFrigates,
      activeExpeditions: nextExpeditions,
    },
    rewardCredits: exp.rewardCredits,
    rewardMaterials: { ...exp.rewardMaterials },
    salvagedPartAwarded,
  };
}

// ---------------------------------------------------------------------------
// 4. 5 PLANETARY EXOCRAFT (SURFACE, AMPHIBIOUS & STRICT NAUTILON WATER CLAMP)
// ---------------------------------------------------------------------------

export interface ExocraftSpec {
  id: ExocraftId;
  name: string;
  role: string;
  maxSpeedMps: number;
  amphibious: boolean;
  underwaterOnly: boolean;
  miningAuraMult: number;
  accentHex: string;
}

export const EXOCRAFT_SPECS: Record<ExocraftId, ExocraftSpec> = {
  roamer: {
    id: 'roamer',
    name: 'Roamer',
    role: 'Balanced 4-wheel planetary scout',
    maxSpeedMps: 14,
    amphibious: false,
    underwaterOnly: false,
    miningAuraMult: 1.15,
    accentHex: '#38bdf8',
  },
  nomad: {
    id: 'nomad',
    name: 'Nomad',
    role: 'Amphibious hovercraft gliding over land & water',
    maxSpeedMps: 17,
    amphibious: true,
    underwaterOnly: false,
    miningAuraMult: 1.1,
    accentHex: '#2dd4bf',
  },
  colossus: {
    id: 'colossus',
    name: 'Colossus',
    role: 'Heavy mining hauler (+50% mining yield within 12 m)',
    maxSpeedMps: 9.5,
    amphibious: false,
    underwaterOnly: false,
    miningAuraMult: 1.5,
    accentHex: '#f59e0b',
  },
  pilgrim: {
    id: 'pilgrim',
    name: 'Pilgrim',
    role: 'High-speed sleek interceptor bike',
    maxSpeedMps: 22,
    amphibious: false,
    underwaterOnly: false,
    miningAuraMult: 1.05,
    accentHex: '#f472b6',
  },
  nautilon: {
    id: 'nautilon',
    name: 'Nautilon',
    role: 'Deep-sea submarine for abyssal pearls & kelp',
    maxSpeedMps: 13,
    amphibious: false,
    underwaterOnly: true,
    miningAuraMult: 1.4,
    accentHex: '#22d3ee',
  },
};

export const EXOCRAFT_LIST: readonly ExocraftSpec[] = Object.values(EXOCRAFT_SPECS);

export interface ClampedExocraftTransform {
  worldX: number;
  worldZ: number;
  worldY: number;
  waterDepth: number;
  validTerrain: boolean;
}

/**
 * Pure O(1) surface/water constraint solver for all 5 Exocraft:
 * - Nautilon: strictly clamped underwater where waterDepth >= 0.8 m (searches outward if needed).
 * - Nomad: hovers cleanly at Math.max(seaLevelY + 0.35, surfaceHeight + 0.38) over land & water.
 * - Wheeled craft (Roamer, Colossus, Pilgrim): clamped strictly above seaLevelY.
 */
export function clampExocraftPosition(
  craftId: ExocraftId,
  portalCode: string,
  targetX: number,
  targetZ: number,
): ClampedExocraftTransform {
  const profile = resolvePlanetProfile(portalCode);
  const spec = EXOCRAFT_SPECS[craftId];
  const seaLevel = 0;

  const evalSpot = (wx: number, wz: number) => {
    const s = sampleWorldSurface(wx, wz, profile);
    const waterDepth = Math.max(0, seaLevel - s.height);
    return { height: s.height, waterDepth };
  };

  if (spec.underwaterOnly) {
    // Nautilon strictly requires waterDepth >= 0.8 m
    const direct = evalSpot(targetX, targetZ);
    if (direct.waterDepth >= 0.8) {
      const subY = Math.min(seaLevel - 0.55, direct.height + Math.min(0.9, direct.waterDepth * 0.45));
      return {
        worldX: targetX,
        worldZ: targetZ,
        worldY: subY,
        waterDepth: direct.waterDepth,
        validTerrain: true,
      };
    }
    // Search deterministic spiral rings for deep basin water >= 0.8 m
    for (let radius = 4; radius <= 72; radius += 4) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const wx = targetX + Math.cos(ang) * radius;
        const wz = targetZ + Math.sin(ang) * radius;
        const probe = evalSpot(wx, wz);
        if (probe.waterDepth >= 0.8) {
          const subY = Math.min(seaLevel - 0.55, probe.height + Math.min(0.9, probe.waterDepth * 0.45));
          return {
            worldX: wx,
            worldZ: wz,
            worldY: subY,
            waterDepth: probe.waterDepth,
            validTerrain: true,
          };
        }
      }
    }
    // World has no natural deep ocean yet (e.g. arid world before carving canals): clamp strictly below seaLevel
    return {
      worldX: targetX,
      worldZ: targetZ,
      worldY: seaLevel - 0.85,
      waterDepth: Math.max(0.85, direct.waterDepth),
      validTerrain: false,
    };
  }

  if (spec.amphibious) {
    // Nomad hovers cleanly over both land and water
    const direct = evalSpot(targetX, targetZ);
    return {
      worldX: targetX,
      worldZ: targetZ,
      worldY: Math.max(seaLevel + 0.35, direct.height + 0.38),
      waterDepth: direct.waterDepth,
      validTerrain: true,
    };
  }

  // Wheeled craft (Roamer, Colossus, Pilgrim): clamp strictly above seaLevelY
  const direct = evalSpot(targetX, targetZ);
  if (direct.height >= seaLevel + 0.05) {
    return {
      worldX: targetX,
      worldZ: targetZ,
      worldY: direct.height,
      waterDepth: 0,
      validTerrain: true,
    };
  }
  for (let radius = 3; radius <= 48; radius += 3) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const wx = targetX + Math.cos(ang) * radius;
      const wz = targetZ + Math.sin(ang) * radius;
      const probe = evalSpot(wx, wz);
      if (probe.height >= seaLevel + 0.08) {
        return {
          worldX: wx,
          worldZ: wz,
          worldY: probe.height,
          waterDepth: 0,
          validTerrain: true,
        };
      }
    }
  }
  return {
    worldX: targetX,
    worldZ: targetZ,
    worldY: Math.max(seaLevel + 0.1, direct.height),
    waterDepth: 0,
    validTerrain: true,
  };
}

export function stepExocraftDrive(
  craftId: ExocraftId,
  pos: ExocraftPos,
  forwardInput: number,
  turnInput: number,
  dtSec: number,
): ExocraftPos {
  const spec = EXOCRAFT_SPECS[craftId];
  const nextHeading = pos.headingRad + turnInput * 2.2 * dtSec;
  const dist = forwardInput * spec.maxSpeedMps * dtSec;
  const targetX = pos.worldX + Math.sin(nextHeading) * dist;
  const targetZ = pos.worldZ + Math.cos(nextHeading) * dist;
  const clamped = clampExocraftPosition(craftId, pos.worldCode, targetX, targetZ);

  return {
    worldCode: pos.worldCode,
    worldX: clamped.worldX,
    worldZ: clamped.worldZ,
    headingRad: nextHeading,
  };
}
