import { useMemo, useState } from 'react';
import {
  Anchor,
  Car,
  CheckCircle2,
  Cpu,
  Plus,
  Radio,
  Rocket,
  ShieldAlert,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import {
  CORVETTE_SLOT_LABELS,
  CORVETTE_SLOT_ORDER,
  EXOCRAFT_LIST,
  EXPEDITION_TEMPLATES,
  FRIGATE_SPECIALTIES,
  MAX_FRIGATES,
  STARSHIP_CLASSES,
  STARSHIP_CLASS_LIST,
  STARSHIP_DNA_DIMENSIONS,
  STARSHIP_PALETTES,
  computeStarshipCombinatorialCount,
  computeStarshipEffectiveStats,
  isExpeditionReady,
  validateAndScoreCorvette,
} from '../../systems/fleetEngine';
import {
  MULTI_TOOL_ARCHETYPE_LIST,
  TECH_MODULES,
  computeActiveMultiToolBonuses,
  computeTechGridStats,
  getTechModuleDef,
} from '../../systems/multiToolEngine';
import type {
  CorvetteSlotType,
  FrigateSpecialty,
  GearGrade,
  StarshipClass,
  StarshipDna,
  TechGridSlot,
} from '../../types/simContract';
import { TactileButton } from '../TactileButton';
import { HangarTurntableCanvas, type HangarPreviewMode } from './HangarTurntableCanvas';

export type HangarTabId = 'starships' | 'corvette' | 'freighter' | 'exocraft' | 'tools';

interface HangarWorkshopModalProps {
  initialTab?: HangarTabId;
}

const TINT_SWATCHES = ['#38bdf8', '#f59e0b', '#34d399', '#e2e8f0', '#a855f7', '#fb7185'];

function TechGridPanel({
  gridCols,
  gridRows,
  slots,
  targetFilter,
  onSwap,
  onInstall,
}: {
  gridCols: number;
  gridRows: number;
  slots: TechGridSlot[];
  targetFilter: 'multitool' | 'starship';
  onSwap: (a: number, b: number) => void;
  onInstall: (slotIdx: number, moduleId: string | null) => void;
}) {
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const stats = useMemo(
    () => computeTechGridStats(gridCols, gridRows, slots),
    [gridCols, gridRows, slots],
  );
  const installableModules = useMemo(
    () => TECH_MODULES.filter((m) => m.target === targetFilter || m.target === 'both'),
    [targetFilter],
  );

  const handleSlotClick = (idx: number) => {
    if (selectedSlot === null) {
      setSelectedSlot(idx);
    } else if (selectedSlot === idx) {
      setSelectedSlot(null);
    } else {
      onSwap(selectedSlot, idx);
      setSelectedSlot(null);
    }
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--color-ink-primary)]">
          Adjacency Supercharge Grid ({stats.adjacentLinkCount} links · {stats.totalEffectivePower.toFixed(0)} pwr)
        </span>
        <span className="text-[11px] text-[var(--color-ink-muted)]">
          {MICROCOPY.hangar.swapHint}
        </span>
      </div>

      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
      >
        {stats.slots.map((slotStat) => {
          const slot = slots.find((s) => s.slotIdx === slotStat.slotIdx);
          const mod = getTechModuleDef(slotStat.moduleId);
          const isSelected = selectedSlot === slotStat.slotIdx;
          const hasGlow = slotStat.adjacentMatches > 0;
          return (
            <button
              key={slotStat.slotIdx}
              type="button"
              data-tip={
                mod
                  ? `${mod.name} (${mod.statLabel})${slotStat.adjacencyBonusPct > 0 ? ` · +${slotStat.adjacencyBonusPct}% adjacency` : ''}${slot?.supercharged ? ' · 1.25x supercharged' : ''}`
                  : slot?.supercharged
                    ? 'Supercharged slot (1.25x module output)'
                    : 'Empty tech slot'
              }
              onClick={() => handleSlotClick(slotStat.slotIdx)}
              className={`relative flex min-h-[54px] flex-col items-start justify-between rounded-xl border p-1.5 text-left transition-colors ${
                isSelected
                  ? 'border-[var(--color-accent-solar)] bg-[var(--color-surface-base)] ring-2 ring-[var(--color-accent-solar)]/60'
                  : hasGlow
                    ? 'border-[var(--color-accent-cyan)] bg-[var(--color-surface-base)]'
                    : slot?.supercharged
                      ? 'border-[var(--color-accent-starlight)] bg-[var(--color-surface-base)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                {slot?.supercharged ? (
                  <Zap className="h-3 w-3 text-[var(--color-accent-starlight)]" />
                ) : (
                  <span className="text-[9px] font-numeric text-[var(--color-ink-muted)]">
                    #{slotStat.slotIdx + 1}
                  </span>
                )}
                {slotStat.adjacencyBonusPct > 0 && (
                  <span className="font-numeric text-[9px] font-bold text-[var(--color-accent-cyan)]">
                    +{slotStat.adjacencyBonusPct}%
                  </span>
                )}
              </div>
              <div className="w-full truncate text-[10px] font-semibold text-[var(--color-ink-primary)]">
                {mod ? mod.name.split(' ').slice(0, 2).join(' ') : 'Empty'}
              </div>
              {mod && (
                <div className="font-numeric text-[9px] text-[var(--color-accent-bio)]">
                  {slotStat.effectivePower.toFixed(1)} pwr
                </div>
              )}
            </button>
          );
        })}
      </div>

      {selectedSlot !== null && (
        <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--color-ink-primary)]">
              Slot #{selectedSlot + 1} · Install or clear
            </span>
            <TactileButton
              variant="ghost"
              size="sm"
              className="min-h-[28px] px-2 text-[11px]"
              onClick={() => {
                onInstall(selectedSlot, null);
                setSelectedSlot(null);
              }}
            >
              {MICROCOPY.hangar.removeModule}
            </TactileButton>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {installableModules.slice(0, 8).map((mod) => (
              <TactileButton
                key={mod.id}
                variant="secondary"
                size="sm"
                className="justify-between min-h-[34px] px-2.5 text-[11px]"
                onClick={() => {
                  onInstall(selectedSlot, mod.id);
                  setSelectedSlot(null);
                }}
              >
                <span className="truncate">{mod.name}</span>
                <span className="font-numeric text-[10px] text-[var(--color-accent-cyan)]">
                  {mod.synergyGroup}
                </span>
              </TactileButton>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function HangarWorkshopModal({ initialTab = 'starships' }: HangarWorkshopModalProps) {
  const [tab, setTab] = useState<HangarTabId>(initialTab);

  // Store selectors
  const starships = useSimStore((s) => s.fleet.starships);
  const activeStarshipId = useSimStore((s) => s.fleet.activeStarshipId);
  const salvagedShipParts = useSimStore((s) => s.fleet.salvagedShipParts);
  const corvette = useSimStore((s) => s.fleet.corvette);
  const freighter = useSimStore((s) => s.fleet.freighter);
  const activeExocraft = useSimStore((s) => s.fleet.activeExocraft);
  const exocraftDriving = useSimStore((s) => s.fleet.exocraftDriving);
  const multiTools = useSimStore((s) => s.fleet.multiTools);
  const activeMultiToolId = useSimStore((s) => s.fleet.activeMultiToolId);
  const lastPulseFinding = useSimStore((s) => s.fleet.lastPulseFinding);

  const selectStarship = useSimStore((s) => s.fleet.selectStarship);
  const assembleStarship = useSimStore((s) => s.fleet.assembleStarship);
  const salvageStarship = useSimStore((s) => s.fleet.salvageStarship);
  const installShipModule = useSimStore((s) => s.fleet.installShipModule);
  const swapShipSlots = useSimStore((s) => s.fleet.swapShipSlots);
  const setCorvetteModule = useSimStore((s) => s.fleet.setCorvetteModule);
  const toggleCorvetteLinkedStorage = useSimStore((s) => s.fleet.toggleCorvetteLinkedStorage);
  const recruitFrigate = useSimStore((s) => s.fleet.recruitFrigate);
  const dispatchExpedition = useSimStore((s) => s.fleet.dispatchExpedition);
  const debriefExpedition = useSimStore((s) => s.fleet.debriefExpedition);
  const summonExocraft = useSimStore((s) => s.fleet.summonExocraft);
  const setExocraftDriving = useSimStore((s) => s.fleet.setExocraftDriving);
  const selectMultiTool = useSimStore((s) => s.fleet.selectMultiTool);
  const craftMultiTool = useSimStore((s) => s.fleet.craftMultiTool);
  const installToolModule = useSimStore((s) => s.fleet.installToolModule);
  const swapToolSlots = useSimStore((s) => s.fleet.swapToolSlots);
  const fireSignalPulse = useSimStore((s) => s.fleet.fireSignalPulse);

  // Custom Starship assembly form state
  const [draftDna, setDraftDna] = useState<StarshipDna>({
    shipClass: 'fighter',
    cockpitIdx: 1,
    fuselageIdx: 2,
    wingIdx: 3,
    thrusterIdx: 1,
    finIdx: 2,
    paletteIdx: 2,
  });
  const [draftShipName, setDraftShipName] = useState('Aurelia Falcon');
  const [draftGrade, setDraftGrade] = useState<GearGrade>('A');

  // Frigate recruitment & expedition selection
  const [recruitSpec, setRecruitSpec] = useState<FrigateSpecialty>('exploration');
  const [selectedFrigateIds, setSelectedFrigateIds] = useState<string[]>([]);

  const activeShip = useMemo(
    () => starships.find((sh) => sh.id === activeStarshipId) ?? starships[0],
    [starships, activeStarshipId],
  );
  const activeShipStats = useMemo(
    () => (activeShip ? computeStarshipEffectiveStats(activeShip) : null),
    [activeShip],
  );
  const corvetteValidation = useMemo(() => validateAndScoreCorvette(corvette), [corvette]);
  const activeTool = useMemo(
    () => multiTools.find((t) => t.id === activeMultiToolId) ?? multiTools[0],
    [multiTools, activeMultiToolId],
  );
  const toolBonuses = useMemo(() => computeActiveMultiToolBonuses(activeTool), [activeTool]);
  const dnaCombinations = useMemo(() => computeStarshipCombinatorialCount(), []);

  const previewMode: HangarPreviewMode =
    tab === 'starships'
      ? 'starship'
      : tab === 'corvette'
        ? 'corvette'
        : tab === 'freighter'
          ? 'freighter'
          : tab === 'exocraft'
            ? 'exocraft'
            : 'multitool';

  const previewAssetId =
    tab === 'starships'
      ? `ship:${activeShip?.id ?? 'none'}`
      : tab === 'corvette'
        ? `corv:${corvette.modules.map((m) => `${m.slotType}${m.variantIdx}${m.tintHex}`).join(',')}`
        : tab === 'freighter'
          ? `freighter:${freighter.frigates.length}`
          : tab === 'exocraft'
            ? `exo:${activeExocraft ?? 'roamer'}`
            : `tool:${activeTool?.id ?? 'none'}`;

  const idleFrigates = freighter.frigates.filter((f) => f.missionId === null);

  return (
    <div className="space-y-4" data-testid="hangar-workshop-modal">
      {/* 5-Tab Bar */}
      <div className="grid grid-cols-5 gap-1.5">
        {(
          [
            ['starships', MICROCOPY.hangar.tabStarships, Rocket],
            ['corvette', MICROCOPY.hangar.tabCorvette, Cpu],
            ['freighter', MICROCOPY.hangar.tabFreighter, Anchor],
            ['exocraft', MICROCOPY.hangar.tabExocraft, Car],
            ['tools', MICROCOPY.hangar.tabTools, Wrench],
          ] as const
        ).map(([id, label, Icon]) => (
          <TactileButton
            key={id}
            variant={tab === id ? 'primary' : 'secondary'}
            size="sm"
            data-testid={`hangar-tab-${id}`}
            className="min-h-[42px] flex-col gap-0.5 px-1 py-1 text-[10px] sm:flex-row sm:gap-1 sm:px-2 sm:text-[11px]"
            onClick={() => setTab(id)}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="whitespace-nowrap">{label}</span>
          </TactileButton>
        ))}
      </div>

      {/* Strict Singleton 3D Turntable */}
      <div className="space-y-1">
        <HangarTurntableCanvas
          mode={previewMode}
          assetId={previewAssetId}
          starship={activeShip}
          corvette={corvette}
          freighter={freighter}
          exocraftId={activeExocraft}
          multiTool={activeTool}
        />
        <div className="flex items-center justify-between px-1 text-[11px] text-[var(--color-ink-muted)]">
          <span>{MICROCOPY.hangar.turntableHint}</span>
          {tab === 'starships' && (
            <span className="font-numeric text-[var(--color-accent-cyan)]">
              {dnaCombinations.toLocaleString()} combinatorial hulls
            </span>
          )}
        </div>
      </div>

      {/* TAB 1: 6 STARSHIP CLASSES & CUSTOM ASSEMBLY */}
      {tab === 'starships' && activeShip && activeShipStats && (
        <div className="space-y-3">
          {/* Owned Starships Roster */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {starships.map((sh) => {
              const isAct = sh.id === activeShip.id;
              return (
                <div
                  key={sh.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${
                    isAct
                      ? 'border-[var(--color-accent-cyan)] bg-[var(--color-surface-card)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                      {sh.name} ({sh.grade})
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      {STARSHIP_CLASSES[sh.dna.shipClass].label} · Warp {sh.warpRange} LY
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!isAct && (
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        className="min-h-[30px] px-2 text-[11px]"
                        onClick={() => selectStarship(sh.id)}
                      >
                        {MICROCOPY.hangar.setActive}
                      </TactileButton>
                    )}
                    {starships.length > 1 && (
                      <TactileButton
                        variant="ghost"
                        size="sm"
                        className="min-h-[30px] px-2 text-[11px]"
                        onClick={() => salvageStarship(sh.id)}
                      >
                        Salvage
                      </TactileButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Ship Effective Stats */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Cargo Bonus</div>
              <div className="font-numeric text-sm font-bold text-[var(--color-ink-primary)]">
                +{activeShipStats.cargoBonus}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Warp Range</div>
              <div className="font-numeric text-sm font-bold text-[var(--color-accent-cyan)]">
                {activeShipStats.warpRange} LY
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Shield Power</div>
              <div className="font-numeric text-sm font-bold text-[var(--color-accent-bio)]">
                {activeShipStats.shieldPower}
              </div>
            </div>
          </div>

          {/* Active Ship Tech Grid */}
          <TechGridPanel
            gridCols={4}
            gridRows={3}
            slots={activeShip.slots}
            targetFilter="starship"
            onSwap={swapShipSlots}
            onInstall={installShipModule}
          />

          {/* Custom Starship Assembler */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--color-ink-primary)]">
                Custom Starship Fabricator
              </span>
              <span className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                Parts: C:{salvagedShipParts.cockpit_core ?? 0} F:{salvagedShipParts.fuselage_frame ?? 0}{' '}
                W:{salvagedShipParts.wing_assembly ?? 0} T:{salvagedShipParts.thruster_pack ?? 0}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {STARSHIP_CLASS_LIST.map((cls: StarshipClass) => (
                <TactileButton
                  key={cls}
                  variant={draftDna.shipClass === cls ? 'primary' : 'ghost'}
                  size="sm"
                  className="min-h-[34px] text-[11px]"
                  onClick={() => setDraftDna((d) => ({ ...d, shipClass: cls }))}
                >
                  {STARSHIP_CLASSES[cls].label}
                </TactileButton>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={draftShipName}
                onChange={(e) => setDraftShipName(e.target.value)}
                aria-label="Custom starship name"
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-2.5 py-2 text-xs text-[var(--color-ink-primary)]"
              />
              <select
                value={draftGrade}
                onChange={(e) => setDraftGrade(e.target.value as GearGrade)}
                aria-label="Starship class grade"
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-2.5 py-2 text-xs text-[var(--color-ink-primary)]"
              >
                <option value="C">C-Class (1 supercharged)</option>
                <option value="B">B-Class (2 supercharged)</option>
                <option value="A">A-Class (3 supercharged)</option>
                <option value="S">S-Class (4 supercharged)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {STARSHIP_PALETTES.slice(0, 8).map((pal, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Palette ${idx + 1}`}
                  onClick={() => setDraftDna((d) => ({ ...d, paletteIdx: idx }))}
                  className={`h-6 w-6 rounded-full border-2 ${
                    draftDna.paletteIdx === idx ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ background: `linear-gradient(135deg, ${pal[0]} 50%, ${pal[1]} 50%)` }}
                />
              ))}
              <TactileButton
                variant="secondary"
                size="sm"
                className="ml-auto min-h-[32px] px-2.5 text-[11px]"
                onClick={() =>
                  setDraftDna((d) => ({
                    ...d,
                    wingIdx: (d.wingIdx + 1) % STARSHIP_DNA_DIMENSIONS.wings,
                    finIdx: (d.finIdx + 1) % STARSHIP_DNA_DIMENSIONS.fins,
                    thrusterIdx: (d.thrusterIdx + 1) % STARSHIP_DNA_DIMENSIONS.thrusters,
                  }))
                }
              >
                Cycle parts
              </TactileButton>
            </div>

            <TactileButton
              variant="primary"
              className="w-full"
              data-testid="assemble-starship-btn"
              onClick={() => assembleStarship(draftDna, draftShipName, draftGrade)}
            >
              <Plus className="h-4 w-4" />
              <span>{MICROCOPY.hangar.assembleShip}</span>
            </TactileButton>
          </div>
        </div>
      )}

      {/* TAB 2: 8-SLOT MODULAR CORVETTE BAY */}
      {tab === 'corvette' && (
        <div className="space-y-3" data-testid="corvette-bay-panel">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
              corvetteValidation.flightReady
                ? 'border-[var(--color-accent-bio)]/60 bg-[var(--color-surface-card)]'
                : 'border-[var(--color-accent-danger)]/60 bg-[var(--color-surface-card)]'
            }`}
          >
            <span className="flex items-center gap-1.5 font-semibold text-[var(--color-ink-primary)]">
              {corvetteValidation.flightReady ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--color-accent-bio)]" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-[var(--color-accent-danger)]" />
              )}
              <span>
                {corvetteValidation.flightReady
                  ? MICROCOPY.hangar.flightReady
                  : `${MICROCOPY.hangar.missingModules}: ${corvetteValidation.missingRequired.join(', ')}`}
              </span>
            </span>
            <TactileButton
              variant={corvette.linkedStorageEnabled ? 'bio' : 'secondary'}
              size="sm"
              className="min-h-[30px] px-2.5 text-[11px]"
              onClick={() => toggleCorvetteLinkedStorage()}
            >
              {MICROCOPY.hangar.linkedStorage}: {corvette.linkedStorageEnabled ? 'On' : 'Off'}
            </TactileButton>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Cargo</div>
              <div className="font-numeric font-bold text-[var(--color-ink-primary)]">
                {corvetteValidation.cargoCapacity}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Habitat</div>
              <div className="font-numeric font-bold text-[var(--color-accent-bio)]">
                {corvetteValidation.habitatRadiusM}m
              </div>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Warp Eff</div>
              <div className="font-numeric font-bold text-[var(--color-accent-cyan)]">
                {corvetteValidation.warpEfficiencyPct}%
              </div>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Shield</div>
              <div className="font-numeric font-bold text-[var(--color-accent-solar)]">
                {corvetteValidation.shieldRating}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {CORVETTE_SLOT_ORDER.map((slotType: CorvetteSlotType) => {
              const mod = corvette.modules.find((m) => m.slotType === slotType);
              return (
                <div
                  key={slotType}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-2.5"
                >
                  <div className="text-xs">
                    <span className="font-semibold text-[var(--color-ink-primary)]">
                      {CORVETTE_SLOT_LABELS[slotType]}
                    </span>
                    <span className="ml-2 font-numeric text-[11px] text-[var(--color-ink-muted)]">
                      {mod ? `Mk.${mod.variantIdx + 1}` : 'Removed'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {mod &&
                      TINT_SWATCHES.slice(0, 4).map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Tint ${slotType}`}
                          onClick={() => setCorvetteModule(slotType, mod.variantIdx, hex)}
                          className={`h-4 w-4 rounded-full border ${
                            mod.tintHex === hex ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    <TactileButton
                      variant="secondary"
                      size="sm"
                      className="min-h-[30px] px-2 text-[11px]"
                      onClick={() =>
                        setCorvetteModule(slotType, mod ? (mod.variantIdx + 1) % 4 : 0)
                      }
                    >
                      {mod ? 'Upgrade Mk' : 'Install'}
                    </TactileButton>
                    {mod && (
                      <TactileButton
                        variant="ghost"
                        size="sm"
                        className="min-h-[30px] px-2 text-[11px]"
                        onClick={() => setCorvetteModule(slotType, null)}
                      >
                        Strip
                      </TactileButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: CAPITAL FREIGHTER & UP TO 30 FRIGATES */}
      {tab === 'freighter' && (
        <div className="space-y-3" data-testid="freighter-fleet-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-3">
            <div>
              <div className="text-sm font-bold text-[var(--color-ink-primary)]">
                {freighter.name} ({freighter.grade}-Class)
              </div>
              <div className="text-xs text-[var(--color-ink-muted)]">
                Frigate Fleet: {freighter.frigates.length} / {MAX_FRIGATES} · {idleFrigates.length} idle
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={recruitSpec}
                onChange={(e) => setRecruitSpec(e.target.value as FrigateSpecialty)}
                aria-label="Frigate specialty"
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-2 py-1.5 text-xs text-[var(--color-ink-primary)]"
              >
                {FRIGATE_SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
              <TactileButton
                variant="primary"
                size="sm"
                data-testid="recruit-frigate-btn"
                disabled={freighter.frigates.length >= MAX_FRIGATES}
                onClick={() => recruitFrigate(recruitSpec)}
              >
                {MICROCOPY.hangar.recruitFrigate}
              </TactileButton>
            </div>
          </div>

          {/* Active Expeditions */}
          {freighter.activeExpeditions.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                Active orbital expeditions
              </div>
              {freighter.activeExpeditions.map((exp) => {
                const ready = isExpeditionReady(exp, Date.now());
                const remainMin = Math.max(
                  0,
                  Math.ceil((exp.durationSec - (Date.now() - exp.startedAtMs) / 1000) / 60),
                );
                return (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                        {exp.title} ({exp.frigateIds.length} ships)
                      </div>
                      <div className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                        {ready ? 'Returned · Ready for debrief' : `${remainMin}m remaining`} · +
                        {exp.rewardCredits} regolith
                      </div>
                    </div>
                    <TactileButton
                      variant={ready ? 'bio' : 'secondary'}
                      size="sm"
                      disabled={!ready}
                      onClick={() => debriefExpedition(exp.id)}
                    >
                      {MICROCOPY.hangar.debriefExpedition}
                    </TactileButton>
                  </div>
                );
              })}
            </div>
          )}

          {/* Idle Frigate Squad Selector */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
              Select 1–5 idle frigates for dispatch ({selectedFrigateIds.length} selected)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {idleFrigates.map((f) => {
                const picked = selectedFrigateIds.includes(f.id);
                return (
                  <TactileButton
                    key={f.id}
                    variant={picked ? 'primary' : 'secondary'}
                    size="sm"
                    className="min-h-[34px] px-2.5 text-[11px]"
                    onClick={() =>
                      setSelectedFrigateIds((prev) =>
                        prev.includes(f.id)
                          ? prev.filter((id) => id !== f.id)
                          : [...prev.slice(0, 4), f.id],
                      )
                    }
                  >
                    {f.name.split(' ').slice(1).join(' ')} ({f.specialty[0]?.toUpperCase()}·{f.power})
                  </TactileButton>
                );
              })}
            </div>
          </div>

          {/* 5 Expedition Contracts */}
          <div className="space-y-2">
            {EXPEDITION_TEMPLATES.map((tpl) => {
              const squad =
                selectedFrigateIds.length > 0
                  ? selectedFrigateIds
                  : idleFrigates.slice(0, 2).map((f) => f.id);
              return (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                      {tpl.title} · {tpl.specialty}
                    </div>
                    <div className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                      {Math.round(tpl.durationSec / 60)}m · ~{tpl.baseCredits} regolith + rare parts
                    </div>
                  </div>
                  <TactileButton
                    variant="primary"
                    size="sm"
                    disabled={squad.length === 0}
                    onClick={() => {
                      if (dispatchExpedition(tpl.id, squad)) {
                        setSelectedFrigateIds([]);
                      }
                    }}
                  >
                    {MICROCOPY.hangar.dispatchExpedition}
                  </TactileButton>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: 5 PLANETARY EXOCRAFT */}
      {tab === 'exocraft' && (
        <div className="space-y-3" data-testid="exocraft-bay-panel">
          <div className="grid grid-cols-1 gap-2">
            {EXOCRAFT_LIST.map((craft) => {
              const isActive = activeExocraft === craft.id;
              return (
                <div
                  key={craft.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 ${
                    isActive
                      ? 'border-[var(--color-accent-cyan)] bg-[var(--color-surface-card)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-ink-primary)]">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: craft.accentHex }}
                      />
                      <span>{craft.name}</span>
                      <span className="font-numeric text-[11px] text-[var(--color-accent-cyan)]">
                        {craft.maxSpeedMps} m/s
                      </span>
                      {craft.underwaterOnly && (
                        <span className="rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 text-[10px] text-[var(--color-accent-cyan)]">
                          Submersible
                        </span>
                      )}
                      {craft.amphibious && (
                        <span className="rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 text-[10px] text-[var(--color-accent-bio)]">
                          Amphibious
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">{craft.role}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <TactileButton
                      variant={isActive ? 'secondary' : 'primary'}
                      size="sm"
                      data-testid={`summon-exocraft-${craft.id}`}
                      onClick={() => summonExocraft(craft.id)}
                    >
                      {MICROCOPY.hangar.summonCraft}
                    </TactileButton>
                    {isActive && (
                      <TactileButton
                        variant={exocraftDriving ? 'bio' : 'primary'}
                        size="sm"
                        dataTip={MICROCOPY.tooltips.driveExocraft}
                        onClick={() => setExocraftDriving(!exocraftDriving)}
                      >
                        {exocraftDriving ? MICROCOPY.hangar.exitCraft : MICROCOPY.hangar.driveCraft}
                      </TactileButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: 6 MULTI-TOOL ARCHETYPES & ADJACENCY GRID */}
      {tab === 'tools' && activeTool && (
        <div className="space-y-3" data-testid="multitool-bench-panel">
          {/* Active Tool Bonuses */}
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Mining</div>
              <div className="font-numeric font-bold text-[var(--color-accent-solar)]">
                {toolBonuses.miningMult.toFixed(2)}×
              </div>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Visor Scan</div>
              <div className="font-numeric font-bold text-[var(--color-accent-cyan)]">
                {toolBonuses.scanBonusMult.toFixed(2)}×
              </div>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Plasma DPS</div>
              <div className="font-numeric font-bold text-[var(--color-ink-primary)]">
                {Math.round(toolBonuses.defenseDps)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-card)] p-2">
              <div className="text-[10px] text-[var(--color-ink-muted)]">Terraform</div>
              <div className="font-numeric font-bold text-[var(--color-accent-bio)]">
                {toolBonuses.terraformEfficiency.toFixed(2)}×
              </div>
            </div>
          </div>

          {/* Signal Extractor Quick Pulse */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-3 text-xs">
            <div>
              <div className="font-semibold text-[var(--color-ink-primary)]">
                {activeTool.name} ({activeTool.grade}-Class)
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">
                {lastPulseFinding
                  ? `Last cache: ${lastPulseFinding.label} (+${lastPulseFinding.rewardQty} ${lastPulseFinding.rewardMaterialId.replace(/_/g, ' ')})`
                  : 'Emit a Signal Extractor pulse to uncover buried tech capsules'}
              </div>
            </div>
            <TactileButton
              variant="bio"
              size="sm"
              data-testid="fire-signal-pulse-btn"
              dataTip={MICROCOPY.tooltips.signalPulse}
              onClick={() => fireSignalPulse()}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{MICROCOPY.hangar.pulseScan}</span>
            </TactileButton>
          </div>

          {/* Multi-Tool Adjacency Supercharge Grid */}
          <TechGridPanel
            gridCols={activeTool.gridCols}
            gridRows={activeTool.gridRows}
            slots={activeTool.slots}
            targetFilter="multitool"
            onSwap={swapToolSlots}
            onInstall={installToolModule}
          />

          {/* Owned Tools Switcher */}
          {multiTools.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {multiTools.map((t) => (
                <TactileButton
                  key={t.id}
                  variant={t.id === activeTool.id ? 'primary' : 'secondary'}
                  size="sm"
                  className="min-h-[34px] text-xs"
                  onClick={() => selectMultiTool(t.id)}
                >
                  {t.name}
                </TactileButton>
              ))}
            </div>
          )}

          {/* Forge Any of the 6 Archetypes */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
              Forge Multi-Tool archetype (6 specialized frames)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MULTI_TOOL_ARCHETYPE_LIST.map((arch) => (
                <div
                  key={arch.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-2.5"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: arch.accentHex }}
                      />
                      <span>{arch.name}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">{arch.tagline}</p>
                  </div>
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    className="min-h-[32px] text-[11px]"
                    onClick={() => craftMultiTool(arch.id, 'A')}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{MICROCOPY.hangar.craftTool} (A-Class)</span>
                  </TactileButton>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
