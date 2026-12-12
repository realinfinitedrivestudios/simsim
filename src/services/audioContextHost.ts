import {
  disposeMixerAudioContext,
  getAudioMixerDiagnostics,
  getMixerBuses,
  getMixerContext,
  setMixerConfig,
  unlockMixerAudio,
  type AudioBusNodes,
} from './audioMixer';

export type { AudioBusNodes };

/**
 * Compatibility facade preserving all Pillar 3 & Pillar 4 exports while routing
 * strictly through the single unified 5-channel audioMixer.ts AudioContext.
 */
export function getSharedAudioContext(): AudioContext | null {
  return getMixerContext();
}

export function getSharedAudioBuses(): AudioBusNodes | null {
  return getMixerBuses();
}

export function unlockSharedAudio(): void {
  unlockMixerAudio();
}

export function setAudioHostConfig(options: {
  muted?: boolean;
  master?: number;
  sfx?: number;
  uiSfx?: number;
  ambience?: number;
  creatures?: number;
  music?: number;
}): void {
  setMixerConfig(options);
}

export function getAudioHostState(): {
  muted: boolean;
  master: number;
  createdContextCount: number;
  active: boolean;
} {
  const diag = getAudioMixerDiagnostics();
  return {
    muted: diag.muted,
    master: diag.volumes.master,
    createdContextCount: diag.createdContextCount,
    active: diag.active,
  };
}

export function disposeSharedAudioContext(): void {
  disposeMixerAudioContext();
}
