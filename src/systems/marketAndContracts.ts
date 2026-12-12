import {
  getAllMaterials,
  getMaterialDef,
  normalizeMaterialId,
} from '../data/materialMatrix';
import type {
  DeliveryContract,
  LoanOfferTier,
  MarketEvent,
  MarketEventKind,
} from '../types/simContract';
import { createSeededRng } from '../universe/prng';

export const MARKET_EVENT_INTERVAL_MS = 4 * 60 * 1000; // Deterministic 4-minute event rotation
export const MARKET_MIN_MULT = 0.45;
export const MARKET_MAX_MULT = 2.2;
export const MARKET_FLOW_DECAY_RATE = 0.03; // 3% smooth mean-reversion every 10s
export const LOAN_MAX_REPAY_SHARE = 0.35; // Hard safety guard: never exceed 35% of positive gross Credits/min

export interface LoanOfferBlueprint {
  tier: 1 | 2 | 3;
  id: string;
  label: string;
  principal: number;
  interestRatePct: number;
  maxRepayShare: number;
  summary: string;
}

export const LOAN_OFFER_TIERS: readonly LoanOfferBlueprint[] = [
  {
    tier: 1,
    id: 'loan_tier_1',
    label: 'Outpost Micro-Loan',
    principal: 500,
    interestRatePct: 8,
    maxRepayShare: LOAN_MAX_REPAY_SHARE,
    summary: '500 Cr instant capital · 8% flat fee · <= 35% net cashflow cap',
  },
  {
    tier: 2,
    id: 'loan_tier_2',
    label: 'Industrial Expansion Line',
    principal: 5000,
    interestRatePct: 10,
    maxRepayShare: LOAN_MAX_REPAY_SHARE,
    summary: '5,000 Cr industrial funding · 10% flat fee · zero early payoff fee',
  },
  {
    tier: 3,
    id: 'loan_tier_3',
    label: 'Interstellar Bond',
    principal: 50000,
    interestRatePct: 12,
    maxRepayShare: LOAN_MAX_REPAY_SHARE,
    summary: '50,000 Cr megastructure bond · 12% flat fee · forgiven during deficit',
  },
] as const;

const TIER_BASE_MARKET_PRICES: Record<1 | 2 | 3 | 4 | 5 | 6, number> = {
  1: 12,
  2: 34,
  3: 92,
  4: 260,
  5: 780,
  6: 2200,
};

/**
 * Deterministic base credit value for any of the 120 materials in the matrix.
 */
export function getBaseMaterialMarketPrice(materialId: string): number {
  const canon = normalizeMaterialId(materialId);
  const def = getMaterialDef(canon);
  if (!def) return 20;
  const tierBase = TIER_BASE_MARKET_PRICES[def.tier];
  // Slight deterministic variance per material id so every material feels distinct
  let hash = 0;
  for (let i = 0; i < canon.length; i++) {
    hash = (hash * 31 + canon.charCodeAt(i)) % 997;
  }
  const spread = 0.88 + (hash / 997) * 0.28;
  return Math.max(5, Math.round(tierBase * spread));
}

/**
 * Exact Dynamic Supply & Demand Pricing Formula:
 * P_market = P_base * clamp(exp(-0.55 * r_flow), 0.45, 2.20)
 * Multiplied optionally by an active Galactic Market Event multiplier.
 */
export function computeMarketPrice(
  basePrice: number,
  flowRatio: number,
  eventMultiplier = 1.0,
): number {
  const safeBase = Math.max(0.01, basePrice);
  const rawElasticity = Math.exp(-0.55 * flowRatio);
  const clampedElasticity = Math.min(MARKET_MAX_MULT, Math.max(MARKET_MIN_MULT, rawElasticity));
  const rawPrice = safeBase * clampedElasticity * Math.max(0.25, eventMultiplier);
  return Number(rawPrice.toFixed(2));
}

export function getActiveEventMultiplierForMaterial(
  materialId: string,
  activeEvent: MarketEvent | null,
): number {
  if (!activeEvent) return 1.0;
  const canon = normalizeMaterialId(materialId);
  if (activeEvent.affectedMaterialIds.includes(canon)) {
    return activeEvent.priceMultiplier;
  }
  return 1.0;
}

export function getLiveMaterialMarketQuote(
  materialId: string,
  flowRatios: Record<string, number>,
  activeEvent: MarketEvent | null,
): {
  materialId: string;
  basePrice: number;
  flowRatio: number;
  eventMultiplier: number;
  marketPrice: number;
  ratioToBase: number;
} {
  const canon = normalizeMaterialId(materialId);
  const basePrice = getBaseMaterialMarketPrice(canon);
  const flowRatio = flowRatios[canon] ?? 0;
  const eventMultiplier = getActiveEventMultiplierForMaterial(canon, activeEvent);
  const marketPrice = computeMarketPrice(basePrice, flowRatio, eventMultiplier);
  return {
    materialId: canon,
    basePrice,
    flowRatio,
    eventMultiplier,
    marketPrice,
    ratioToBase: Number((marketPrice / basePrice).toFixed(2)),
  };
}

/**
 * Mean-reverts every tracked material's flow ratio smoothly by 3% toward 0.0
 * every 10 seconds so crashed or spiked markets recover naturally.
 */
export function decayMarketFlowRatios(
  flowRatios: Record<string, number>,
  steps = 1,
): Record<string, number> {
  const keys = Object.keys(flowRatios);
  if (keys.length === 0) return flowRatios;
  const factor = Math.pow(1 - MARKET_FLOW_DECAY_RATE, Math.max(1, steps));
  const next: Record<string, number> = {};
  for (const key of keys) {
    const val = flowRatios[key] ?? 0;
    const decayed = val * factor;
    if (Math.abs(decayed) >= 0.002) {
      next[key] = Number(decayed.toFixed(4));
    }
  }
  return next;
}

export interface MarketTradeResult {
  ok: boolean;
  reason?: string;
  unitPrice: number;
  totalCredits: number;
  profitPct: number | null;
  nextCredits: number;
  nextMaterials: Record<string, number>;
  nextFlowRatios: Record<string, number>;
  nextCostBasis: Record<string, number>;
}

/**
 * Buys `qty` units of a material at live P_market, shifting r_flow negative (rising price)
 * and updating weighted-average cost basis for buy-low/sell-high tracking.
 */
export function executeMarketBuy(
  materialId: string,
  qty: number,
  credits: number,
  materials: Record<string, number>,
  flowRatios: Record<string, number>,
  costBasis: Record<string, number>,
  activeEvent: MarketEvent | null,
): MarketTradeResult {
  const safeQty = Math.max(1, Math.floor(qty));
  const quote = getLiveMaterialMarketQuote(materialId, flowRatios, activeEvent);
  const totalCost = Math.ceil(quote.marketPrice * safeQty);

  if (credits < totalCost) {
    return {
      ok: false,
      reason: 'Not enough Credits',
      unitPrice: quote.marketPrice,
      totalCredits: totalCost,
      profitPct: null,
      nextCredits: credits,
      nextMaterials: materials,
      nextFlowRatios: flowRatios,
      nextCostBasis: costBasis,
    };
  }

  const canon = quote.materialId;
  const prevStock = Math.max(0, materials[canon] ?? 0);
  const prevBasis = costBasis[canon] ?? quote.marketPrice;
  const newStock = prevStock + safeQty;
  const weightedBasis =
    newStock > 0
      ? Number(((prevStock * prevBasis + safeQty * quote.marketPrice) / newStock).toFixed(2))
      : quote.marketPrice;

  // Buying tightens supply -> pushes r_flow negative (price climbs)
  const flowDelta = Math.min(0.65, safeQty * 0.022);
  const nextFlow = Math.max(-2, Math.min(2, Number((quote.flowRatio - flowDelta).toFixed(4))));

  return {
    ok: true,
    unitPrice: quote.marketPrice,
    totalCredits: totalCost,
    profitPct: null,
    nextCredits: Number((credits - totalCost).toFixed(2)),
    nextMaterials: {
      ...materials,
      [canon]: newStock,
    },
    nextFlowRatios: {
      ...flowRatios,
      [canon]: nextFlow,
    },
    nextCostBasis: {
      ...costBasis,
      [canon]: weightedBasis,
    },
  };
}

/**
 * Sells `qty` units of a material at live P_market (scaled by Quality policy bonus),
 * pushing r_flow positive (depressing price) and computing % profit over cost basis.
 */
export function executeMarketSell(
  materialId: string,
  qty: number,
  credits: number,
  materials: Record<string, number>,
  flowRatios: Record<string, number>,
  costBasis: Record<string, number>,
  activeEvent: MarketEvent | null,
  qualitySellMult = 1.0,
): MarketTradeResult {
  const canon = normalizeMaterialId(materialId);
  const owned = Math.floor(materials[canon] ?? 0);
  const safeQty = Math.min(owned, Math.max(1, Math.floor(qty)));

  if (safeQty <= 0 || owned <= 0) {
    return {
      ok: false,
      reason: 'None in stock',
      unitPrice: 0,
      totalCredits: 0,
      profitPct: null,
      nextCredits: credits,
      nextMaterials: materials,
      nextFlowRatios: flowRatios,
      nextCostBasis: costBasis,
    };
  }

  const quote = getLiveMaterialMarketQuote(canon, flowRatios, activeEvent);
  const effectiveUnit = Number((quote.marketPrice * Math.max(0.8, qualitySellMult)).toFixed(2));
  const totalPayout = Math.max(1, Math.floor(effectiveUnit * safeQty));

  const basis = costBasis[canon];
  const profitPct =
    basis && basis > 0
      ? Math.round(((effectiveUnit - basis) / basis) * 100)
      : null;

  // Selling floods supply -> pushes r_flow positive (price eases)
  const flowDelta = Math.min(0.65, safeQty * 0.022);
  const nextFlow = Math.max(-2, Math.min(2, Number((quote.flowRatio + flowDelta).toFixed(4))));

  const remainingStock = Math.max(0, (materials[canon] ?? 0) - safeQty);
  const nextCostBasis = { ...costBasis };
  if (remainingStock <= 0) {
    delete nextCostBasis[canon];
  }

  return {
    ok: true,
    unitPrice: effectiveUnit,
    totalCredits: totalPayout,
    profitPct,
    nextCredits: Number((credits + totalPayout).toFixed(2)),
    nextMaterials: {
      ...materials,
      [canon]: remainingStock,
    },
    nextFlowRatios: {
      ...flowRatios,
      [canon]: nextFlow,
    },
    nextCostBasis,
  };
}

interface MarketEventTemplate {
  kind: MarketEventKind;
  title: string;
  priceMultiplier: number;
  materials: string[];
}

const MARKET_EVENT_TEMPLATES: readonly MarketEventTemplate[] = [
  {
    kind: 'wholesale_dip',
    title: 'Wholesale Copper Dip — 0.55× buy price',
    priceMultiplier: 0.55,
    materials: ['copper', 'ferrite_dust', 'carbon', 'silicate_sand'],
  },
  {
    kind: 'shortage_surge',
    title: 'Orbital Chromatic Shortage — 1.85× sell payout',
    priceMultiplier: 1.85,
    materials: ['chromatic_metal', 'tempered_alloy', 'microprocessor', 'pure_ferrite'],
  },
  {
    kind: 'festival_boom',
    title: 'Frontier Festival Boom — 1.45× bio & crystal demand',
    priceMultiplier: 1.45,
    materials: ['bio_resin', 'amber_sap', 'crystal_lens', 'cryo_gel'],
  },
  {
    kind: 'storm_premium',
    title: 'Storm Crystal Premium — 1.90× high-energy payout',
    priceMultiplier: 1.9,
    materials: ['storm_crystal', 'plasma_core', 'ion_cell', 'quantum_conduit'],
  },
] as const;

export function createTriggeredMarketEvent(
  kind: MarketEventKind,
  nowMs: number,
): MarketEvent {
  const tpl =
    MARKET_EVENT_TEMPLATES.find((e) => e.kind === kind) ?? MARKET_EVENT_TEMPLATES[0]!;
  return {
    id: `evt-${tpl.kind}-${Math.floor(nowMs / 1000)}`,
    title: tpl.title,
    affectedMaterialIds: [...tpl.materials],
    priceMultiplier: tpl.priceMultiplier,
    endsAtMs: nowMs + MARKET_EVENT_INTERVAL_MS,
    kind: tpl.kind,
  };
}

/**
 * Deterministically rolls a Galactic Market Event for the current 4-minute epoch.
 * Strictly ZERO Math.random().
 */
export function rollSeededMarketEvent(
  worldSeed: string,
  nowMs: number,
): MarketEvent {
  const epoch = Math.floor(nowMs / MARKET_EVENT_INTERVAL_MS);
  const rng = createSeededRng(`market-event:${worldSeed}:${epoch}`);
  const idx = Math.floor(rng.next() * MARKET_EVENT_TEMPLATES.length);
  const tpl = MARKET_EVENT_TEMPLATES[idx] ?? MARKET_EVENT_TEMPLATES[0]!;
  return {
    id: `evt-${epoch}-${tpl.kind}`,
    title: tpl.title,
    affectedMaterialIds: [...tpl.materials],
    priceMultiplier: tpl.priceMultiplier,
    endsAtMs: (epoch + 1) * MARKET_EVENT_INTERVAL_MS,
    kind: tpl.kind,
  };
}

const CONTRACT_CLIENTS = [
  'Aurelia Orbital Guild',
  'Solstice Trade Consortium',
  'Meridian Science Directorate',
  'Vespera Frontier Relay',
  'Helios Civic Exchange',
  'Kepler Deep Freight',
] as const;

/**
 * Generates 3 deterministic Delivery Contracts matched to the player's current progression tier.
 */
export function generateSeededContracts(
  worldSeed: string,
  epoch: number,
  buildingCount: number,
  nowMs: number,
): DeliveryContract[] {
  const rng = createSeededRng(`contracts:${worldSeed}:${epoch}`);
  const allMaterials = getAllMaterials();
  const maxTier = buildingCount >= 20 ? 4 : buildingCount >= 10 ? 3 : 2;
  const eligible = allMaterials.filter((m) => m.tier <= maxTier);
  const pool = eligible.length > 0 ? eligible : allMaterials.slice(0, 24);

  const used = new Set<string>();
  const contracts: DeliveryContract[] = [];

  for (let i = 0; i < 3; i++) {
    let mat = pool[Math.floor(rng.next() * pool.length)] ?? pool[0]!;
    let tries = 0;
    while (used.has(mat.id) && tries < 10) {
      mat = pool[Math.floor(rng.next() * pool.length)] ?? pool[0]!;
      tries++;
    }
    used.add(mat.id);

    const qtyBase = mat.tier === 1 ? 14 : mat.tier === 2 ? 6 : mat.tier === 3 ? 3 : 2;
    const qtyRequired = qtyBase + Math.floor(rng.next() * qtyBase);
    const basePrice = getBaseMaterialMarketPrice(mat.id);
    const rewardCredits = Math.round(qtyRequired * basePrice * 1.45);
    const rewardBlueprints = Math.max(2, Math.round(mat.tier * 3 + qtyRequired * 0.35));
    const rewardLicenseSeals = mat.tier >= 3 ? 2 : 1;
    const client =
      CONTRACT_CLIENTS[Math.floor(rng.next() * CONTRACT_CLIENTS.length)] ??
      CONTRACT_CLIENTS[0];

    contracts.push({
      id: `ctr-${epoch}-${i}-${mat.id}`,
      clientName: client,
      materialId: mat.id,
      qtyRequired,
      qtyDelivered: 0,
      rewardCredits,
      rewardBlueprints,
      rewardLicenseSeals,
      expiresAtMs: nowMs + (12 + i * 6) * 60 * 1000,
      completed: false,
    });
  }

  return contracts;
}

export interface ContractDeliveryResult {
  ok: boolean;
  reason?: string;
  creditsEarned: number;
  blueprintsEarned: number;
  sealsEarned: number;
  nextContracts: DeliveryContract[];
  nextMaterials: Record<string, number>;
}

export function deliverContractUnits(
  contractId: string,
  contracts: readonly DeliveryContract[],
  materials: Record<string, number>,
  qualitySellMult = 1.0,
): ContractDeliveryResult {
  const target = contracts.find((c) => c.id === contractId);
  if (!target || target.completed) {
    return {
      ok: false,
      reason: 'Contract already completed',
      creditsEarned: 0,
      blueprintsEarned: 0,
      sealsEarned: 0,
      nextContracts: [...contracts],
      nextMaterials: materials,
    };
  }

  const canon = normalizeMaterialId(target.materialId);
  const needed = Math.max(0, target.qtyRequired - target.qtyDelivered);
  const owned = Math.floor(materials[canon] ?? 0);

  if (owned < needed) {
    return {
      ok: false,
      reason: `Need ${needed - owned} more ${getMaterialDef(canon)?.name ?? canon}`,
      creditsEarned: 0,
      blueprintsEarned: 0,
      sealsEarned: 0,
      nextContracts: [...contracts],
      nextMaterials: materials,
    };
  }

  const creditsEarned = Math.round(target.rewardCredits * Math.max(0.85, qualitySellMult));
  const blueprintsEarned = target.rewardBlueprints;
  const sealsEarned = target.rewardLicenseSeals;

  const nextMaterials = {
    ...materials,
    [canon]: Math.max(0, (materials[canon] ?? 0) - needed),
  };

  const nextContracts = contracts.map((c) =>
    c.id === contractId
      ? { ...c, qtyDelivered: c.qtyRequired, completed: true }
      : c,
  );

  return {
    ok: true,
    creditsEarned,
    blueprintsEarned,
    sealsEarned,
    nextContracts,
    nextMaterials,
  };
}

/**
 * Borrows a forgiving Frontier Loan (Tier 1, 2, or 3).
 * Maximum 1 active loan per tier at a time so players cannot over-leverage into confusion.
 */
export function borrowFrontierLoan(
  tier: 1 | 2 | 3,
  activeLoans: readonly LoanOfferTier[],
  credits: number,
): {
  ok: boolean;
  reason?: string;
  loan?: LoanOfferTier;
  nextLoans: LoanOfferTier[];
  nextCredits: number;
} {
  const existing = activeLoans.find((l) => l.tier === tier && l.remaining > 0.01);
  if (existing) {
    return {
      ok: false,
      reason: 'This credit line is already active',
      nextLoans: [...activeLoans],
      nextCredits: credits,
    };
  }

  const offer = LOAN_OFFER_TIERS.find((t) => t.tier === tier);
  if (!offer) {
    return {
      ok: false,
      reason: 'Unknown loan tier',
      nextLoans: [...activeLoans],
      nextCredits: credits,
    };
  }

  const totalRemaining = Number(
    (offer.principal * (1 + offer.interestRatePct / 100)).toFixed(2),
  );
  const loan: LoanOfferTier = {
    tier: offer.tier,
    id: `${offer.id}-${activeLoans.length + 1}`,
    label: offer.label,
    principal: offer.principal,
    remaining: totalRemaining,
    interestRatePct: offer.interestRatePct,
    maxRepayShare: offer.maxRepayShare,
  };

  return {
    ok: true,
    loan,
    nextLoans: [...activeLoans.filter((l) => l.remaining > 0.01), loan],
    nextCredits: Number((credits + offer.principal).toFixed(2)),
  };
}

/**
 * Forgiving automatic loan servicing:
 * Strictly capped at <= 35% of positive gross Credits/min and NEVER drives Credits negative.
 */
export function computeCappedLoanService(
  activeLoans: readonly LoanOfferTier[],
  grossPositiveCreditsPerMin: number,
  dtSec: number,
): {
  serviceCreditsPerMin: number;
  paidThisStep: number;
  nextLoans: LoanOfferTier[];
} {
  const liveLoans = activeLoans.filter((l) => l.remaining > 0.01);
  if (liveLoans.length === 0 || grossPositiveCreditsPerMin <= 0 || dtSec <= 0) {
    return {
      serviceCreditsPerMin: 0,
      paidThisStep: 0,
      nextLoans: liveLoans,
    };
  }

  const maxShare = Math.min(
    LOAN_MAX_REPAY_SHARE,
    ...liveLoans.map((l) => l.maxRepayShare),
  );
  // Target 18% baseline repayment per active loan, strictly clamped to <= 35% total
  const desiredShare = Math.min(maxShare, 0.18 * liveLoans.length);
  const serviceCreditsPerMin = Number(
    (grossPositiveCreditsPerMin * desiredShare).toFixed(2),
  );
  const budgetThisStep = (serviceCreditsPerMin / 60) * dtSec;

  let remainingBudget = budgetThisStep;
  let totalPaid = 0;
  const nextLoans: LoanOfferTier[] = [];

  for (const loan of liveLoans) {
    if (remainingBudget <= 0) {
      nextLoans.push(loan);
      continue;
    }
    const pay = Math.min(loan.remaining, remainingBudget);
    remainingBudget -= pay;
    totalPaid += pay;
    const rem = Number((loan.remaining - pay).toFixed(4));
    if (rem > 0.01) {
      nextLoans.push({ ...loan, remaining: rem });
    }
  }

  return {
    serviceCreditsPerMin,
    paidThisStep: Number(totalPaid.toFixed(4)),
    nextLoans,
  };
}

/**
 * Early lump-sum loan payoff with zero penalty.
 */
export function repayFrontierLoan(
  loanId: string,
  activeLoans: readonly LoanOfferTier[],
  credits: number,
  amount?: number,
): {
  ok: boolean;
  paid: number;
  cleared: boolean;
  nextLoans: LoanOfferTier[];
  nextCredits: number;
} {
  const target = activeLoans.find((l) => l.id === loanId);
  if (!target || target.remaining <= 0.01 || credits <= 0) {
    return {
      ok: false,
      paid: 0,
      cleared: false,
      nextLoans: activeLoans.filter((l) => l.remaining > 0.01),
      nextCredits: credits,
    };
  }

  const desired = amount !== undefined ? Math.min(target.remaining, amount) : target.remaining;
  const paid = Math.min(credits, desired);
  if (paid <= 0) {
    return {
      ok: false,
      paid: 0,
      cleared: false,
      nextLoans: activeLoans.filter((l) => l.remaining > 0.01),
      nextCredits: credits,
    };
  }

  const remainingAfter = Number(Math.max(0, target.remaining - paid).toFixed(2));
  const cleared = remainingAfter <= 0.01;
  const nextLoans = activeLoans
    .map((l) => (l.id === loanId ? { ...l, remaining: remainingAfter } : l))
    .filter((l) => l.remaining > 0.01);

  return {
    ok: true,
    paid: Number(paid.toFixed(2)),
    cleared,
    nextLoans,
    nextCredits: Number(Math.max(0, credits - paid).toFixed(2)),
  };
}
