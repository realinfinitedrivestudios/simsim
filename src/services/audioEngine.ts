import type { FoleyCueId } from '../types/simContract';
import {
  disposeSharedAudioContext,
  setAudioHostConfig,
} from './audioContextHost';
import { simBus, type SimEventMap } from './simBus';
import { playUiFoleyCue } from './uiFoleyBus';

const LEGACY_TO_FOLEY: Record<SimEventMap['audio:cue']['kind'], FoleyCueId> = {
  click: 'key_down',
  place: 'build_place',
  craft: 'craft_complete',
  upgrade: 'build_upgrade',
  flatten: 'terraform_brush',
  sprint_start: 'sprint_start',
  sprint_win: 'sprint_win',
  sprint_defeat: 'sprint_defeat',
  evo_fusion: 'evo_fusion',
  hotfix_defy: 'hotfix_defy',
  comet_claim: 'comet_claim',
  paragon_ascend: 'paragon_ascend',
  warp_engage: 'warp_engage',
  mine_hit: 'mine_hit',
  visor_lock: 'visor_lock',
  discovery_log: 'discovery_log',
  refine_complete: 'refine_complete',
  pulse_scan: 'visor_lock',
  error: 'error_soft',
};

/**
 * Legacy compatibility bridge routing all audio:cue bus events cleanly through the
 * unified 25-cue Quiet UI Foley Bus on top of the single shared 5-channel AudioMixer.
 */
class AudioEngine {
  private muted = false;
  private volume = 0.65;
  private unsubscribe: (() => void) | null = null;

  public init(): void {
    if (this.unsubscribe) return;
    this.unsubscribe = simBus.on('audio:cue', ({ kind }) => {
      this.playCue(kind);
    });
  }

  public dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    disposeSharedAudioContext();
  }

  public setConfig(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    setAudioHostConfig({ muted: this.muted, master: this.volume });
  }

  public playCue(kind: SimEventMap['audio:cue']['kind']): void {
    if (this.muted || this.volume <= 0.01) return;
    const mapped = LEGACY_TO_FOLEY[kind] ?? 'key_down';
    playUiFoleyCue(mapped);
  }
}

export const audioEngine = new AudioEngine();
