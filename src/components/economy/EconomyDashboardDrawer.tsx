import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  Coins,
  Cpu,
  Flame,
  Gauge,
  Globe,
  Landmark,
  Radio,
  Smile,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { getAllMaterials, getMaterialDef } from '../../data/materialMatrix';
import { useI18n } from '../../services/i18n';
import { useSimStore } from '../../store/useSimStore';
import {
  LIGHTHOUSE_OFFLINE_CAP_SEC,
  SPECIALIST_QUIRKS,
  SPECIALIST_ROLES,
  computePolicyMultipliers,
  getEffectiveSpecialistLevel,
} from '../../systems/economyEngine';
import { LOAN_OFFER_TIERS } from '../../systems/marketAndContracts';
import type { AutomatorRules, SpecialistRole } from '../../types/simContract';
import { resolvePlanetProfile } from '../../universe/archetypes';
import { TactileButton } from '../TactileButton';

type EconomyTab = 'cashflow' | 'policies' | 'specialists' | 'routes';

function formatSignedCredits(val: number): string {
  const rounded = Math.round(val);
  const abs = Math.abs(rounded).toLocaleString();
  return rounded >= 0 ? `+${abs} Cr/m` : `-${abs} Cr/m`;
}

export function EconomyDashboardDrawer() {
  const { t, tip, formatNumber } = useI18n();
  const [tab, setTab] = useState<EconomyTab>('cashflow');
  const [routeToWorld, setRouteToWorld] = useState('');
  const [routeMatId, setRouteMatId] = useState('ferrite_dust');
  const [routeUnits, setRouteUnits] = useState(20);
  const [routeShipId, setRouteShipId] = useState<string>('');

  const credits = useSimStore((s) => s.economy.credits);
  const blueprints = useSimStore((s) => s.economy.blueprints);
  const licenseSeals = useSimStore((s) => s.economy.licenseSeals);
  const policies = useSimStore((s) => s.economy.policies);
  const specialists = useSimStore((s) => s.economy.specialists);
  const starportRoutes = useSimStore((s) => s.economy.starportRoutes);
  const activeLoans = useSimStore((s) => s.economy.activeLoans);
  const worldEconomyCache = useSimStore((s) => s.economy.worldEconomyCache);
  const automatorEnabled = useSimStore((s) => s.economy.automatorEnabled);
  const automatorRules = useSimStore((s) => s.economy.automatorRules);
  const unlockedOfflineCapSec = useSimStore((s) => s.economy.unlockedOfflineCapSec);
  const macro = useSimStore((s) => s.economy.macroSnapshot);

  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const buildings = useSimStore((s) => s.world.buildings);
  const bookmarkedWorlds = useSimStore((s) => s.world.bookmarkedWorlds);
  const starships = useSimStore((s) => s.fleet.starships);

  const setPolicy = useSimStore((s) => s.economy.setPolicy);
  const toggleAutomator = useSimStore((s) => s.economy.toggleAutomator);
  const toggleAutomatorRule = useSimStore((s) => s.economy.toggleAutomatorRule);
  const hireSpecialist = useSimStore((s) => s.economy.hireSpecialist);
  const trainSpecialist = useSimStore((s) => s.economy.trainSpecialist);
  const assignSpecialist = useSimStore((s) => s.economy.assignSpecialist);
  const createStarportRoute = useSimStore((s) => s.economy.createStarportRoute);
  const toggleStarportRoute = useSimStore((s) => s.economy.toggleStarportRoute);
  const removeStarportRoute = useSimStore((s) => s.economy.removeStarportRoute);
  const borrowLoan = useSimStore((s) => s.economy.borrowLoan);
  const repayLoan = useSimStore((s) => s.economy.repayLoan);
  const focusBuilding = useSimStore((s) => s.world.focusBuilding);

  const activeWorldBuildings = useMemo(
    () => buildings.filter((b) => b.worldCode === activePortalCode && !b.isGhost),
    [buildings, activePortalCode],
  );

  const policyMults = useMemo(() => computePolicyMultipliers(policies), [policies]);

  const routeWorldOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const code of Object.keys(worldEconomyCache)) {
      map.set(code, resolvePlanetProfile(code).planetName);
    }
    for (const bm of bookmarkedWorlds) {
      map.set(bm.portalCode, bm.label);
    }
    map.set('SIM-0001-GALA-0001-TRAD-0001', 'Orbital Trade Relay');
    return Array.from(map.entries());
  }, [worldEconomyCache, bookmarkedWorlds]);

  const tradableMaterials = useMemo(() => getAllMaterials().slice(0, 36), []);

  const worldEntries = useMemo(
    () =>
      Object.entries(worldEconomyCache).map(([portalCode, entry]) => ({
        portalCode,
        ...entry,
      })),
    [worldEconomyCache],
  );

  const effectiveTargetWorld =
    routeToWorld || routeWorldOptions[0]?.[0] || 'SIM-0001-GALA-0001-TRAD-0001';

  const netPositive = macro.netCreditsPerMin >= 0;
  const offlineCapHours = Math.round(unlockedOfflineCapSec / 3600);

  return (
    <div className="space-y-4" data-testid="economy-dashboard-drawer">
      {/* Compact Currency & Cashflow Pulse Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
            <Coins className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
            <span>Credits</span>
          </div>
          <div className="mt-1 font-numeric text-base font-bold text-[var(--color-ink-primary)]">
            {formatNumber(Math.round(credits))}
          </div>
          <div
            className={
              netPositive
                ? 'font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]'
                : 'font-numeric text-[11px] font-semibold text-[var(--color-accent-danger)]'
            }
          >
            {formatSignedCredits(macro.netCreditsPerMin)}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
            <Cpu className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
            <span>Blueprints</span>
          </div>
          <div className="mt-1 font-numeric text-base font-bold text-[var(--color-ink-primary)]">
            {formatNumber(Math.round(blueprints))}
          </div>
          <div className="font-numeric text-[11px] text-[var(--color-accent-cyan)]">
            +{macro.blueprintsPerMin.toFixed(1)} BP/m
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-starlight)]" />
            <span>License Seals</span>
          </div>
          <div className="mt-1 font-numeric text-base font-bold text-[var(--color-ink-primary)]">
            {licenseSeals}
          </div>
          <div className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
            Offline cap {offlineCapHours}h
          </div>
        </div>
      </div>

      {/* 4 Sub-Tabs */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {(
          [
            ['cashflow', t('economy.tabCashflow')],
            ['policies', t('economy.tabPolicies')],
            ['specialists', t('economy.tabSpecialists')],
            ['routes', t('economy.tabRoutesLoans')],
          ] as const
        ).map(([id, label]) => (
          <TactileButton
            key={id}
            variant={tab === id ? 'primary' : 'secondary'}
            size="sm"
            active={tab === id}
            data-testid={`econ-tab-${id}`}
            className="min-h-[44px] text-xs"
            onClick={() => setTab(id)}
          >
            <span>{label}</span>
          </TactileButton>
        ))}
      </div>

      {/* TAB 1: CASHFLOW & GRID */}
      {tab === 'cashflow' && (
        <div className="space-y-3">
          {/* Grid Gauges */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--color-ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
                  Power
                </span>
                <span className="font-numeric font-semibold text-[var(--color-ink-primary)]">
                  {Math.round(macro.powerEfficiency * 100)}%
                </span>
              </div>
              <div className="mt-1 font-numeric text-xs text-[var(--color-ink-secondary)]">
                {macro.powerGen} / {macro.powerLoad} MW
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--color-ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                  Thermal
                </span>
                <span className="font-numeric font-semibold text-[var(--color-ink-primary)]">
                  {Math.round(macro.thermalEfficiency * 100)}%
                </span>
              </div>
              <div className="mt-1 font-numeric text-xs text-[var(--color-ink-secondary)]">
                {macro.heatGen} H / {macro.coolingCap} C
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--color-ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Gauge className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
                  {t('economy.bandwidth')}
                </span>
                <span className="font-numeric font-semibold text-[var(--color-ink-primary)]">
                  {Math.round(macro.bandwidthEfficiency * 100)}%
                </span>
              </div>
              <div className="mt-1 font-numeric text-xs text-[var(--color-ink-secondary)]">
                {macro.bandwidthDemand} / {macro.bandwidthSupply}
              </div>
            </div>
          </div>

          {/* 60-Second P&L Top 3 Earners vs Top 3 Drains */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-bio)]">
                <ArrowUpRight className="h-4 w-4" />
                <span>{t('economy.topEarners')}</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {macro.topEarners.length === 0 ? (
                  <p className="text-xs text-[var(--color-ink-muted)]">No active revenue yet</p>
                ) : (
                  macro.topEarners.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-[var(--color-ink-secondary)]">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-numeric font-semibold text-[var(--color-accent-bio)]">
                        +{Math.round(item.creditsPerMin)} Cr/m
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-danger)]">
                <ArrowDownRight className="h-4 w-4" />
                <span>{t('economy.topDrains')}</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {macro.topDrains.length === 0 ? (
                  <p className="text-xs text-[var(--color-ink-muted)]">Zero operating drains</p>
                ) : (
                  macro.topDrains.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-[var(--color-ink-secondary)]">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-numeric font-semibold text-[var(--color-accent-danger)]">
                        -{Math.round(item.creditsPerMin)} Cr/m
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Bottlenecks Panel */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
                <AlertTriangle className="h-4 w-4 text-[var(--color-accent-solar)]" />
                Active bottlenecks ({macro.bottleneckIds.length})
              </span>
              <span className="text-[11px] text-[var(--color-ink-muted)]">
                {t('economy.happiness')}: {Math.round(macro.cityHappiness)}/100 ({macro.happinessMult}×)
              </span>
            </div>
            {macro.bottleneckIds.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--color-accent-bio)]">
                {t('economy.noBottlenecks')}
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {macro.bottleneckIds.slice(0, 6).map((bId) => {
                  const st = macro.perBuildingStatus[bId];
                  const reason = macro.bottleneckReasons[bId] ?? 'Output throttled';
                  return (
                    <div
                      key={bId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                          {st?.name ?? bId}
                        </div>
                        <div className="text-[11px] text-[var(--color-accent-solar)]">
                          {reason}
                        </div>
                      </div>
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        className="min-h-[38px] shrink-0 text-xs"
                        dataTip={tip('bottleneckAlert')}
                        onClick={() => focusBuilding(bId)}
                      >
                        <span>{t('economy.fixBottleneck')}</span>
                      </TactileButton>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Multi-World Empire Summary */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--color-ink-primary)]">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                Colonized worlds ({worldEntries.length})
              </span>
              <span className="font-numeric text-[var(--color-accent-bio)]">
                +{Math.round(macro.multiWorldCreditsPerMin)} Cr/m remote
              </span>
            </div>
            <div className="mt-2 space-y-1">
              {worldEntries.map((w) => (
                <div
                  key={w.portalCode}
                  className="flex items-center justify-between text-[11px] text-[var(--color-ink-secondary)]"
                >
                  <span className="truncate">
                    {resolvePlanetProfile(w.portalCode).planetName}
                    {w.portalCode === activePortalCode ? ' (active)' : ''}
                  </span>
                  <span className="font-numeric">
                    {w.buildingCount} bld · +{Math.round(w.creditsPerMin)} Cr/m
                  </span>
                </div>
              ))}
            </div>
            {unlockedOfflineCapSec >= LIGHTHOUSE_OFFLINE_CAP_SEC && (
              <p className="mt-2 text-[11px] font-medium text-[var(--color-accent-cyan)]">
                Archive Lighthouse bonus active: 24-hour offline collection enabled.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: POLICIES & AUTOMATOR */}
      {tab === 'policies' && (
        <div className="space-y-3">
          {/* Happiness Gauge */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-ink-primary)]">
                <Smile className="h-4 w-4 text-[var(--color-accent-bio)]" />
                {t('economy.happiness')}
              </span>
              <span className="font-numeric font-bold text-[var(--color-accent-bio)]">
                {Math.round(macro.cityHappiness)} / 100 · {macro.happinessMult}× output
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-panel)]">
              <div
                className="h-full origin-left bg-[var(--color-accent-bio)] transition-transform duration-200"
                style={{ transform: `scaleX(${Math.max(0.02, macro.cityHappiness / 100)})` }}
              />
            </div>
          </div>

          {/* 3 Live Policy Sliders */}
          <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--color-ink-primary)]">
                  Grid Overclock
                </span>
                <span className="font-numeric text-[var(--color-accent-solar)]">
                  {policyMults.overclockSpeedMult.toFixed(2)}× speed ·{' '}
                  {policyMults.overclockHeatMult.toFixed(2)}× heat
                </span>
              </div>
              <input
                type="range"
                aria-label="Grid Overclock policy"
                min={-1}
                max={1}
                step={0.1}
                value={policies.overclockRatio}
                onChange={(e) => setPolicy({ overclockRatio: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--color-accent-solar)]"
              />
              <div className="flex justify-between text-[10px] text-[var(--color-ink-muted)]">
                <span>Eco Cool (-1.0)</span>
                <span>Balanced (0)</span>
                <span>Overclock (+1.0)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--color-ink-primary)]">
                  R&amp;D Reinvestment
                </span>
                <span className="font-numeric text-[var(--color-accent-cyan)]">
                  {Math.round(policies.rdReinvestPct * 100)}% gross → +{macro.blueprintsPerMin.toFixed(1)} BP/m
                </span>
              </div>
              <input
                type="range"
                aria-label="R&D Reinvestment policy"
                min={0}
                max={0.5}
                step={0.05}
                value={policies.rdReinvestPct}
                onChange={(e) => setPolicy({ rdReinvestPct: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--color-accent-cyan)]"
              />
              <div className="flex justify-between text-[10px] text-[var(--color-ink-muted)]">
                <span>0% (Max cash)</span>
                <span>25%</span>
                <span>50% (+1 BP / 180 Cr)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--color-ink-primary)]">
                  Quality vs Rush
                </span>
                <span className="font-numeric text-[var(--color-accent-bio)]">
                  Sell {policyMults.qualitySellMult.toFixed(2)}× · Mood{' '}
                  {policyMults.happinessPolicyDelta >= 0 ? '+' : ''}
                  {policyMults.happinessPolicyDelta}
                </span>
              </div>
              <input
                type="range"
                aria-label="Quality versus Rush policy"
                min={-1}
                max={1}
                step={0.1}
                value={policies.qualityVsRush}
                onChange={(e) => setPolicy({ qualityVsRush: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--color-accent-bio)]"
              />
              <div className="flex justify-between text-[10px] text-[var(--color-ink-muted)]">
                <span>Artisan Quality (-1.0)</span>
                <span>Standard (0)</span>
                <span>Rush Surge (+1.0)</span>
              </div>
            </div>
          </div>

          {/* Opt-in Colony Automator */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
                  <Bot className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                  <span>{t('economy.automator')}</span>
                </div>
                <p className="text-[11px] text-[var(--color-ink-muted)]">
                  Optional helper rules running every 5 seconds
                </p>
              </div>
              <TactileButton
                variant={automatorEnabled ? 'bio' : 'secondary'}
                size="sm"
                className="min-h-[42px] text-xs"
                onClick={() => toggleAutomator()}
              >
                <span>{automatorEnabled ? 'Active' : 'Off'}</span>
              </TactileButton>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  ['auto_eco_cool', 'Auto Eco-Cool', 'Step overclock down when thermal < 75%'],
                  ['auto_claim_contracts', 'Auto Claim Contracts', 'Deliver ready contracts automatically'],
                  ['auto_buy_dips', 'Auto Buy Dips', 'Buy 5 units when wholesale price <= 0.70×'],
                  ['auto_queue_bottlenecks', 'Auto Queue Bottlenecks', 'Queue starved inputs in idle Refiners'],
                ] as Array<[keyof AutomatorRules, string, string]>
              ).map(([key, label, desc]) => {
                const on = automatorRules[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleAutomatorRule(key)}
                    className={
                      on
                        ? 'flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-[var(--color-accent-bio)] bg-[var(--color-surface-panel)] px-3 py-2 text-left'
                        : 'flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-3 py-2 text-left opacity-80'
                    }
                  >
                    <span className="text-xs font-semibold text-[var(--color-ink-primary)]">
                      {label} · {on ? 'ON' : 'OFF'}
                    </span>
                    <span className="text-[10px] text-[var(--color-ink-muted)]">{desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SPECIALISTS & RESONANCE SYNC */}
      {tab === 'specialists' && (
        <div className="space-y-3">
          {/* Resonance Sync Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-cyan)] bg-[var(--color-surface-base)] p-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
                <Users className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                <span>{t('economy.resonanceSync')}</span>
              </div>
              <p className="text-[11px] text-[var(--color-ink-muted)]">
                All specialists mirror your 3rd-highest level automatically
              </p>
            </div>
            <div className="rounded-lg bg-[var(--color-surface-panel)] px-3 py-1.5 font-numeric text-xs font-bold text-[var(--color-accent-cyan)]">
              Sync Lv {macro.colonyResonanceLevel} · Payroll {macro.payrollCreditsPerMin} Cr/m
            </div>
          </div>

          {/* Roster */}
          <div className="space-y-2">
            {specialists.map((sp) => {
              const effLv = getEffectiveSpecialistLevel(sp, specialists);
              const synced = effLv > sp.level;
              const quirk = SPECIALIST_QUIRKS[sp.quirkId];
              const trainCost = Math.round(90 * Math.pow(1.42, sp.level - 1));
              return (
                <div
                  key={sp.id}
                  className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-primary)]">
                        <span>{sp.name}</span>
                        <span className="rounded bg-[var(--color-surface-panel)] px-1.5 py-0.5 text-[10px] text-[var(--color-accent-solar)]">
                          {SPECIALIST_ROLES[sp.role].label}
                        </span>
                        <span className="font-numeric text-[11px] text-[var(--color-accent-cyan)]">
                          Lv {sp.level}
                          {synced ? ` → Sync Lv ${effLv}` : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">
                        {quirk.label}: {quirk.summary} · {sp.salaryCreditsPerMin} Cr/m
                      </div>
                    </div>
                    <TactileButton
                      variant="primary"
                      size="sm"
                      className="min-h-[40px] text-xs"
                      disabled={credits < trainCost}
                      onClick={() => trainSpecialist(sp.id)}
                    >
                      <span>
                        {t('economy.trainSpecialist')} ({formatNumber(trainCost)} Cr)
                      </span>
                    </TactileButton>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <label
                      htmlFor={`assign-${sp.id}`}
                      className="text-[11px] text-[var(--color-ink-muted)]"
                    >
                      Assigned:
                    </label>
                    <select
                      id={`assign-${sp.id}`}
                      value={sp.assignedBuildingId ?? ''}
                      onChange={(e) => assignSpecialist(sp.id, e.target.value || null)}
                      className="min-h-[38px] flex-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 text-xs text-[var(--color-ink-primary)]"
                    >
                      <option value="">Unassigned (reserve)</option>
                      {activeWorldBuildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {macro.perBuildingStatus[b.id]?.name ?? b.type} (Lv {b.level})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recruit 6 Roles */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
              <UserPlus className="h-4 w-4 text-[var(--color-accent-bio)]" />
              <span>Recruit specialist</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(SPECIALIST_ROLES) as SpecialistRole[]).map((role) => {
                const info = SPECIALIST_ROLES[role];
                return (
                  <TactileButton
                    key={role}
                    variant="secondary"
                    size="sm"
                    disabled={credits < info.hireCostCredits}
                    className="min-h-[48px] flex-col gap-0.5 text-xs"
                    onClick={() => hireSpecialist(role)}
                  >
                    <span>{info.label}</span>
                    <span className="font-numeric text-[10px] text-[var(--color-accent-solar)]">
                      {info.hireCostCredits} Cr · {info.baseSalaryPerMin}/m
                    </span>
                  </TactileButton>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STARPORT TRADE ROUTES & FRONTIER LOANS */}
      {tab === 'routes' && (
        <div className="space-y-3">
          {/* Starport Trade Routes */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--color-ink-primary)]">
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                {t('economy.tradeRoutes')} ({starportRoutes.length})
              </span>
              <span className="font-numeric text-[var(--color-accent-bio)]">
                +{Math.round(macro.starportCreditsPerMin)} Cr/m
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                aria-label="Destination world"
                value={effectiveTargetWorld}
                onChange={(e) => setRouteToWorld(e.target.value)}
                className="min-h-[42px] rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 text-xs text-[var(--color-ink-primary)]"
              >
                {routeWorldOptions.map(([code, label]) => (
                  <option key={code} value={code}>
                    To: {label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Cargo material"
                value={routeMatId}
                onChange={(e) => setRouteMatId(e.target.value)}
                className="min-h-[42px] rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 text-xs text-[var(--color-ink-primary)]"
              >
                {tradableMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (T{m.tier})
                  </option>
                ))}
              </select>

              <select
                aria-label="Assigned starship"
                value={routeShipId}
                onChange={(e) => setRouteShipId(e.target.value)}
                className="min-h-[42px] rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 text-xs text-[var(--color-ink-primary)]"
              >
                <option value="">Automated Courier (1×)</option>
                {starships.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name} ({sh.dna.shipClass === 'hauler' ? '2× Hauler' : sh.dna.shipClass})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  aria-label="Units per minute"
                  min={5}
                  max={120}
                  value={routeUnits}
                  onChange={(e) => setRouteUnits(Math.max(5, Math.min(120, Number(e.target.value) || 20)))}
                  className="min-h-[42px] w-20 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 font-numeric text-xs text-[var(--color-ink-primary)]"
                />
                <TactileButton
                  variant="primary"
                  size="sm"
                  className="min-h-[42px] flex-1 text-xs"
                  onClick={() =>
                    createStarportRoute(
                      activePortalCode,
                      effectiveTargetWorld,
                      routeMatId,
                      routeUnits,
                      routeShipId || null,
                    )
                  }
                >
                  <span>{t('economy.openRoute')}</span>
                </TactileButton>
              </div>
            </div>

            {starportRoutes.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {starportRoutes.map((rt) => {
                  const mat = getMaterialDef(rt.materialId);
                  return (
                    <div
                      key={rt.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--color-ink-primary)]">
                          {mat?.name ?? rt.materialId} · {rt.unitsPerMin}/m
                        </div>
                        <div className="truncate text-[10px] text-[var(--color-ink-muted)]">
                          → {rt.toWorldCode.slice(0, 14)} · {rt.active ? 'Running' : 'Paused'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <TactileButton
                          variant={rt.active ? 'bio' : 'secondary'}
                          size="sm"
                          className="min-h-[36px] text-xs"
                          onClick={() => toggleStarportRoute(rt.id)}
                        >
                          <span>{rt.active ? 'Pause' : 'Resume'}</span>
                        </TactileButton>
                        <TactileButton
                          variant="ghost"
                          size="sm"
                          className="min-h-[36px]"
                          aria-label="Remove route"
                          onClick={() => removeStarportRoute(rt.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                        </TactileButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Forgiving Frontier Loans (Tier 1-3) */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--color-ink-primary)]">
              <span className="inline-flex items-center gap-1.5">
                <Landmark className="h-4 w-4 text-[var(--color-accent-solar)]" />
                {t('economy.loans')}
              </span>
              <span className="text-[11px] text-[var(--color-ink-muted)]">
                Capped ≤ 35% gross · 0% early-pay fee
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {LOAN_OFFER_TIERS.map((offer) => (
                <div
                  key={offer.tier}
                  className="flex flex-col justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] p-2.5"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                      {offer.label}
                    </div>
                    <div className="mt-0.5 font-numeric text-sm font-bold text-[var(--color-accent-solar)]">
                      {formatNumber(offer.principal)} Cr
                    </div>
                    <div className="text-[10px] text-[var(--color-ink-muted)]">
                      +{offer.interestRatePct}% flat · {Math.round(offer.maxRepayShare * 100)}% cap
                    </div>
                  </div>
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    className="mt-2 min-h-[40px] w-full text-xs"
                    disabled={activeLoans.length >= 2}
                    onClick={() => borrowLoan(offer.tier)}
                  >
                    <span>{t('economy.borrow')}</span>
                  </TactileButton>
                </div>
              ))}
            </div>

            {activeLoans.length > 0 && (
              <div className="mt-3 space-y-2">
                {activeLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[var(--color-ink-primary)]">
                        Tier {loan.tier} Loan · {formatNumber(Math.ceil(loan.remaining))} Cr left
                      </div>
                      <div className="text-[10px] text-[var(--color-ink-muted)]">
                        Principal {formatNumber(loan.principal)} Cr · Zero penalty early payoff
                      </div>
                    </div>
                    <TactileButton
                      variant="primary"
                      size="sm"
                      className="min-h-[40px] shrink-0 text-xs"
                      disabled={credits <= 0}
                      onClick={() => repayLoan(loan.id)}
                    >
                      <span>{t('economy.payOffFull')}</span>
                    </TactileButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
