import type { AudioChannelVolumes } from '../types/simContract';

/**
 * Single shared Web Audio API 5-Channel Mixer across the entire Sim Sim SPA.
 * - Strictly ONE AudioContext instance (iOS/iPad Safari & Android WebView safe)
 * - Five dedicated GainNode buses: master, uiSfx, ambience, creatures, music
 * - Safety DynamicsCompressorNode limiter on master bus (-6 dB ceiling)
 * - Non-destructive auto-ducking & visibility-safe background suspension
 */

export interface AudioBusNodes {
  ctx: AudioContext;
  master: GainNode;
  sfx: GainNode;
  uiSfx: GainNode;
  ambience: GainNode;
  creatures: GainNode;
  music: GainNode;
  musicDuck: GainNode;
  musicAnalyser: AnalyserNode;
  limiter: DynamicsCompressorNode;
}

export const LIMITER_SPEC = {
  threshold: -6,
  knee: 12,
  ratio: 4,
  attack: 0.005,
  release: 0.12,
} as const;

let sharedCtx: AudioContext | null = null;
let sharedBuses: AudioBusNodes | null = null;
let gestureHooked = false;
let visibilityHooked = false;
let createdContextCount = 0;

let hostMuted = false;
let duckingEnabled = true;
let nonExclusiveAudioFocus = true;

const channelVolumes: AudioChannelVolumes = {
  master: 0.65,
  uiSfx: 0.82,
  ambience: 0.55,
  creatures: 0.78,
  music: 0.68,
};

let duckDepth = 0;
let duckResetTimer: ReturnType<typeof setTimeout> | null = null;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function applyBusGains(): void {
  if (!sharedBuses) return;
  const now = sharedBuses.ctx.currentTime;
  const effMaster = hostMuted ? 0 : clamp01(channelVolumes.master);
  const effDuck = duckingEnabled ? Math.max(0.32, 1 - duckDepth) : 1;

  sharedBuses.master.gain.setTargetAtTime(effMaster, now, 0.02);
  sharedBuses.uiSfx.gain.setTargetAtTime(clamp01(channelVolumes.uiSfx), now, 0.02);
  sharedBuses.ambience.gain.setTargetAtTime(clamp01(channelVolumes.ambience), now, 0.03);
  sharedBuses.creatures.gain.setTargetAtTime(clamp01(channelVolumes.creatures), now, 0.02);
  sharedBuses.music.gain.setTargetAtTime(clamp01(channelVolumes.music), now, 0.03);
  sharedBuses.musicDuck.gain.setTargetAtTime(effDuck, now, 0.04);
}

export function handleVisibilityAudioChange(hidden: boolean): 'suspended' | 'resumed' | 'noop' {
  if (!sharedCtx || sharedCtx.state === 'closed') return 'noop';
  if (hidden) {
    if (sharedCtx.state === 'running') {
      void sharedCtx.suspend().catch(() => {});
      return 'suspended';
    }
    return 'noop';
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
    return 'resumed';
  }
  return 'noop';
}

function attachLifecycleHooks(): void {
  if (typeof window === 'undefined') return;
  if (!gestureHooked) {
    gestureHooked = true;
    const onGesture = () => {
      unlockMixerAudio();
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
  }
  if (!visibilityHooked && typeof document !== 'undefined') {
    visibilityHooked = true;
    document.addEventListener('visibilitychange', () => {
      handleVisibilityAudioChange(document.hidden);
    });
  }
}

export function getMixerContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  attachLifecycleHooks();

  if (!sharedCtx || sharedCtx.state === 'closed') {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    try {
      sharedCtx = new AudioCtor();
      createdContextCount += 1;

      const master = sharedCtx.createGain();
      const uiSfx = sharedCtx.createGain();
      const ambience = sharedCtx.createGain();
      const creatures = sharedCtx.createGain();
      const music = sharedCtx.createGain();
      const musicDuck = sharedCtx.createGain();

      const musicAnalyser = sharedCtx.createAnalyser();
      musicAnalyser.fftSize = 256;
      musicAnalyser.smoothingTimeConstant = 0.8;

      const limiter = sharedCtx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(LIMITER_SPEC.threshold, sharedCtx.currentTime);
      limiter.knee.setValueAtTime(LIMITER_SPEC.knee, sharedCtx.currentTime);
      limiter.ratio.setValueAtTime(LIMITER_SPEC.ratio, sharedCtx.currentTime);
      limiter.attack.setValueAtTime(LIMITER_SPEC.attack, sharedCtx.currentTime);
      limiter.release.setValueAtTime(LIMITER_SPEC.release, sharedCtx.currentTime);

      uiSfx.connect(master);
      ambience.connect(master);
      creatures.connect(master);

      music.connect(musicDuck);
      musicDuck.connect(musicAnalyser);
      musicAnalyser.connect(master);

      master.connect(limiter);
      limiter.connect(sharedCtx.destination);

      sharedBuses = {
        ctx: sharedCtx,
        master,
        sfx: uiSfx,
        uiSfx,
        ambience,
        creatures,
        music,
        musicDuck,
        musicAnalyser,
        limiter,
      };
      applyBusGains();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

export function getMixerBuses(): AudioBusNodes | null {
  const ctx = getMixerContext();
  if (!ctx || !sharedBuses) return null;
  return sharedBuses;
}

export function unlockMixerAudio(): void {
  const ctx = getMixerContext();
  if (!ctx) return;
  if (ctx.state === 'suspended' && (typeof document === 'undefined' || !document.hidden)) {
    void ctx.resume().catch(() => {});
  }
}

export function setMixerConfig(options: {
  muted?: boolean;
  master?: number;
  uiSfx?: number;
  sfx?: number;
  ambience?: number;
  creatures?: number;
  music?: number;
}): void {
  if (typeof options.muted === 'boolean') hostMuted = options.muted;
  if (typeof options.master === 'number') channelVolumes.master = clamp01(options.master);
  if (typeof options.uiSfx === 'number') channelVolumes.uiSfx = clamp01(options.uiSfx);
  if (typeof options.sfx === 'number') channelVolumes.uiSfx = clamp01(options.sfx);
  if (typeof options.ambience === 'number') channelVolumes.ambience = clamp01(options.ambience);
  if (typeof options.creatures === 'number') channelVolumes.creatures = clamp01(options.creatures);
  if (typeof options.music === 'number') channelVolumes.music = clamp01(options.music);
  applyBusGains();
}

export function setMixerToggles(options: {
  duckingEnabled?: boolean;
  nonExclusiveAudioFocus?: boolean;
}): void {
  if (typeof options.duckingEnabled === 'boolean') {
    duckingEnabled = options.duckingEnabled;
  }
  if (typeof options.nonExclusiveAudioFocus === 'boolean') {
    nonExclusiveAudioFocus = options.nonExclusiveAudioFocus;
  }
  applyBusGains();
}

/**
 * Temporarily attenuates the music duck bus (~-4 dB to -6 dB) during discovery fanfare,
 * milestone chords, or close user-triggered creature vocalizations.
 */
export function triggerAudioDuck(durationMs = 700, depth = 0.42): void {
  if (!duckingEnabled) return;
  duckDepth = Math.max(duckDepth, Math.max(0.15, Math.min(0.65, depth)));
  applyBusGains();

  if (duckResetTimer !== null) {
    clearTimeout(duckResetTimer);
  }
  duckResetTimer = setTimeout(() => {
    duckDepth = 0;
    duckResetTimer = null;
    applyBusGains();
  }, Math.max(150, durationMs));
}

export function getAudioMixerDiagnostics(): {
  muted: boolean;
  volumes: AudioChannelVolumes;
  buses: ('master' | 'uiSfx' | 'ambience' | 'creatures' | 'music')[];
  createdContextCount: number;
  active: boolean;
  duckingEnabled: boolean;
  duckDepth: number;
  nonExclusiveAudioFocus: boolean;
  limiterSpec: typeof LIMITER_SPEC;
} {
  return {
    muted: hostMuted,
    volumes: { ...channelVolumes },
    buses: ['master', 'uiSfx', 'ambience', 'creatures', 'music'],
    createdContextCount,
    active: sharedCtx !== null && sharedCtx.state !== 'closed',
    duckingEnabled,
    duckDepth,
    nonExclusiveAudioFocus,
    limiterSpec: LIMITER_SPEC,
  };
}

export function disposeMixerAudioContext(): void {
  if (duckResetTimer !== null) {
    clearTimeout(duckResetTimer);
    duckResetTimer = null;
  }
  duckDepth = 0;
  if (sharedCtx) {
    void sharedCtx.close().catch(() => {});
    sharedCtx = null;
    sharedBuses = null;
  }
}
