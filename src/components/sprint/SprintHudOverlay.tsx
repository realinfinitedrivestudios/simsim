import {
  FastForward,
  Flame,
  LogOut,
  Pause,
  Settings,
  Shield,
  Snowflake,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { EVO_TURRET_RECIPES } from '../../data/relicCatalog';
import { useSimStore } from '../../store/useSimStore';
import {
  IN_RUN_COMBAT_UPGRADES,
  computeInRunUpgradeCost,
  type InRunCombatUpgradeId,
} from '../../systems/sprintEngine';
import { TactileButton } from '../TactileButton';

const SPEED_OPTIONS: Array<1 | 2 | 4> = [1, 2, 4];

const UPGRADE_ORDER: readonly InRunCombatUpgradeId[] = [
  'bastion_damage',
  'cryo_field',
  'arc_coil',
  'gravity_well',
  'hull_patch',
];

export function SprintHudOverlay() {
  const combat = useSimStore((s) => s.sprint.combat);
  const sprintSpeed = useSimStore((s) => s.sprint.sprintSpeed);
  const autoStartWaves = useSimStore((s) => s.sprint.autoStartWaves);
  const setSprintSpeed = useSimStore((s) => s.sprint.setSprintSpeed);
  const toggleAutoStartWaves = useSimStore((s) => s.sprint.toggleAutoStartWaves);
  const triggerUltimate = useSimStore((s) => s.sprint.triggerUltimate);
  const skipWaveNow = useSimStore((s) => s.sprint.skipWaveNow);
  const claimGoldenComet = useSimStore((s) => s.sprint.claimGoldenComet);
  const buyCombatUpgrade = useSimStore((s) => s.sprint.buyCombatUpgrade);
  const extractCombatSprint = useSimStore((s) => s.sprint.extractCombatSprint);
  const openDrawer = useSimStore((s) => s.ui.openDrawer);
  const setPhase = useSimStore((s) => s.ui.setPhase);

  if (!combat.active) return null;

  const hpPct = Math.max(0, Math.min(100, (combat.colonyHp / Math.max(1, combat.colonyMaxHp)) * 100));
  const boss = combat.boss;
  const bossPct = boss ? Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100)) : 0;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-3"
      data-testid="sprint-hud-overlay"
    >
      {/* Top Edge Strip: Wave / Boss / Stability / Speed */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] px-3 py-2 shadow-lg">
          {/* Left: Wave, Heat, Stability */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-1">
              <Swords className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
              <span className="font-numeric text-xs font-bold text-[var(--color-ink-primary)]" data-testid="sprint-wave-label">
                W{combat.wave}
              </span>
              {combat.heatLevel > 0 && (
                <span className="rounded bg-[var(--color-accent-danger)]/20 px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-[var(--color-accent-danger)]">
                  H{combat.heatLevel}
                </span>
              )}
            </div>

            {/* Colony Stability Bar */}
            <div className="flex items-center gap-2">
              <Shield
                className={
                  combat.invulnSec > 0
                    ? 'h-4 w-4 text-[var(--color-accent-cyan)]'
                    : 'h-4 w-4 text-[var(--color-accent-bio)]'
                }
              />
              <div className="w-24 sm:w-32">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--color-ink-secondary)]">Stability</span>
                  <span className="font-numeric font-semibold text-[var(--color-ink-primary)]">
                    {Math.ceil(combat.colonyHp)}/{Math.ceil(combat.colonyMaxHp)}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-base)]">
                  <div
                    className={
                      combat.invulnSec > 0
                        ? 'h-full bg-[var(--color-accent-cyan)] transition-all'
                        : hpPct > 35
                          ? 'h-full bg-[var(--color-accent-bio)] transition-all'
                          : 'h-full bg-[var(--color-accent-danger)] transition-all'
                    }
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
              {combat.invulnSec > 0 && (
                <span className="rounded-lg border border-[var(--color-accent-cyan)]/40 bg-[var(--color-accent-cyan)]/15 px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-[var(--color-accent-cyan)]">
                  Shield {combat.invulnSec.toFixed(1)}s
                </span>
              )}
            </div>

            {/* Shards & Stars */}
            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-1 text-xs">
              <span className="font-numeric font-semibold text-[var(--color-accent-solar)]" data-testid="sprint-shards-count">
                {Math.floor(combat.inRunShards)} Shards
              </span>
              <span className="text-[var(--color-ink-muted)]">·</span>
              <span className="font-numeric font-semibold text-[var(--color-accent-starlight)]">
                +{combat.shipStarsEarnedThisRun} ★
              </span>
            </div>
          </div>

          {/* Right: Speed, Auto-start, Extract */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-0.5">
              {SPEED_OPTIONS.map((sp) => (
                <TactileButton
                  key={sp}
                  variant={sprintSpeed === sp ? 'primary' : 'ghost'}
                  size="sm"
                  className="!min-h-[30px] !px-2 !py-0.5 font-numeric text-[11px]"
                  dataTip={`Set Launch Sprint simulation speed to ${sp}x`}
                  data-testid={`sprint-speed-${sp}x`}
                  onClick={() => setSprintSpeed(sp)}
                >
                  {sp}x
                </TactileButton>
              ))}
            </div>

            <TactileButton
              variant={autoStartWaves ? 'bio' : 'secondary'}
              size="sm"
              className="!min-h-[34px] !px-2.5 text-[11px]"
              dataTip="Toggle automatic wave progression between waves"
              onClick={toggleAutoStartWaves}
            >
              {MICROCOPY.sprintCombat.autoStart}
            </TactileButton>

            <TactileButton
              variant="secondary"
              size="sm"
              className="!min-h-[34px] !px-2.5 text-[11px]"
              dataTip="End this Launch Sprint cleanly and keep all earned Ship Stars"
              data-testid="sprint-extract-btn"
              onClick={extractCombatSprint}
            >
              <LogOut className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
              <span className="hidden sm:inline">{MICROCOPY.sprintCombat.extractNow}</span>
            </TactileButton>

            <TactileButton
              variant="ghost"
              size="icon"
              className="!min-h-[34px] !min-w-[34px]"
              aria-label={MICROCOPY.tabs.settings}
              dataTip={MICROCOPY.tooltips.settingsTab}
              onClick={() => openDrawer('settings')}
            >
              <Settings className="h-3.5 w-3.5" />
            </TactileButton>

            <TactileButton
              variant="ghost"
              size="icon"
              className="!min-h-[34px] !min-w-[34px]"
              aria-label="Pause simulation"
              dataTip={MICROCOPY.tooltips.pauseToggle}
              onClick={() => setPhase('paused')}
            >
              <Pause className="h-3.5 w-3.5" />
            </TactileButton>
          </div>
        </div>

        {/* Active Boss Health Bar (only on Boss Waves) */}
        {boss && (
          <div
            className="pointer-events-auto mx-auto w-full max-w-xl rounded-2xl border border-[var(--color-accent-danger)]/50 bg-[var(--color-surface-hud)] px-3.5 py-2 shadow-lg"
            data-testid="sprint-boss-bar"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Flame className="h-4 w-4 shrink-0 text-[var(--color-accent-danger)]" />
                <span className="truncate font-bold text-[var(--color-ink-primary)]">
                  {boss.name}
                </span>
                {boss.phase === 2 && (
                  <span className="shrink-0 rounded-md bg-[var(--color-accent-danger)]/25 px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-accent-danger)]">
                    {MICROCOPY.sprintCombat.phase2Alert}
                  </span>
                )}
              </div>
              <span className="shrink-0 font-numeric text-[11px] font-semibold text-[var(--color-ink-secondary)]">
                {Math.ceil(boss.hp).toLocaleString()} / {Math.ceil(boss.maxHp).toLocaleString()} HP
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--color-surface-base)]">
              <div
                className={
                  boss.phase === 2
                    ? 'h-full bg-[var(--color-accent-danger)] transition-all'
                    : 'h-full bg-[var(--color-accent-solar)] transition-all'
                }
                style={{ width: `${bossPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Active Golden Idea Comet or Frenzy Callout */}
        {(combat.comet.active || combat.cometFrenzySec > 0) && (
          <div className="pointer-events-auto mx-auto flex items-center gap-2">
            {combat.comet.active && (
              <TactileButton
                variant="primary"
                size="sm"
                dataTip="Catch the Golden Idea Comet for +60 Shards and 25 seconds of 3x Frenzy"
                data-testid="sprint-catch-comet-btn"
                onClick={() => claimGoldenComet()}
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {MICROCOPY.sprintCombat.cometClaimAction} ({Math.ceil(combat.comet.ttlSec)}s)
                </span>
              </TactileButton>
            )}
            {combat.cometFrenzySec > 0 && (
              <div className="rounded-xl border border-[var(--color-accent-solar)]/50 bg-[var(--color-surface-hud)] px-3 py-1.5 font-numeric text-xs font-bold text-[var(--color-accent-solar)] shadow-md">
                3x Frenzy · {Math.ceil(combat.cometFrenzySec)}s
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Edge Strip: Ultimates, Skip Wave, and Quick Shard Upgrades */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-1.5 pb-16 sm:pb-16">
        {/* Active EVO Badges */}
        {combat.evolvedTurretIds.length > 0 && (
          <div className="pointer-events-auto flex flex-wrap justify-center gap-1.5">
            {combat.evolvedTurretIds.map((evoId) => {
              const recipe = EVO_TURRET_RECIPES.find((r) => r.id === evoId);
              if (!recipe) return null;
              return (
                <span
                  key={evoId}
                  className="rounded-lg border border-[var(--color-accent-solar)]/50 bg-[var(--color-surface-hud)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-accent-solar)]"
                >
                  EVO · {recipe.name}
                </span>
              );
            })}
          </div>
        )}

        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] px-2.5 py-2 shadow-lg">
          {/* Active Ultimates & Skip Wave */}
          <div className="flex flex-wrap items-center gap-1.5">
            <TactileButton
              variant={combat.overdriveCooldownSec <= 0 ? 'primary' : 'secondary'}
              size="sm"
              disabled={combat.overdriveCooldownSec > 0}
              dataTip="Double colony turret damage for 8 seconds"
              data-testid="sprint-ult-overdrive"
              onClick={() => triggerUltimate('overdrive')}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>
                {combat.overdriveActiveSec > 0
                  ? `${Math.ceil(combat.overdriveActiveSec)}s`
                  : combat.overdriveCooldownSec > 0
                    ? `${Math.ceil(combat.overdriveCooldownSec)}s`
                    : MICROCOPY.sprintCombat.overdriveSurge}
              </span>
            </TactileButton>

            <TactileButton
              variant={combat.cryoLockdownCooldownSec <= 0 ? 'bio' : 'secondary'}
              size="sm"
              disabled={combat.cryoLockdownCooldownSec > 0}
              dataTip="Freeze all hostile waves in place for 6 seconds"
              data-testid="sprint-ult-cryo"
              onClick={() => triggerUltimate('cryo_lockdown')}
            >
              <Snowflake className="h-3.5 w-3.5" />
              <span>
                {combat.cryoLockdownActiveSec > 0
                  ? `${Math.ceil(combat.cryoLockdownActiveSec)}s`
                  : combat.cryoLockdownCooldownSec > 0
                    ? `${Math.ceil(combat.cryoLockdownCooldownSec)}s`
                    : MICROCOPY.sprintCombat.cryoLockdown}
              </span>
            </TactileButton>

            <TactileButton
              variant="secondary"
              size="sm"
              disabled={combat.pendingDraftChoices.length > 0}
              dataTip="Rush the next wave early for 1.65x Shard rewards (2.15x on Boss waves)"
              data-testid="sprint-skip-wave-btn"
              onClick={skipWaveNow}
            >
              <FastForward className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
              <span>{MICROCOPY.sprintCombat.skipWave}</span>
            </TactileButton>
          </div>

          {/* Decoupled In-Run Shard Upgrades */}
          <div className="flex flex-wrap items-center gap-1">
            {UPGRADE_ORDER.map((id) => {
              const upg = IN_RUN_COMBAT_UPGRADES[id];
              const lvl = combat.inRunUpgradeLevels[id] ?? 0;
              const cost = computeInRunUpgradeCost(lvl);
              const maxed = lvl >= upg.maxLevel;
              const canAfford = !maxed && combat.inRunShards >= cost;
              const matchedRecipe = EVO_TURRET_RECIPES.find((r) => r.baseUpgradeKey === id);
              const hasEvo = matchedRecipe
                ? combat.evolvedTurretIds.includes(matchedRecipe.id)
                : false;

              return (
                <TactileButton
                  key={id}
                  variant={hasEvo ? 'bio' : canAfford ? 'secondary' : 'ghost'}
                  size="sm"
                  disabled={!canAfford}
                  className="!min-h-[34px] !px-2 text-[11px]"
                  dataTip={`${upg.name}: ${upg.summary}`}
                  data-testid={`sprint-upg-${id}`}
                  onClick={() => buyCombatUpgrade(id)}
                >
                  <span className="font-semibold">{upg.shortLabel}</span>
                  <span className="font-numeric text-[10px] text-[var(--color-ink-secondary)]">
                    {maxed ? 'MAX' : `L${lvl} · ${cost}`}
                  </span>
                </TactileButton>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
