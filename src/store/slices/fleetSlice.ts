import { MICROCOPY } from '../../data/microcopy';
import { scheduleExpeditionNotification } from '../../services/localNotifications';
import { triggerHaptic } from '../../services/nativeBridge';
import { simBus } from '../../services/simBus';
import { addResources, spendResources } from '../../systems/economy';
import {
  MAX_DRONES,
  createNewDrone,
  createStarterDrones,
  getDeployDroneCost,
  getDroneUpgradeCost,
} from '../../systems/fleet';
import {
  EXOCRAFT_SPECS,
  MAX_FRIGATES,
  assembleCustomStarship,
  clampExocraftPosition,
  createRecruitedFrigate,
  debriefFrigateExpedition,
  dispatchFrigateExpedition,
  salvageStarshipToParts,
  stepExocraftDrive,
  validateAndScoreCorvette,
} from '../../systems/fleetEngine';
import {
  MULTI_TOOL_ARCHETYPES,
  computeActiveMultiToolBonuses,
  createMultiToolInstance,
  getTechModuleDef,
  runSignalExtractorPulse,
  type SignalPulseFinding,
} from '../../systems/multiToolEngine';
import {
  createDefaultExocraftPos,
  createStarterCorvette,
  createStarterFreighter,
  createStarterMultiTool,
  createStarterStarship,
  type CorvetteBuild,
  type CorvetteSlotType,
  type DroneUnit,
  type ExocraftId,
  type ExocraftPos,
  type FreighterState,
  type FrigateSpecialty,
  type GearGrade,
  type MultiToolArchetype,
  type MultiToolInstance,
  type MultiToolMode,
  type StarshipDna,
  type StarshipInstance,
} from '../../types/simContract';
import type { SliceCreator } from '../storeTypes';

export interface FleetSlice {
  drones: DroneUnit[];
  multiTools: MultiToolInstance[];
  activeMultiToolId: string;
  activeToolMode: MultiToolMode;
  starships: StarshipInstance[];
  activeStarshipId: string;
  salvagedShipParts: Record<string, number>;
  corvette: CorvetteBuild;
  freighter: FreighterState;
  activeExocraft: ExocraftId | null;
  exocraftPos: ExocraftPos;
  exocraftDriving: boolean;
  pulseNonce: number;
  pulseFxAtMs: number;
  lastPulseFinding: SignalPulseFinding | null;

  deployDrone: () => boolean;
  upgradeDrone: (droneId: string, kind: 'speed' | 'cargo') => boolean;

  setActiveToolMode: (mode: MultiToolMode) => void;
  selectMultiTool: (id: string) => void;
  craftMultiTool: (archetype: MultiToolArchetype, grade?: GearGrade) => boolean;
  installToolModule: (slotIdx: number, moduleId: string | null) => boolean;
  swapToolSlots: (idxA: number, idxB: number) => void;
  fireSignalPulse: () => SignalPulseFinding;

  selectStarship: (id: string) => void;
  assembleStarship: (dna: StarshipDna, name: string, grade: GearGrade) => boolean;
  salvageStarship: (id: string) => boolean;
  installShipModule: (slotIdx: number, moduleId: string | null) => boolean;
  swapShipSlots: (idxA: number, idxB: number) => void;

  setCorvetteModule: (slotType: CorvetteSlotType, variantIdx: number | null, tintHex?: string) => void;
  toggleCorvetteLinkedStorage: () => void;

  recruitFrigate: (specialty: FrigateSpecialty) => boolean;
  dispatchExpedition: (templateId: string, frigateIds: string[]) => boolean;
  debriefExpedition: (expeditionId: string) => boolean;
  completeAllExpeditionsNow: () => number;

  summonExocraft: (craftId: ExocraftId) => boolean;
  setExocraftDriving: (driving: boolean) => void;
  driveExocraftStep: (forwardInput: number, turnInput: number, dtSec: number) => void;
}

export const createFleetSlice: SliceCreator<FleetSlice> = (set, get) => ({
  drones: createStarterDrones(),
  multiTools: [createStarterMultiTool()],
  activeMultiToolId: 'mt-starter-pistol',
  activeToolMode: 'mining',
  starships: [createStarterStarship()],
  activeStarshipId: 'ship-starter-explorer',
  salvagedShipParts: {
    cockpit_core: 2,
    fuselage_frame: 2,
    wing_assembly: 2,
    thruster_pack: 2,
  },
  corvette: createStarterCorvette(),
  freighter: createStarterFreighter(),
  activeExocraft: 'roamer',
  exocraftPos: createDefaultExocraftPos(),
  exocraftDriving: false,
  pulseNonce: 1,
  pulseFxAtMs: 0,
  lastPulseFinding: null,

  deployDrone: () => {
    const state = get();
    if (state.fleet.drones.length >= MAX_DRONES) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast('Fleet bay at maximum capacity', 'warning');
      return false;
    }

    const cost = getDeployDroneCost(state.fleet.drones.length);
    const remaining = spendResources(state.economy.resources, cost);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const drone = createNewDrone(state.fleet.drones.length, 14);
    set((s) => ({
      economy: {
        ...s.economy,
        resources: remaining,
      },
      fleet: {
        ...s.fleet,
        drones: [...s.fleet.drones, drone],
      },
    }));

    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    state.ui.pushToast(`${drone.name} launched from spire`, 'success');
    simBus.emit('scene:invalidate');
    return true;
  },

  upgradeDrone: (droneId, kind) => {
    const state = get();
    const target = state.fleet.drones.find((d) => d.id === droneId);
    if (!target) return false;
    const currentTier = kind === 'speed' ? target.speedTier : target.cargoTier;
    if (currentTier >= 6) return false;

    const cost = getDroneUpgradeCost(currentTier, kind);
    const remaining = spendResources(state.economy.resources, cost);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    set((s) => ({
      economy: {
        ...s.economy,
        resources: remaining,
      },
      fleet: {
        ...s.fleet,
        drones: s.fleet.drones.map((d) =>
          d.id !== droneId
            ? d
            : kind === 'speed'
              ? { ...d, speedTier: d.speedTier + 1 }
              : { ...d, cargoTier: d.cargoTier + 1 },
        ),
      },
    }));

    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('tap');
    state.ui.pushToast(
      `${target.name} ${kind === 'speed' ? 'thrusters' : 'cargo bay'} upgraded`,
      'success',
    );
    return true;
  },

  setActiveToolMode: (mode) => {
    const state = get();
    set((s) => ({
      fleet: {
        ...s.fleet,
        activeToolMode: mode,
      },
    }));

    if (mode === 'sculptor') {
      state.settings.setTerraformTool('flatten');
      state.ui.toggleVisor(false);
    } else if (mode === 'visor') {
      state.settings.setTerraformTool('none');
      state.ui.toggleVisor(true);
    } else if (mode === 'builder') {
      state.settings.setTerraformTool('none');
      state.ui.toggleVisor(false);
      state.ui.openDrawer('build');
    } else if (mode === 'extractor') {
      state.settings.setTerraformTool('none');
      state.ui.toggleVisor(false);
      state.fleet.fireSignalPulse();
    } else {
      state.settings.setTerraformTool('none');
      state.ui.toggleVisor(false);
      simBus.emit('audio:cue', { kind: 'click' });
    }
  },

  selectMultiTool: (id) => {
    set((s) => ({
      fleet: {
        ...s.fleet,
        activeMultiToolId: id,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  craftMultiTool: (archetype, grade = 'B') => {
    const state = get();
    const def = MULTI_TOOL_ARCHETYPES[archetype];
    const spent = state.crafting.spendMaterials(def.craftCost);
    if (!spent) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const tool = createMultiToolInstance(
      archetype,
      grade,
      `${state.world.activePortalCode}:${state.fleet.multiTools.length}`,
    );

    set((s) => ({
      fleet: {
        ...s.fleet,
        multiTools: [...s.fleet.multiTools, tool],
        activeMultiToolId: tool.id,
      },
    }));

    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    state.ui.pushToast(`${tool.name} forged`, 'success');
    return true;
  },

  installToolModule: (slotIdx, moduleId) => {
    const state = get();
    const tool = state.fleet.multiTools.find((t) => t.id === state.fleet.activeMultiToolId);
    if (!tool) return false;
    const slot = tool.slots.find((sl) => sl.slotIdx === slotIdx);
    if (!slot) return false;

    if (moduleId) {
      const def = getTechModuleDef(moduleId);
      if (!def) return false;
      const spent = state.crafting.spendMaterials(def.craftCost);
      if (!spent) {
        simBus.emit('audio:cue', { kind: 'error' });
        state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
        return false;
      }
    }

    set((s) => ({
      fleet: {
        ...s.fleet,
        multiTools: s.fleet.multiTools.map((t) =>
          t.id !== tool.id
            ? t
            : {
                ...t,
                slots: t.slots.map((sl) =>
                  sl.slotIdx === slotIdx ? { ...sl, moduleId } : sl,
                ),
              },
        ),
      },
    }));

    simBus.emit('audio:cue', { kind: moduleId ? 'upgrade' : 'click' });
    triggerHaptic('tap');
    return true;
  },

  swapToolSlots: (idxA, idxB) => {
    if (idxA === idxB) return;
    set((s) => ({
      fleet: {
        ...s.fleet,
        multiTools: s.fleet.multiTools.map((t) => {
          if (t.id !== s.fleet.activeMultiToolId) return t;
          const slotA = t.slots.find((sl) => sl.slotIdx === idxA);
          const slotB = t.slots.find((sl) => sl.slotIdx === idxB);
          if (!slotA || !slotB) return t;
          const modA = slotA.moduleId;
          const modB = slotB.moduleId;
          return {
            ...t,
            slots: t.slots.map((sl) => {
              if (sl.slotIdx === idxA) return { ...sl, moduleId: modB };
              if (sl.slotIdx === idxB) return { ...sl, moduleId: modA };
              return sl;
            }),
          };
        }),
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  fireSignalPulse: () => {
    const state = get();
    const activeTool = state.fleet.multiTools.find(
      (t) => t.id === state.fleet.activeMultiToolId,
    );
    const bonuses = computeActiveMultiToolBonuses(activeTool);
    const nextNonce = state.fleet.pulseNonce + 1;
    const finding = runSignalExtractorPulse(
      state.world.activePortalCode,
      state.world.cameraFocusWorld.x,
      state.world.cameraFocusWorld.z,
      nextNonce,
      bonuses.extractorBonusMult,
    );

    state.crafting.addMaterials({
      [finding.rewardMaterialId]: finding.rewardQty,
    });

    set((s) => ({
      economy: {
        ...s.economy,
        resources: addResources(s.economy.resources, {
          starlight: finding.starlightBonus,
        }),
      },
      fleet: {
        ...s.fleet,
        pulseNonce: nextNonce,
        pulseFxAtMs: Date.now(),
        lastPulseFinding: finding,
      },
    }));

    simBus.emit('audio:cue', { kind: 'pulse_scan' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${finding.label} · +${finding.rewardQty} ${finding.rewardMaterialId.replace(/_/g, ' ')}`,
      'success',
    );
    simBus.emit('scene:invalidate');
    return finding;
  },

  selectStarship: (id) => {
    set((s) => ({
      fleet: {
        ...s.fleet,
        activeStarshipId: id,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  assembleStarship: (dna, name, grade) => {
    const state = get();
    const res = assembleCustomStarship(dna, name, grade, state.fleet.salvagedShipParts);
    if (!res.ok || !res.ship) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(res.reason ?? MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const newShip = res.ship;
    set((s) => ({
      fleet: {
        ...s.fleet,
        starships: [...s.fleet.starships, newShip],
        activeStarshipId: newShip.id,
        salvagedShipParts: res.nextParts,
      },
    }));

    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    state.ui.pushToast(`${newShip.name} · ${MICROCOPY.notices.shipAssembled}`, 'success');
    simBus.emit('scene:invalidate');
    return true;
  },

  salvageStarship: (id) => {
    const state = get();
    if (state.fleet.starships.length <= 1) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast('Keep at least one active Starship in hangar', 'warning');
      return false;
    }
    const target = state.fleet.starships.find((sh) => sh.id === id);
    if (!target) return false;

    const salvage = salvageStarshipToParts(target);
    const nextParts = { ...state.fleet.salvagedShipParts };
    for (const [k, v] of Object.entries(salvage.parts)) {
      nextParts[k] = (nextParts[k] ?? 0) + v;
    }
    state.crafting.addMaterials(salvage.materials);

    const remainingShips = state.fleet.starships.filter((sh) => sh.id !== id);
    const nextActiveId =
      state.fleet.activeStarshipId === id
        ? (remainingShips[0]?.id ?? '')
        : state.fleet.activeStarshipId;

    set((s) => ({
      fleet: {
        ...s.fleet,
        starships: remainingShips,
        activeStarshipId: nextActiveId,
        salvagedShipParts: nextParts,
      },
    }));

    simBus.emit('audio:cue', { kind: 'click' });
    state.ui.pushToast(`${target.name} · ${MICROCOPY.notices.shipSalvaged}`, 'neutral');
    simBus.emit('scene:invalidate');
    return true;
  },

  installShipModule: (slotIdx, moduleId) => {
    const state = get();
    const ship = state.fleet.starships.find((sh) => sh.id === state.fleet.activeStarshipId);
    if (!ship) return false;
    if (moduleId) {
      const def = getTechModuleDef(moduleId);
      if (!def) return false;
      const spent = state.crafting.spendMaterials(def.craftCost);
      if (!spent) {
        simBus.emit('audio:cue', { kind: 'error' });
        state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
        return false;
      }
    }

    set((s) => ({
      fleet: {
        ...s.fleet,
        starships: s.fleet.starships.map((sh) =>
          sh.id !== ship.id
            ? sh
            : {
                ...sh,
                slots: sh.slots.map((sl) =>
                  sl.slotIdx === slotIdx ? { ...sl, moduleId } : sl,
                ),
              },
        ),
      },
    }));

    simBus.emit('audio:cue', { kind: moduleId ? 'upgrade' : 'click' });
    return true;
  },

  swapShipSlots: (idxA, idxB) => {
    if (idxA === idxB) return;
    set((s) => ({
      fleet: {
        ...s.fleet,
        starships: s.fleet.starships.map((sh) => {
          if (sh.id !== s.fleet.activeStarshipId) return sh;
          const slotA = sh.slots.find((sl) => sl.slotIdx === idxA);
          const slotB = sh.slots.find((sl) => sl.slotIdx === idxB);
          if (!slotA || !slotB) return sh;
          const modA = slotA.moduleId;
          const modB = slotB.moduleId;
          return {
            ...sh,
            slots: sh.slots.map((sl) => {
              if (sl.slotIdx === idxA) return { ...sl, moduleId: modB };
              if (sl.slotIdx === idxB) return { ...sl, moduleId: modA };
              return sl;
            }),
          };
        }),
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  setCorvetteModule: (slotType, variantIdx, tintHex) => {
    set((s) => {
      const existing = s.fleet.corvette.modules.filter((m) => m.slotType !== slotType);
      const nextModules =
        variantIdx === null
          ? existing
          : [
              ...existing,
              {
                slotType,
                variantIdx: Math.max(0, Math.min(3, variantIdx)),
                tintHex:
                  tintHex ??
                  s.fleet.corvette.modules.find((m) => m.slotType === slotType)?.tintHex ??
                  '#38bdf8',
              },
            ];
      const nextCorvette: CorvetteBuild = {
        ...s.fleet.corvette,
        modules: nextModules,
      };
      validateAndScoreCorvette(nextCorvette);
      return {
        fleet: {
          ...s.fleet,
          corvette: nextCorvette,
        },
      };
    });
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  toggleCorvetteLinkedStorage: () => {
    set((s) => ({
      fleet: {
        ...s.fleet,
        corvette: {
          ...s.fleet.corvette,
          linkedStorageEnabled: !s.fleet.corvette.linkedStorageEnabled,
        },
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  recruitFrigate: (specialty) => {
    const state = get();
    if (state.fleet.freighter.frigates.length >= MAX_FRIGATES) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast('Capital freighter fleet full (30/30)', 'warning');
      return false;
    }

    const cost = {
      regolith: 45 + state.fleet.freighter.frigates.length * 10,
      alloy: 12 + state.fleet.freighter.frigates.length * 3,
    };
    const remaining = spendResources(state.economy.resources, cost);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const frigate = createRecruitedFrigate(
      state.fleet.freighter.frigates.length,
      specialty,
      state.world.activePortalCode,
    );
    if (!frigate) return false;

    set((s) => ({
      economy: {
        ...s.economy,
        resources: remaining,
      },
      fleet: {
        ...s.fleet,
        freighter: {
          ...s.fleet.freighter,
          frigates: [...s.fleet.freighter.frigates, frigate],
        },
      },
    }));

    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    state.ui.pushToast(`${frigate.name} · ${MICROCOPY.notices.frigateRecruited}`, 'success');
    return true;
  },

  dispatchExpedition: (templateId, frigateIds) => {
    const state = get();
    const res = dispatchFrigateExpedition(
      state.fleet.freighter,
      templateId,
      frigateIds,
      Date.now(),
    );
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast(res.reason ?? 'Cannot dispatch expedition', 'warning');
      return false;
    }

    set((s) => ({
      fleet: {
        ...s.fleet,
        freighter: res.nextFreighter,
      },
    }));

    simBus.emit('audio:cue', { kind: 'warp_engage' });
    triggerHaptic('confirm');
    if (state.settings.settings.notificationsEnabled && state.settings.settings.notifyOnExpedition) {
      const dispatched = res.nextFreighter.activeExpeditions.at(-1);
      if (dispatched) {
        void scheduleExpeditionNotification({
          title: 'Frigate expedition returned',
          body: `${dispatched.title} is ready for debriefing.`,
          delaySec: dispatched.durationSec,
          enabled: true,
          categoryEnabled: true,
        });
      }
    }
    state.ui.pushToast(MICROCOPY.notices.expeditionDispatched, 'success');
    return true;
  },

  debriefExpedition: (expeditionId) => {
    const state = get();
    const res = debriefFrigateExpedition(state.fleet.freighter, expeditionId, Date.now());
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast('Expedition still underway', 'warning');
      return false;
    }

    state.crafting.addMaterials(res.rewardMaterials);
    const nextParts = { ...state.fleet.salvagedShipParts };
    if (res.salvagedPartAwarded) {
      nextParts[res.salvagedPartAwarded] = (nextParts[res.salvagedPartAwarded] ?? 0) + 1;
    }

    set((s) => ({
      economy: {
        ...s.economy,
        resources: addResources(s.economy.resources, {
          regolith: res.rewardCredits,
          starlight: 1,
        }),
      },
      fleet: {
        ...s.fleet,
        freighter: res.nextFreighter,
        salvagedShipParts: nextParts,
      },
    }));

    simBus.emit('audio:cue', { kind: 'refine_complete' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `+${res.rewardCredits} regolith · ${MICROCOPY.notices.expeditionDebriefed}`,
      'success',
    );
    return true;
  },

  completeAllExpeditionsNow: () => {
    const state = get();
    const count = state.fleet.freighter.activeExpeditions.length;
    if (count === 0) return 0;
    const pastMs = Date.now() - 8 * 3600 * 1000;
    set((s) => ({
      fleet: {
        ...s.fleet,
        freighter: {
          ...s.fleet.freighter,
          activeExpeditions: s.fleet.freighter.activeExpeditions.map((e) => ({
            ...e,
            startedAtMs: pastMs,
          })),
        },
      },
    }));
    simBus.emit('audio:cue', { kind: 'refine_complete' });
    state.ui.pushToast(`${count} frigate expedition${count > 1 ? 's' : ''} ready to debrief`, 'success');
    return count;
  },

  summonExocraft: (craftId) => {
    const state = get();
    const focus = state.world.cameraFocusWorld;
    const portalCode = state.world.activePortalCode;
    const clamped = clampExocraftPosition(craftId, portalCode, focus.x + 5, focus.z + 5);

    set((s) => ({
      fleet: {
        ...s.fleet,
        activeExocraft: craftId,
        exocraftPos: {
          worldCode: portalCode,
          worldX: Number(clamped.worldX.toFixed(2)),
          worldZ: Number(clamped.worldZ.toFixed(2)),
          headingRad: s.fleet.exocraftPos.headingRad,
        },
      },
    }));

    simBus.emit('audio:cue', { kind: 'place' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${EXOCRAFT_SPECS[craftId].name} · ${MICROCOPY.notices.exocraftSummoned}`,
      'success',
    );
    simBus.emit('scene:invalidate');
    return true;
  },

  setExocraftDriving: (driving) => {
    const state = get();
    if (driving && !state.fleet.activeExocraft) {
      state.fleet.summonExocraft('roamer');
    }
    set((s) => ({
      fleet: {
        ...s.fleet,
        exocraftDriving: driving,
      },
      ui: {
        ...s.ui,
        activeDrawer: driving ? 'none' : s.ui.activeDrawer,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    simBus.emit('scene:invalidate');
  },

  driveExocraftStep: (forwardInput, turnInput, dtSec) => {
    const state = get();
    const craftId = state.fleet.activeExocraft;
    if (!craftId) return;

    const syncedPos: ExocraftPos =
      state.fleet.exocraftPos.worldCode === state.world.activePortalCode
        ? state.fleet.exocraftPos
        : {
            ...state.fleet.exocraftPos,
            worldCode: state.world.activePortalCode,
          };

    const nextPos = stepExocraftDrive(craftId, syncedPos, forwardInput, turnInput, dtSec);
    set((s) => ({
      fleet: {
        ...s.fleet,
        exocraftPos: nextPos,
      },
      world: {
        ...s.world,
        cameraFocusWorld: { x: nextPos.worldX, z: nextPos.worldZ },
      },
    }));
    simBus.emit('scene:invalidate');
  },
});
