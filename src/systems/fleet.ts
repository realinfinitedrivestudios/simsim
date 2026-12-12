import { META_RELICS } from '../data/catalog';
import type { DroneUnit, PlacedBuilding, ResourceId } from '../types/simContract';

export const MAX_DRONES = 8;

const DRONE_CALLSIGNS = [
  'Kestrel-1',
  'Mantis-2',
  'Vesper-3',
  'Cinder-4',
  'Boreal-5',
  'Solis-6',
  'Wren-7',
  'Comet-8',
];

export function createStarterDrones(): DroneUnit[] {
  return [
    {
      id: 'drone-1',
      name: DRONE_CALLSIGNS[0] ?? 'Kestrel-1',
      speedTier: 1,
      cargoTier: 1,
      targetDepositIndex: 0,
      phase: 'outbound',
      progress: 0.25,
    },
    {
      id: 'drone-2',
      name: DRONE_CALLSIGNS[1] ?? 'Mantis-2',
      speedTier: 1,
      cargoTier: 1,
      targetDepositIndex: 4,
      phase: 'returning',
      progress: 0.6,
    },
  ];
}

export function getDeployDroneCost(currentCount: number): Partial<Record<ResourceId, number>> {
  const scale = Math.pow(1.48, Math.max(0, currentCount - 1));
  return {
    regolith: Math.round(45 * scale),
    alloy: Math.round(8 * scale),
  };
}

export function getDroneUpgradeCost(
  tier: number,
  kind: 'speed' | 'cargo',
): Partial<Record<ResourceId, number>> {
  const scale = Math.pow(1.6, tier - 1);
  if (kind === 'speed') {
    return {
      regolith: Math.round(30 * scale),
      energy: Math.round(18 * scale),
    };
  }
  return {
    regolith: Math.round(35 * scale),
    alloy: Math.round(7 * scale),
  };
}

export function createNewDrone(index: number, depositCount: number): DroneUnit {
  const callsign = DRONE_CALLSIGNS[index % DRONE_CALLSIGNS.length] ?? `Drone-${index + 1}`;
  return {
    id: `drone-${index + 1}`,
    name: callsign,
    speedTier: 1,
    cargoTier: 1,
    targetDepositIndex: (index * 3) % Math.max(1, depositCount),
    phase: 'outbound',
    progress: 0,
  };
}

export interface FleetTickResult {
  nextDrones: DroneUnit[];
  deliveredRegolith: number;
  deliveredTrips: number;
}

export function advanceDroneFleet(
  drones: readonly DroneUnit[],
  buildings: readonly PlacedBuilding[],
  metaUpgradeLevels: Record<string, number>,
  sprintDroneBoost: number,
  depositCount: number,
  dt: number,
): FleetTickResult {
  if (drones.length === 0 || dt <= 0) {
    return {
      nextDrones: drones as DroneUnit[],
      deliveredRegolith: 0,
      deliveredTrips: 0,
    };
  }

  const hangarCount = buildings.filter((b) => b.type === 'drone_hangar').length;
  const swarmLvl = metaUpgradeLevels.swarm_coordination ?? 0;
  const hangarSpeedMult = 1 + hangarCount * 0.18;
  const cargoMetaMult = 1 + swarmLvl * META_RELICS.swarm_coordination.bonusPerLevel;

  let deliveredRegolith = 0;
  let deliveredTrips = 0;

  const nextDrones: DroneUnit[] = drones.map((drone, idx) => {
    const speedFactor = (0.14 + (drone.speedTier - 1) * 0.045) * hangarSpeedMult * sprintDroneBoost;
    let phase = drone.phase;
    let progress = drone.progress + dt * (phase === 'mining' ? speedFactor * 1.45 : speedFactor);
    let targetDepositIndex = drone.targetDepositIndex;

    if (progress >= 1) {
      progress -= 1;
      if (phase === 'outbound') {
        phase = 'mining';
      } else if (phase === 'mining') {
        phase = 'returning';
      } else {
        phase = 'outbound';
        deliveredTrips += 1;
        const baseHaul = 6 + (drone.cargoTier - 1) * 4.5;
        deliveredRegolith += baseHaul * cargoMetaMult * sprintDroneBoost;
        targetDepositIndex = (targetDepositIndex + 1 + (idx % 2)) % Math.max(1, depositCount);
      }
    }

    return {
      ...drone,
      phase,
      progress: Math.min(1, Math.max(0, progress)),
      targetDepositIndex,
    };
  });

  return {
    nextDrones,
    deliveredRegolith,
    deliveredTrips,
  };
}
