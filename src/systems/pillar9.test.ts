import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIMITER_SPEC,
  getAudioMixerDiagnostics,
  handleVisibilityAudioChange,
  setMixerConfig,
  setMixerToggles,
  triggerAudioDuck,
} from '../services/audioMixer';
import {
  CROSSFADE_DURATION_SEC,
  SOUNDTRACK_MOODS,
  SOUNDTRACK_MP3_MANIFEST,
  resolveAdaptiveSoundtrackMood,
} from '../services/defaultSoundtrackSynth';
import {
  MAX_PLAYLISTS,
  MAX_PLAYLIST_DURATION_SEC,
  MAX_TRACKS_PER_PLAYLIST,
  computeShuffledQueue,
  createPlaylistObject,
  importFilesIntoPlaylist,
  listStoredTrackSha256s,
  pruneOrphanMusicTracks,
  resolveNextTrackSha256,
  sampleAnalyserBeatBands,
  validateMusicCandidate,
} from '../services/musicPlayerEngine';
import {
  ALL_FOLEY_CUES,
  MAX_UI_FOLEY_VOICES,
  MIN_CUE_INTERVAL_MS,
  computeFoleyComboPitch,
  playUiFoleyCue,
  resetUiFoleyRateLimits,
} from '../services/uiFoleyBus';
import {
  CURRENT_SCHEMA_VERSION,
  createDefaultMusicAudioState,
  createDefaultRoguelitePersistState,
  createDefaultSettings,
  createDefaultSprintState,
  migrateSave,
} from '../types/simContract';

function makeValidWavBuffer(durationSec = 2, seedOffset = 0): ArrayBuffer {
  const sampleRate = 8000;
  const numSamples = Math.max(8, Math.round(sampleRate * durationSec));
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const dv = new DataView(buf);
  // "RIFF"
  dv.setUint8(0, 0x52);
  dv.setUint8(1, 0x49);
  dv.setUint8(2, 0x46);
  dv.setUint8(3, 0x46);
  dv.setUint32(4, 36 + dataBytes, true);
  // "WAVE"
  dv.setUint8(8, 0x57);
  dv.setUint8(9, 0x41);
  dv.setUint8(10, 0x56);
  dv.setUint8(11, 0x45);
  // "fmt "
  dv.setUint8(12, 0x66);
  dv.setUint8(13, 0x6d);
  dv.setUint8(14, 0x74);
  dv.setUint8(15, 0x20);
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  // "data"
  dv.setUint8(36, 0x64);
  dv.setUint8(37, 0x61);
  dv.setUint8(38, 0x74);
  dv.setUint8(39, 0x61);
  dv.setUint32(40, dataBytes, true);
  dv.setInt16(44, seedOffset + 123, true);
  return buf;
}

function makeFakeOggBuffer(): ArrayBuffer {
  const buf = new ArrayBuffer(64);
  const view = new Uint8Array(buf);
  view[0] = 0x4f; // 'O'
  view[1] = 0x67; // 'g'
  view[2] = 0x67; // 'g'
  view[3] = 0x53; // 'S'
  return buf;
}

test('P9.1: Unified Mixer exposes 1 AudioContext, 5 buses, -6 dB limiter & auto-ducking', () => {
  setMixerConfig({
    muted: false,
    master: 0.72,
    uiSfx: 0.84,
    ambience: 0.5,
    creatures: 0.77,
    music: 0.65,
  });
  setMixerToggles({ duckingEnabled: true, nonExclusiveAudioFocus: true });
  triggerAudioDuck(500, 0.42);

  const diag = getAudioMixerDiagnostics();
  assert.equal(diag.buses.length, 5);
  assert.deepEqual(diag.buses, ['master', 'uiSfx', 'ambience', 'creatures', 'music']);
  assert.equal(diag.limiterSpec.threshold, LIMITER_SPEC.threshold);
  assert.equal(LIMITER_SPEC.threshold, -6);
  assert.ok(diag.createdContextCount <= 1);
  assert.ok(diag.duckDepth >= 0.4);
  assert.equal(handleVisibilityAudioChange(true), 'noop');
});

test('P9.2: 25 Quiet UI Foley cues, >=45ms rate-limit, max-6 voice cap & <=2.0x pentatonic combo pitch', () => {
  assert.equal(ALL_FOLEY_CUES.length, 25);
  assert.equal(MAX_UI_FOLEY_VOICES, 6);
  assert.equal(MIN_CUE_INTERVAL_MS, 45);

  resetUiFoleyRateLimits();
  setMixerConfig({ muted: false, master: 0.7, uiSfx: 0.8 });

  const r1 = playUiFoleyCue('key_down', { nowMs: 1000 });
  const r2 = playUiFoleyCue('key_down', { nowMs: 1015 }); // 15ms < 45ms -> rate-limited
  const r3 = playUiFoleyCue('key_down', { nowMs: 1060 }); // 60ms >= 45ms -> allowed

  assert.notEqual(r1.reason, 'rate_limited');
  assert.equal(r2.played, false);
  assert.equal(r2.reason, 'rate_limited');
  assert.notEqual(r3.reason, 'rate_limited');

  assert.equal(computeFoleyComboPitch(0), 1);
  assert.ok(computeFoleyComboPitch(3) > 1);
  assert.equal(computeFoleyComboPitch(99), 2.0);
});

test('P9.3: 4-Mood Soundtrack crossfade contract, zero-404 manifest & adaptive resolver', () => {
  assert.deepEqual([...SOUNDTRACK_MOODS], ['explore', 'build', 'twilight', 'sprint']);
  assert.equal(CROSSFADE_DURATION_SEC, 1.8);
  for (const mood of SOUNDTRACK_MOODS) {
    assert.equal(SOUNDTRACK_MP3_MANIFEST[mood].enabled, false);
  }

  assert.equal(
    resolveAdaptiveSoundtrackMood({
      combatActive: true,
      sprintActive: false,
      weatherState: 'clear',
      isPlacingOrTerraforming: false,
      recentBuildSec: 99,
    }),
    'sprint',
  );
  assert.equal(
    resolveAdaptiveSoundtrackMood({
      combatActive: false,
      sprintActive: false,
      weatherState: 'storm',
      isPlacingOrTerraforming: false,
      recentBuildSec: 99,
    }),
    'twilight',
  );
  assert.equal(
    resolveAdaptiveSoundtrackMood({
      combatActive: false,
      sprintActive: false,
      weatherState: 'clear',
      isPlacingOrTerraforming: true,
      recentBuildSec: 99,
    }),
    'build',
  );
  assert.equal(
    resolveAdaptiveSoundtrackMood({
      combatActive: false,
      sprintActive: false,
      weatherState: 'clear',
      isPlacingOrTerraforming: false,
      recentBuildSec: 99,
    }),
    'explore',
  );
});

test('P9.4: Reject .ogg imports & enforce 15 playlists, 500 tracks, and 54,000s greedy partial caps', async () => {
  assert.equal(MAX_PLAYLISTS, 15);
  assert.equal(MAX_TRACKS_PER_PLAYLIST, 500);
  assert.equal(MAX_PLAYLIST_DURATION_SEC, 54_000);

  const oggCheck = validateMusicCandidate('track.ogg', makeFakeOggBuffer(), 'audio/ogg');
  assert.equal(oggCheck.valid, false);
  if (!oggCheck.valid) {
    assert.ok(oggCheck.reason.includes('OGG'));
  }

  const playlists = [];
  for (let i = 0; i < 15; i++) {
    const res = createPlaylistObject(playlists, `Mix ${i + 1}`);
    assert.equal(res.ok, true);
    if (res.ok) playlists.push(res.playlist);
  }
  const fail16 = createPlaylistObject(playlists, 'Mix 16');
  assert.equal(fail16.ok, false);

  // Greedy partial duration cap test (2 x 20,000s = 40,000s ok; 3rd 20,000s exceeds 54,000s)
  const batch = await importFilesIntoPlaylist(playlists[0]!, {}, [
    { name: 'trackA.wav', buffer: makeValidWavBuffer(2, 1), durationOverrideSec: 20_000 },
    { name: 'trackB.wav', buffer: makeValidWavBuffer(2, 2), durationOverrideSec: 20_000 },
    { name: 'trackC.wav', buffer: makeValidWavBuffer(2, 3), durationOverrideSec: 20_000 },
    { name: 'bad.ogg', buffer: makeFakeOggBuffer(), mimeType: 'audio/ogg' },
  ]);

  assert.equal(batch.addedCount, 2);
  assert.equal(batch.rejectedCount, 1);
  assert.equal(batch.skippedForCapCount, 1);
  assert.equal(batch.nextPlaylist.totalDurationSec, 40_000);

  // 500-track cap test
  const full500 = {
    ...playlists[1]!,
    trackSha256s: Array.from({ length: 500 }, (_, i) => `sha-stub-${i}`),
  };
  const capRes = await importFilesIntoPlaylist(full500, {}, [
    { name: 'extra.wav', buffer: makeValidWavBuffer(2, 9), durationOverrideSec: 120 },
  ]);
  assert.equal(capRes.addedCount, 0);
  assert.equal(capRes.skippedForCapCount, 1);
});

test('P9.5: SHA-256 deduplicates binaries across playlists & ref-counted GC protects shared tracks', async () => {
  const plA = createPlaylistObject([], 'Playlist Alpha');
  const plB = createPlaylistObject([plA.ok ? plA.playlist : ({} as never)], 'Playlist Beta');
  assert.ok(plA.ok && plB.ok);

  const sharedAudio = makeValidWavBuffer(2, 77);
  const uniqueAudio = makeValidWavBuffer(2, 88);

  const resA = await importFilesIntoPlaylist(plA.playlist, {}, [
    { name: 'SharedSong.wav', buffer: sharedAudio, durationOverrideSec: 90 },
    { name: 'SoloSong.wav', buffer: uniqueAudio, durationOverrideSec: 110 },
  ]);
  assert.equal(resA.addedCount, 2);

  const resB = await importFilesIntoPlaylist(plB.playlist, resA.nextTrackLibrary, [
    { name: 'SharedSongCopy.wav', buffer: sharedAudio, durationOverrideSec: 90 },
  ]);
  assert.equal(resB.addedCount, 1);
  assert.equal(resB.deduplicatedCount, 1);

  const sharedSha = resA.nextPlaylist.trackSha256s[0]!;
  const soloSha = resA.nextPlaylist.trackSha256s[1]!;
  assert.equal(resB.nextPlaylist.trackSha256s[0], sharedSha);

  // Delete Playlist Alpha -> SoloSong becomes orphaned & pruned, while SharedSong stays alive via Beta
  const afterPrune = await pruneOrphanMusicTracks([resB.nextPlaylist], resB.nextTrackLibrary);
  assert.ok(afterPrune.prunedShas.includes(soloSha));
  assert.ok(!afterPrune.prunedShas.includes(sharedSha));
  assert.ok(afterPrune.nextTrackLibrary[sharedSha]);

  const stored = await listStoredTrackSha256s();
  assert.ok(stored.includes(sharedSha));
  assert.ok(!stored.includes(soloSha));

  // Cleanup shared track
  await pruneOrphanMusicTracks([], afterPrune.nextTrackLibrary);
});

test('P9.6: Deterministic shuffle, loop modes & Analyser beat bands stay bounded [0..1]', () => {
  const shas = ['sha1', 'sha2', 'sha3', 'sha4', 'sha5'];
  const q1 = computeShuffledQueue(shas, 42, 'sha3');
  const q2 = computeShuffledQueue(shas, 42, 'sha3');
  assert.deepEqual(q1, q2);
  assert.equal(q1[0], 'sha3');

  const pl = {
    id: 'pl-nav',
    name: 'Nav',
    trackSha256s: ['t1', 't2'],
    totalDurationSec: 200,
    createdAt: 1,
    updatedAt: 1,
  };

  assert.equal(
    resolveNextTrackSha256({
      playlist: pl,
      currentSha: 't2',
      direction: 1,
      shuffle: false,
      shuffleSeed: 1,
      loop: 'one',
      autoAdvance: true,
    }).nextSha,
    't2',
  );
  assert.equal(
    resolveNextTrackSha256({
      playlist: pl,
      currentSha: 't2',
      direction: 1,
      shuffle: false,
      shuffleSeed: 1,
      loop: 'all',
      autoAdvance: true,
    }).nextSha,
    't1',
  );
  assert.equal(
    resolveNextTrackSha256({
      playlist: pl,
      currentSha: 't2',
      direction: 1,
      shuffle: false,
      shuffleSeed: 1,
      loop: 'off',
      autoAdvance: true,
    }).shouldStop,
    true,
  );

  const bins = new Uint8Array(128).fill(255);
  const bands = sampleAnalyserBeatBands(bins);
  assert.equal(bands.bassEnergy01, 1);
  assert.equal(bands.trebleEnergy01, 1);
});

test('P9.7: Lossless v8 -> v9 save migration & metadata-only musicAudio persistence', () => {
  const v8Save = {
    schemaVersion: 8,
    slotId: 1,
    colonyName: 'Aurelia Prime',
    seed: 'SIM-0202-MZWR-0XM0-1QH2-20X7',
    savedAt: Date.now(),
    totalPlaySeconds: 120,
    resources: { regolith: '50', alloy: '20', energy: '15', biogel: '10', starlight: '2' },
    totalHarvested: { regolith: '50', alloy: '20', energy: '15', biogel: '10', starlight: '2' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(1),
    metaUpgradeLevels: {},
    sprintsCompleted: 0,
    unlockedTabs: ['build'],
    settings: createDefaultSettings(),
    roguelite: createDefaultRoguelitePersistState(),
  };

  const migrated = migrateSave(v8Save);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.ok(CURRENT_SCHEMA_VERSION >= 9);
  assert.deepEqual(migrated.musicAudio.volumes, createDefaultMusicAudioState().volumes);
  assert.equal(migrated.musicAudio.playlists.length, 0);
});
