import { Compass, Gauge, PackagePlus, Plus } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { canAfford } from '../../systems/economy';
import { MAX_DRONES, getDeployDroneCost, getDroneUpgradeCost } from '../../systems/fleet';
import type { ResourceId } from '../../types/simContract';
import { ResourceIcon } from '../ResourceIcon';
import { TactileButton } from '../TactileButton';

const PHASE_LABELS: Record<'outbound' | 'mining' | 'returning', string> = {
  outbound: 'En route to seam',
  mining: 'Extracting ore',
  returning: 'Returning to spire',
};

export function FleetDrawer() {
  const drones = useSimStore((s) => s.fleet.drones);
  const resources = useSimStore((s) => s.economy.resources);
  const deployDrone = useSimStore((s) => s.fleet.deployDrone);
  const upgradeDrone = useSimStore((s) => s.fleet.upgradeDrone);

  const deployCost = getDeployDroneCost(drones.length);
  const canDeploy = drones.length < MAX_DRONES && canAfford(resources, deployCost);

  return (
    <div className="space-y-4">
      {/* Deploy new drone strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
        <div>
          <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
            Active harvesters{' '}
            <span className="font-numeric text-[var(--color-accent-orbital)]">
              {drones.length} / {MAX_DRONES}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2.5 text-xs text-[var(--color-ink-secondary)]">
            {drones.length < MAX_DRONES ? (
              Object.entries(deployCost).map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 font-numeric">
                  <ResourceIcon id={k as ResourceId} className="h-3.5 w-3.5" />
                  {v}
                </span>
              ))
            ) : (
              <span>Maximum fleet deployed</span>
            )}
          </div>
        </div>
        <TactileButton
          variant="orbital"
          size="sm"
          disabled={!canDeploy}
          dataTip="Launch an autonomous regolith harvester drone"
          onClick={() => deployDrone()}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{MICROCOPY.sheets.deployDrone}</span>
        </TactileButton>
      </div>

      {/* Drone roster */}
      <div className="space-y-2.5">
        {drones.map((drone) => {
          const speedCost = getDroneUpgradeCost(drone.speedTier, 'speed');
          const cargoCost = getDroneUpgradeCost(drone.cargoTier, 'cargo');
          const canSpeed = drone.speedTier < 6 && canAfford(resources, speedCost);
          const canCargo = drone.cargoTier < 6 && canAfford(resources, cargoCost);

          return (
            <div
              key={drone.id}
              className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[var(--color-accent-orbital)]" />
                  <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                    {drone.name}
                  </span>
                  <span className="text-xs text-[var(--color-ink-muted)]">
                    · {PHASE_LABELS[drone.phase]}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-3 font-numeric text-xs text-[var(--color-ink-secondary)]">
                  <span>Speed T{drone.speedTier}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cargo T{drone.cargoTier}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <TactileButton
                  variant="secondary"
                  size="sm"
                  disabled={!canSpeed}
                  dataTip={`Upgrade thrusters (${speedCost.regolith ?? 0} regolith, ${speedCost.energy ?? 0} energy)`}
                  onClick={() => upgradeDrone(drone.id, 'speed')}
                >
                  <Gauge className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.sheets.tuneSpeed}</span>
                </TactileButton>
                <TactileButton
                  variant="secondary"
                  size="sm"
                  disabled={!canCargo}
                  dataTip={`Expand cargo hold (${cargoCost.regolith ?? 0} regolith, ${cargoCost.alloy ?? 0} alloy)`}
                  onClick={() => upgradeDrone(drone.id, 'cargo')}
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.sheets.tuneCargo}</span>
                </TactileButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
