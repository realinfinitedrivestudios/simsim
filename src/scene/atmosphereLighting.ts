import * as THREE from 'three';
import type { LightingMood, WeatherState } from '../types/simContract';
import type { PlanetaryArchetype } from '../universe/archetypes';

export type ResolvedMoodId = 'daylight' | 'golden' | 'twilight';

export interface ResolvedLightingConfig {
  effectiveMood: ResolvedMoodId;
  fogHex: string;
  sunHex: string;
  hemiSky: string;
  hemiGround: string;
  rimHex: string;
  waterHex: string;
  fogDensity: number;
  keyIntensity: number;
  hemiIntensity: number;
  rimIntensity: number;
  sunPosition: [number, number, number];
  sunDir: THREE.Vector3;
  skyTurbidity: number;
  skyRayleigh: number;
  skyMieCoefficient: number;
  skyMieDirectionalG: number;
  starOpacity: number;
}

const SUN_AZIMUTH_RAD = THREE.MathUtils.degToRad(-128);

export function resolveEffectiveMood(
  requestedMood: LightingMood,
  archetypeId: string,
  weatherState: WeatherState,
): ResolvedMoodId {
  if (requestedMood !== 'auto') {
    return requestedMood;
  }
  if (weatherState === 'storm') {
    return 'twilight';
  }
  if (
    archetypeId === 'bioluminescent_jungle' ||
    archetypeId === 'crystal_reef' ||
    archetypeId === 'volcanic_obsidian'
  ) {
    return 'twilight';
  }
  if (archetypeId === 'red_dune_desert' || archetypeId === 'toxic_mycelium') {
    return 'golden';
  }
  return 'daylight';
}

export function resolveLightingMoodConfig(params: {
  requestedMood: LightingMood;
  archetype: PlanetaryArchetype;
  weatherState: WeatherState;
  hazardIntensity: number;
  activeShowcase: string;
}): ResolvedLightingConfig {
  const { requestedMood, archetype, weatherState, hazardIntensity, activeShowcase } = params;
  const atm = archetype.atmosphere;

  const effectiveMood = resolveEffectiveMood(requestedMood, archetype.id, weatherState);

  const stormFactor =
    weatherState === 'storm'
      ? Math.min(0.62, 0.32 + hazardIntensity * 0.3)
      : weatherState === 'gathering'
        ? 0.18
        : weatherState === 'clearing'
          ? 0.12
          : 0;

  let elevationDeg = 44;
  let skyTurbidity = 4.2;
  let skyRayleigh = 1.35;
  let skyMieCoefficient = 0.004;
  let skyMieDirectionalG = 0.78;
  let starOpacity = 0.38;

  const fogColor = new THREE.Color(atm.fogColor);
  const sunColor = new THREE.Color(atm.sunColor);
  const waterColor = new THREE.Color(atm.waterColor);
  let hemiSky = atm.hemiSky;
  let hemiGround = atm.hemiGround;
  let rimHex = atm.companionSunColor;
  let keyIntensity = 2.15;
  let hemiIntensity = 0.85;
  let rimIntensity = 0.56;

  if (effectiveMood === 'daylight') {
    elevationDeg = 46;
    skyTurbidity = 3.2;
    skyRayleigh = 1.05;
    skyMieCoefficient = 0.0035;
    starOpacity = 0.25;
    fogColor.lerp(new THREE.Color('#dbeafe'), 0.14);
    sunColor.lerp(new THREE.Color('#fffbeb'), 0.22);
    keyIntensity = 2.28;
    hemiIntensity = 0.92;
    rimIntensity = 0.54;
  } else if (effectiveMood === 'golden') {
    elevationDeg = 9.5;
    skyTurbidity = 8.4;
    skyRayleigh = 2.75;
    skyMieCoefficient = 0.0085;
    skyMieDirectionalG = 0.86;
    starOpacity = 0.52;
    fogColor.lerp(new THREE.Color('#fdba74'), 0.28);
    sunColor.set('#fbbf24');
    rimHex = '#fb7185';
    hemiSky = '#fde68a';
    hemiGround = '#451a03';
    keyIntensity = 2.1;
    hemiIntensity = 0.76;
    rimIntensity = 0.72;
  } else {
    // twilight
    elevationDeg = 2.2;
    skyTurbidity = 2.4;
    skyRayleigh = 3.6;
    skyMieCoefficient = 0.005;
    skyMieDirectionalG = 0.82;
    starOpacity = 0.94;
    fogColor.lerp(new THREE.Color('#131b3a'), 0.58);
    sunColor.set('#7dd3fc');
    rimHex = '#c084fc';
    hemiSky = '#818cf8';
    hemiGround = '#0f172a';
    waterColor.lerp(new THREE.Color('#0284c7'), 0.22);
    keyIntensity = 1.38;
    hemiIntensity = 0.68;
    rimIntensity = 0.88;
  }

  fogColor.lerp(new THREE.Color('#131b2c'), stormFactor);

  if (activeShowcase === 'blueprint_archipelago') {
    fogColor.lerp(new THREE.Color('#0c2340'), 0.72);
    sunColor.set('#bae6fd');
    rimHex = '#38bdf8';
    waterColor.set('#0284c7');
  } else if (activeShowcase === 'zen_sakura') {
    fogColor.lerp(new THREE.Color('#4a2040'), 0.68);
    sunColor.set('#fbcfe8');
    rimHex = '#f9a8d4';
    waterColor.set('#db2777');
  } else if (activeShowcase === 'orbital_neon') {
    fogColor.lerp(new THREE.Color('#170933'), 0.78);
    sunColor.set('#38bdf8');
    rimHex = '#e879f9';
    waterColor.set('#0891b2');
  }

  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, SUN_AZIMUTH_RAD).normalize();
  const sunPosDist = 62;

  const fogDensity =
    atm.fogDensity * (effectiveMood === 'golden' ? 1.12 : effectiveMood === 'twilight' ? 1.18 : 0.92) +
    (weatherState === 'storm'
      ? 0.0065 + hazardIntensity * 0.004
      : weatherState === 'gathering'
        ? 0.0028
        : 0);

  return {
    effectiveMood,
    fogHex: `#${fogColor.getHexString()}`,
    sunHex: `#${sunColor.getHexString()}`,
    hemiSky,
    hemiGround,
    rimHex,
    waterHex: `#${waterColor.getHexString()}`,
    fogDensity,
    keyIntensity: Math.max(0.85, keyIntensity * (1 - stormFactor * 0.5)),
    hemiIntensity: Math.max(0.48, hemiIntensity * (1 - stormFactor * 0.3)),
    rimIntensity,
    sunPosition: [
      Number((sunDir.x * sunPosDist).toFixed(2)),
      Number((sunDir.y * sunPosDist).toFixed(2)),
      Number((sunDir.z * sunPosDist).toFixed(2)),
    ],
    sunDir,
    skyTurbidity,
    skyRayleigh,
    skyMieCoefficient,
    skyMieDirectionalG,
    starOpacity,
  };
}
