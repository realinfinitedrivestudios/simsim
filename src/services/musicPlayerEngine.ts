import {
  type MusicLoopMode,
  type MusicPlaylist,
  type MusicTrackMeta,
} from '../types/simContract';
import { createSeededRng } from '../universe/seedEngine';
import { getAudioMixerDiagnostics, getMixerBuses, unlockMixerAudio } from './audioMixer';
import { simMusicVaultDb } from './idbDatabases';
import {
  isNativeAndroid,
  persistNativeMusicTrack,
  resolveNativeTrackUrl,
} from './nativeBridge';
import { simBus } from './simBus';

/**
 * 15-Playlist Offline Device Music Player & SHA-256 Deduplicated Vault.
 * - Accepts .mp3, .m4a, .wav, .aac (strictly REJECTS .ogg — iOS/iPad Safari safe!)
 * - Caps: Max 15 playlists, Max 500 tracks/playlist, Max 54,000s (15h) per playlist
 * - Greedy partial batch import stops cleanly on cap overflow with explicit telemetry
 * - SHA-256 binary deduplication + Ref-Counted Orphan Garbage Collection
 * - Single persistent HTMLAudioElement connected via createMediaElementSource() ONCE
 * - Zero-GC Uint8Array(128) AnalyserNode 15 Hz beat tick emitter
 */

export const MAX_PLAYLISTS = 15;
export const MAX_TRACKS_PER_PLAYLIST = 500;
export const MAX_PLAYLIST_DURATION_SEC = 54_000; // 15 hours

const ALLOWED_EXTENSIONS = ['mp3', 'm4a', 'wav', 'aac'] as const;
type AllowedExt = (typeof ALLOWED_EXTENSIONS)[number];

const memoryMusicBlobs = new Map<string, { buffer: ArrayBuffer; mimeType: string; durationSec: number }>();

let sharedAudioEl: HTMLAudioElement | null = null;
let sharedMediaSourceConnected = false;
let currentBlobUrl: string | null = null;
let currentPlayingSha: string | null = null;
let beatIntervalId: number | null = null;
let beatPulseActive = true;
let activePlayerSource: 'synth' | 'playlist' | 'off' = 'synth';
let freqScratch: Uint8Array<ArrayBuffer> | null = null;
let onTrackEndedCallback: (() => void) | null = null;
let onTimeUpdateCallback: ((sec: number) => void) | null = null;

export interface ImportMusicFileInput {
  name: string;
  buffer: ArrayBuffer;
  mimeType?: string;
  durationOverrideSec?: number;
  nativeUri?: string;
}

export interface BatchImportResult {
  addedCount: number;
  deduplicatedCount: number;
  rejectedCount: number;
  skippedForCapCount: number;
  rejectedReasons: string[];
  capReachedReason: string | null;
  nextPlaylist: MusicPlaylist;
  nextTrackLibrary: Record<string, MusicTrackMeta>;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx < 0) return '';
  return name.slice(idx + 1).toLowerCase().trim();
}

function normalizeTrackTitle(name: string): string {
  const noExt = name.replace(/\.[a-z0-9]{2,5}$/i, '');
  const clean = noExt.replace(/[_]+/g, ' ').trim();
  return (clean || 'Untitled Track').slice(0, 140);
}

function hasOggHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x4f &&
    bytes[1] === 0x67 &&
    bytes[2] === 0x67 &&
    bytes[3] === 0x53
  );
}

function hasRiffWaveHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  );
}

function hasMp3Header(bytes: Uint8Array): boolean {
  if (bytes.length < 3) return false;
  // ID3v2 tag OR MPEG Audio Frame Sync (0xFF 0xE0..0xFF)
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return true;
  return false;
}

function hasMp4FtypHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  );
}

export function validateMusicCandidate(
  name: string,
  buffer: ArrayBuffer,
  mimeType = '',
): { valid: true; ext: AllowedExt; mimeType: string } | { valid: false; reason: string } {
  const ext = getFileExtension(name);
  const lowerMime = mimeType.toLowerCase();
  const bytes = new Uint8Array(buffer.slice(0, 64));

  if (ext === 'ogg' || lowerMime.includes('ogg') || hasOggHeader(bytes)) {
    return {
      valid: false,
      reason: 'OGG Vorbis/Opus files are unsupported on iOS/iPad Safari. Use MP3, M4A, WAV, or AAC.',
    };
  }

  if (!ALLOWED_EXTENSIONS.includes(ext as AllowedExt)) {
    return {
      valid: false,
      reason: `Unsupported file type ".${ext || 'unknown'}". Allowed: .mp3, .m4a, .wav, .aac.`,
    };
  }

  if (buffer.byteLength < 12) {
    return { valid: false, reason: 'Audio file appears empty or corrupted.' };
  }

  // Magic byte verification matching extension when recognizable binary headers exist
  if (ext === 'wav' && !hasRiffWaveHeader(bytes)) {
    return { valid: false, reason: 'WAV header check failed (missing RIFF/WAVE signature).' };
  }
  if (ext === 'mp3' && !hasMp3Header(bytes)) {
    return { valid: false, reason: 'MP3 header check failed (missing ID3/MPEG frame sync).' };
  }
  if (ext === 'm4a' && !hasMp4FtypHeader(bytes)) {
    return { valid: false, reason: 'M4A header check failed (missing ISO BMFF ftyp box).' };
  }
  if (ext === 'aac' && !(hasMp3Header(bytes) || hasMp4FtypHeader(bytes))) {
    return { valid: false, reason: 'AAC header check failed (missing ADTS sync or ftyp box).' };
  }

  const canonicalMime: Record<AllowedExt, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    aac: 'audio/aac',
  };

  return {
    valid: true,
    ext: ext as AllowedExt,
    mimeType: lowerMime || canonicalMime[ext as AllowedExt],
  };
}

export async function computeBufferSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    const view = new Uint8Array(digest);
    return Array.from(view)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback pure JS FNV/deterministic hex when subtle is unavailable
  const bytes = new Uint8Array(buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i]!;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i]! + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.repeat(4);
}

function estimateDurationFromBuffer(ext: AllowedExt, buffer: ArrayBuffer): number {
  if (ext === 'wav' && buffer.byteLength >= 44) {
    const dv = new DataView(buffer);
    const byteRate = dv.getUint32(28, true);
    if (byteRate > 0) {
      return Math.max(1, Math.round(((buffer.byteLength - 44) / byteRate) * 10) / 10);
    }
  }
  // Fallback bitrate estimate (~192 kbps = 24,000 bytes/sec)
  return Math.max(2, Math.round((buffer.byteLength / 24_000) * 10) / 10);
}

async function probeAudioDuration(
  buffer: ArrayBuffer,
  mimeType: string,
  ext: AllowedExt,
): Promise<number> {
  if (typeof window === 'undefined' || typeof URL === 'undefined' || typeof Audio === 'undefined') {
    return estimateDurationFromBuffer(ext, buffer);
  }
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  try {
    const probeEl = document.createElement('audio');
    probeEl.preload = 'metadata';
    const dur = await new Promise<number>((resolve) => {
      const timeout = window.setTimeout(() => {
        resolve(estimateDurationFromBuffer(ext, buffer));
      }, 320);
      probeEl.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        if (Number.isFinite(probeEl.duration) && probeEl.duration > 0) {
          resolve(Math.round(probeEl.duration * 10) / 10);
        } else {
          resolve(estimateDurationFromBuffer(ext, buffer));
        }
      };
      probeEl.onerror = () => {
        window.clearTimeout(timeout);
        resolve(estimateDurationFromBuffer(ext, buffer));
      };
      probeEl.src = url;
    });
    return dur;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function saveMusicBinary(
  sha256: string,
  buffer: ArrayBuffer,
  mimeType: string,
  durationSec: number,
  skipIdb = false,
): Promise<void> {
  memoryMusicBlobs.set(sha256, { buffer, mimeType, durationSec });
  if (skipIdb || typeof indexedDB === 'undefined') return;
  try {
    const existing = await simMusicVaultDb.tracks.get(sha256);
    if (!existing) {
      await simMusicVaultDb.tracks.put({
        sha256,
        mimeType,
        byteSize: buffer.byteLength,
        durationSec,
        buffer,
        updatedAt: Date.now(),
      });
    }
  } catch {
    // Non-fatal fallback kept in memoryMusicBlobs
  }
}

export async function loadMusicBinary(
  sha256: string,
): Promise<{ buffer: ArrayBuffer; mimeType: string; durationSec: number } | null> {
  const mem = memoryMusicBlobs.get(sha256);
  if (mem) return mem;
  if (typeof indexedDB !== 'undefined') {
    try {
      const rec = await simMusicVaultDb.tracks.get(sha256);
      if (rec) {
        const entry = {
          buffer: rec.buffer,
          mimeType: rec.mimeType,
          durationSec: rec.durationSec,
        };
        memoryMusicBlobs.set(sha256, entry);
        return entry;
      }
    } catch {
      // Ignore IDB failure
    }
  }
  return null;
}

export async function listStoredTrackSha256s(): Promise<string[]> {
  const set = new Set<string>(memoryMusicBlobs.keys());
  if (typeof indexedDB !== 'undefined') {
    try {
      const keys = await simMusicVaultDb.tracks.toCollection().primaryKeys();
      for (const k of keys) {
        if (typeof k === 'string') set.add(k);
      }
    } catch {
      // Ignore
    }
  }
  return Array.from(set);
}

/**
 * Ref-Counted Orphan Track Garbage Collection:
 * Only deletes track binaries when NO playlist across the library still references that SHA-256.
 */
export async function pruneOrphanMusicTracks(
  playlists: readonly MusicPlaylist[],
  trackLibrary: Record<string, MusicTrackMeta>,
): Promise<{ prunedShas: string[]; nextTrackLibrary: Record<string, MusicTrackMeta> }> {
  const referenced = new Set<string>();
  for (const pl of playlists) {
    for (const sha of pl.trackSha256s) {
      referenced.add(sha);
    }
  }

  const prunedShas: string[] = [];
  const nextTrackLibrary: Record<string, MusicTrackMeta> = {};
  for (const [sha, meta] of Object.entries(trackLibrary)) {
    if (referenced.has(sha)) {
      nextTrackLibrary[sha] = meta;
    } else {
      prunedShas.push(sha);
    }
  }

  for (const sha of Array.from(memoryMusicBlobs.keys())) {
    if (!referenced.has(sha)) {
      memoryMusicBlobs.delete(sha);
      if (!prunedShas.includes(sha)) prunedShas.push(sha);
    }
  }

  if (typeof indexedDB !== 'undefined') {
    try {
      const keys = await simMusicVaultDb.tracks.toCollection().primaryKeys();
      for (const key of keys) {
        if (typeof key === 'string' && !referenced.has(key)) {
          await simMusicVaultDb.tracks.delete(key);
          if (!prunedShas.includes(key)) prunedShas.push(key);
        }
      }
    } catch {
      // Ignore
    }
  }

  return { prunedShas, nextTrackLibrary };
}

export function createPlaylistObject(
  existingPlaylists: readonly MusicPlaylist[],
  name: string,
): { ok: true; playlist: MusicPlaylist } | { ok: false; reason: string } {
  if (existingPlaylists.length >= MAX_PLAYLISTS) {
    return {
      ok: false,
      reason: `Maximum of ${MAX_PLAYLISTS} playlists reached.`,
    };
  }
  const cleanName = name.trim().slice(0, 48) || `Playlist ${existingPlaylists.length + 1}`;
  const now = Date.now();
  const id = `pl-${now}-${existingPlaylists.length + 1}`;
  return {
    ok: true,
    playlist: {
      id,
      name: cleanName,
      trackSha256s: [],
      totalDurationSec: 0,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function recomputePlaylistDuration(
  playlist: MusicPlaylist,
  trackLibrary: Record<string, MusicTrackMeta>,
): MusicPlaylist {
  let total = 0;
  for (const sha of playlist.trackSha256s) {
    total += trackLibrary[sha]?.durationSec ?? 0;
  }
  return {
    ...playlist,
    totalDurationSec: Math.round(total * 10) / 10,
  };
}

/**
 * Greedy partial batch importer with SHA-256 deduplication and strict dual caps:
 * - Max 500 tracks per playlist
 * - Max 54,000 seconds (15 hours) per playlist
 */
export async function importFilesIntoPlaylist(
  playlist: MusicPlaylist,
  trackLibrary: Record<string, MusicTrackMeta>,
  files: readonly ImportMusicFileInput[],
): Promise<BatchImportResult> {
  const nextTrackShas = [...playlist.trackSha256s];
  const nextLibrary = { ...trackLibrary };
  let totalSec = playlist.totalDurationSec;

  let addedCount = 0;
  let deduplicatedCount = 0;
  let rejectedCount = 0;
  let skippedForCapCount = 0;
  const rejectedReasons: string[] = [];
  let capReachedReason: string | null = null;

  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;
    const valid = validateMusicCandidate(file.name, file.buffer, file.mimeType);
    if (!valid.valid) {
      rejectedCount += 1;
      rejectedReasons.push(`${file.name}: ${valid.reason}`);
      continue;
    }

    if (nextTrackShas.length >= MAX_TRACKS_PER_PLAYLIST) {
      capReachedReason = `Playlist limit reached (${MAX_TRACKS_PER_PLAYLIST} tracks).`;
      skippedForCapCount += 1;
      continue;
    }

    const sha256 = await computeBufferSha256Hex(file.buffer);
    const existingMeta = nextLibrary[sha256];
    const durationSec =
      typeof file.durationOverrideSec === 'number' && Number.isFinite(file.durationOverrideSec)
        ? Math.max(0.5, file.durationOverrideSec)
        : existingMeta?.durationSec ?? (await probeAudioDuration(file.buffer, valid.mimeType, valid.ext));

    if (totalSec + durationSec > MAX_PLAYLIST_DURATION_SEC) {
      capReachedReason = 'Playlist 15-hour cap (54,000s) reached.';
      skippedForCapCount += 1;
      continue;
    }

    if (!existingMeta) {
      let resolvedNativeUri = file.nativeUri;
      if (!resolvedNativeUri && isNativeAndroid()) {
        const persisted = await persistNativeMusicTrack(`${sha256.slice(0, 16)}_${file.name}`, file.buffer);
        if (persisted.ok && persisted.nativeUri) {
          resolvedNativeUri = persisted.nativeUri;
        }
      }
      const storageMode = resolvedNativeUri ? 'uri_pointer' : 'idb_blob';
      nextLibrary[sha256] = {
        sha256,
        title: normalizeTrackTitle(file.name),
        ext: valid.ext,
        mimeType: valid.mimeType,
        byteSize: file.buffer.byteLength,
        durationSec,
        storageMode,
        nativeUri: resolvedNativeUri,
        addedAt: Date.now(),
      };
      if (storageMode !== 'uri_pointer') {
        await saveMusicBinary(sha256, file.buffer, valid.mimeType, durationSec);
      }
    } else {
      deduplicatedCount += 1;
    }

    nextTrackShas.push(sha256);
    totalSec = Math.round((totalSec + durationSec) * 10) / 10;
    addedCount += 1;
  }

  return {
    addedCount,
    deduplicatedCount,
    rejectedCount,
    skippedForCapCount,
    rejectedReasons,
    capReachedReason,
    nextPlaylist: {
      ...playlist,
      trackSha256s: nextTrackShas,
      totalDurationSec: totalSec,
      updatedAt: Date.now(),
    },
    nextTrackLibrary: nextLibrary,
  };
}

export function computeShuffledQueue(
  trackShas: readonly string[],
  seedNum: number,
  currentSha?: string | null,
): string[] {
  if (trackShas.length <= 1) return [...trackShas];
  const rng = createSeededRng(`MUSIC-SHUFFLE-${seedNum}-${trackShas.length}`);
  const arr = [...trackShas];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  if (currentSha && arr.includes(currentSha) && arr[0] !== currentSha) {
    const idx = arr.indexOf(currentSha);
    arr[idx] = arr[0]!;
    arr[0] = currentSha;
  }
  return arr;
}

export function resolveNextTrackSha256(params: {
  playlist: MusicPlaylist | null;
  currentSha: string | null;
  direction: 1 | -1;
  shuffle: boolean;
  shuffleSeed: number;
  loop: MusicLoopMode;
  autoAdvance?: boolean;
}): { nextSha: string | null; shouldStop: boolean } {
  const { playlist, currentSha, direction, shuffle, shuffleSeed, loop, autoAdvance } = params;
  if (!playlist || playlist.trackSha256s.length === 0) {
    return { nextSha: null, shouldStop: true };
  }

  if (autoAdvance && loop === 'one' && currentSha && playlist.trackSha256s.includes(currentSha)) {
    return { nextSha: currentSha, shouldStop: false };
  }

  const queue = shuffle
    ? computeShuffledQueue(playlist.trackSha256s, shuffleSeed, null)
    : playlist.trackSha256s;

  const idx = currentSha ? queue.indexOf(currentSha) : -1;
  if (idx < 0) {
    return { nextSha: queue[0] ?? null, shouldStop: false };
  }

  const rawNext = idx + direction;
  if (rawNext >= queue.length) {
    if (loop === 'all' || !autoAdvance) {
      return { nextSha: queue[0] ?? null, shouldStop: false };
    }
    return { nextSha: null, shouldStop: true };
  }
  if (rawNext < 0) {
    return { nextSha: queue[queue.length - 1] ?? null, shouldStop: false };
  }
  return { nextSha: queue[rawNext] ?? null, shouldStop: false };
}

/**
 * Pure AnalyserNode bin averaging helper (zero allocations inside hot loop).
 * Extracts normalized [0..1] Bass (bins 0..7) and Treble (bins 8..47) energy.
 */
export function sampleAnalyserBeatBands(
  bins: Uint8Array,
): { bassEnergy01: number; trebleEnergy01: number } {
  const n = bins.length;
  if (n === 0) return { bassEnergy01: 0, trebleEnergy01: 0 };

  const bassEnd = Math.min(n, 8);
  let bassSum = 0;
  for (let i = 0; i < bassEnd; i++) {
    bassSum += bins[i]!;
  }
  const bassEnergy01 = bassEnd > 0 ? Math.max(0, Math.min(1, bassSum / (bassEnd * 255))) : 0;

  const trebleStart = Math.min(n, 8);
  const trebleEnd = Math.min(n, 48);
  let trebleSum = 0;
  for (let i = trebleStart; i < trebleEnd; i++) {
    trebleSum += bins[i]!;
  }
  const trebleCount = Math.max(0, trebleEnd - trebleStart);
  const trebleEnergy01 =
    trebleCount > 0 ? Math.max(0, Math.min(1, trebleSum / (trebleCount * 255))) : 0;

  return { bassEnergy01, trebleEnergy01 };
}

function ensurePersistentAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (!sharedAudioEl) {
    sharedAudioEl = document.createElement('audio');
    sharedAudioEl.preload = 'metadata';
    sharedAudioEl.crossOrigin = 'anonymous';
    sharedAudioEl.addEventListener('ended', () => {
      onTrackEndedCallback?.();
    });
    sharedAudioEl.addEventListener('timeupdate', () => {
      if (sharedAudioEl) {
        onTimeUpdateCallback?.(sharedAudioEl.currentTime || 0);
      }
    });
  }

  const buses = getMixerBuses();
  if (buses && !sharedMediaSourceConnected) {
    try {
      const mediaSrc = buses.ctx.createMediaElementSource(sharedAudioEl);
      mediaSrc.connect(buses.music);
      sharedMediaSourceConnected = true;
    } catch {
      // Ignore if MediaElementAudioSourceNode already bound
    }
  }
  return sharedAudioEl;
}

export function setPlaylistPlaybackCallbacks(callbacks: {
  onEnded?: () => void;
  onTimeUpdate?: (sec: number) => void;
}): void {
  onTrackEndedCallback = callbacks.onEnded ?? null;
  onTimeUpdateCallback = callbacks.onTimeUpdate ?? null;
}

export function syncBeatPulseSampler(
  playing: boolean,
  source: 'synth' | 'playlist' | 'off',
  beatPulseEnabled: boolean,
): void {
  activePlayerSource = source;
  beatPulseActive = playing && beatPulseEnabled && source !== 'off';

  if (source !== 'playlist') {
    if (beatIntervalId !== null) {
      clearInterval(beatIntervalId);
      beatIntervalId = null;
    }
    simBus.emit('PLAYLIST_BEAT_TICK', {
      bassEnergy01: 0,
      trebleEnergy01: 0,
      source,
    });
    return;
  }

  if (!beatPulseActive) {
    if (beatIntervalId !== null) {
      clearInterval(beatIntervalId);
      beatIntervalId = null;
    }
    simBus.emit('PLAYLIST_BEAT_TICK', {
      bassEnergy01: 0,
      trebleEnergy01: 0,
      source,
    });
    return;
  }

  if (beatIntervalId !== null || typeof window === 'undefined') return;
  beatIntervalId = window.setInterval(() => {
    if (!beatPulseActive || activePlayerSource !== 'playlist') return;
    const diag = getAudioMixerDiagnostics();
    if (diag.muted || diag.volumes.master <= 0.01) return;
    const buses = getMixerBuses();
    if (!buses) return;
    const analyser = buses.musicAnalyser;
    if (!freqScratch || freqScratch.length !== analyser.frequencyBinCount) {
      freqScratch = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }
    analyser.getByteFrequencyData(freqScratch);
    const { bassEnergy01, trebleEnergy01 } = sampleAnalyserBeatBands(freqScratch);
    simBus.emit('PLAYLIST_BEAT_TICK', {
      bassEnergy01,
      trebleEnergy01,
      source: 'playlist',
    });
  }, 66);
}

export async function playPlaylistTrackBinary(
  meta: MusicTrackMeta,
  beatPulseEnabled: boolean,
): Promise<boolean> {
  const el = ensurePersistentAudioElement();
  if (!el) return false;

  unlockMixerAudio();
  if (currentPlayingSha === meta.sha256 && el.src) {
    try {
      await el.play();
      syncBeatPulseSampler(true, 'playlist', beatPulseEnabled);
      return true;
    } catch {
      return false;
    }
  }

  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }

  if (meta.storageMode === 'uri_pointer' && meta.nativeUri) {
    el.src = resolveNativeTrackUrl(meta.nativeUri);
  } else {
    const bin = await loadMusicBinary(meta.sha256);
    if (!bin) return false;
    const blob = new Blob([bin.buffer], { type: bin.mimeType });
    currentBlobUrl = URL.createObjectURL(blob);
    el.src = currentBlobUrl;
  }

  currentPlayingSha = meta.sha256;
  try {
    await el.play();
    syncBeatPulseSampler(true, 'playlist', beatPulseEnabled);
    return true;
  } catch {
    return false;
  }
}

export function pausePlaylistAudioElement(): void {
  if (sharedAudioEl && !sharedAudioEl.paused) {
    sharedAudioEl.pause();
  }
  syncBeatPulseSampler(false, activePlayerSource, beatPulseActive);
}

export function stopPlaylistAudioElement(): void {
  if (sharedAudioEl) {
    sharedAudioEl.pause();
    sharedAudioEl.currentTime = 0;
  }
  currentPlayingSha = null;
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }
  syncBeatPulseSampler(false, 'off', false);
}

export function seekPlaylistAudioElement(seconds: number): void {
  if (sharedAudioEl && Number.isFinite(seconds)) {
    const dur = Number.isFinite(sharedAudioEl.duration) ? sharedAudioEl.duration : seconds;
    sharedAudioEl.currentTime = Math.max(0, Math.min(dur, seconds));
  }
}

export function getMusicPlayerDiagnostics(): {
  hasElement: boolean;
  mediaSourceBound: boolean;
  currentPlayingSha: string | null;
  memoryBlobCount: number;
} {
  return {
    hasElement: sharedAudioEl !== null,
    mediaSourceBound: sharedMediaSourceConnected,
    currentPlayingSha,
    memoryBlobCount: memoryMusicBlobs.size,
  };
}
