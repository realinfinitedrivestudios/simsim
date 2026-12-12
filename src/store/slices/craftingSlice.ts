import { CRAFT_RECIPES } from '../../data/catalog';
import {
  createStarterMaterialStock,
  getMaterialDef,
  normalizeMaterialId,
} from '../../data/materialMatrix';
import { MICROCOPY } from '../../data/microcopy';
import { scheduleRefinerNotification } from '../../services/localNotifications';
import { triggerHaptic } from '../../services/nativeBridge';
import { simBus } from '../../services/simBus';
import { createCraftJob } from '../../systems/crafting';
import { spendResources } from '../../systems/economy';
import {
  advanceRefinerQueues,
  executeCraftPlanOnStock,
  getRefinerRecipe,
  planMissingCraftChain,
} from '../../systems/refinerEngine';
import type { CraftJob, CraftRecipeId, RefinerJob } from '../../types/simContract';
import type { SliceCreator } from '../storeTypes';

export interface CraftingSlice {
  craftQueue: CraftJob[];
  craftedCounts: Record<string, number>;
  craftNonce: number;
  materials: Record<string, number>;
  refinerQueues: RefinerJob[];
  unlockedRecipes: string[];
  enqueueCraft: (recipeId: CraftRecipeId) => boolean;
  addMaterials: (deltas: Record<string, number>) => void;
  spendMaterials: (costs: Record<string, number>) => boolean;
  grantStarterCraftingPack: () => void;
  enqueueRefinerJob: (recipeId: string, batches?: number) => boolean;
  cancelRefinerJob: (jobId: string) => void;
  executeCraftMissing: (targetMaterialId: string, qty?: number) => boolean;
  completeActiveRefinerJobs: () => number;
}

function addIntoStock(
  base: Record<string, number>,
  deltas: Record<string, number>,
): Record<string, number> {
  const next = { ...base };
  for (const [rawId, qty] of Object.entries(deltas)) {
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const canon = normalizeMaterialId(rawId);
    next[canon] = (next[canon] ?? 0) + qty;
  }
  return next;
}

function spendFromStock(
  base: Record<string, number>,
  costs: Record<string, number>,
): Record<string, number> | null {
  const next = { ...base };
  for (const [rawId, qty] of Object.entries(costs)) {
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const canon = normalizeMaterialId(rawId);
    const have = next[canon] ?? 0;
    if (have < qty) return null;
    next[canon] = have - qty;
  }
  return next;
}

export const createCraftingSlice: SliceCreator<CraftingSlice> = (set, get) => ({
  craftQueue: [],
  craftedCounts: {
    smelt_alloy: 0,
    refine_cell: 0,
    brew_biogel: 0,
    forge_starcore: 0,
  },
  craftNonce: 1,
  materials: createStarterMaterialStock(),
  refinerQueues: [],
  unlockedRecipes: [],

  enqueueCraft: (recipeId) => {
    const state = get();
    if (state.crafting.craftQueue.length >= 6) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast('Workbench queue is full', 'warning');
      return false;
    }

    const recipe = CRAFT_RECIPES[recipeId];
    const remaining = spendResources(state.economy.resources, recipe.inputs);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const nextNonce = state.crafting.craftNonce + 1;
    const job = createCraftJob(recipeId, nextNonce);

    set((s) => ({
      economy: {
        ...s.economy,
        resources: remaining,
      },
      crafting: {
        ...s.crafting,
        craftQueue: [...s.crafting.craftQueue, job],
        craftNonce: nextNonce,
      },
    }));

    simBus.emit('audio:cue', { kind: 'click' });
    triggerHaptic('tap');
    return true;
  },

  addMaterials: (deltas) => {
    set((s) => ({
      crafting: {
        ...s.crafting,
        materials: addIntoStock(s.crafting.materials, deltas),
      },
    }));
  },

  spendMaterials: (costs) => {
    const state = get();
    const remaining = spendFromStock(state.crafting.materials, costs);
    if (!remaining) return false;
    set((s) => ({
      crafting: {
        ...s.crafting,
        materials: remaining,
      },
    }));
    return true;
  },

  grantStarterCraftingPack: () => {
    const pack: Record<string, number> = {
      ferrite_dust: 120,
      carbon: 100,
      copper: 80,
      cobalt: 60,
      silicate: 80,
      oxygen: 80,
      sodium: 60,
      di_hydrogen: 60,
      bio_resin: 50,
      pure_quartz: 40,
      cryo_ice: 40,
      cadmium: 30,
      emeril: 30,
      indium: 24,
      magnetite: 30,
      basalt_ore: 40,
      sulfur_gas: 40,
      phosphor: 40,
      amber_sap: 30,
      storm_crystal: 8,
      gravitino_orb: 6,
      relic_circuit: 6,
      singularity_seed: 4,
      biolume_nectar: 6,
      pure_ferrite: 24,
      chromatic_metal: 20,
      tempered_alloy: 12,
      microprocessor: 8,
    };
    get().crafting.addMaterials(pack);
    simBus.emit('audio:cue', { kind: 'refine_complete' });
    triggerHaptic('confirm');
    get().ui.pushToast('Starter 120-material crafting pack added', 'success');
  },

  enqueueRefinerJob: (recipeId, batches = 1) => {
    const state = get();
    const recipe = getRefinerRecipe(recipeId);
    if (!recipe) return false;
    const safeBatches = Math.max(1, Math.min(20, Math.floor(batches)));

    if (state.crafting.refinerQueues.length >= 3) {
      simBus.emit('audio:cue', { kind: 'error' });
      state.ui.pushToast('All 3 refiner chambers are busy', 'warning');
      return false;
    }

    const totalCost: Record<string, number> = {};
    for (const ing of recipe.inputs) {
      totalCost[ing.materialId] = (totalCost[ing.materialId] ?? 0) + ing.qty * safeBatches;
    }
    const remaining = spendFromStock(state.crafting.materials, totalCost);
    if (!remaining) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.notices.notEnoughResources, 'warning');
      return false;
    }

    const nextNonce = state.crafting.craftNonce + 1;
    const job: RefinerJob = {
      jobId: `ref-${nextNonce}`,
      tier: recipe.tier,
      recipeId: recipe.id,
      batchesTotal: safeBatches,
      batchesDone: 0,
      progressSec: 0,
      secPerBatch: recipe.secPerBatch,
    };

    const nextUnlocked = state.crafting.unlockedRecipes.includes(recipe.id)
      ? state.crafting.unlockedRecipes
      : [...state.crafting.unlockedRecipes, recipe.id];

    set((s) => ({
      crafting: {
        ...s.crafting,
        materials: remaining,
        refinerQueues: [...s.crafting.refinerQueues, job],
        unlockedRecipes: nextUnlocked,
        craftNonce: nextNonce,
      },
    }));

    simBus.emit('audio:cue', { kind: 'click' });
    triggerHaptic('tap');
    if (state.settings.settings.notificationsEnabled && state.settings.settings.notifyOnRefiner) {
      void scheduleRefinerNotification({
        title: 'Refiner chamber ready',
        body: `${recipe.label} (${safeBatches}x) finished refining.`,
        delaySec: Math.max(10, Math.round(recipe.secPerBatch * safeBatches)),
        enabled: true,
        categoryEnabled: true,
      });
    }
    state.ui.pushToast(`${recipe.label} · ${MICROCOPY.notices.refinerQueued}`, 'success');
    return true;
  },

  cancelRefinerJob: (jobId) => {
    const state = get();
    const job = state.crafting.refinerQueues.find((j) => j.jobId === jobId);
    if (!job) return;
    const recipe = getRefinerRecipe(job.recipeId);
    const refund: Record<string, number> = {};
    const remainingBatches = Math.max(0, job.batchesTotal - job.batchesDone);
    if (recipe && remainingBatches > 0) {
      for (const ing of recipe.inputs) {
        refund[ing.materialId] = (refund[ing.materialId] ?? 0) + ing.qty * remainingBatches;
      }
    }
    set((s) => ({
      crafting: {
        ...s.crafting,
        materials: addIntoStock(s.crafting.materials, refund),
        refinerQueues: s.crafting.refinerQueues.filter((j) => j.jobId !== jobId),
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  executeCraftMissing: (targetMaterialId, qty = 1) => {
    const state = get();
    const plan = planMissingCraftChain(targetMaterialId, qty, state.crafting.materials);
    if (!plan.canCraftNow) {
      simBus.emit('audio:cue', { kind: 'error' });
      triggerHaptic('warning');
      state.ui.pushToast(MICROCOPY.refiner.chainMissing, 'warning');
      return false;
    }

    if (plan.steps.length === 0) {
      state.ui.pushToast('Already have required stock', 'neutral');
      return true;
    }

    const exec = executeCraftPlanOnStock(plan, state.crafting.materials);
    if (!exec.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      return false;
    }

    const nextUnlockedSet = new Set(state.crafting.unlockedRecipes);
    for (const step of plan.steps) nextUnlockedSet.add(step.recipeId);

    set((s) => ({
      crafting: {
        ...s.crafting,
        materials: exec.nextStock,
        unlockedRecipes: [...nextUnlockedSet],
      },
    }));

    const def = getMaterialDef(plan.targetId);
    simBus.emit('audio:cue', { kind: 'refine_complete' });
    triggerHaptic('confirm');
    state.ui.pushToast(
      `${def?.name ?? plan.targetId} · ${MICROCOPY.notices.craftMissingDone}`,
      'success',
    );
    return true;
  },

  completeActiveRefinerJobs: () => {
    const state = get();
    if (state.crafting.refinerQueues.length === 0) return 0;
    const res = advanceRefinerQueues(state.crafting.refinerQueues, 36000);
    set((s) => ({
      crafting: {
        ...s.crafting,
        materials: addIntoStock(s.crafting.materials, res.producedMaterials),
        refinerQueues: res.nextQueues,
      },
    }));
    if (res.completedRecipeIds.length > 0) {
      simBus.emit('audio:cue', { kind: 'refine_complete' });
      triggerHaptic('confirm');
      state.ui.pushToast(MICROCOPY.notices.refinerDone, 'success');
    }
    return res.completedRecipeIds.length;
  },
});
