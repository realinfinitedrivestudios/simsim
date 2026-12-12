import type { LightingMood, TerraformTool, WeatherState } from '../types/simContract';

export type SimEventMap = {
  'audio:cue': {
    kind:
      | 'click'
      | 'place'
      | 'craft'
      | 'upgrade'
      | 'flatten'
      | 'sprint_start'
      | 'sprint_win'
      | 'sprint_defeat'
      | 'evo_fusion'
      | 'hotfix_defy'
      | 'comet_claim'
      | 'paragon_ascend'
      | 'warp_engage'
      | 'mine_hit'
      | 'visor_lock'
      | 'discovery_log'
      | 'refine_complete'
      | 'pulse_scan'
      | 'error';
  };
  'toast:notice': {
    text: string;
    tone: 'neutral' | 'success' | 'warning';
  };
  'scene:invalidate': undefined;
  ORIGIN_REBASED: {
    originTileX: number;
    originTileZ: number;
    shiftLocalX: number;
    shiftLocalZ: number;
  };
  TILE_TERRAFORMED: {
    worldCode: string;
    tool: TerraformTool;
    tileX: number;
    tileZ: number;
    affectedCount: number;
  };
  BUILDING_PLACED: {
    worldCode: string;
    buildingId: string;
    x: number;
    z: number;
    footprintRadius: number;
    footprintW?: number;
    footprintD?: number;
  };
  BUILDING_MOVED: {
    worldCode: string;
    buildingId: string;
    x: number;
    z: number;
    footprintRadius: number;
    footprintW?: number;
    footprintD?: number;
  };
  BUILDING_REMOVED: {
    worldCode: string;
    buildingId: string;
    x: number;
    z: number;
  };
  FLOATING_POP: {
    kind: 'regolith' | 'alloy' | 'energy' | 'biogel' | 'starlight' | 'credits' | 'crit' | 'evo' | 'surge';
    amountText?: string;
    x: number;
    y: number;
    z: number;
  };
  LIGHTING_MOOD_CHANGED: {
    mood: LightingMood;
  };
  PHOTO_CAPTURE_FLASH: undefined;
  WEBGL_CONTEXT_EVENT: {
    phase: 'lost' | 'restored';
  };
  WEATHER_CHANGED: {
    weatherState: WeatherState;
    hazardIntensity: number;
    stormWarningSec: number;
  };
  WORLD_WARPED: {
    portalCode: string;
    archetypeId: string;
    planetName: string;
  };
  SPECIES_DISCOVERED: {
    dnaHash: string;
    portalCode: string;
    category: 'flora' | 'fauna' | 'mineral' | 'wonder';
    name: string;
    planetFaunaCompleted: boolean;
  };
  SPRINT_WAVE_CLEARED: {
    wave: number;
    isBoss: boolean;
    worldCode: string;
  };
  BOSS_DEFEATED: {
    wave: number;
    worldCode: string;
    heatLevel: number;
  };
  COMET_CLAIMED: {
    shards: number;
    credits: number;
  };
  PREVIEW_CARD_STATE: {
    open: boolean;
    assetId: string | null;
  };
  UI_FOLEY_CUE: {
    cue: import('../types/simContract').FoleyCueId;
    comboStep?: number;
  };
  PLAYLIST_BEAT_TICK: {
    bassEnergy01: number;
    trebleEnergy01: number;
    source: 'synth' | 'playlist' | 'off';
  };
  UI_ANNOUNCE: {
    text: string;
    priority?: 'polite' | 'assertive';
  };
};

type Listener<T> = (payload: T) => void;

class SimBus {
  private listeners = new Map<keyof SimEventMap, Set<Listener<unknown>>>();

  public on<K extends keyof SimEventMap>(
    event: K,
    listener: Listener<SimEventMap[K]>,
  ): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as Listener<unknown>);
    return () => {
      bucket?.delete(listener as Listener<unknown>);
    };
  }

  public emit<K extends keyof SimEventMap>(
    event: K,
    ...args: SimEventMap[K] extends undefined ? [] : [SimEventMap[K]]
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    const payload = args[0];
    for (const listener of bucket) {
      listener(payload);
    }
  }
}

export const simBus = new SimBus();
