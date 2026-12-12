import type {
  GearGrade,
  MultiToolArchetype,
  MultiToolInstance,
  MultiToolMode,
  TechGridSlot,
} from '../types/simContract';
import { createSeededRng } from '../universe/prng';

export type TechSynergyGroup =
  | 'mining'
  | 'scanner'
  | 'sculptor'
  | 'defense'
  | 'builder'
  | 'extractor';

export interface MultiToolArchetypeDef {
  id: MultiToolArchetype;
  name: string;
  tagline: string;
  miningMult: number;
  scanBonusMult: number;
  defenseDps: number;
  terraformEfficiency: number;
  silhouetteSeed: number;
  accentHex: string;
  craftCost: Record<string, number>;
}

export const MULTI_TOOL_ARCHETYPES: Record<MultiToolArchetype, MultiToolArchetypeDef> = {
  pistol: {
    id: 'pistol',
    name: 'Precision Pistol',
    tagline: 'Agile +20% mining speed, balanced starter frame',
    miningMult: 1.2,
    scanBonusMult: 1.05,
    defenseDps: 18,
    terraformEfficiency: 1.05,
    silhouetteSeed: 101,
    accentHex: '#38bdf8',
    craftCost: { pure_ferrite: 6, chromatic_metal: 4 },
  },
  rifle: {
    id: 'rifle',
    name: 'Industrial Rifle',
    tagline: '+35% Defense Plasma DPS & heavy cargo beam',
    miningMult: 1.15,
    scanBonusMult: 1.0,
    defenseDps: 32,
    terraformEfficiency: 1.15,
    silhouetteSeed: 202,
    accentHex: '#f97316',
    craftCost: { tempered_alloy: 4, plasma_cell: 3, hydraulic_piston: 2 },
  },
  experimental: {
    id: 'experimental',
    name: 'Experimental Scanner',
    tagline: '+45% Visor Scan credits & blueprint yield',
    miningMult: 1.1,
    scanBonusMult: 1.45,
    defenseDps: 20,
    terraformEfficiency: 1.1,
    silhouetteSeed: 303,
    accentHex: '#22d3ee',
    craftCost: { microprocessor: 3, holo_lens: 2, optical_fiber: 4 },
  },
  alien: {
    id: 'alien',
    name: 'Alien Bio-Tool',
    tagline: '+30% exotic/flora yield & high defense crit',
    miningMult: 1.3,
    scanBonusMult: 1.2,
    defenseDps: 30,
    terraformEfficiency: 1.05,
    silhouetteSeed: 404,
    accentHex: '#34d399',
    craftCost: { bio_composite: 4, neural_core: 2, biolume_nectar: 1 },
  },
  sentinel: {
    id: 'sentinel',
    name: 'Sentinel Tactician',
    tagline: '+40% Defense Plasma & +25% Shield link',
    miningMult: 1.18,
    scanBonusMult: 1.15,
    defenseDps: 38,
    terraformEfficiency: 1.12,
    silhouetteSeed: 505,
    accentHex: '#a855f7',
    craftCost: { shield_emitter: 2, magnetic_rail: 2, quantum_conduit: 2 },
  },
  royal_staff: {
    id: 'royal_staff',
    name: 'Royal Staff',
    tagline: '+35% Relic Extractor & +20% global synergy',
    miningMult: 1.28,
    scanBonusMult: 1.35,
    defenseDps: 34,
    terraformEfficiency: 1.25,
    silhouetteSeed: 606,
    accentHex: '#f5c451',
    craftCost: { star_bronze: 4, warp_stabilizer: 2, relic_circuit: 1 },
  },
};

export const MULTI_TOOL_ARCHETYPE_LIST: readonly MultiToolArchetypeDef[] = Object.values(
  MULTI_TOOL_ARCHETYPES,
);

export interface TechModuleDef {
  id: string;
  name: string;
  synergyGroup: TechSynergyGroup;
  target: 'multitool' | 'starship' | 'both';
  basePower: number;
  statLabel: string;
  colorHex: string;
  craftCost: Record<string, number>;
}

// 18 installable Tech Modules across 6 synergy groups (3 per group)
export const TECH_MODULES: readonly TechModuleDef[] = [
  // Mining (3)
  {
    id: 'mining_beam_mk1',
    name: 'Focused Mining Beam',
    synergyGroup: 'mining',
    target: 'multitool',
    basePower: 20,
    statLabel: '+20% Mining yield',
    colorHex: '#f59e0b',
    craftCost: { pure_ferrite: 4, copper: 4 },
  },
  {
    id: 'mining_focus_lens',
    name: 'Optical Focus Lens',
    synergyGroup: 'mining',
    target: 'multitool',
    basePower: 24,
    statLabel: '+24% Beam output',
    colorHex: '#f59e0b',
    craftCost: { glass_pane: 3, chromatic_metal: 2 },
  },
  {
    id: 'mining_cryo_core',
    name: 'Cryo Drill Core',
    synergyGroup: 'mining',
    target: 'multitool',
    basePower: 32,
    statLabel: '+32% Overheat relief',
    colorHex: '#f59e0b',
    craftCost: { cryo_gel: 2, thermal_sink: 1 },
  },
  // Scanner (3)
  {
    id: 'visor_waveform',
    name: 'Waveform Analyzer',
    synergyGroup: 'scanner',
    target: 'both',
    basePower: 22,
    statLabel: '+22% Scan credits',
    colorHex: '#38bdf8',
    craftCost: { microprocessor: 1, carbon_nanotubes: 2 },
  },
  {
    id: 'visor_bio_array',
    name: 'Bio-Spectrum Array',
    synergyGroup: 'scanner',
    target: 'multitool',
    basePower: 28,
    statLabel: '+28% Fauna scan bonus',
    colorHex: '#38bdf8',
    craftCost: { optical_fiber: 2, sensor_matrix: 1 },
  },
  {
    id: 'visor_quantum_optic',
    name: 'Quantum Optic Relay',
    synergyGroup: 'scanner',
    target: 'both',
    basePower: 36,
    statLabel: '+36% Rare find boost',
    colorHex: '#38bdf8',
    craftCost: { holo_lens: 1, photonic_chip: 1 },
  },
  // Sculptor (3)
  {
    id: 'sculptor_cap',
    name: 'Terra Capacitor',
    synergyGroup: 'sculptor',
    target: 'multitool',
    basePower: 20,
    statLabel: '+20% Terra charge',
    colorHex: '#34d399',
    craftCost: { sodium_nitrate: 3, pure_ferrite: 4 },
  },
  {
    id: 'sculptor_hydro',
    name: 'Canal Grader Coil',
    synergyGroup: 'sculptor',
    target: 'multitool',
    basePower: 26,
    statLabel: '+26% Sculpt efficiency',
    colorHex: '#34d399',
    craftCost: { hydraulic_piston: 1, cryo_gel: 2 },
  },
  {
    id: 'sculptor_mantle',
    name: 'Mantle Stabilizer',
    synergyGroup: 'sculptor',
    target: 'multitool',
    basePower: 34,
    statLabel: '+34% Terrain reach',
    colorHex: '#34d399',
    craftCost: { gravity_coil: 1, ferro_ceramic: 2 },
  },
  // Defense (3)
  {
    id: 'shield_matrix_mk1',
    name: 'Aegis Shield Matrix',
    synergyGroup: 'defense',
    target: 'both',
    basePower: 24,
    statLabel: '+24 Shield power',
    colorHex: '#60a5fa',
    craftCost: { ionized_cobalt: 2, plasma_cell: 1 },
  },
  {
    id: 'plasma_bolt_mod',
    name: 'Plasma Bolt Emitter',
    synergyGroup: 'defense',
    target: 'both',
    basePower: 30,
    statLabel: '+30 Plasma DPS',
    colorHex: '#60a5fa',
    craftCost: { plasma_injector: 1, capacitor_bank: 1 },
  },
  {
    id: 'sentinel_aegis_core',
    name: 'Sentinel Aegis Core',
    synergyGroup: 'defense',
    target: 'both',
    basePower: 38,
    statLabel: '+38 Defense link',
    colorHex: '#60a5fa',
    craftCost: { shield_emitter: 1, magnetic_rail: 1 },
  },
  // Builder / Propulsion (3)
  {
    id: 'pulse_drive_mk1',
    name: 'Pulse Drive Thruster',
    synergyGroup: 'builder',
    target: 'both',
    basePower: 22,
    statLabel: '+22% Speed / Warp',
    colorHex: '#fb923c',
    craftCost: { thruster_nozzle: 1, pure_ferrite: 4 },
  },
  {
    id: 'holo_projector_mod',
    name: 'Holo Projector Rig',
    synergyGroup: 'builder',
    target: 'multitool',
    basePower: 26,
    statLabel: '+26% Build range',
    colorHex: '#fb923c',
    craftCost: { holo_lens: 1, servo_actuator: 1 },
  },
  {
    id: 'warp_hyper_coil',
    name: 'Hyper Warp Coil',
    synergyGroup: 'builder',
    target: 'starship',
    basePower: 40,
    statLabel: '+40% Warp range',
    colorHex: '#fb923c',
    craftCost: { warp_stabilizer: 1, quantum_conduit: 1 },
  },
  // Extractor / Cargo (3)
  {
    id: 'signal_pinger_mk1',
    name: 'Subspace Signal Pinger',
    synergyGroup: 'extractor',
    target: 'both',
    basePower: 24,
    statLabel: '+24% Capsule find',
    colorHex: '#c084fc',
    craftCost: { chromatic_metal: 3, silicon_wafer: 1 },
  },
  {
    id: 'relic_resonator',
    name: 'Relic Resonator',
    synergyGroup: 'extractor',
    target: 'both',
    basePower: 32,
    statLabel: '+32% Monolith yield',
    colorHex: '#c084fc',
    craftCost: { acoustic_resonator: 1, subspace_antenna: 1 },
  },
  {
    id: 'cargo_compressor',
    name: 'Cargo Phase Rack',
    synergyGroup: 'extractor',
    target: 'starship',
    basePower: 36,
    statLabel: '+36% Cargo capacity',
    colorHex: '#c084fc',
    craftCost: { pressure_hull_plate: 1, gravity_coil: 1 },
  },
];

const MODULE_BY_ID = new Map<string, TechModuleDef>(
  TECH_MODULES.map((m) => [m.id, m]),
);

export function getTechModuleDef(id: string | null | undefined): TechModuleDef | undefined {
  if (!id) return undefined;
  return MODULE_BY_ID.get(id);
}

export const SUPERCHARGED_SLOTS_BY_GRADE: Record<GearGrade, number> = {
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  X: 4,
};

export interface SlotSynergyResult {
  slotIdx: number;
  moduleId: string | null;
  synergyGroup: TechSynergyGroup | null;
  adjacentMatches: number;
  adjacencyBonusPct: number; // 0, 15, 30, or 45
  superchargedMult: number; // 1.0 or 1.25
  effectivePower: number;
  glowEdges: {
    top: boolean;
    right: boolean;
    bottom: boolean;
    left: boolean;
  };
}

export interface TechGridComputedStats {
  slots: SlotSynergyResult[];
  totalEffectivePower: number;
  groupTotals: Record<TechSynergyGroup, number>;
  adjacentLinkCount: number;
  superchargedActiveCount: number;
}

/**
 * Exact Adjacency Supercharging Engine shared by Multi-Tools and Starships:
 * - Orthogonal neighbors (up/down/left/right) sharing the same synergyGroup grant +15% each (capped at +45%).
 * - Supercharged slots multiply effective output by exact 1.25x.
 */
export function computeTechGridStats(
  gridCols: number,
  gridRows: number,
  slots: readonly TechGridSlot[],
): TechGridComputedStats {
  const slotByIdx = new Map<number, TechGridSlot>();
  for (const s of slots) {
    slotByIdx.set(s.slotIdx, s);
  }

  const groupTotals: Record<TechSynergyGroup, number> = {
    mining: 0,
    scanner: 0,
    sculptor: 0,
    defense: 0,
    builder: 0,
    extractor: 0,
  };

  const results: SlotSynergyResult[] = [];
  let totalEffectivePower = 0;
  let adjacentLinkCount = 0;
  let superchargedActiveCount = 0;

  const totalSlots = gridCols * gridRows;
  for (let idx = 0; idx < totalSlots; idx++) {
    const slot = slotByIdx.get(idx);
    const mod = getTechModuleDef(slot?.moduleId);
    if (!slot || !mod) {
      results.push({
        slotIdx: idx,
        moduleId: null,
        synergyGroup: null,
        adjacentMatches: 0,
        adjacencyBonusPct: 0,
        superchargedMult: slot?.supercharged ? 1.25 : 1,
        effectivePower: 0,
        glowEdges: { top: false, right: false, bottom: false, left: false },
      });
      continue;
    }

    const col = idx % gridCols;
    const row = Math.floor(idx / gridCols);

    const checkNeighbor = (nc: number, nr: number): boolean => {
      if (nc < 0 || nc >= gridCols || nr < 0 || nr >= gridRows) return false;
      const nSlot = slotByIdx.get(nr * gridCols + nc);
      const nMod = getTechModuleDef(nSlot?.moduleId);
      return Boolean(nMod && nMod.synergyGroup === mod.synergyGroup);
    };

    const top = checkNeighbor(col, row - 1);
    const right = checkNeighbor(col + 1, row);
    const bottom = checkNeighbor(col, row + 1);
    const left = checkNeighbor(col - 1, row);

    const adjacentMatches = (top ? 1 : 0) + (right ? 1 : 0) + (bottom ? 1 : 0) + (left ? 1 : 0);
    const adjacencyBonusPct = Math.min(45, adjacentMatches * 15);
    const superchargedMult = slot.supercharged ? 1.25 : 1.0;

    if (slot.supercharged) superchargedActiveCount++;
    adjacentLinkCount += adjacentMatches;

    const effectivePower =
      mod.basePower * (1 + adjacencyBonusPct / 100) * superchargedMult;

    groupTotals[mod.synergyGroup] += effectivePower;
    totalEffectivePower += effectivePower;

    results.push({
      slotIdx: idx,
      moduleId: mod.id,
      synergyGroup: mod.synergyGroup,
      adjacentMatches,
      adjacencyBonusPct,
      superchargedMult,
      effectivePower,
      glowEdges: { top, right, bottom, left },
    });
  }

  return {
    slots: results,
    totalEffectivePower,
    groupTotals,
    adjacentLinkCount: Math.floor(adjacentLinkCount / 2),
    superchargedActiveCount,
  };
}

export function computeActiveMultiToolBonuses(tool: MultiToolInstance | undefined): {
  miningMult: number;
  scanBonusMult: number;
  defenseDps: number;
  terraformEfficiency: number;
  extractorBonusMult: number;
  gridStats: TechGridComputedStats;
} {
  if (!tool) {
    return {
      miningMult: 1,
      scanBonusMult: 1,
      defenseDps: 15,
      terraformEfficiency: 1,
      extractorBonusMult: 1,
      gridStats: computeTechGridStats(4, 3, []),
    };
  }
  const arch = MULTI_TOOL_ARCHETYPES[tool.archetype];
  const gridStats = computeTechGridStats(tool.gridCols, tool.gridRows, tool.slots);
  const globalSynergy = tool.archetype === 'royal_staff' ? 1.2 : 1.0;

  return {
    miningMult: arch.miningMult * (1 + gridStats.groupTotals.mining * 0.008) * globalSynergy,
    scanBonusMult:
      arch.scanBonusMult * (1 + gridStats.groupTotals.scanner * 0.009) * globalSynergy,
    defenseDps: (arch.defenseDps + gridStats.groupTotals.defense * 0.65) * globalSynergy,
    terraformEfficiency:
      arch.terraformEfficiency * (1 + gridStats.groupTotals.sculptor * 0.008) * globalSynergy,
    extractorBonusMult:
      (tool.archetype === 'royal_staff' ? 1.35 : 1.0) *
      (1 + gridStats.groupTotals.extractor * 0.01),
    gridStats,
  };
}

export function createMultiToolInstance(
  archetype: MultiToolArchetype,
  grade: GearGrade,
  seedStr: string,
): MultiToolInstance {
  const rng = createSeededRng(`mt:${archetype}:${grade}:${seedStr}`);
  const def = MULTI_TOOL_ARCHETYPES[archetype];
  const gridCols = grade === 'S' || grade === 'X' ? 5 : 4;
  const gridRows = 3;
  const totalSlots = gridCols * gridRows;
  const superCount = SUPERCHARGED_SLOTS_BY_GRADE[grade];

  const superIndices = new Set<number>();
  let guard = 0;
  while (superIndices.size < superCount && guard < 40) {
    superIndices.add(rng.int(0, totalSlots - 1));
    guard++;
  }

  const slots: TechGridSlot[] = Array.from({ length: totalSlots }, (_, idx) => ({
    slotIdx: idx,
    supercharged: superIndices.has(idx),
    moduleId: null,
  }));

  return {
    id: `mt-${archetype}-${rng.int(1000, 9999)}`,
    name: `${def.name} ${grade}-Class`,
    archetype,
    grade,
    seed: rng.int(1, 999999),
    gridCols,
    gridRows,
    slots,
  };
}

export interface SignalPulseFinding {
  kind: 'tech_capsule' | 'ancient_monolith';
  label: string;
  worldX: number;
  worldZ: number;
  rewardMaterialId: string;
  rewardQty: number;
  starlightBonus: number;
}

export function runSignalExtractorPulse(
  portalCode: string,
  focusX: number,
  focusZ: number,
  pulseNonce: number,
  extractorMult = 1,
): SignalPulseFinding {
  const rng = createSeededRng(`pulse:${portalCode}:${Math.round(focusX / 6)}:${Math.round(focusZ / 6)}:${pulseNonce}`);
  const isMonolith = rng.next() > 0.45;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(10, 26);
  const wx = Math.round(focusX + Math.cos(angle) * dist);
  const wz = Math.round(focusZ + Math.sin(angle) * dist);

  if (isMonolith) {
    return {
      kind: 'ancient_monolith',
      label: 'Ancient Monolith',
      worldX: wx,
      worldZ: wz,
      rewardMaterialId: rng.next() > 0.5 ? 'relic_circuit' : 'monolith_key',
      rewardQty: Math.max(1, Math.round(1 * extractorMult)),
      starlightBonus: 2,
    };
  }
  return {
    kind: 'tech_capsule',
    label: 'Buried Tech Capsule',
    worldX: wx,
    worldZ: wz,
    rewardMaterialId: rng.next() > 0.5 ? 'microprocessor' : 'chromatic_metal',
    rewardQty: Math.max(2, Math.round(3 * extractorMult)),
    starlightBonus: 1,
  };
}

export const MULTI_TOOL_MODES: readonly {
  id: MultiToolMode;
  hotkey: string;
  label: string;
  summary: string;
}[] = [
  { id: 'mining', hotkey: '1', label: 'Mining laser', summary: 'Boosted outcrop & flora harvest' },
  { id: 'sculptor', hotkey: '2', label: 'Terrain sculptor', summary: 'Open 5-tool terraforming bar' },
  { id: 'visor', hotkey: '3', label: 'Visor scanner', summary: 'Scan flora, fauna & wonders' },
  { id: 'defense', hotkey: '4', label: 'Defense plasma', summary: 'Zap supply drones & sprint hazards' },
  { id: 'builder', hotkey: '5', label: 'Build projector', summary: 'Open 2,090 Build Codex' },
  { id: 'extractor', hotkey: '6', label: 'Signal extractor', summary: 'Pulse scan for buried capsules' },
];
