import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  CloudLightning,
  Coins,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  FolderOpen,
  Ghost,
  Globe,
  Hammer,
  HeartPulse,
  Keyboard,
  Layers,
  Move,
  Music2,
  Pause,
  Radio,
  Rocket,
  RotateCw,
  Save,
  ScanSearch,
  Search,
  Settings,
  Shield,
  Sparkles,
  Star,
  StickyNote,
  Store,
  Sun,
  Target,
  Thermometer,
  Trash2,
  TrendingUp,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { computeVaultEconomyMultiplier } from '../services/craftGrader';
import { BUILDING_CATALOG } from '../data/catalog';
import {
  getCatalogEntry,
  resolveBuildingCatalogEntry,
} from '../data/catalogCompiler';
import { AURA_METADATA, CATALOG_DOMAINS } from '../data/catalogDomains';
import { useI18n } from '../services/i18n';
import { useSimStore } from '../store/useSimStore';
import { getAllDistrictStamps } from '../systems/districtStamps';
import { MiniMusicPill } from './audio/MiniMusicPill';
import {
  computeAdjacencyNetwork,
  formatDecimal,
  formatRate,
  getBulkUpgradePlan,
  toDecimal,
  type BulkUpgradeMode,
} from '../systems/economy';
import {
  computeBuildingVisualStage,
  type HeatmapMode,
} from '../types/catalogTypes';
import type { DrawerTab, ResourceId } from '../types/simContract';
import {
  computeActiveStaggeredGoals,
  computeMilestoneSpeedMult,
} from '../systems/economyEngine';
import { EXOCRAFT_SPECS } from '../systems/fleetEngine';
import { resolvePlanetProfile } from '../universe/archetypes';
import { ResourceIcon } from './ResourceIcon';
import { TactileButton } from './TactileButton';
import { TerraformBar } from './hud/TerraformBar';
import { MultiToolWheel } from './tools/MultiToolWheel';

const RESOURCE_KEYS: ResourceId[] = ['regolith', 'alloy', 'energy', 'biogel'];

const HEATMAP_CYCLE: HeatmapMode[] = [
  'none',
  'thermal',
  'power',
  'logistics',
  'mood',
  'fertility',
];

const HEATMAP_LABEL_KEY: Record<HeatmapMode, string> = {
  none: 'codex.heatmapOff',
  thermal: 'codex.heatmapThermal',
  power: 'codex.heatmapPower',
  logistics: 'codex.heatmapLogistics',
  mood: 'codex.heatmapMood',
  fertility: 'codex.heatmapFertility',
};

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function HudOverlay() {
  const { t, tp, tip, formatNumber } = useI18n();
  const [goalsExpanded, setGoalsExpanded] = useState(false);

  const phase = useSimStore((s) => s.ui.phase);
  const activeDrawer = useSimStore((s) => s.ui.activeDrawer);
  const visorActive = useSimStore((s) => s.ui.visorActive);
  const photoMode = useSimStore((s) => s.ui.photoMode);
  const focusMode = useSimStore((s) => s.ui.focusMode);
  const toasts = useSimStore((s) => s.ui.toasts);
  const resources = useSimStore((s) => s.economy.resources);
  const rates = useSimStore((s) => s.economy.rates);
  const credits = useSimStore((s) => s.economy.credits);
  const macroSnapshot = useSimStore((s) => s.economy.macroSnapshot);
  const bottleneckIds = useSimStore((s) => s.economy.bottleneckIds);
  const staggeredGoals = useSimStore((s) => s.economy.staggeredGoals);
  const activeContracts = useSimStore((s) => s.economy.activeContracts);
  const specialists = useSimStore((s) => s.economy.specialists);
  const starportRoutes = useSimStore((s) => s.economy.starportRoutes);
  const buildings = useSimStore((s) => s.world.buildings);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const weatherState = useSimStore((s) => s.world.weatherState);
  const stormWarningSec = useSimStore((s) => s.world.stormWarningSec);
  const survival = useSimStore((s) => s.world.survival);
  const placementType = useSimStore((s) => s.world.placementType);
  const placementCatalogId = useSimStore((s) => s.world.placementCatalogId);
  const placementGhostMode = useSimStore((s) => s.world.placementGhostMode);
  const activeStampId = useSimStore((s) => s.world.activeStampId);
  const movingBuildingId = useSimStore((s) => s.world.movingBuildingId);
  const activeHeatmap = useSimStore((s) => s.world.activeHeatmap);
  const savedDistrictStamps = useSimStore((s) => s.world.savedDistrictStamps);
  const selectedBuildingId = useSimStore((s) => s.world.selectedBuildingId);
  const sprint = useSimStore((s) => s.sprint.sprint);
  const combatActive = useSimStore((s) => s.sprint.combat.active);
  const unlockedTabs = useSimStore((s) => s.meta.unlockedTabs);
  const customWorldNames = useSimStore((s) => s.meta.customWorldNames);
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);
  const pendingUndo = useSimStore((s) => s.ui.pendingUndo);
  const showAllTabs = useSimStore((s) => s.settings.settings.showAllTabs);
  const muted = useSimStore((s) => s.settings.settings.muted);
  const activeTerraformTool = useSimStore((s) => s.settings.settings.activeTerraformTool);
  const activeExocraft = useSimStore((s) => s.fleet.activeExocraft);
  const exocraftDriving = useSimStore((s) => s.fleet.exocraftDriving);

  const openDrawer = useSimStore((s) => s.ui.openDrawer);
  const triggerUndo = useSimStore((s) => s.ui.triggerUndo);
  const clearPendingUndo = useSimStore((s) => s.ui.clearPendingUndo);
  const toggleVisor = useSimStore((s) => s.ui.toggleVisor);
  const togglePhotoMode = useSimStore((s) => s.ui.togglePhotoMode);
  const toggleFocusMode = useSimStore((s) => s.ui.toggleFocusMode);
  const toggleShortcutHelp = useSimStore((s) => s.ui.toggleShortcutHelp);
  const setPhase = useSimStore((s) => s.ui.setPhase);
  const toggleMute = useSimStore((s) => s.settings.toggleMute);
  const setTerraformTool = useSimStore((s) => s.settings.setTerraformTool);
  const setExocraftDriving = useSimStore((s) => s.fleet.setExocraftDriving);
  const setPlacementType = useSimStore((s) => s.world.setPlacementType);
  const setPlacementCatalogId = useSimStore((s) => s.world.setPlacementCatalogId);
  const togglePlacementGhostMode = useSimStore((s) => s.world.togglePlacementGhostMode);
  const setActiveStamp = useSimStore((s) => s.world.setActiveStamp);
  const startMoveBuilding = useSimStore((s) => s.world.startMoveBuilding);
  const rotateStamp90 = useSimStore((s) => s.world.rotateStamp90);
  const quickPlaceBuilding = useSimStore((s) => s.world.quickPlaceBuilding);
  const quickPlaceCatalogBuilding = useSimStore((s) => s.world.quickPlaceCatalogBuilding);
  const quickDropStamp = useSimStore((s) => s.world.quickDropStamp);
  const buildAllGhosts = useSimStore((s) => s.world.buildAllGhosts);
  const selectBuilding = useSimStore((s) => s.world.selectBuilding);
  const focusBuilding = useSimStore((s) => s.world.focusBuilding);
  const bulkUpgradeBuilding = useSimStore((s) => s.world.bulkUpgradeBuilding);
  const saveAreaAsStamp = useSimStore((s) => s.world.saveAreaAsStamp);
  const dismantleBuilding = useSimStore((s) => s.world.dismantleBuilding);
  const setHeatmapMode = useSimStore((s) => s.world.setHeatmapMode);

  const planetProfile = useMemo(
    () => resolvePlanetProfile(activePortalCode),
    [activePortalCode],
  );

  const adjacencyNet = useMemo(
    () => computeAdjacencyNetwork(buildings, activePortalCode),
    [buildings, activePortalCode],
  );

  const ghostCount = useMemo(
    () => buildings.filter((b) => b.worldCode === activePortalCode && b.isGhost).length,
    [buildings, activePortalCode],
  );

  const vaultSummary = useMemo(
    () => computeVaultEconomyMultiplier(vaultAssets),
    [vaultAssets],
  );

  const liveGoals = useMemo(
    () =>
      computeActiveStaggeredGoals({
        buildings,
        specialists,
        starportRoutes,
        activeContracts,
        snapshot: macroSnapshot,
        staggeredGoals,
      }),
    [
      buildings,
      specialists,
      starportRoutes,
      activeContracts,
      macroSnapshot,
      staggeredGoals,
    ],
  );

  if (phase !== 'playing' || photoMode) return null;

  if (focusMode && activeDrawer === 'none' && !combatActive) {
    return (
      <div
        data-testid="hud-focus-mode"
        className="pointer-events-none fixed inset-0 z-10 flex items-start justify-end p-[max(0.75rem,var(--sim-safe-top))]"
      >
        <div
          data-hud-chrome="true"
          className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] p-1.5 shadow-xl"
        >
          <TactileButton
            variant="primary"
            size="sm"
            data-testid="hud-exit-focus-btn"
            dataTip={tip('focusMode')}
            onClick={() => toggleFocusMode(false)}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{t('hud.gameMode')}</span>
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="icon"
            aria-label={t('hud.shortcuts')}
            dataTip={tip('shortcutsHelp')}
            onClick={() => toggleShortcutHelp(true)}
          >
            <Keyboard className="h-4 w-4" />
          </TactileButton>
        </div>
      </div>
    );
  }

  const selectedBuilding = selectedBuildingId
    ? buildings.find((b) => b.id === selectedBuildingId && b.worldCode === activePortalCode) ?? null
    : null;
  const selectedEntry = selectedBuilding ? resolveBuildingCatalogEntry(selectedBuilding) : null;
  const selectedDomain = selectedEntry ? CATALOG_DOMAINS[selectedEntry.domainId] : null;
  const selectedStage = selectedBuilding
    ? computeBuildingVisualStage(selectedBuilding.level, selectedBuilding.paragonStage ?? 0)
    : 1;
  const selectedIncomingLinks = selectedBuilding
    ? adjacencyNet.perBuildingIncoming[selectedBuilding.id] ?? []
    : [];
  const selectedBonusPct = selectedBuilding
    ? Math.round(((adjacencyNet.perBuildingBonusMult[selectedBuilding.id] ?? 1) - 1) * 100)
    : 0;

  const bulkPlans: Record<BulkUpgradeMode, ReturnType<typeof getBulkUpgradePlan>> | null =
    selectedBuilding && !selectedBuilding.isGhost
      ? {
          x1: getBulkUpgradePlan(selectedBuilding, 'x1', resources),
          x10: getBulkUpgradePlan(selectedBuilding, 'x10', resources),
          max: getBulkUpgradePlan(selectedBuilding, 'max', resources),
          next: getBulkUpgradePlan(selectedBuilding, 'next', resources),
        }
      : null;

  const activePlacementEntry = placementCatalogId ? getCatalogEntry(placementCatalogId) : undefined;
  const activeStamp = activeStampId
    ? getAllDistrictStamps(savedDistrictStamps).find((st) => st.id === activeStampId)
    : undefined;

  const hasStarlight = toDecimal(resources.starlight).gt(0) || unlockedTabs.includes('meta');
  const powerSurplus = rates.powerOutput >= rates.powerDraw;

  const isTabVisible = (tab: DrawerTab) =>
    tab === 'build' ||
    tab === 'terraform' ||
    tab === 'starmap' ||
    tab === 'portal' ||
    tab === 'search' ||
    tab === 'vault' ||
    tab === 'notes' ||
    showAllTabs ||
    unlockedTabs.includes(tab);

  const dockItems: {
    tab: DrawerTab;
    label: string;
    shortLabel?: string;
    tip: string;
    icon: typeof Hammer;
  }[] = [
    { tab: 'build', label: t('tabs.build'), tip: tip('buildTab'), icon: Hammer },
    { tab: 'terraform', label: t('tabs.terraform'), shortLabel: t('tabs.terraformShort'), tip: tip('terraformTab'), icon: Layers },
    { tab: 'craft', label: t('tabs.craft'), tip: tip('craftTab'), icon: Wrench },
    { tab: 'refiner', label: t('tabs.refiner'), shortLabel: t('tabs.refinerShort'), tip: tip('refinerTab'), icon: Flame },
    { tab: 'economy', label: t('tabs.economy'), shortLabel: t('tabs.economyShort'), tip: tip('economyTab'), icon: TrendingUp },
    { tab: 'market', label: t('tabs.market'), shortLabel: t('tabs.marketShort'), tip: tip('marketTab'), icon: Store },
    { tab: 'fleet', label: t('tabs.fleet'), tip: tip('fleetTab'), icon: Compass },
    { tab: 'hangar', label: t('tabs.hangar'), shortLabel: t('tabs.hangarShort'), tip: tip('hangarTab'), icon: Car },
    { tab: 'tools', label: t('tabs.tools'), shortLabel: t('tabs.toolsShort'), tip: tip('toolsTab'), icon: Crosshair },
    { tab: 'sprint', label: t('tabs.sprint'), tip: tip('sprintTab'), icon: Rocket },
    { tab: 'meta', label: t('tabs.meta'), tip: tip('metaTab'), icon: Sparkles },
    { tab: 'constellation', label: t('tabs.constellation'), shortLabel: t('tabs.constellationShort'), tip: tip('constellationTab'), icon: Star },
    { tab: 'atlas', label: t('tabs.atlas'), shortLabel: t('tabs.atlasShort'), tip: tip('atlasTab'), icon: BookOpen },
    { tab: 'starmap', label: t('tabs.starmap'), shortLabel: t('tabs.starmapShort'), tip: tip('starmapTab'), icon: Globe },
    { tab: 'portal', label: t('tabs.portal'), shortLabel: t('tabs.portalShort'), tip: tip('portalTab'), icon: Radio },
    { tab: 'search', label: t('tabs.search'), tip: tip('searchTab'), icon: Search },
    { tab: 'vault', label: t('tabs.vault'), tip: tip('vaultTab'), icon: Archive },
    { tab: 'notes', label: t('tabs.notes'), tip: tip('notesTab'), icon: StickyNote },
    { tab: 'music', label: t('tabs.music'), tip: tip('musicTab'), icon: Music2 },
  ];

  const weatherLabel =
    weatherState === 'storm'
      ? t('hud.stormActive')
      : weatherState === 'gathering'
        ? `${t('hud.stormIncoming')} ${stormWarningSec}s`
        : weatherState === 'clearing'
          ? t('hud.weatherClearing')
          : t('hud.weatherClear');

  const cycleHeatmap = () => {
    const idx = HEATMAP_CYCLE.indexOf(activeHeatmap);
    const next = HEATMAP_CYCLE[(idx + 1) % HEATMAP_CYCLE.length] ?? 'none';
    setHeatmapMode(next);
  };

  return (
    <>
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Perimeter Row: Compact horizontal resource strip + utility keycaps (hidden during active Combat Sprint so SprintHudOverlay owns top edge) */}
      {!combatActive && (
      <div className="flex flex-col-reverse items-stretch gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
        <div className="flex flex-col gap-1 min-w-0 sm:gap-1.5">
          {/* Top-Left Resource & Grid Strip */}
          <section
            aria-label="Colony resources"
            data-hud-chrome="true"
            className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-x-2.5 overflow-x-auto rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] px-2.5 py-1 shadow-lg [scrollbar-width:none] sm:justify-start sm:gap-3.5 sm:overflow-visible sm:px-3.5 sm:py-2"
          >
            {RESOURCE_KEYS.map((id) => (
              <div key={id} className="flex items-center gap-1 shrink-0 sm:gap-1.5">
                <ResourceIcon id={id} className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <div className="leading-tight">
                  <div className="font-numeric text-[11px] font-semibold text-[var(--color-ink-primary)] sm:text-sm">
                    {formatDecimal(resources[id])}
                  </div>
                  <div className="font-numeric text-[9px] text-[var(--color-ink-muted)] sm:text-[10px]">
                    {formatRate(rates.perSec[id])}
                  </div>
                </div>
              </div>
            ))}

            {hasStarlight && (
              <div className="flex items-center gap-1 border-l border-[var(--color-border-subtle)] pl-1.5 shrink-0 sm:gap-1.5 sm:pl-3">
                <ResourceIcon id="starlight" className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <div className="leading-tight">
                  <div className="font-numeric text-[11px] font-semibold text-[var(--color-accent-starlight)] sm:text-sm">
                    {formatDecimal(resources.starlight)}
                  </div>
                  <div className="hidden text-[10px] text-[var(--color-ink-muted)] sm:block">
                    {t('resources.starlight')}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-1 border-l border-[var(--color-border-subtle)] pl-1.5 shrink-0 sm:gap-1.5 sm:pl-3">
              {powerSurplus ? (
                <Zap className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-solar)] sm:h-4 sm:w-4" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-danger)] sm:h-4 sm:w-4" />
              )}
              <div className="leading-tight">
                <div className="font-numeric text-[11px] font-semibold text-[var(--color-ink-primary)] sm:text-xs">
                  {rates.powerOutput}/{rates.powerDraw} MW
                </div>
                <div
                  className={
                    powerSurplus
                      ? 'hidden text-[10px] font-medium text-[var(--color-accent-bio)] sm:block'
                      : 'hidden text-[10px] font-medium text-[var(--color-accent-danger)] sm:block'
                  }
                >
                  {powerSurplus ? t('hud.powerSurplus') : t('hud.powerDeficit')}
                </div>
              </div>
            </div>

            {/* Live Net Cashflow Pulse Pill */}
            <TactileButton
              variant="ghost"
              size="sm"
              data-testid="hud-cashflow-pill"
              dataTip={tip('cashflowPill')}
              onClick={() => openDrawer('economy')}
              className="min-h-[32px] shrink-0 border-0 border-l border-[var(--color-border-subtle)] bg-transparent pl-2 pr-1 text-left shadow-none active:shadow-none sm:min-h-[34px] sm:pl-3"
            >
              <Coins className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-solar)] sm:h-4 sm:w-4" />
              <div className="leading-tight">
                <div className="font-numeric text-[11px] font-semibold text-[var(--color-ink-primary)] sm:text-xs">
                  {formatNumber(Math.round(credits))} Cr
                </div>
                <div
                  className={
                    macroSnapshot.netCreditsPerMin >= 0
                      ? 'font-numeric text-[9px] font-semibold text-[var(--color-accent-bio)] sm:text-[10px]'
                      : 'font-numeric text-[9px] font-semibold text-[var(--color-accent-danger)] sm:text-[10px]'
                  }
                >
                  {macroSnapshot.netCreditsPerMin >= 0 ? '+' : ''}
                  {Math.round(macroSnapshot.netCreditsPerMin)}/m{' '}
                  {macroSnapshot.netCreditsPerMin >= 0 ? '▲' : '▼'}
                </div>
              </div>
            </TactileButton>
          </section>

          {/* Ultra-Slim Planet, Weather, Survival & Heatmap Micro-Strip */}
          <div
            data-testid="planet-survival-strip"
            data-hud-chrome="true"
            className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-x-2 self-start overflow-x-auto rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] px-2 py-0.5 text-[11px] shadow-md [scrollbar-width:none] sm:flex-wrap sm:gap-x-2.5 sm:gap-y-1 sm:overflow-visible sm:px-2.5 sm:py-1"
          >
            <TactileButton
              variant="ghost"
              size="sm"
              dataTip={tip('portalTab')}
              onClick={() => openDrawer('portal')}
              className="min-h-[28px] shrink-0 border-0 bg-transparent px-1 py-0.5 text-[11px] font-semibold shadow-none active:shadow-none sm:min-h-[30px]"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
              <span className="max-w-[96px] truncate sm:max-w-none">
                {customWorldNames[activePortalCode] ?? planetProfile.planetName}
              </span>
              <span className="hidden text-[var(--color-ink-muted)] sm:inline">
                · {planetProfile.archetype.name}
              </span>
            </TactileButton>

            <span className="flex shrink-0 items-center gap-1 border-l border-[var(--color-border-subtle)] pl-2 font-medium text-[var(--color-ink-secondary)] sm:pl-2.5">
              {weatherState === 'storm' || weatherState === 'gathering' ? (
                <CloudLightning className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
              )}
              <span
                className={
                  weatherState === 'storm'
                    ? 'hidden font-semibold text-[var(--color-accent-danger)] sm:inline'
                    : weatherState === 'gathering'
                      ? 'hidden font-semibold text-[var(--color-accent-solar)] sm:inline'
                      : 'hidden sm:inline'
                }
              >
                {weatherLabel}
              </span>
            </span>

            <span className="flex items-center gap-2 border-l border-[var(--color-border-subtle)] pl-2.5">
              <span
                className="inline-flex items-center gap-1"
                data-tip={`${t('hud.lifeSupport')} ${Math.round(survival.lifeSupport)}%`}
              >
                <HeartPulse className="h-3 w-3 text-[var(--color-accent-bio)]" />
                <span className="h-1.5 w-9 overflow-hidden rounded-full bg-[var(--color-surface-base)]">
                  <span
                    className="block h-full origin-left bg-[var(--color-accent-bio)]"
                    style={{ transform: `scaleX(${survival.lifeSupport / 100})` }}
                  />
                </span>
              </span>

              <span
                className="inline-flex items-center gap-1"
                data-tip={`${t('hud.hazardShield')} ${Math.round(survival.hazardShield)}%`}
              >
                <Shield className="h-3 w-3 text-[var(--color-accent-cyan)]" />
                <span className="h-1.5 w-9 overflow-hidden rounded-full bg-[var(--color-surface-base)]">
                  <span
                    className="block h-full origin-left bg-[var(--color-accent-cyan)]"
                    style={{ transform: `scaleX(${survival.hazardShield / 100})` }}
                  />
                </span>
              </span>

              <span
                className={
                  survival.inSafeHabitat
                    ? 'hidden text-[10px] font-semibold text-[var(--color-accent-bio)] sm:inline'
                    : 'hidden text-[10px] font-semibold text-[var(--color-accent-solar)] sm:inline'
                }
              >
                {survival.inSafeHabitat ? t('hud.safeHabitat') : t('hud.openWilds')}
              </span>
            </span>

            {/* Compact Live Heatmap Overlay Cycler */}
            <TactileButton
              variant="ghost"
              size="sm"
              data-testid="hud-heatmap-btn"
              dataTip={tip('heatmapToggle')}
              onClick={cycleHeatmap}
              className={
                activeHeatmap !== 'none'
                  ? 'min-h-[30px] border-0 border-l border-[var(--color-border-subtle)] bg-transparent pl-2.5 pr-1 text-[11px] font-semibold text-[var(--color-accent-solar)] shadow-none active:shadow-none'
                  : 'min-h-[30px] border-0 border-l border-[var(--color-border-subtle)] bg-transparent pl-2.5 pr-1 text-[11px] text-[var(--color-ink-muted)] shadow-none active:shadow-none hover:text-[var(--color-ink-primary)]'
              }
            >
              <Thermometer className="h-3 w-3" />
              <span>{t(HEATMAP_LABEL_KEY[activeHeatmap])}</span>
            </TactileButton>

            {/* Clickable Bottleneck Alert Badge (jumps camera to jammed building) */}
            {bottleneckIds.length > 0 && (
              <TactileButton
                variant="ghost"
                size="sm"
                data-testid="hud-bottleneck-badge"
                dataTip={tip('bottleneckAlert')}
                onClick={() => focusBuilding(bottleneckIds[0]!)}
                className="min-h-[30px] border-0 border-l border-[var(--color-border-subtle)] bg-transparent pl-2.5 pr-1 text-[11px] font-semibold text-[var(--color-accent-danger)] shadow-none active:shadow-none hover:underline"
              >
                <AlertTriangle className="h-3 w-3" />
                <span>{tp('hud.alert', bottleneckIds.length)}</span>
              </TactileButton>
            )}

            {/* Collapsible 2m · 20m · 2h Staggered Goal Chip */}
            <TactileButton
              variant="ghost"
              size="sm"
              data-testid="hud-goal-chip"
              dataTip={tip('goalChip')}
              onClick={() => setGoalsExpanded((v) => !v)}
              className="min-h-[30px] border-0 border-l border-[var(--color-border-subtle)] bg-transparent pl-2.5 pr-1 text-[11px] font-medium text-[var(--color-accent-cyan)] shadow-none active:shadow-none hover:text-[var(--color-ink-primary)]"
            >
              <Target className="h-3 w-3" />
              <span className="hidden sm:inline">2m · 20m · 2h</span>
              {goalsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </TactileButton>

            {vaultSummary.bonusPct > 0 && (
              <TactileButton
                variant="ghost"
                size="sm"
                data-testid="hud-vault-synergy-badge"
                dataTip={tip('vaultTab')}
                onClick={() => openDrawer('vault')}
                className="min-h-[30px] border-0 border-l border-[var(--color-border-subtle)] bg-transparent pl-2.5 pr-1 font-numeric text-[11px] font-semibold text-[var(--color-accent-solar)] shadow-none active:shadow-none hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                <span>{vaultSummary.multiplier.toFixed(2)}× DNA</span>
              </TactileButton>
            )}
          </div>

          {goalsExpanded && (
            <div
              data-hud-chrome="true"
              className="pointer-events-auto self-start rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] px-3 py-2 text-[11px] shadow-md space-y-1 max-w-xs"
            >
              {liveGoals.map((g) => (
                <div key={g.horizon} className="flex items-center justify-between gap-3">
                  <span className="text-[var(--color-ink-secondary)]">
                    <strong className="font-numeric text-[var(--color-accent-cyan)]">{g.timeframe}</strong>{' '}
                    {g.title}
                  </span>
                  <span className="shrink-0 font-numeric font-semibold text-[var(--color-ink-primary)]">
                    {g.progressLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Keycaps + MiniMusicPill */}
        <div
          data-hud-chrome="true"
          className="pointer-events-auto flex max-w-full flex-nowrap items-center justify-end gap-1 overflow-x-auto shrink-0 [scrollbar-width:none] sm:gap-1.5 sm:overflow-visible"
        >
          <MiniMusicPill />

          <TactileButton
            variant="ghost"
            size="icon"
            className="min-h-[44px] min-w-[44px] shrink-0 sm:min-h-[48px] sm:min-w-[48px]"
            data-testid="hud-focus-mode-btn"
            aria-label={t('hud.focusMode')}
            dataTip={tip('focusMode')}
            onClick={() => toggleFocusMode(true)}
          >
            <EyeOff className="h-4 w-4" />
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="icon"
            className="hidden min-h-[40px] min-w-[40px] shrink-0 sm:inline-flex sm:min-h-[48px] sm:min-w-[48px]"
            data-testid="hud-shortcuts-btn"
            aria-label={t('hud.shortcuts')}
            dataTip={tip('shortcutsHelp')}
            onClick={() => toggleShortcutHelp(true)}
          >
            <Keyboard className="h-4 w-4" />
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="icon"
            className="min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px]"
            data-testid="hud-photo-mode-btn"
            aria-label={t('photo.title')}
            dataTip={tip('photoMode')}
            onClick={() => togglePhotoMode(true)}
          >
            <Camera className="h-4 w-4" />
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="icon"
            className="min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px]"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            dataTip={tip('muteToggle')}
            onClick={() => toggleMute()}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="icon"
            className="min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px]"
            active={activeDrawer === 'saves'}
            aria-label={t('tabs.saves')}
            dataTip={tip('savesTab')}
            onClick={() => openDrawer('saves')}
          >
            <FolderOpen className="h-4 w-4" />
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="icon"
            className="min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px]"
            active={activeDrawer === 'settings'}
            aria-label={t('tabs.settings')}
            dataTip={tip('settingsTab')}
            onClick={() => openDrawer('settings')}
          >
            <Settings className="h-4 w-4" />
          </TactileButton>

          <TactileButton
            variant="secondary"
            size="icon"
            className="min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px]"
            aria-label="Pause simulation"
            dataTip={tip('pauseToggle')}
            onClick={() => setPhase('paused')}
          >
            <Pause className="h-4 w-4" />
          </TactileButton>
        </div>
      </div>
      )}

      {/* Slim Active Launch Sprint Banner */}
      {sprint.active && (
        <div className="pointer-events-auto mx-auto mt-2 flex w-full max-w-md items-center gap-3 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] px-3.5 py-2 shadow-lg">
          <Rocket className="h-4 w-4 shrink-0 text-[var(--color-accent-solar)]" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-[var(--color-ink-primary)]">
                {t('hud.sprintActive')} #{sprint.sprintNumber}
              </span>
              <span className="font-numeric text-[var(--color-accent-solar)]">
                {Math.round(sprint.quotaCurrent)} / {Math.round(sprint.quotaTarget)} ·{' '}
                {formatCountdown(sprint.durationSec - sprint.elapsedSec)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-base)]">
              <div
                className="h-full bg-[var(--color-accent-solar)] transition-transform duration-150 origin-left"
                style={{
                  transform: `scaleX(${Math.min(1, sprint.quotaCurrent / Math.max(1, sprint.quotaTarget))})`,
                }}
              />
            </div>
          </div>
          {sprint.pendingAnomalyId && (
            <TactileButton
              variant="primary"
              size="sm"
              onClick={() => openDrawer('sprint')}
            >
              {t('hud.sprintAnomalyReady')}
            </TactileButton>
          )}
        </div>
      )}

      {/* Quiet Toast Notices */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none mx-auto mt-auto mb-2 flex flex-col items-center gap-1.5"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] shadow-md"
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Perimeter Stack: Context Strips + TerraformBar + Unified Bottom Dock */}
      <div className="mt-auto flex flex-col items-center gap-2">

        {/* 1-Tap Build Ghosts Strip when unbuilt ghosts exist */}
        {ghostCount > 0 && activeDrawer === 'none' && !activeStamp && !activePlacementEntry && !placementType && !movingBuildingId && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-[var(--color-accent-cyan)] bg-[var(--color-surface-panel)] px-3 py-1.5 shadow-lg">
            <Ghost className="h-4 w-4 text-[var(--color-accent-cyan)]" />
            <span className="font-numeric text-xs font-semibold text-[var(--color-ink-primary)]">
              {tp('hud.ghost', ghostCount)}
            </span>
            <TactileButton
              variant="bio"
              size="sm"
              data-testid="hud-build-ghosts-btn"
              dataTip={tip('buildGhosts')}
              onClick={() => buildAllGhosts()}
            >
              <span>{t('hud.buildGhosts')}</span>
            </TactileButton>
          </div>
        )}

        {/* Active Move / Stamp / Blueprint Placement Context Bar */}
        {(movingBuildingId || activeStamp || activePlacementEntry || placementType) && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] px-3.5 py-2 shadow-xl">
            <span className="text-xs font-semibold text-[var(--color-ink-primary)]">
              {movingBuildingId
                ? t('hud.moveHint')
                : activeStamp
                  ? `${activeStamp.name} (${activeStamp.items.length}) · ${t('hud.stampHint')}`
                  : activePlacementEntry
                    ? `${activePlacementEntry.name} · ${t('hud.placeHint')}`
                    : placementType
                      ? `${BUILDING_CATALOG[placementType].name} · ${t('hud.placeHint')}`
                      : ''}
            </span>

            {!movingBuildingId && (
              <TactileButton
                variant="secondary"
                size="sm"
                dataTip={tip('rotate90')}
                onClick={() => rotateStamp90(1)}
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>{t('hud.rotateBuilding')}</span>
              </TactileButton>
            )}

            {activePlacementEntry && (
              <TactileButton
                variant={placementGhostMode ? 'bio' : 'secondary'}
                size="sm"
                dataTip={tip('ghostToggle')}
                onClick={() => togglePlacementGhostMode()}
              >
                <Ghost className="h-3.5 w-3.5" />
                <span>{t('hud.ghostMode')}</span>
              </TactileButton>
            )}

            {activeStamp && (
              <TactileButton
                variant="primary"
                size="sm"
                onClick={() => quickDropStamp(activeStamp.id)}
              >
                <span>{t('codex.stampDropHere')}</span>
              </TactileButton>
            )}

            {activePlacementEntry && !activeStamp && (
              <TactileButton
                variant="primary"
                size="sm"
                dataTip={tip('quickPlace')}
                onClick={() =>
                  quickPlaceCatalogBuilding(activePlacementEntry.id, placementGhostMode)
                }
              >
                <span>{t('hud.quickPlace')}</span>
              </TactileButton>
            )}

            {placementType && !activePlacementEntry && (
              <TactileButton
                variant="primary"
                size="sm"
                dataTip={tip('quickPlace')}
                onClick={() => quickPlaceBuilding(placementType)}
              >
                <span>{t('hud.quickPlace')}</span>
              </TactileButton>
            )}

            <TactileButton
              variant="ghost"
              size="sm"
              onClick={() => {
                startMoveBuilding(null);
                setActiveStamp(null);
                setPlacementCatalogId(null);
                setPlacementType(null);
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span>{t('hud.cancelAction')}</span>
            </TactileButton>
          </div>
        )}

        {/* Exocraft Drive Active Banner */}
        {exocraftDriving && activeExocraft && activeDrawer === 'none' && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-[var(--color-accent-bio)] bg-[var(--color-surface-panel)] px-3.5 py-1.5 shadow-lg">
            <Car className="h-4 w-4 text-[var(--color-accent-bio)]" />
            <span className="text-xs font-semibold text-[var(--color-ink-primary)]">
              Driving {EXOCRAFT_SPECS[activeExocraft].name} · WASD / Arrows to steer
            </span>
            <TactileButton
              variant="secondary"
              size="sm"
              className="min-h-[32px] px-2.5 text-xs"
              onClick={() => setExocraftDriving(false)}
            >
              {t('hangar.exitCraft')}
            </TactileButton>
          </div>
        )}

        {/* Pillar 2 5-Tool Terraforming Bar */}
        <TerraformBar />

        {/* Pillar 5 6-Mode Multi-Tool Quick-Swap Wheel */}
        <MultiToolWheel />

        {/* Upgraded Pillar 4 Selected Building Inspector Bar */}
        {selectedBuilding && selectedEntry && selectedDomain && activeDrawer === 'none' && (
          <div
            data-testid="building-inspector-bar"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] px-3.5 py-2 shadow-xl"
          >
            <div className="mr-1 text-left">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)] sm:text-sm">
                <span>{selectedEntry.name}</span>
                <span className="font-numeric text-xs text-[var(--color-accent-solar)]">
                  Lv {selectedBuilding.level}
                </span>
                <span className="rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-[var(--color-accent-cyan)]">
                  Stage {selectedStage}/5
                  {selectedStage === 4 ? ' · Gold' : selectedStage === 5 ? ' · Paragon' : ''}
                </span>
                <span className="rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 text-[10px] text-[var(--color-ink-muted)]">
                  {selectedDomain.shortLabel}
                </span>
                {selectedBuilding.level >= 25 && (
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-[var(--color-accent-bio)] animate-pulse">
                    {computeMilestoneSpeedMult(selectedBuilding.level)}× Surge
                  </span>
                )}
              </div>
              {selectedBuilding.level >= 25 && (
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--color-surface-base)]">
                  <div className="h-full w-full bg-gradient-to-r from-[var(--color-accent-cyan)] via-[var(--color-accent-solar)] to-[var(--color-accent-bio)] animate-pulse" />
                </div>
              )}
              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-numeric text-[11px] text-[var(--color-ink-muted)]">
                <span className="text-[var(--color-accent-bio)]">
                  {AURA_METADATA[selectedEntry.auraType].label}
                  {selectedIncomingLinks.length > 0
                    ? ` · +${selectedBonusPct}% (${selectedIncomingLinks.length} links)`
                    : ''}
                </span>
                {bulkPlans && (
                  <span>
                    · x1:{' '}
                    {Object.entries(bulkPlans.x1.cost)
                      .map(([k, v]) => `${formatDecimal(v)} ${t(`resources.${k}`)}`)
                      .join(' · ')}
                  </span>
                )}
              </div>
            </div>

            {bulkPlans && (
              <div className="flex items-center gap-1">
                {(['x1', 'x10', 'max', 'next'] as BulkUpgradeMode[]).map((mode) => {
                  const plan = bulkPlans[mode];
                  const label =
                    mode === 'x1'
                      ? 'x1'
                      : mode === 'x10'
                        ? 'x10'
                        : mode === 'max'
                          ? `Max (+${plan.levels})`
                          : `Next (Lv ${plan.targetLevel})`;
                  return (
                    <TactileButton
                      key={mode}
                      variant={mode === 'x1' ? 'primary' : 'secondary'}
                      size="sm"
                      className="min-h-[38px] px-2 text-xs"
                      disabled={!plan.affordable}
                      dataTip={`Upgrade to Lv ${plan.targetLevel}`}
                      onClick={() => bulkUpgradeBuilding(selectedBuilding.id, mode)}
                    >
                      <span>{label}</span>
                    </TactileButton>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1">
              <TactileButton
                variant="secondary"
                size="sm"
                className="min-h-[38px] px-2 text-xs"
                dataTip={tip('moveBuilding')}
                onClick={() => startMoveBuilding(selectedBuilding.id)}
              >
                <Move className="h-3.5 w-3.5" />
                <span>{t('hud.moveBuilding')}</span>
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="sm"
                className="min-h-[38px] px-2 text-xs"
                dataTip={tip('saveStamp')}
                onClick={() => saveAreaAsStamp(selectedBuilding.id)}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{t('hud.saveStamp')}</span>
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="sm"
                className="min-h-[38px] px-2 text-xs"
                data-testid="inspector-add-note-btn"
                dataTip={tip('attachNote')}
                onClick={() => openDrawer('notes')}
              >
                <StickyNote className="h-3.5 w-3.5" />
                <span>{t('hud.addNote')}</span>
              </TactileButton>

              {selectedBuilding.id !== 'spire-origin' && (
                <TactileButton
                  variant="ghost"
                  size="sm"
                  className="min-h-[38px] px-2 text-xs"
                  dataTip="Remove structure for 50% salvage"
                  onClick={() => dismantleBuilding(selectedBuilding.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                  <span>{t('hud.dismantleBuilding')}</span>
                </TactileButton>
              )}

              <TactileButton
                variant="ghost"
                size="sm"
                className="min-h-[38px]"
                aria-label="Close inspector"
                onClick={() => selectBuilding(null)}
              >
                <X className="h-3.5 w-3.5" />
              </TactileButton>
            </div>
          </div>
        )}

        {/* Unified Bottom Tactile Dock */}
        <nav
          aria-label="Colony command dock"
          data-hud-chrome="true"
          className="pointer-events-auto flex max-w-full flex-nowrap items-center justify-start gap-1 overflow-x-auto rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] p-1 shadow-2xl [scrollbar-width:none] sm:max-w-[calc(100vw-24px)] sm:gap-1.5 sm:p-1.5"
        >
          {/* Bio-Visor Quick Scan Keycap (always accessible on Minute 1) */}
          <TactileButton
            variant={visorActive ? 'bio' : 'secondary'}
            size="sm"
            active={visorActive}
            data-testid="hud-scan-btn"
            className="min-h-[44px] min-w-[52px] shrink-0 flex-col gap-0.5 px-2 py-1 text-[10px] leading-none sm:min-h-[44px] sm:min-w-0 sm:flex-row sm:gap-1.5 sm:px-2.5 sm:text-xs"
            dataTip={tip('scanTab')}
            onClick={() => toggleVisor()}
          >
            <ScanSearch className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span>{t('tabs.scan')}</span>
          </TactileButton>

          {dockItems
            .filter((item) => isTabVisible(item.tab))
            .map((item) => {
              const Icon = item.icon;
              const isTerraform = item.tab === 'terraform';
              const isActive = isTerraform
                ? activeTerraformTool !== 'none'
                : activeDrawer === item.tab;
              return (
                <TactileButton
                  key={item.tab}
                  variant={isActive ? (isTerraform ? 'bio' : 'primary') : 'secondary'}
                  size="sm"
                  active={isActive}
                  data-testid={`hud-tab-${item.tab}`}
                  className="min-h-[44px] min-w-[52px] shrink-0 flex-col gap-0.5 px-2 py-1 text-[10px] leading-none sm:min-h-[44px] sm:min-w-0 sm:flex-row sm:gap-1.5 sm:px-2.5 sm:text-xs"
                  dataTip={item.tip}
                  onClick={() => {
                    if (isTerraform) {
                      setTerraformTool(activeTerraformTool === 'none' ? 'flatten' : 'none');
                    } else {
                      openDrawer(item.tab);
                    }
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  {item.shortLabel ? (
                    <>
                      <span className="sm:hidden">{item.shortLabel}</span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </TactileButton>
              );
            })}
        </nav>
      </div>
    </div>

    {/* Top-layer 5-Second Reversible Undo Banner (visible above open drawers & previews) */}
    {pendingUndo && (
      <div
        data-testid="undo-delete-banner"
        className="pointer-events-auto fixed bottom-20 left-1/2 z-[85] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-[var(--color-accent-solar)] bg-[var(--color-surface-panel)] px-3.5 py-2 shadow-2xl sm:bottom-6"
      >
        <span className="truncate text-xs font-medium text-[var(--color-ink-primary)]">
          {pendingUndo.label}
        </span>
        <TactileButton
          variant="primary"
          size="sm"
          className="min-h-[36px] shrink-0 px-2.5 text-xs"
          data-testid="undo-delete-btn"
          dataTip={tip('undoDelete')}
          onClick={() => triggerUndo()}
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span>{t('hud.undoAction')}</span>
        </TactileButton>
        <TactileButton
          variant="ghost"
          size="sm"
          className="min-h-[36px] shrink-0 px-2 text-xs"
          aria-label="Dismiss undo notice"
          onClick={() => clearPendingUndo()}
        >
          <X className="h-3.5 w-3.5" />
        </TactileButton>
      </div>
    )}
    </>
  );
}
