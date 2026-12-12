import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Layers,
  Redo2,
  RotateCcw,
  Undo2,
  Waves,
  X,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import type { TerraformBrushRadius, TerraformTool } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

const TOOLS: Array<{
  id: Exclude<TerraformTool, 'none'>;
  label: string;
  tip: string;
  icon: typeof Layers;
}> = [
  { id: 'flatten', label: MICROCOPY.terraform.flatten, tip: MICROCOPY.tooltips.flattenPad, icon: Layers },
  { id: 'raise', label: MICROCOPY.terraform.raise, tip: MICROCOPY.tooltips.raiseTerra, icon: ArrowUp },
  { id: 'lower', label: MICROCOPY.terraform.lower, tip: MICROCOPY.tooltips.lowerTerra, icon: ArrowDown },
  { id: 'canal', label: MICROCOPY.terraform.canal, tip: MICROCOPY.tooltips.carveCanal, icon: Waves },
  { id: 'restore', label: MICROCOPY.terraform.restore, tip: MICROCOPY.tooltips.restoreTerra, icon: RotateCcw },
];

const BRUSHES: Array<{ radius: TerraformBrushRadius; label: string }> = [
  { radius: 0, label: MICROCOPY.terraform.brush1 },
  { radius: 1, label: MICROCOPY.terraform.brush3 },
  { radius: 2, label: MICROCOPY.terraform.brush5 },
];

export function TerraformBar() {
  const activeTool = useSimStore((s) => s.settings.settings.activeTerraformTool);
  const brushRadius = useSimStore((s) => s.settings.settings.terraformBrushRadius);
  const terraCharge = useSimStore((s) => s.world.survival.terraCharge);
  const undoCount = useSimStore((s) => s.world.undoStack.length);
  const redoCount = useSimStore((s) => s.world.redoStack.length);

  const setTerraformTool = useSimStore((s) => s.settings.setTerraformTool);
  const setTerraformBrushRadius = useSimStore((s) => s.settings.setTerraformBrushRadius);
  const undoTerraform = useSimStore((s) => s.world.undoTerraform);
  const redoTerraform = useSimStore((s) => s.world.redoTerraform);

  if (activeTool === 'none') return null;

  return (
    <section
      aria-label={MICROCOPY.terraform.title}
      data-testid="terraform-bar"
      className="pointer-events-auto flex max-w-full flex-col gap-2 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] px-3 py-2.5 shadow-2xl"
    >
      {/* Top row: 5 Terraform tools */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const isSelected = activeTool === tool.id;
          return (
            <TactileButton
              key={tool.id}
              variant={isSelected ? 'bio' : 'secondary'}
              size="sm"
              active={isSelected}
              dataTip={tool.tip}
              onClick={() => setTerraformTool(tool.id)}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tool.label}</span>
            </TactileButton>
          );
        })}
      </div>

      {/* Bottom row: Brush radius, Undo/Redo, Terra-Charge gauge, Done */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2">
        <div className="flex items-center gap-1">
          {BRUSHES.map((b) => (
            <TactileButton
              key={b.radius}
              variant={brushRadius === b.radius ? 'primary' : 'ghost'}
              size="sm"
              className="min-h-[36px] px-2 text-xs"
              dataTip={`Set brush size to ${b.label}`}
              onClick={() => setTerraformBrushRadius(b.radius)}
            >
              <span className="font-numeric">{b.label}</span>
            </TactileButton>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl bg-[var(--color-surface-base)] px-2.5 py-1">
            <BatteryCharging className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--color-surface-elevated)]">
              <div
                className="h-full origin-left bg-[var(--color-accent-bio)] transition-transform duration-150"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, terraCharge / 100))})` }}
              />
            </div>
            <span className="font-numeric text-[11px] font-semibold text-[var(--color-ink-primary)]">
              {Math.round(terraCharge)}%
            </span>
          </div>

          <TactileButton
            variant="ghost"
            size="sm"
            className="min-h-[36px] px-2"
            disabled={undoCount === 0}
            aria-label={MICROCOPY.terraform.undo}
            dataTip={MICROCOPY.tooltips.undoTerra}
            onClick={() => undoTerraform()}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="sm"
            className="min-h-[36px] px-2"
            disabled={redoCount === 0}
            aria-label={MICROCOPY.terraform.redo}
            dataTip={MICROCOPY.tooltips.redoTerra}
            onClick={() => redoTerraform()}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </TactileButton>

          <TactileButton
            variant="secondary"
            size="sm"
            className="min-h-[36px] px-2.5 text-xs"
            onClick={() => setTerraformTool('none')}
          >
            <X className="h-3.5 w-3.5" />
            <span>{MICROCOPY.terraform.done}</span>
          </TactileButton>
        </div>
      </div>
    </section>
  );
}
