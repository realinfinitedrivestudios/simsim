import { Wrench } from 'lucide-react';
import { CRAFT_RECIPES, CRAFT_RECIPE_ORDER } from '../../data/catalog';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { canAfford } from '../../systems/economy';
import type { ResourceId } from '../../types/simContract';
import { ResourceIcon } from '../ResourceIcon';
import { TactileButton } from '../TactileButton';

export function CraftDrawer() {
  const resources = useSimStore((s) => s.economy.resources);
  const craftQueue = useSimStore((s) => s.crafting.craftQueue);
  const craftedCounts = useSimStore((s) => s.crafting.craftedCounts);
  const enqueueCraft = useSimStore((s) => s.crafting.enqueueCraft);

  const activeJob = craftQueue[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Active Workbench Queue */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
        {activeJob ? (
          <div>
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-[var(--color-ink-primary)]">
                Crafting {CRAFT_RECIPES[activeJob.recipeId].name}
              </span>
              <span className="font-numeric text-[var(--color-accent-solar)]">
                {Math.max(0, activeJob.durationSec - activeJob.elapsedSec).toFixed(1)}s ·{' '}
                {craftQueue.length} queued
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-base)]">
              <div
                className="h-full bg-[var(--color-accent-solar)] origin-left transition-transform duration-100"
                style={{
                  transform: `scaleX(${Math.min(1, activeJob.elapsedSec / activeJob.durationSec)})`,
                }}
              />
            </div>
          </div>
        ) : (
          <p className="text-xs text-[var(--color-ink-secondary)]">{MICROCOPY.sheets.queueEmpty}</p>
        )}
      </div>

      {/* Recipe List */}
      <div className="space-y-2.5">
        {CRAFT_RECIPE_ORDER.map((id) => {
          const recipe = CRAFT_RECIPES[id];
          const affordable = canAfford(resources, recipe.inputs);
          const crafted = craftedCounts[id] ?? 0;

          return (
            <div
              key={id}
              className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                    {recipe.name}
                  </span>
                  <span className="font-numeric text-xs text-[var(--color-ink-muted)]">
                    · {recipe.durationSec}s · {crafted} forged
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">{recipe.summary}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    {Object.entries(recipe.inputs).map(([k, v]) => (
                      <span key={k} className="inline-flex items-center gap-1 font-numeric text-[var(--color-ink-secondary)]">
                        <ResourceIcon id={k as ResourceId} className="h-3.5 w-3.5" />-{v}
                      </span>
                    ))}
                  </div>
                  <span aria-hidden="true" className="text-[var(--color-ink-muted)]">
                    →
                  </span>
                  <div className="flex items-center gap-2">
                    {Object.entries(recipe.outputs).map(([k, v]) => (
                      <span key={k} className="inline-flex items-center gap-1 font-numeric font-semibold text-[var(--color-ink-primary)]">
                        <ResourceIcon id={k as ResourceId} className="h-3.5 w-3.5" />+{v}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <TactileButton
                variant="primary"
                size="sm"
                disabled={!affordable || craftQueue.length >= 6}
                dataTip={`Queue ${recipe.name.toLowerCase()} on workbench`}
                onClick={() => enqueueCraft(id)}
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Craft</span>
              </TactileButton>
            </div>
          );
        })}
      </div>
    </div>
  );
}
