import { CRAFT_RECIPES } from '../data/catalog';
import type { CraftJob, CraftRecipeId, ResourceId } from '../types/simContract';

export interface CraftTickResult {
  nextQueue: CraftJob[];
  completedRecipes: CraftRecipeId[];
  gainedResources: Partial<Record<ResourceId, number>>;
}

export function createCraftJob(recipeId: CraftRecipeId, nonce: number): CraftJob {
  const recipe = CRAFT_RECIPES[recipeId];
  return {
    id: `craft-${recipeId}-${nonce}`,
    recipeId,
    durationSec: recipe.durationSec,
    elapsedSec: 0,
  };
}

/**
 * Advances the active front-of-queue craft job cleanly by dt seconds.
 */
export function advanceCraftQueue(
  queue: readonly CraftJob[],
  dt: number,
): CraftTickResult {
  if (queue.length === 0 || dt <= 0) {
    return {
      nextQueue: queue as CraftJob[],
      completedRecipes: [],
      gainedResources: {},
    };
  }

  const nextQueue = queue.map((job) => ({ ...job }));
  const completedRecipes: CraftRecipeId[] = [];
  const gainedResources: Partial<Record<ResourceId, number>> = {};

  let remainingDt = dt;

  while (nextQueue.length > 0 && remainingDt > 0) {
    const active = nextQueue[0];
    if (!active) break;

    const needed = active.durationSec - active.elapsedSec;
    if (remainingDt >= needed) {
      remainingDt -= needed;
      nextQueue.shift();
      completedRecipes.push(active.recipeId);
      const spec = CRAFT_RECIPES[active.recipeId];
      for (const [resKey, qty] of Object.entries(spec.outputs)) {
        if (typeof qty === 'number') {
          const key = resKey as ResourceId;
          gainedResources[key] = (gainedResources[key] ?? 0) + qty;
        }
      }
    } else {
      active.elapsedSec += remainingDt;
      remainingDt = 0;
    }
  }

  return {
    nextQueue,
    completedRecipes,
    gainedResources,
  };
}
