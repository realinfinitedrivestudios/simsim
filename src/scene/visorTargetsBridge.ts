import type {
  BioVoiceDna,
  DiscoveryCategory,
  ResourceId,
} from '../types/simContract';
import type { CitizenMood } from '../universe/faunaGenerator';

export interface ProjectedVisorTarget {
  id: string;
  dnaHash: string;
  category: DiscoveryCategory;
  name: string;
  niche?: string;
  yieldMaterial?: string;
  yieldResource?: ResourceId;
  paletteHex: [string, string, string];
  morphologySeed: number;
  bioVoiceDna?: BioVoiceDna;
  screenX: number; // 0..1 normalized viewport X
  screenY: number; // 0..1 normalized viewport Y
  distanceM: number;
}

export interface ProjectedCitizenMood {
  id: string;
  mood: CitizenMood;
  screenX: number;
  screenY: number;
}

export interface LivingEcosystemStats {
  poolCount: number;
  activeFloraCount: number;
  activeFaunaCount: number;
  citizenCount: number;
  clearedCount: number;
}

/**
 * Lightweight zero-React-re-render bridge between Three.js useFrame and
 * VisorScannerHud / street-level citizen mood overlay / Dev QA assertions.
 */
export const ecosystemBridge: {
  visorTargets: ProjectedVisorTarget[];
  citizenMoods: ProjectedCitizenMood[];
  cameraDistance: number;
  stats: LivingEcosystemStats;
  previewCardOpen: boolean;
} = {
  visorTargets: [],
  citizenMoods: [],
  cameraDistance: 28,
  stats: {
    poolCount: 11,
    activeFloraCount: 0,
    activeFaunaCount: 0,
    citizenCount: 0,
    clearedCount: 0,
  },
  previewCardOpen: false,
};

export function getLivingEcosystemStats(): LivingEcosystemStats {
  return { ...ecosystemBridge.stats };
}
