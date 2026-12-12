import type { BioVoiceDna, WeatherState } from '../types/simContract';
import { computeAllometricPitch } from '../universe/faunaGenerator';
import {
  getAudioHostState,
  getSharedAudioBuses,
  unlockSharedAudio,
} from './audioContextHost';
import { triggerAudioDuck } from './audioMixer';

/**
 * 0 KB Pooled Web Audio Formant Vocalizer & Diorama Ambience Bed.
 * - Shares the single singleton AudioContext from audioContextHost.ts
 * - Renders deterministic 2-formant creature calls once via OfflineAudioContext(44100 Hz)
 * - Enforces strict 24-slot LRU AudioBuffer cache
 * - Enforces strict Max-8 concurrent spatial voice cap
 * - Strictly zero .ogg files or network audio downloads
 */

export const MAX_BIO_CACHE = 24;
export const MAX_CONCURRENT_BIO_VOICES = 8;

interface CachedVoiceEntry {
  buffer: AudioBuffer | null;
  lastUsed: number;
}

const bioBufferCache = new Map<string, CachedVoiceEntry>();
let lruTick = 0;
let activeVoiceCount = 0;

// Continuous weather & street-level diorama ambience bed nodes
let ambienceRunning = false;
let windGain: GainNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let streetGain: GainNode | null = null;
let ambienceSource: AudioBufferSourceNode | null = null;

function touchLru(dnaHash: string, buffer: AudioBuffer | null): void {
  lruTick += 1;
  bioBufferCache.set(dnaHash, { buffer, lastUsed: lruTick });

  while (bioBufferCache.size > MAX_BIO_CACHE) {
    let oldestKey: string | null = null;
    let oldestTick = Infinity;
    for (const [k, v] of bioBufferCache.entries()) {
      if (v.lastUsed < oldestTick) {
        oldestTick = v.lastUsed;
        oldestKey = k;
      }
    }
    if (!oldestKey) break;
    bioBufferCache.delete(oldestKey);
  }
}

/**
 * Deterministically synthesizes a 0.6–1.95 s mono 2-formant vocalization buffer via OfflineAudioContext.
 * Falls back cleanly to a lightweight cached marker when running in headless Node unit tests.
 */
export async function synthesizeSpeciesBuffer(dna: BioVoiceDna): Promise<AudioBuffer | null> {
  const existing = bioBufferCache.get(dna.dnaHash);
  if (existing) {
    existing.lastUsed = ++lruTick;
    return existing.buffer;
  }

  if (typeof window === 'undefined') {
    touchLru(dna.dnaHash, null);
    return null;
  }

  const OfflineCtor =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!OfflineCtor) {
    touchLru(dna.dnaHash, null);
    return null;
  }

  try {
    const sampleRate = 44100;
    const duration = Math.max(0.45, Math.min(2.1, dna.durationSec));
    const frameCount = Math.floor(sampleRate * duration);
    const offline = new OfflineCtor(1, frameCount, sampleRate);

    // 1. Glottal carrier + warble LFO
    const carrier = offline.createOscillator();
    carrier.type = dna.waveType;
    carrier.frequency.setValueAtTime(dna.f0Hz, 0);
    carrier.frequency.exponentialRampToValueAtTime(
      Math.max(30, dna.f0Hz * (dna.niche === 'flyer' ? 1.18 : 0.86)),
      duration,
    );

    const lfo = offline.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(dna.warbleHz, 0);
    const lfoDepth = offline.createGain();
    lfoDepth.gain.setValueAtTime(Math.max(4, dna.f0Hz * 0.09), 0);
    lfo.connect(lfoDepth);
    lfoDepth.connect(carrier.frequency);

    // 2. Deterministic breath transient (seeded LCG, zero Math.random())
    const noiseLen = Math.min(frameCount, Math.floor(sampleRate * 0.14));
    const noiseBuf = offline.createBuffer(1, noiseLen, sampleRate);
    const ch = noiseBuf.getChannelData(0);
    let seed = 0x13579bdf;
    for (let i = 0; i < dna.dnaHash.length; i++) {
      seed = (seed * 31 + dna.dnaHash.charCodeAt(i)) | 0;
    }
    for (let i = 0; i < noiseLen; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const sample = ((seed >>> 16) / 32768) - 1;
      ch[i] = sample * (1 - i / noiseLen) * 0.25;
    }
    const noiseSrc = offline.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    // 3. Parallel 2-formant vocal tract bandpass filters
    const f1 = offline.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(dna.formant1Hz, 0);
    f1.Q.setValueAtTime(dna.filterQ, 0);

    const f2 = offline.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(dna.formant2Hz, 0);
    f2.Q.setValueAtTime(dna.filterQ * 1.1, 0);

    const f1Gain = offline.createGain();
    f1Gain.gain.setValueAtTime(0.72, 0);
    const f2Gain = offline.createGain();
    f2Gain.gain.setValueAtTime(0.45, 0);

    // 4. Smooth ADSR envelope
    const env = offline.createGain();
    const attack = Math.min(0.14, duration * 0.18);
    const releaseStart = Math.max(attack + 0.05, duration * 0.65);
    env.gain.setValueAtTime(0.0001, 0);
    env.gain.linearRampToValueAtTime(0.88, attack);
    env.gain.exponentialRampToValueAtTime(0.42, releaseStart);
    env.gain.exponentialRampToValueAtTime(0.0001, duration);

    carrier.connect(f1);
    carrier.connect(f2);
    noiseSrc.connect(f1);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(offline.destination);

    carrier.start(0);
    lfo.start(0);
    noiseSrc.start(0);
    carrier.stop(duration);
    lfo.stop(duration);

    const rendered = await Promise.race<AudioBuffer | null>([
      offline.startRendering(),
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), 350);
      }),
    ]);

    if (!rendered) {
      touchLru(dna.dnaHash, null);
      return null;
    }

    // Peak normalize softly to 0.78 ceiling
    const out = rendered.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      const a = Math.abs(out[i]!);
      if (a > peak) peak = a;
    }
    if (peak > 0.001) {
      const norm = 0.78 / peak;
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! * norm;
      }
    }

    touchLru(dna.dnaHash, rendered);
    return rendered;
  } catch {
    touchLru(dna.dnaHash, null);
    return null;
  }
}

/**
 * Plays a species vocalization through the shared AudioContext's creatures bus,
 * strictly enforcing the Max-8 simultaneous voice cap.
 */
export async function playSpeciesCall(
  dna: BioVoiceDna,
  options?: { distanceMeters?: number; pan?: number; priority?: 'user' | 'ambient' },
): Promise<boolean> {
  const priority = options?.priority ?? 'ambient';
  const distanceMeters = options?.distanceMeters ?? 14;
  const pan = Math.max(-0.85, Math.min(0.85, options?.pan ?? 0));

  if (priority === 'ambient' && activeVoiceCount >= MAX_CONCURRENT_BIO_VOICES) {
    return false;
  }
  if (activeVoiceCount >= MAX_CONCURRENT_BIO_VOICES) {
    return false;
  }

  const buffer = await synthesizeSpeciesBuffer(dna);

  const hostState = getAudioHostState();
  if (hostState.muted || hostState.master <= 0.01) {
    return false;
  }

  const buses = getSharedAudioBuses();
  if (!buses || !buffer) {
    return false;
  }
  unlockSharedAudio();

  if (activeVoiceCount >= MAX_CONCURRENT_BIO_VOICES) {
    return false;
  }

  const { ctx, creatures } = buses;
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const distAtten = Math.max(0.12, Math.min(1, 1 / (1 + Math.max(0, distanceMeters - 6) * 0.05)));
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(distAtten * (priority === 'user' ? 0.52 : 0.28), ctx.currentTime);

  src.connect(gain);
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, ctx.currentTime);
    gain.connect(panner);
    panner.connect(creatures);
  } else {
    gain.connect(creatures);
  }

  activeVoiceCount += 1;
  src.onended = () => {
    activeVoiceCount = Math.max(0, activeVoiceCount - 1);
    src.disconnect();
    gain.disconnect();
  };

  try {
    src.start();
    if (priority === 'user') {
      triggerAudioDuck(650, 0.36);
    }
    return true;
  } catch {
    activeVoiceCount = Math.max(0, activeVoiceCount - 1);
    return false;
  }
}

/**
 * Updates the subtle procedural weather wind + street-level diorama ambience bed.
 * Automatically silenced when muted or when document.hidden === true.
 */
export function updateDioramaAmbience(
  weatherState: WeatherState,
  cameraDistance: number,
  hasHabitat: boolean,
): void {
  if (typeof window === 'undefined') return;
  const hostState = getAudioHostState();
  const hidden = typeof document !== 'undefined' && document.hidden;

  if (hidden || hostState.muted || hostState.master <= 0.01) {
    if (windGain && streetGain) {
      const buses = getSharedAudioBuses();
      if (buses) {
        const now = buses.ctx.currentTime;
        windGain.gain.setTargetAtTime(0, now, 0.08);
        streetGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
    return;
  }

  const buses = getSharedAudioBuses();
  if (!buses || buses.ctx.state !== 'running') return;
  const { ctx, ambience } = buses;

  if (!ambienceRunning) {
    try {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      // Deterministic pink-ish noise buffer (zero Math.random())
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let seed = 0x51a7c321;
      for (let i = 0; i < len; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const white = ((seed >>> 16) / 32768) - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.35;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);

      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0, ctx.currentTime);

      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.setValueAtTime(620, ctx.currentTime);
      sFilter.Q.setValueAtTime(2.6, ctx.currentTime);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0, ctx.currentTime);

      src.connect(filter);
      filter.connect(wGain);
      wGain.connect(ambience);

      src.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(ambience);

      src.start();
      ambienceSource = src;
      windFilter = filter;
      windGain = wGain;
      streetGain = sGain;
      ambienceRunning = true;
    } catch {
      return;
    }
  }

  if (windGain && windFilter && streetGain) {
    const now = ctx.currentTime;
    const targetWind =
      weatherState === 'storm' ? 0.14 : weatherState === 'gathering' ? 0.075 : 0.032;
    const targetFreq = weatherState === 'storm' ? 210 : weatherState === 'gathering' ? 290 : 410;
    const targetStreet = hasHabitat && cameraDistance < 18 && weatherState !== 'storm' ? 0.035 : 0;

    windGain.gain.setTargetAtTime(targetWind, now, 0.25);
    windFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
    streetGain.gain.setTargetAtTime(targetStreet, now, 0.25);
  }
}

export function stopDioramaAmbience(): void {
  if (ambienceSource) {
    try {
      ambienceSource.stop();
      ambienceSource.disconnect();
    } catch {
      // Ignore
    }
    ambienceSource = null;
  }
  windGain = null;
  windFilter = null;
  streetGain = null;
  ambienceRunning = false;
}

export function getBioCacheSize(): number {
  return bioBufferCache.size;
}

export function getActiveBioVoiceCount(): number {
  return activeVoiceCount;
}

export function clearBioCache(): void {
  bioBufferCache.clear();
}

export { computeAllometricPitch };
