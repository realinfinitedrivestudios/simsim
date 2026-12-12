import { FOLEY_CUE_IDS, type FoleyCueId } from '../types/simContract';
import {
  getAudioMixerDiagnostics,
  getMixerBuses,
  triggerAudioDuck,
  unlockMixerAudio,
} from './audioMixer';
import { simBus } from './simBus';

/**
 * 25-Cue Quiet UI Foley Engine (Zero-GC, pentatonic combo scale, soft calm losses).
 * - Strictly caps simultaneous UI voices at 6
 * - Rate-limits repeated identical cues to >= 45 ms
 * - Organic +-4% deterministic pitch humanization
 * - C-major pentatonic combo climbing capped at <= 2.0x
 */

export const ALL_FOLEY_CUES: readonly FoleyCueId[] = FOLEY_CUE_IDS;
export const MAX_UI_FOLEY_VOICES = 6;
export const MIN_CUE_INTERVAL_MS = 45;

// C-major pentatonic semitone ratios: [1, 9/8, 5/4, 3/2, 5/3, 2]
const PENTATONIC_RATIOS = [1, 1.125, 1.25, 1.5, 1.6667, 2.0] as const;

let activeFoleyVoices = 0;
let foleySeq = 0;
const lastCueTimestampMs = new Map<FoleyCueId, number>();

export function computeFoleyComboPitch(comboStep = 0): number {
  const idx = Math.max(0, Math.min(PENTATONIC_RATIOS.length - 1, Math.floor(comboStep)));
  return Math.min(2.0, PENTATONIC_RATIOS[idx] ?? 1);
}

function deterministicOrganicJitter(seedNum: number): number {
  const s = Math.sin(seedNum * 12.9898 + 78.233) * 43758.5453;
  const frac = s - Math.floor(s); // [0..1)
  return 0.96 + frac * 0.08; // strictly within [0.96, 1.04] (+/-4%)
}

export function playUiFoleyCue(
  cue: FoleyCueId,
  options?: { comboStep?: number; nowMs?: number },
): { played: boolean; reason?: 'muted' | 'rate_limited' | 'voice_cap' | 'no_audio' } {
  const nowMs = options?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const prevMs = lastCueTimestampMs.get(cue);
  if (prevMs !== undefined && nowMs - prevMs < MIN_CUE_INTERVAL_MS) {
    return { played: false, reason: 'rate_limited' };
  }

  const diag = getAudioMixerDiagnostics();
  if (diag.muted || diag.volumes.master <= 0.01 || diag.volumes.uiSfx <= 0.01) {
    return { played: false, reason: 'muted' };
  }

  if (activeFoleyVoices >= MAX_UI_FOLEY_VOICES) {
    return { played: false, reason: 'voice_cap' };
  }

  lastCueTimestampMs.set(cue, nowMs);
  simBus.emit('UI_FOLEY_CUE', { cue, comboStep: options?.comboStep });

  const buses = getMixerBuses();
  if (!buses) {
    return { played: false, reason: 'no_audio' };
  }
  unlockMixerAudio();

  const { ctx, uiSfx } = buses;
  const startAt = ctx.currentTime;
  const jitter = deterministicOrganicJitter(++foleySeq);
  const comboMult = computeFoleyComboPitch(options?.comboStep ?? 0);

  // Non-intrusive gentle duck on celebratory discovery / fanfare cues
  if (
    cue === 'discovery_log' ||
    cue === 'evo_fusion' ||
    cue === 'paragon_ascend' ||
    cue === 'sprint_win'
  ) {
    triggerAudioDuck(850, 0.42);
  }

  const playNote = (
    freq: number,
    endFreq: number,
    dur: number,
    wave: OscillatorType,
    delay = 0,
    amp = 0.18,
  ) => {
    if (activeFoleyVoices >= MAX_UI_FOLEY_VOICES) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    const f0 = Math.max(45, freq * jitter * comboMult);
    const f1 = Math.max(40, endFreq * jitter * comboMult);
    osc.frequency.setValueAtTime(f0, startAt + delay);
    osc.frequency.exponentialRampToValueAtTime(f1, startAt + delay + dur);

    gain.gain.setValueAtTime(0.0001, startAt + delay);
    gain.gain.linearRampToValueAtTime(amp, startAt + delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + delay + dur);

    osc.connect(gain);
    gain.connect(uiSfx);
    activeFoleyVoices += 1;
    osc.onended = () => {
      activeFoleyVoices = Math.max(0, activeFoleyVoices - 1);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(startAt + delay);
    osc.stop(startAt + delay + dur + 0.015);
  };

  switch (cue) {
    case 'hover_tick':
      playNote(740, 620, 0.028, 'sine', 0, 0.045);
      break;
    case 'key_down':
      playNote(480, 310, 0.042, 'triangle', 0, 0.11);
      break;
    case 'drawer_open':
      playNote(260, 440, 0.09, 'sine', 0, 0.11);
      break;
    case 'drawer_close':
      playNote(420, 250, 0.08, 'sine', 0, 0.1);
      break;
    case 'build_place':
      playNote(220, 330, 0.1, 'sine', 0, 0.17);
      playNote(440, 660, 0.14, 'triangle', 0.04, 0.14);
      break;
    case 'build_upgrade':
      playNote(330, 440, 0.09, 'triangle', 0, 0.15);
      playNote(440, 587.3, 0.12, 'triangle', 0.06, 0.16);
      playNote(587.3, 880, 0.18, 'sine', 0.12, 0.14);
      break;
    case 'build_dismantle':
      playNote(320, 170, 0.12, 'triangle', 0, 0.12);
      break;
    case 'craft_start':
      playNote(340, 420, 0.08, 'triangle', 0, 0.12);
      break;
    case 'craft_complete':
      playNote(392, 523.25, 0.12, 'triangle', 0, 0.16);
      playNote(523.25, 659.25, 0.16, 'sine', 0.08, 0.15);
      break;
    case 'refine_complete':
      playNote(349.23, 523.25, 0.12, 'triangle', 0, 0.15);
      playNote(523.25, 698.46, 0.15, 'sine', 0.07, 0.15);
      playNote(698.46, 1046.5, 0.2, 'sine', 0.14, 0.13);
      break;
    case 'mine_hit':
      playNote(310, 165, 0.075, 'triangle', 0, 0.15);
      playNote(640, 490, 0.055, 'sine', 0.02, 0.09);
      break;
    case 'visor_lock':
      playNote(520, 780, 0.085, 'sine', 0, 0.12);
      playNote(780, 1040, 0.11, 'triangle', 0.06, 0.1);
      break;
    case 'discovery_log':
      playNote(440, 554.37, 0.13, 'triangle', 0, 0.15);
      playNote(554.37, 659.25, 0.17, 'sine', 0.08, 0.16);
      playNote(659.25, 880, 0.24, 'sine', 0.16, 0.16);
      break;
    case 'terraform_brush':
      playNote(155, 105, 0.14, 'triangle', 0, 0.11);
      playNote(240, 285, 0.1, 'sine', 0.04, 0.1);
      break;
    case 'warp_engage':
      playNote(180, 520, 0.24, 'sine', 0, 0.15);
      playNote(270, 810, 0.28, 'triangle', 0.07, 0.13);
      playNote(540, 1080, 0.22, 'sine', 0.16, 0.11);
      break;
    case 'sprint_start':
      playNote(261.6, 392, 0.14, 'triangle', 0, 0.13);
      playNote(392, 523.25, 0.2, 'triangle', 0.09, 0.16);
      playNote(523.25, 783.99, 0.26, 'sine', 0.18, 0.17);
      break;
    case 'sprint_win':
      playNote(392, 523.25, 0.16, 'triangle', 0, 0.16);
      playNote(523.25, 659.25, 0.18, 'triangle', 0.1, 0.17);
      playNote(659.25, 783.99, 0.24, 'sine', 0.2, 0.18);
      playNote(783.99, 1046.5, 0.32, 'sine', 0.3, 0.16);
      break;
    case 'sprint_defeat':
      // Honest calm low minor cadence (zero deceptive LDW chimes)
      playNote(293.66, 261.63, 0.24, 'sine', 0, 0.09);
      playNote(220, 196, 0.3, 'triangle', 0.12, 0.08);
      playNote(174.61, 146.83, 0.36, 'sine', 0.24, 0.08);
      break;
    case 'evo_fusion':
      playNote(330, 660, 0.15, 'triangle', 0, 0.16);
      playNote(495, 990, 0.2, 'sine', 0.08, 0.17);
      playNote(660, 1320, 0.28, 'sine', 0.16, 0.16);
      break;
    case 'hotfix_defy':
      playNote(220, 440, 0.12, 'triangle', 0, 0.13);
      playNote(440, 659.25, 0.2, 'sine', 0.07, 0.16);
      break;
    case 'comet_claim':
      playNote(587.33, 880, 0.13, 'sine', 0, 0.16);
      playNote(880, 1174.66, 0.2, 'triangle', 0.07, 0.16);
      break;
    case 'paragon_ascend':
      playNote(261.63, 392, 0.2, 'triangle', 0, 0.15);
      playNote(392, 523.25, 0.24, 'sine', 0.1, 0.16);
      playNote(523.25, 783.99, 0.3, 'sine', 0.2, 0.17);
      playNote(783.99, 1046.5, 0.38, 'sine', 0.3, 0.16);
      break;
    case 'undo_action':
      playNote(460, 340, 0.09, 'sine', 0, 0.12);
      playNote(340, 510, 0.1, 'triangle', 0.05, 0.12);
      break;
    case 'error_soft':
      // Non-punishing calm gentle low wooden tap
      playNote(210, 165, 0.11, 'sine', 0, 0.1);
      break;
    case 'playlist_skip':
      playNote(480, 620, 0.06, 'sine', 0, 0.1);
      break;
  }

  return { played: true };
}

export function getUiFoleyTelemetry(): {
  cueCount: number;
  activeVoices: number;
  maxVoices: number;
  minIntervalMs: number;
} {
  return {
    cueCount: ALL_FOLEY_CUES.length,
    activeVoices: activeFoleyVoices,
    maxVoices: MAX_UI_FOLEY_VOICES,
    minIntervalMs: MIN_CUE_INTERVAL_MS,
  };
}

export function resetUiFoleyRateLimits(): void {
  lastCueTimestampMs.clear();
  activeFoleyVoices = 0;
}
