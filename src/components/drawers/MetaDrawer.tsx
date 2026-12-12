import { Sparkles } from 'lucide-react';
import { META_RELICS, META_RELIC_ORDER } from '../../data/catalog';
import { useSimStore } from '../../store/useSimStore';
import { canAfford, formatDecimal } from '../../systems/economy';
import { getMetaRelicCost } from '../../systems/launchSprint';
import { ResourceIcon } from '../ResourceIcon';
import { TactileButton } from '../TactileButton';

export function MetaDrawer() {
  const resources = useSimStore((s) => s.economy.resources);
  const metaUpgradeLevels = useSimStore((s) => s.meta.metaUpgradeLevels);
  const sprintsCompleted = useSimStore((s) => s.meta.sprintsCompleted);
  const buyMetaRelic = useSimStore((s) => s.meta.buyMetaRelic);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
        <div className="flex items-center gap-2.5">
          <ResourceIcon id="starlight" className="h-5 w-5" />
          <div>
            <div className="font-numeric text-base font-bold text-[var(--color-accent-starlight)]">
              {formatDecimal(resources.starlight)} Starlight
            </div>
            <div className="text-xs text-[var(--color-ink-secondary)]">
              {sprintsCompleted} orbital sprints logged · Permanent across resets
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {META_RELIC_ORDER.map((id) => {
          const spec = META_RELICS[id];
          const level = metaUpgradeLevels[id] ?? 0;
          const cost = getMetaRelicCost(id, level);
          const atMax = level >= spec.maxLevel;
          const affordable = !atMax && canAfford(resources, { starlight: cost });

          return (
            <div
              key={id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                  <Sparkles className="h-4 w-4 text-[var(--color-accent-starlight)]" />
                  <span>{spec.name}</span>
                  <span className="font-numeric text-xs text-[var(--color-accent-starlight)]">
                    Tier {level}/{spec.maxLevel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {spec.effectText}
                </p>
              </div>

              <TactileButton
                variant="starlight"
                size="sm"
                disabled={!affordable}
                dataTip={`Attune permanent ${spec.name.toLowerCase()} relic`}
                onClick={() => buyMetaRelic(id)}
              >
                <span className="inline-flex items-center gap-1 font-numeric">
                  {atMax ? (
                    'Max'
                  ) : (
                    <>
                      <ResourceIcon id="starlight" className="h-3.5 w-3.5" />
                      {cost}
                    </>
                  )}
                </span>
              </TactileButton>
            </div>
          );
        })}
      </div>
    </div>
  );
}
