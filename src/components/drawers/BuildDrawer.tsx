import { Hammer, Layers, MapPin, Zap } from 'lucide-react';
import { BUILDABLE_ORDER, BUILDING_CATALOG } from '../../data/catalog';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { canAfford, getBuildingCost } from '../../systems/economy';
import type { ResourceId } from '../../types/simContract';
import { ResourceIcon } from '../ResourceIcon';
import { TactileButton } from '../TactileButton';

export function BuildDrawer() {
  const resources = useSimStore((s) => s.economy.resources);
  const buildings = useSimStore((s) => s.world.buildings);
  const setPlacementType = useSimStore((s) => s.world.setPlacementType);
  const quickPlaceBuilding = useSimStore((s) => s.world.quickPlaceBuilding);
  const toggleFlattenMode = useSimStore((s) => s.world.toggleFlattenMode);

  return (
    <div className="space-y-4">
      {/* Flatten pad terrain grader row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
            <Layers className="h-4 w-4 text-[var(--color-accent-bio)]" />
            <span>{MICROCOPY.sheets.flattenTool}</span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
            {MICROCOPY.sheets.flattenCost} · Grade uneven terrain into smooth landing pads
          </p>
        </div>
        <TactileButton
          variant="bio"
          size="sm"
          dataTip={MICROCOPY.tooltips.flattenPad}
          onClick={() => toggleFlattenMode(true)}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{MICROCOPY.sheets.flattenTool}</span>
        </TactileButton>
      </div>

      {/* Building catalog */}
      <div className="space-y-2.5">
        {BUILDABLE_ORDER.map((type) => {
          const spec = BUILDING_CATALOG[type];
          const count = buildings.filter((b) => b.type === type).length;
          const cost = getBuildingCost(type, count);
          const affordable = canAfford(resources, cost);
          const atMax = spec.maxCount !== undefined && count >= spec.maxCount;

          return (
            <div
              key={type}
              className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                    {spec.name}
                  </span>
                  <span className="font-numeric text-xs text-[var(--color-ink-muted)]">
                    · {count} built
                    {spec.maxCount !== undefined ? ` / ${spec.maxCount}` : ''}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">{spec.role}</p>

                {/* Cost & power summary as clean unboxed metadata */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  {Object.entries(cost).map(([k, v]) => (
                    <span key={k} className="inline-flex items-center gap-1 font-numeric text-[var(--color-ink-primary)]">
                      <ResourceIcon id={k as ResourceId} className="h-3.5 w-3.5" />
                      {v}
                    </span>
                  ))}
                  <span aria-hidden="true" className="text-[var(--color-ink-muted)]">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-numeric text-[var(--color-ink-secondary)]">
                    <Zap className="h-3 w-3 text-[var(--color-accent-solar)]" />
                    {spec.powerOutput > 0 ? `+${spec.powerOutput} MW` : `-${spec.powerDraw} MW`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <TactileButton
                  variant="secondary"
                  size="sm"
                  disabled={!affordable || atMax}
                  dataTip={`Place ${spec.name.toLowerCase()} manually on terrain`}
                  onClick={() => setPlacementType(type)}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Place</span>
                </TactileButton>
                <TactileButton
                  variant="primary"
                  size="sm"
                  disabled={!affordable || atMax}
                  dataTip={MICROCOPY.tooltips.quickPlace}
                  onClick={() => quickPlaceBuilding(type)}
                >
                  <Hammer className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.hud.quickPlace}</span>
                </TactileButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
