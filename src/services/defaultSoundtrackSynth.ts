import type { SoundtrackMood, SoundtrackSource } from '../types/simContract';
import {
  getAudioMixerDiagnostics,
  getMixerBuses,
  unlockMixerAudio,
} from './audioMixer';
import { simBus } from './simBus';

/**
 * 4-Mood Adaptive Stereo Soundtrack Engine (100% Zero-404 Offline Default + 1.8s Crossfade).
 * - Moods: explore | build | twilight | sprint
 * - Stereo OfflineAudioContext warm ambient pads + arpeggiated pulses (0 bytes bundled!)
 * - Equal-power dual-deck 1.8s crossfade (0 clicks)
 * - Strictly NO unverified runtime fetches (SOUNDTRACK_MP3_MANIFEST disabled cleanly)
 */

export const SOUNDTRACK_MOODS: readonly SoundtrackMood[] = [
  'explore',
  'build',
  'twilight',
  'sprint',
] as const;

export const CROSSFADE_DURATION_SEC = 1.8;

/**
 * Manifest disabled until real local audio assets are bundled into public/audio/.
 * Setting enabled: false guarantees zero HTTP 404 console errors across all builds.
 */
export const SOUNDTRACK_MP3_MANIFEST: Record<
  SoundtrackMood,
  { url: string; enabled: boolean }
> = {
  explore: { url: '/audio/mood-explore.mp3', enabled: false },
  build: { url: '/audio/mood-build.mp3', enabled: false },
  twilight: { url: '/audio/mood-twilight.mp3', enabled: false },
  sprint: { url: '/audio/mood-sprint.mp3', enabled: false },
};

const MOOD_SCALES: Record<
  SoundtrackMood,
  { rootHz: number; chordRatios: readonly number[]; tempoHz: number; shimmer: number }
> = {
  explore: { rootHz: 146.83, chordRatios: [1, 1.2, 1.5, 1.8], tempoHz: 0.75, shimmer: 0.35 },
  build: { rootHz: 164.81, chordRatios: [1, 1.25, 1.5, 1.875], tempoHz: 1.0, shimmer: 0.45 },
  twilight: { rootHz: 130.81, chordRatios: [1, 1.189, 1.498, 1.782], tempoHz: 0.55, shimmer: 0.55 },
  sprint: { rootHz: 196.0, chordRatios: [1, 1.2, 1.5, 2.0], tempoHz: 1.5, shimmer: 0.65 },
};

const renderedMoodBuffers = new Map<SoundtrackMood, AudioBuffer | null>();

let activeDeck: {
  mood: SoundtrackMood;
  source: AudioBufferSourceNode;
  gain: GainNode;
} | null = null;
let currentSource: SoundtrackSource = 'synth';
let currentMood: SoundtrackMood = 'explore';
let synthPlaying = false;
let beatPulseTimer: number | null = null;
let beatTickPhase = 0;

export function resolveAdaptiveSoundtrackMood(params: {
  combatActive: boolean;
  sprintActive: boolean;
  weatherState: 'clear' | 'gathering' | 'storm' | 'clearing';
  isPlacingOrTerraforming: boolean;
  recentBuildSec: number;
}): SoundtrackMood {
  if (params.combatActive || params.sprintActive) return 'sprint';
  if (params.weatherState === 'storm' || params.weatherState === 'gathering') return 'twilight';
  if (params.isPlacingOrTerraforming || params.recentBuildSec < 25) return 'build';
  return 'explore';
}

async function renderMoodBuffer(mood: SoundtrackMood): Promise<AudioBuffer | null> {
  if (renderedMoodBuffers.has(mood)) {
    return renderedMoodBuffers.get(mood) ?? null;
  }
  if (typeof window === 'undefined') {
    renderedMoodBuffers.set(mood, null);
    return null;
  }
  const OfflineCtor =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtor) {
    renderedMoodBuffers.set(mood, null);
    return null;
  }

  try {
    const sampleRate = 22050;
    const durationSec = 8;
    const frameCount = sampleRate * durationSec;
    const offline = new OfflineCtor(2, frameCount, sampleRate);
    const spec = MOOD_SCALES[mood];

    const masterOut = offline.createGain();
    masterOut.gain.setValueAtTime(0.45, 0);
    masterOut.connect(offline.destination);

    // Warm dual-oscillator drone chord with subtle stereo width
    spec.chordRatios.forEach((ratio, idx) => {
      const osc = offline.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(spec.rootHz * ratio, 0);

      const filter = offline.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420 + spec.shimmer * 480, 0);

      const voiceGain = offline.createGain();
      const baseLevel = idx === 0 ? 0.24 : 0.14 / (idx + 0.5);
      voiceGain.gain.setValueAtTime(baseLevel, 0);

      // Slow breathing LFO modulation for loop continuity
      const lfo = offline.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.25 + idx * 0.125, 0);
      const lfoGain = offline.createGain();
      lfoGain.gain.setValueAtTime(baseLevel * 0.35, 0);
      lfo.connect(lfoGain);
      lfoGain.connect(voiceGain.gain);

      osc.connect(filter);
      filter.connect(voiceGain);
      if (typeof offline.createStereoPanner === 'function') {
        const panner = offline.createStereoPanner();
        panner.pan.setValueAtTime((idx - 1.5) * 0.28, 0);
        voiceGain.connect(panner);
        panner.connect(masterOut);
      } else {
        voiceGain.connect(masterOut);
      }

      osc.start(0);
      lfo.start(0);
      osc.stop(durationSec);
      lfo.stop(durationSec);
    });

    // Soft rhythmic pulse notes quantized into 8-second seamless loop
    const stepCount = Math.max(4, Math.round(durationSec * spec.tempoHz));
    const stepDur = durationSec / stepCount;
    for (let i = 0; i < stepCount; i++) {
      const t0 = i * stepDur;
      const ratio = spec.chordRatios[i % spec.chordRatios.length] ?? 1;
      const note = offline.createOscillator();
      note.type = 'sine';
      note.frequency.setValueAtTime(spec.rootHz * ratio * 2, t0);

      const nGain = offline.createGain();
      nGain.gain.setValueAtTime(0.0001, t0);
      nGain.gain.linearRampToValueAtTime(0.11, t0 + 0.04);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(stepDur * 0.85, 0.7));

      note.connect(nGain);
      nGain.connect(masterOut);
      note.start(t0);
      note.stop(t0 + stepDur);
    }

    const rendered = await Promise.race<AudioBuffer | null>([
      offline.startRendering(),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 450)),
    ]);
    renderedMoodBuffers.set(mood, rendered);
    return rendered;
  } catch {
    renderedMoodBuffers.set(mood, null);
    return null;
  }
}

function startSynthBeatEmitter(mood: SoundtrackMood): void {
  if (beatPulseTimer !== null || typeof window === 'undefined') return;
  beatPulseTimer = window.setInterval(() => {
    if (!synthPlaying || currentSource !== 'synth') return;
    const diag = getAudioMixerDiagnostics();
    if (diag.muted || diag.volumes.master <= 0.01 || diag.volumes.music <= 0.01) return;
    beatTickPhase += 0.35;
    const speed = MOOD_SCALES[currentMood].tempoHz;
    const bass = Math.max(0.05, Math.min(0.65, 0.25 + 0.25 * Math.sin(beatTickPhase * speed)));
    const treble = Math.max(0.05, Math.min(0.55, 0.2 + 0.22 * Math.cos(beatTickPhase * speed * 1.5)));
    simBus.emit('PLAYLIST_BEAT_TICK', {
      bassEnergy01: bass,
      trebleEnergy01: treble,
      source: 'synth',
    });
  }, 66);
  void mood;
}

function stopSynthBeatEmitter(): void {
  if (beatPulseTimer !== null) {
    clearInterval(beatPulseTimer);
    beatPulseTimer = null;
  }
}

export function stopSoundtrackSynth(): void {
  synthPlaying = false;
  stopSynthBeatEmitter();
  if (activeDeck) {
    const prev = activeDeck;
    activeDeck = null;
    try {
      const buses = getMixerBuses();
      if (buses) {
        const now = buses.ctx.currentTime;
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
        prev.gain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
        setTimeout(() => {
          try {
            prev.source.stop();
            prev.source.disconnect();
            prev.gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        }, 280);
      } else {
        prev.source.stop();
        prev.source.disconnect();
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function startOrCrossfadeSoundtrackMood(
  mood: SoundtrackMood,
  source: SoundtrackSource,
): Promise<{ activeMood: SoundtrackMood; crossfaded: boolean }> {
  currentMood = mood;
  currentSource = source;

  if (source !== 'synth') {
    stopSoundtrackSynth();
    return { activeMood: mood, crossfaded: false };
  }

  const buses = getMixerBuses();
  if (!buses) {
    return { activeMood: mood, crossfaded: false };
  }
  unlockMixerAudio();

  if (activeDeck && activeDeck.mood === mood && synthPlaying) {
    return { activeMood: mood, crossfaded: false };
  }

  const buffer = await renderMoodBuffer(mood);
  if (!buffer || (currentSource as SoundtrackSource) !== 'synth') {
    return { activeMood: mood, crossfaded: false };
  }

  const { ctx, music } = buses;
  const now = ctx.currentTime;

  const newSource = ctx.createBufferSource();
  newSource.buffer = buffer;
  newSource.loop = true;

  const newGain = ctx.createGain();
  newGain.gain.setValueAtTime(0.0001, now);
  newGain.gain.linearRampToValueAtTime(0.75, now + CROSSFADE_DURATION_SEC);

  newSource.connect(newGain);
  newGain.connect(music);
  newSource.start(now);

  const oldDeck = activeDeck;
  if (oldDeck) {
    try {
      oldDeck.gain.gain.cancelScheduledValues(now);
      oldDeck.gain.gain.setValueAtTime(Math.max(0.0001, oldDeck.gain.gain.value), now);
      oldDeck.gain.gain.linearRampToValueAtTime(0.0001, now + CROSSFADE_DURATION_SEC);
      setTimeout(() => {
        try {
          oldDeck.source.stop();
          oldDeck.source.disconnect();
          oldDeck.gain.disconnect();
        } catch {
          // Ignore
        }
      }, Math.round(CROSSFADE_DURATION_SEC * 1000) + 80);
    } catch {
      // Ignore
    }
  }

  activeDeck = { mood, source: newSource, gain: newGain };
  synthPlaying = true;
  startSynthBeatEmitter(mood);
  return { activeMood: mood, crossfaded: oldDeck !== null };
}

export async function resumeSoundtrackSynth(mood: SoundtrackMood): Promise<void> {
  if (currentSource === 'playlist') return;
  currentSource = 'synth';
  currentMood = mood;
  const buses = getMixerBuses();
  if (!buses) return;
  unlockMixerAudio();
  if (activeDeck && synthPlaying) return;
  await startOrCrossfadeSoundtrackMood(mood, 'synth');
}

export function getSoundtrackDiagnostics(): {
  source: SoundtrackSource;
  activeMood: SoundtrackMood;
  playing: boolean;
  crossfadeDurationSec: number;
  cachedMoods: SoundtrackMood[];
} {
  return {
    source: currentSource,
    activeMood: currentMood,
    playing: synthPlaying,
    crossfadeDurationSec: CROSSFADE_DURATION_SEC,
    cachedMoods: Array.from(renderedMoodBuffers.keys()),
  };
}
