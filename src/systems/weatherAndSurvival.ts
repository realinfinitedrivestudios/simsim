import type { PlacedBuilding, SurvivalState, WeatherState } from '../types/simContract';
import type { PlanetProfile, PlanetaryArchetype } from '../universe/archetypes';
import { createSeededRng } from '../universe/prng';

export interface WeatherRuntimeState {
  weatherState: WeatherState;
  weatherTimerSec: number;
  stormWarningSec: number;
  hazardIntensity: number;
  weatherCycleCount: number;
}

export interface WeatherAndSurvivalStepResult {
  nextWeather: WeatherRuntimeState;
  nextSurvival: SurvivalState;
  weatherChanged: boolean;
  emergencyRecalled: boolean;
}

const BASE_DURATIONS: Record<WeatherState, number> = {
  clear: 165,
  gathering: 24,
  storm: 48,
  clearing: 22,
};

const HAZARD_TIER_LEVEL: Record<PlanetaryArchetype['hazardTier'], number> = {
  Mild: 0,
  Moderate: 1,
  Severe: 2,
  Extreme: 3,
};

const STORM_INTENSITY_BY_TIER: Record<PlanetaryArchetype['hazardTier'], number> = {
  Mild: 0.25,
  Moderate: 0.52,
  Severe: 0.78,
  Extreme: 0.96,
};

/**
 * Deterministic 4-state Markov weather progression:
 * clear -> gathering (early storm warning) -> storm -> clearing -> clear
 * Strictly seeded via xoshiro128** — zero Math.random().
 */
export function advanceWeatherState(
  current: WeatherRuntimeState,
  profile: PlanetProfile,
  fixedDt: number,
): { next: WeatherRuntimeState; changed: boolean } {
  const tierLabel = profile.archetype.hazardTier;
  const hazardLevel = HAZARD_TIER_LEVEL[tierLabel];
  let weatherState = current.weatherState;
  let weatherTimerSec = Math.max(0, current.weatherTimerSec - fixedDt);
  let weatherCycleCount = current.weatherCycleCount;
  let changed = false;

  if (weatherTimerSec <= 0) {
    const rng = createSeededRng(
      `${profile.portalCode}:weather:${weatherCycleCount}:${weatherState}`,
    );
    const jitter = 0.82 + rng.next() * 0.36;

    if (weatherState === 'clear') {
      weatherState = 'gathering';
      weatherTimerSec = BASE_DURATIONS.gathering * jitter;
    } else if (weatherState === 'gathering') {
      weatherState = 'storm';
      const harshnessScale = 0.85 + hazardLevel * 0.14;
      weatherTimerSec = BASE_DURATIONS.storm * jitter * harshnessScale;
    } else if (weatherState === 'storm') {
      weatherState = 'clearing';
      weatherTimerSec = BASE_DURATIONS.clearing * jitter;
    } else {
      weatherState = 'clear';
      weatherCycleCount += 1;
      const clearScale = Math.max(0.55, 1.15 - hazardLevel * 0.16);
      weatherTimerSec = BASE_DURATIONS.clear * jitter * clearScale;
    }
    changed = true;
  }

  let stormWarningSec = 0;
  let hazardIntensity = 0;
  const peakIntensity = STORM_INTENSITY_BY_TIER[tierLabel];

  if (weatherState === 'clear') {
    stormWarningSec = 0;
    hazardIntensity = hazardLevel >= 2 ? 0.08 * (hazardLevel - 1) : 0;
  } else if (weatherState === 'gathering') {
    stormWarningSec = Math.ceil(weatherTimerSec);
    const progress = 1 - Math.min(1, weatherTimerSec / BASE_DURATIONS.gathering);
    hazardIntensity = peakIntensity * 0.35 * progress;
  } else if (weatherState === 'storm') {
    stormWarningSec = 0;
    hazardIntensity = peakIntensity;
  } else {
    stormWarningSec = 0;
    const remainRatio = Math.min(1, weatherTimerSec / BASE_DURATIONS.clearing);
    hazardIntensity = peakIntensity * 0.45 * remainRatio;
  }

  return {
    changed,
    next: {
      weatherState,
      weatherTimerSec: Number(weatherTimerSec.toFixed(3)),
      stormWarningSec,
      hazardIntensity: Number(hazardIntensity.toFixed(3)),
      weatherCycleCount,
    },
  };
}

/**
 * Checks whether a world coordinate (x, z) lies inside any powered habitat aura on the active world.
 * Base radii: command_spire = 12m (6 tiles), bio_dome = 14m (7 tiles), scaled by biome auraRadiusMult.
 */
export function isPositionInSafeHabitat(
  worldX: number,
  worldZ: number,
  buildings: readonly PlacedBuilding[],
  activePortalCode: string,
  powerEfficiency: number,
  auraRadiusMult: number,
): boolean {
  if (powerEfficiency < 0.36) return false;
  for (const b of buildings) {
    if (b.worldCode !== activePortalCode) continue;
    let baseRadius = 0;
    if (b.type === 'command_spire') baseRadius = 12 + (b.level - 1) * 1.5;
    else if (b.type === 'bio_dome') baseRadius = 14 + (b.level - 1) * 2.0;
    if (baseRadius <= 0) continue;

    const effectiveRadius = baseRadius * auraRadiusMult;
    if (Math.hypot(worldX - b.x, worldZ - b.z) <= effectiveRadius) {
      return true;
    }
  }
  return false;
}

/**
 * Steps survival gauges in lockstep with the 60 Hz simulation clock.
 * Calm emergency recall at hazardShield <= 0 restores 40% shield & returns focus safely (zero permadeath).
 */
export function advanceWeatherAndSurvival(
  weather: WeatherRuntimeState,
  survival: SurvivalState,
  profile: PlanetProfile,
  buildings: readonly PlacedBuilding[],
  focusWorldX: number,
  focusWorldZ: number,
  powerEfficiency: number,
  fixedDt: number,
): WeatherAndSurvivalStepResult {
  const weatherStep = advanceWeatherState(weather, profile, fixedDt);
  const nextWeather = weatherStep.next;

  const inSafeHabitat = isPositionInSafeHabitat(
    focusWorldX,
    focusWorldZ,
    buildings,
    profile.portalCode,
    powerEfficiency,
    profile.archetype.modifiers.auraRadiusMult,
  );

  let lifeSupport = survival.lifeSupport;
  let hazardShield = survival.hazardShield;
  let terraCharge = survival.terraCharge;
  let emergencyRecalled = false;

  const hazardLevel = HAZARD_TIER_LEVEL[profile.archetype.hazardTier];
  const drainMult = profile.archetype.modifiers.hazardDrainMult;

  const terraRegen = inSafeHabitat ? 5.2 : 2.1;
  terraCharge = Math.min(100, terraCharge + terraRegen * fixedDt);

  if (inSafeHabitat) {
    lifeSupport = Math.min(100, lifeSupport + 7.5 * fixedDt);
    hazardShield = Math.min(100, hazardShield + 9.0 * fixedDt);
  } else {
    const ambientDrain = (0.25 + hazardLevel * 0.12) * drainMult;
    lifeSupport = Math.max(12, lifeSupport - ambientDrain * fixedDt);

    if (nextWeather.weatherState === 'storm') {
      const stormDrain = (4.2 + nextWeather.hazardIntensity * 7.5) * drainMult;
      hazardShield = Math.max(0, hazardShield - stormDrain * fixedDt);
    } else if (nextWeather.weatherState === 'gathering') {
      hazardShield = Math.max(0, hazardShield - 0.65 * drainMult * fixedDt);
    } else {
      hazardShield = Math.min(100, hazardShield + 1.8 * fixedDt);
    }
  }

  // Zero-punishment calm emergency recall when hazard shield depletes outdoors
  if (!inSafeHabitat && hazardShield <= 0) {
    hazardShield = 40;
    lifeSupport = Math.max(lifeSupport, 65);
    emergencyRecalled = true;
  }

  return {
    nextWeather,
    nextSurvival: {
      lifeSupport: Number(lifeSupport.toFixed(2)),
      hazardShield: Number(hazardShield.toFixed(2)),
      terraCharge: Number(terraCharge.toFixed(2)),
      inSafeHabitat: emergencyRecalled ? true : inSafeHabitat,
    },
    weatherChanged: weatherStep.changed,
    emergencyRecalled,
  };
}
