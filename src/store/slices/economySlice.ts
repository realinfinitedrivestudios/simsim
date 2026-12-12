import { getMaterialDef, normalizeMaterialId } from '../../data/materialMatrix';
import { MICROCOPY } from '../../data/microcopy';
import { computeVaultEconomyMultiplier } from '../../services/craftGrader';
import { triggerHaptic } from '../../services/nativeBridge';
import { simBus } from '../../services/simBus';
import {
  INITIAL_RESOURCES,
  type ColonyRatesSnapshot,
  type ResourceBag,
  addResources,
  computeColonyRates,
  toDecimal,
} from '../../systems/economy';
import {
  BASE_OFFLINE_CAP_SEC,
  SPECIALIST_ROLES,
  type MacroEconomySnapshot,
  computePolicyMultipliers,
  createRecruitedSpecialist,
  evaluateMacroEconomy,
} from '../../systems/economyEngine';
import {
  borrowFrontierLoan,
  createTriggeredMarketEvent,
  deliverContractUnits,
  executeMarketBuy,
  executeMarketSell,
  generateSeededContracts,
  repayFrontierLoan,
  rollSeededMarketEvent,
} from '../../systems/marketAndContracts';
import type {
  AutomatorRules,
  DeliveryContract,
  LoanOfferTier,
  MacroPolicies,
  MarketEvent,
  MarketEventKind,
  OfflineReceipt,
  ResourceId,
  Specialist,
  SpecialistRole,
  StaggeredGoalsProgress,
  StarportTradeRoute,
  WorldEconomyCacheEntry,
} from '../../types/simContract';
import {
  STARTER_PORTAL_CODE,
  createDefaultMacroEconomyState,
  createDefaultSprintState,
  createStarterMultiTool,
  createStarterStarship,
} from '../../types/simContract';
import { resolvePlanetProfile } from '../../universe/archetypes';
import { createStarterMaterialStock } from '../../data/materialMatrix';
import { createStarterBuildings } from './worldSlice';
import type { SliceCreator } from '../storeTypes';

export interface EconomySlice {
  resources: ResourceBag;
  totalHarvested: ResourceBag;
  rates: ColonyRatesSnapshot;
  totalPlaySeconds: number;
  offlineReceipt: OfflineReceipt | null;

  // Phase 6 macroeconomic state
  credits: number;
  blueprints: number;
  licenseSeals: number;
  policies: MacroPolicies;
  specialists: Specialist[];
  starportRoutes: StarportTradeRoute[];
  activeContracts: DeliveryContract[];
  activeMarketEvent: MarketEvent | null;
  marketFlowRatios: Record<string, number>;
  marketCostBasis: Record<string, number>;
  activeLoans: LoanOfferTier[];
  cityHappiness: number;
  bottleneckIds: string[];
  bottleneckReasons: Record<string, string>;
  worldEconomyCache: Record<string, WorldEconomyCacheEntry>;
  staggeredGoals: StaggeredGoalsProgress;
  automatorEnabled: boolean;
  automatorRules: AutomatorRules;
  unlockedOfflineCapSec: number;
  overheatTestBonusHeat: number;
  lastProfitPulseAt: number;
  macroSnapshot: MacroEconomySnapshot;

  // Phase 1–5 actions
  recomputeRates: () => void;
  harvestFieldNode: (resource: ResourceId, amount: number, materialLabel: string) => void;
  collectOfflineReceipt: () => void;
  dismissOfflineReceipt: () => void;

  // Phase 6 actions
  setPolicy: (partial: Partial<MacroPolicies>) => void;
  toggleAutomator: (enabled?: boolean) => void;
  toggleAutomatorRule: (rule: keyof AutomatorRules) => void;
  hireSpecialist: (role: SpecialistRole) => boolean;
  trainSpecialist: (specialistId: string) => boolean;
  assignSpecialist: (specialistId: string, buildingId: string | null) => void;
  createStarportRoute: (
    fromWorldCode: string,
    toWorldCode: string,
    materialId: string,
    unitsPerMin: number,
    assignedShipId: string | null,
  ) => boolean;
  toggleStarportRoute: (routeId: string) => void;
  removeStarportRoute: (routeId: string) => void;
  buyMarketMaterial: (materialId: string, qty: number) => boolean;
  sellMarketMaterial: (materialId: string, qty: number) => boolean;
  deliverContract: (contractId: string) => boolean;
  borrowLoan: (tier: 1 | 2 | 3) => boolean;
  repayLoan: (loanId: string, amount?: number) => boolean;
  triggerMarketEvent: (kind: MarketEventKind) => void;
  grantCredits: (amount: number) => void;
  advanceContracts: () => void;
  setOverheatTestBonusHeat: (bonusHeat: number) => void;
}

const STARTER_PROFILE = resolvePlanetProfile(STARTER_PORTAL_CODE);
const STARTER_BUILDINGS = createStarterBuildings(STARTER_PORTAL_CODE);
const STARTER_SPRINT = createDefaultSprintState(1);
const STARTER_MACRO_DEFAULTS = createDefaultMacroEconomyState();
const INITIAL_NOW = Date.now();

const INITIAL_RATES = computeColonyRates(
  STARTER_BUILDINGS,
  {},
  STARTER_SPRINT,
  {
    activePortalCode: STARTER_PORTAL_CODE,
    modifiers: STARTER_PROFILE.archetype.modifiers,
    weatherState: 'clear',
    carvedCanalCount: 0,
    completedPlanetFaunaCount: 0,
  },
);

const INITIAL_CONTRACTS = generateSeededContracts(
  STARTER_PORTAL_CODE,
  1,
  STARTER_BUILDINGS.length,
  INITIAL_NOW,
);

const INITIAL_MARKET_EVENT = rollSeededMarketEvent(STARTER_PORTAL_CODE, INITIAL_NOW);

const INITIAL_MACRO_SNAPSHOT = evaluateMacroEconomy({
  buildings: STARTER_BUILDINGS,
  activePortalCode: STARTER_PORTAL_CODE,
  materials: createStarterMaterialStock(),
  policies: STARTER_MACRO_DEFAULTS.policies,
  specialists: STARTER_MACRO_DEFAULTS.specialists,
  starportRoutes: [],
  starships: [createStarterStarship()],
  activeLoans: [],
  worldEconomyCache: {},
  metaUpgradeLevels: {},
  sprint: STARTER_SPRINT,
  modifiers: STARTER_PROFILE.archetype.modifiers,
  weatherState: 'clear',
  carvedCanalCount: 0,
  completedPlanetFaunaCount: 0,
  achievementsUnlockedCount: 0,
});

// Touch createStarterMultiTool so tree-shaking doesn't complain if needed
void createStarterMultiTool;

export const createEconomySlice: SliceCreator<EconomySlice> = (set, get) => ({
  resources: { ...INITIAL_RESOURCES },
  totalHarvested: {
    regolith: '95',
    alloy: '14',
    energy: '45',
    biogel: '6',
    starlight: '0',
  },
  rates: INITIAL_RATES,
  totalPlaySeconds: 0,
  offlineReceipt: null,

  credits: STARTER_MACRO_DEFAULTS.credits,
  blueprints: STARTER_MACRO_DEFAULTS.blueprints,
  licenseSeals: STARTER_MACRO_DEFAULTS.licenseSeals,
  policies: { ...STARTER_MACRO_DEFAULTS.policies },
  specialists: STARTER_MACRO_DEFAULTS.specialists.map((sp) => ({ ...sp })),
  starportRoutes: [],
  activeContracts: INITIAL_CONTRACTS,
  activeMarketEvent: INITIAL_MARKET_EVENT,
  marketFlowRatios: {},
  marketCostBasis: {},
  activeLoans: [],
  cityHappiness: INITIAL_MACRO_SNAPSHOT.cityHappiness,
  bottleneckIds: INITIAL_MACRO_SNAPSHOT.bottleneckIds,
  bottleneckReasons: INITIAL_MACRO_SNAPSHOT.bottleneckReasons,
  worldEconomyCache: {
    [STARTER_PORTAL_CODE]: INITIAL_MACRO_SNAPSHOT.activeWorldCacheEntry,
  },
  staggeredGoals: { shortDone: 0, mediumDone: 0, longDone: 0 },
  automatorEnabled: false,
  automatorRules: { ...STARTER_MACRO_DEFAULTS.automatorRules },
  unlockedOfflineCapSec: BASE_OFFLINE_CAP_SEC,
  overheatTestBonusHeat: 0,
  lastProfitPulseAt: 0,
  macroSnapshot: INITIAL_MACRO_SNAPSHOT,

  recomputeRates: () => {
    const s = get();
    const profile = resolvePlanetProfile(s.world.activePortalCode);
    const vaultMult = computeVaultEconomyMultiplier(s.meta.vaultAssets).multiplier;
    const rates = computeColonyRates(
      s.world.buildings,
      s.meta.metaUpgradeLevels,
      s.sprint.sprint,
      {
        activePortalCode: s.world.activePortalCode,
        modifiers: profile.archetype.modifiers,
        weatherState: s.world.weatherState,
        carvedCanalCount: s.world.carvedCanalCount,
        completedPlanetFaunaCount: s.meta.completedPlanetFaunaBonus.length,
        vaultEconomyMult: vaultMult,
      },
    );

    const macroSnapshot = evaluateMacroEconomy({
      buildings: s.world.buildings,
      activePortalCode: s.world.activePortalCode,
      materials: s.crafting.materials,
      policies: s.economy.policies,
      specialists: s.economy.specialists,
      starportRoutes: s.economy.starportRoutes,
      starships: s.fleet.starships,
      activeLoans: s.economy.activeLoans,
      worldEconomyCache: s.economy.worldEconomyCache,
      metaUpgradeLevels: s.meta.metaUpgradeLevels,
      sprint: s.sprint.sprint,
      modifiers: profile.archetype.modifiers,
      weatherState: s.world.weatherState,
      carvedCanalCount: s.world.carvedCanalCount,
      completedPlanetFaunaCount: s.meta.completedPlanetFaunaBonus.length,
      achievementsUnlockedCount: s.meta.sprintsCompleted + s.meta.completedPlanetFaunaBonus.length,
      overheatTestBonusHeat: s.economy.overheatTestBonusHeat,
      vaultEconomyMult: vaultMult,
    });

    const nextCache: Record<string, WorldEconomyCacheEntry> = {
      ...s.economy.worldEconomyCache,
      [s.world.activePortalCode]: macroSnapshot.activeWorldCacheEntry,
    };

    set((state) => ({
      economy: {
        ...state.economy,
        rates,
        macroSnapshot,
        cityHappiness: macroSnapshot.cityHappiness,
        bottleneckIds: macroSnapshot.bottleneckIds,
        bottleneckReasons: macroSnapshot.bottleneckReasons,
        worldEconomyCache: nextCache,
        unlockedOfflineCapSec: macroSnapshot.unlockedOfflineCapSec,
      },
    }));
  },

  harvestFieldNode: (resource, amount, materialLabel) => {
    const gains: Partial<Record<ResourceId, number>> = {
      [resource]: amount,
      energy: 4,
    };
    set((state) => ({
      economy: {
        ...state.economy,
        resources: addResources(state.economy.resources, gains),
        totalHarvested: addResources(state.economy.totalHarvested, gains),
      },
    }));
    const focus = get().world.cameraFocusWorld;
    simBus.emit('FLOATING_POP', {
      kind: resource,
      amountText: `+${amount}`,
      x: focus.x,
      y: 1.6,
      z: focus.z,
    });
    simBus.emit('audio:cue', { kind: 'mine_hit' });
    triggerHaptic('confirm');
    get().ui.pushToast(`+${amount} ${materialLabel}`, 'success');
  },

  collectOfflineReceipt: () => {
    const receipt = get().economy.offlineReceipt;
    if (!receipt) return;
    const gainsNumeric: Partial<Record<ResourceId, number>> = {};
    for (const [key, val] of Object.entries(receipt.gains)) {
      if (val) gainsNumeric[key as ResourceId] = toDecimal(val).toNumber();
    }
    const extraCredits = receipt.creditsGain ?? 0;
    const extraBlueprints = receipt.blueprintsGain ?? 0;
    set((state) => ({
      economy: {
        ...state.economy,
        resources: addResources(state.economy.resources, gainsNumeric),
        totalHarvested: addResources(state.economy.totalHarvested, gainsNumeric),
        credits: Number((state.economy.credits + extraCredits).toFixed(2)),
        blueprints: Number((state.economy.blueprints + extraBlueprints).toFixed(2)),
        offlineReceipt: null,
      },
    }));
  },

  dismissOfflineReceipt: () => {
    set((state) => ({
      economy: {
        ...state.economy,
        offlineReceipt: null,
      },
    }));
  },

  setPolicy: (partial) => {
    set((state) => ({
      economy: {
        ...state.economy,
        policies: {
          overclockRatio: Math.max(
            -1,
            Math.min(1, partial.overclockRatio ?? state.economy.policies.overclockRatio),
          ),
          rdReinvestPct: Math.max(
            0,
            Math.min(0.5, partial.rdReinvestPct ?? state.economy.policies.rdReinvestPct),
          ),
          qualityVsRush: Math.max(
            -1,
            Math.min(1, partial.qualityVsRush ?? state.economy.policies.qualityVsRush),
          ),
        },
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('scene:invalidate');
  },

  toggleAutomator: (enabled) => {
    set((state) => ({
      economy: {
        ...state.economy,
        automatorEnabled: enabled ?? !state.economy.automatorEnabled,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  toggleAutomatorRule: (rule) => {
    set((state) => ({
      economy: {
        ...state.economy,
        automatorRules: {
          ...state.economy.automatorRules,
          [rule]: !state.economy.automatorRules[rule],
        },
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
  },

  hireSpecialist: (role) => {
    const s = get();
    const roleInfo = SPECIALIST_ROLES[role];
    if (s.economy.credits < roleInfo.hireCostCredits) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(MICROCOPY.notices.notEnoughCredits, 'warning');
      return false;
    }

    const spec = createRecruitedSpecialist(
      role,
      s.economy.specialists.length,
      s.world.activePortalCode,
    );
    set((state) => ({
      economy: {
        ...state.economy,
        credits: Number((state.economy.credits - roleInfo.hireCostCredits).toFixed(2)),
        specialists: [...state.economy.specialists, spec],
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    triggerHaptic('confirm');
    s.ui.pushToast(`${spec.name} joined as ${roleInfo.label}`, 'success');
    return true;
  },

  trainSpecialist: (specialistId) => {
    const s = get();
    const spec = s.economy.specialists.find((sp) => sp.id === specialistId);
    if (!spec || spec.level >= 100) return false;
    const cost = Math.round(70 * Math.pow(1.25, spec.level - 1));
    if (s.economy.credits < cost) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(MICROCOPY.notices.notEnoughCredits, 'warning');
      return false;
    }
    set((state) => ({
      economy: {
        ...state.economy,
        credits: Number((state.economy.credits - cost).toFixed(2)),
        specialists: state.economy.specialists.map((sp) =>
          sp.id === specialistId
            ? { ...sp, level: Math.min(100, sp.level + 1), xp: sp.xp + 100 }
            : sp,
        ),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    return true;
  },

  assignSpecialist: (specialistId, buildingId) => {
    set((state) => ({
      economy: {
        ...state.economy,
        specialists: state.economy.specialists.map((sp) => {
          if (sp.id === specialistId) {
            return { ...sp, assignedBuildingId: buildingId };
          }
          if (buildingId && sp.assignedBuildingId === buildingId) {
            return { ...sp, assignedBuildingId: null };
          }
          return sp;
        }),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
  },

  createStarportRoute: (fromWorldCode, toWorldCode, materialId, unitsPerMin, assignedShipId) => {
    const s = get();
    const canon = normalizeMaterialId(materialId);
    const route: StarportTradeRoute = {
      id: `route-${Date.now()}-${s.economy.starportRoutes.length + 1}`,
      fromWorldCode,
      toWorldCode,
      materialId: canon,
      unitsPerMin: Math.max(2, Math.min(60, Math.round(unitsPerMin))),
      assignedShipId,
      active: true,
    };
    set((state) => ({
      economy: {
        ...state.economy,
        starportRoutes: [route, ...state.economy.starportRoutes],
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'craft' });
    s.ui.pushToast(
      `Trade route opened for ${getMaterialDef(canon)?.name ?? canon}`,
      'success',
    );
    return true;
  },

  toggleStarportRoute: (routeId) => {
    set((state) => ({
      economy: {
        ...state.economy,
        starportRoutes: state.economy.starportRoutes.map((r) =>
          r.id === routeId ? { ...r, active: !r.active } : r,
        ),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
  },

  removeStarportRoute: (routeId) => {
    set((state) => ({
      economy: {
        ...state.economy,
        starportRoutes: state.economy.starportRoutes.filter((r) => r.id !== routeId),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
  },

  buyMarketMaterial: (materialId, qty) => {
    const s = get();
    const res = executeMarketBuy(
      materialId,
      qty,
      s.economy.credits,
      s.crafting.materials,
      s.economy.marketFlowRatios,
      s.economy.marketCostBasis,
      s.economy.activeMarketEvent,
    );
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(res.reason ?? MICROCOPY.notices.notEnoughCredits, 'warning');
      return false;
    }

    set((state) => ({
      economy: {
        ...state.economy,
        credits: res.nextCredits,
        marketFlowRatios: res.nextFlowRatios,
        marketCostBasis: res.nextCostBasis,
      },
      crafting: {
        ...state.crafting,
        materials: res.nextMaterials,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'click' });
    const name = getMaterialDef(materialId)?.name ?? materialId;
    s.ui.pushToast(`Bought ${qty}× ${name} for ${res.totalCredits} Cr`, 'success');
    return true;
  },

  sellMarketMaterial: (materialId, qty) => {
    const s = get();
    const policyMults = computePolicyMultipliers(s.economy.policies);
    const res = executeMarketSell(
      materialId,
      qty,
      s.economy.credits,
      s.crafting.materials,
      s.economy.marketFlowRatios,
      s.economy.marketCostBasis,
      s.economy.activeMarketEvent,
      policyMults.qualitySellMult,
    );
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(res.reason ?? 'Nothing to sell', 'warning');
      return false;
    }

    set((state) => ({
      economy: {
        ...state.economy,
        credits: res.nextCredits,
        marketFlowRatios: res.nextFlowRatios,
        marketCostBasis: res.nextCostBasis,
        lastProfitPulseAt: Date.now(),
      },
      crafting: {
        ...state.crafting,
        materials: res.nextMaterials,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    const name = getMaterialDef(materialId)?.name ?? materialId;
    const profitTag =
      res.profitPct !== null && res.profitPct > 0
        ? ` (+${res.profitPct}% profit)`
        : '';
    s.ui.pushToast(`Sold ${name} for +${res.totalCredits} Cr${profitTag}`, 'success');
    return true;
  },

  deliverContract: (contractId) => {
    const s = get();
    const policyMults = computePolicyMultipliers(s.economy.policies);
    const res = deliverContractUnits(
      contractId,
      s.economy.activeContracts,
      s.crafting.materials,
      policyMults.qualitySellMult,
    );
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(res.reason ?? 'Need more materials', 'warning');
      return false;
    }

    set((state) => ({
      economy: {
        ...state.economy,
        credits: Number((state.economy.credits + res.creditsEarned).toFixed(2)),
        blueprints: Number((state.economy.blueprints + res.blueprintsEarned).toFixed(2)),
        licenseSeals: state.economy.licenseSeals + res.sealsEarned,
        activeContracts: res.nextContracts,
        staggeredGoals: {
          ...state.economy.staggeredGoals,
          shortDone: state.economy.staggeredGoals.shortDone + 1,
        },
        lastProfitPulseAt: Date.now(),
      },
      crafting: {
        ...state.crafting,
        materials: res.nextMaterials,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'sprint_win' });
    triggerHaptic('confirm');
    s.ui.pushToast(
      `Contract delivered: +${res.creditsEarned} Cr · +${res.blueprintsEarned} BP`,
      'success',
    );
    return true;
  },

  borrowLoan: (tier) => {
    const s = get();
    const res = borrowFrontierLoan(tier, s.economy.activeLoans, s.economy.credits);
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(res.reason ?? 'Loan unavailable', 'warning');
      return false;
    }
    set((state) => ({
      economy: {
        ...state.economy,
        credits: res.nextCredits,
        activeLoans: res.nextLoans,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'craft' });
    s.ui.pushToast(`+${res.loan?.principal.toLocaleString()} Cr credited`, 'success');
    return true;
  },

  repayLoan: (loanId, amount) => {
    const s = get();
    const res = repayFrontierLoan(loanId, s.economy.activeLoans, s.economy.credits, amount);
    if (!res.ok) {
      simBus.emit('audio:cue', { kind: 'error' });
      s.ui.pushToast(MICROCOPY.notices.notEnoughCredits, 'warning');
      return false;
    }
    set((state) => ({
      economy: {
        ...state.economy,
        credits: res.nextCredits,
        activeLoans: res.nextLoans,
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('audio:cue', { kind: 'upgrade' });
    s.ui.pushToast(
      res.cleared ? 'Frontier loan paid off in full' : `Paid ${Math.round(res.paid)} Cr toward loan`,
      'success',
    );
    return true;
  },

  triggerMarketEvent: (kind) => {
    const evt = createTriggeredMarketEvent(kind, Date.now());
    set((state) => ({
      economy: {
        ...state.economy,
        activeMarketEvent: evt,
      },
    }));
    simBus.emit('audio:cue', { kind: 'pulse_scan' });
    get().ui.pushToast(evt.title, 'success');
  },

  grantCredits: (amount) => {
    const safe = Math.max(0, amount);
    set((state) => ({
      economy: {
        ...state.economy,
        credits: Number((state.economy.credits + safe).toFixed(2)),
      },
    }));
    simBus.emit('audio:cue', { kind: 'upgrade' });
    get().ui.pushToast(`+${Math.round(safe).toLocaleString()} Credits granted`, 'success');
  },

  advanceContracts: () => {
    const s = get();
    const nextEpoch = Math.floor(Date.now() / 1000) + s.economy.staggeredGoals.shortDone + 7;
    const fresh = generateSeededContracts(
      s.world.activePortalCode,
      nextEpoch,
      s.world.buildings.length,
      Date.now(),
    );
    set((state) => ({
      economy: {
        ...state.economy,
        activeContracts: fresh,
      },
    }));
    simBus.emit('audio:cue', { kind: 'click' });
    s.ui.pushToast('3 fresh delivery contracts posted', 'success');
  },

  setOverheatTestBonusHeat: (bonusHeat) => {
    set((state) => ({
      economy: {
        ...state.economy,
        overheatTestBonusHeat: Math.max(0, bonusHeat),
      },
    }));
    get().economy.recomputeRates();
    simBus.emit('scene:invalidate');
  },
});
