import {
  SIM_SIM_CORE_FAIRNESS_OFFER,
  type TransparentOfferCard,
  formatTransparentStoreOffer,
} from './ethicsComplianceGate';

/**
 * Play Billing Library hook (disabled in $0 offline core release; target 9.1.0+).
 * Any future optional cosmetic SKU passes strictly through the Phase 12
 * EU 7 Key Principles & Transparent Design gate before display.
 */
export const PLAY_BILLING_ENABLED = false;
export const PLAY_BILLING_TARGET_VERSION = '9.1.0';

export interface PlaySkuDescriptor {
  skuId: string;
  title: string;
  description: string;
  priceUsd: number;
  isCosmeticOnly: boolean;
}

export const PLAY_STORE_FUTURE_COSMETIC_SKUS: readonly PlaySkuDescriptor[] = [
  {
    skuId: 'simsim_supporter_horizon_paint',
    title: 'Horizon Telemetry Paint Set',
    description: 'Optional ship hull trim palette. Zero gameplay bonuses.',
    priceUsd: 0,
    isCosmeticOnly: true,
  },
];

export function isPlayBillingAvailable(): boolean {
  return PLAY_BILLING_ENABLED;
}

export function getPlayBillingStatus(): {
  enabled: boolean;
  targetLibraryVersion: string;
  corePriceDisplay: string;
  compliantCatalogReady: boolean;
} {
  const coreCard = formatTransparentStoreOffer(SIM_SIM_CORE_FAIRNESS_OFFER);
  return {
    enabled: PLAY_BILLING_ENABLED,
    targetLibraryVersion: PLAY_BILLING_TARGET_VERSION,
    corePriceDisplay: coreCard.priceDisplay,
    compliantCatalogReady: coreCard.compliantWithEu2026,
  };
}

export function preparePlayStoreOffer(sku: PlaySkuDescriptor): {
  billingEnabled: boolean;
  allowedToDisplay: boolean;
  card: TransparentOfferCard;
} {
  const card = formatTransparentStoreOffer({
    id: sku.skuId,
    title: sku.title,
    description: sku.description,
    realPriceUsd: sku.priceUsd,
    isCosmeticOnly: sku.isCosmeticOnly,
    oddsDisclosed: true,
    hasCountdownPressure: false,
    hasOddLotTrap: false,
    declinableLabel: 'No thanks',
    acceptLabel: sku.priceUsd === 0 ? 'Keep playing free' : 'View details',
  });

  return {
    billingEnabled: PLAY_BILLING_ENABLED,
    allowedToDisplay: PLAY_BILLING_ENABLED && card.compliantWithEu2026 && sku.isCosmeticOnly,
    card,
  };
}
