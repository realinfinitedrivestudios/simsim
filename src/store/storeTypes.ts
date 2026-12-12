import type { StateCreator } from 'zustand';
import type { WorldSlice } from './slices/worldSlice';
import type { EconomySlice } from './slices/economySlice';
import type { CraftingSlice } from './slices/craftingSlice';
import type { FleetSlice } from './slices/fleetSlice';
import type { SprintSlice } from './slices/sprintSlice';
import type { MetaSlice } from './slices/metaSlice';
import type { UiSlice } from './slices/uiSlice';
import type { SettingsSlice } from './slices/settingsSlice';

export interface SimStoreState {
  world: WorldSlice;
  economy: EconomySlice;
  crafting: CraftingSlice;
  fleet: FleetSlice;
  sprint: SprintSlice;
  meta: MetaSlice;
  ui: UiSlice;
  settings: SettingsSlice;
  stepSimulation: (fixedDt: number) => void;
  buildSaveSnapshot: (slotId?: number) => import('../types/simContract').ColonySaveData;
  applySaveSnapshot: (save: import('../types/simContract').ColonySaveData, computeOffline: boolean) => void;
  resetColony: (newSeed?: string) => void;
}

export type SliceCreator<T> = StateCreator<SimStoreState, [], [], T>;
