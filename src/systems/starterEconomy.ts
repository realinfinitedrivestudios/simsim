/**
 * Backward-compatible facade preserving starter economy signatures while delegating
 * to the full Phase 6 4-layer macroeconomic engine (`economyEngine.ts`) and core `economy.ts`.
 */
export * from './economy';
export {
  BASE_OFFLINE_CAP_SEC,
  LIGHTHOUSE_OFFLINE_CAP_SEC,
  computeBandwidthEfficiency,
  computeColonyResonanceLevel,
  computeEffectiveCopyCount,
  computeMilestoneSpeedMult,
  computePolicyMultipliers,
  computePowerEfficiency,
  computeThermalEfficiency,
  computeUnlockedOfflineCapSec,
  evaluateMacroEconomy,
  stepMacroEconomyTick,
} from './economyEngine';
