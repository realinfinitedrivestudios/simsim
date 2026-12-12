import { MICROCOPY } from '../../data/microcopy';
import { audioEngine } from '../../services/audioEngine';
import { setMixerConfig, setMixerToggles } from '../../services/audioMixer';
import {
  resolveAdaptiveSoundtrackMood,
  resumeSoundtrackSynth,
  startOrCrossfadeSoundtrackMood,
  stopSoundtrackSynth,
} from '../../services/defaultSoundtrackSynth';
import {
  createPlaylistObject,
  importFilesIntoPlaylist,
  pausePlaylistAudioElement,
  playPlaylistTrackBinary,
  pruneOrphanMusicTracks,
  recomputePlaylistDuration,
  resolveNextTrackSha256,
  seekPlaylistAudioElement,
  setPlaylistPlaybackCallbacks,
  stopPlaylistAudioElement,
  syncBeatPulseSampler,
  type ImportMusicFileInput,
} from '../../services/musicPlayerEngine';
import {
  cancelAllColonyNotifications,
  requestOptInNotificationPermission,
} from '../../services/localNotifications';
import { setNativeHapticsEnabled } from '../../services/nativeBridge';
import { saveUserPrefs } from '../../services/saveManager';
import { simBus } from '../../services/simBus';
import { stageUndoDeletion } from '../../services/undoDeleteManager';
import { playUiFoleyCue } from '../../services/uiFoleyBus';
import { rebindAction, resetAllKeybindings } from '../../systems/keybindingManager';
import {
  createDefaultMusicAudioState,
  createDefaultSettings,
  type AudioChannelVolumes,
  type CameraPreset,
  type ColorblindMode,
  type GraphicsQualityPreset,
  type KeybindingAction,
  type LightingMood,
  type MusicAndAudioPersistState,
  type MusicPlaylist,
  type SettingsState,
  type SheetHeightMode,
  type SoundtrackMood,
  type SoundtrackSource,
  type SupportedLocale,
  type TerraformBrushRadius,
  type TerraformTool,
  type TextScale,
  type ThemeMode,
} from '../../types/simContract';
import type { SliceCreator } from '../storeTypes';

export interface SettingsSlice {
  settings: SettingsState;
  musicAudio: MusicAndAudioPersistState;
  currentTrackSec: number;
  lastMusicImportSummary: string | null;
  lastBuildActivitySec: number;
  updateSettings: (patch: Partial<SettingsState>) => void;
  setLightingMood: (mood: LightingMood) => void;
  cycleLightingMood: () => void;
  setQualityPreset: (preset: GraphicsQualityPreset) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setColorblindMode: (mode: ColorblindMode) => void;
  setTextScale: (scale: TextScale) => void;
  setSheetHeightMode: (mode: SheetHeightMode) => void;
  cycleSheetHeightMode: () => void;
  setLocale: (locale: SupportedLocale) => void;
  setConciseTipsMode: (enabled: boolean) => void;
  rebindKeybinding: (action: KeybindingAction, code: string) => { ok: boolean; reason?: string };
  resetKeybindings: () => void;
  toggleMute: () => void;
  toggleShowAllTabs: () => void;
  setNotificationsEnabled: (enabled: boolean) => Promise<boolean>;
  setTerraformTool: (tool: TerraformTool) => void;
  setTerraformBrushRadius: (radius: TerraformBrushRadius) => void;
  hydrateMusicAudio: (music: MusicAndAudioPersistState) => void;
  setChannelVolume: (channel: keyof AudioChannelVolumes, value: number) => void;
  setSoundtrackSource: (source: SoundtrackSource) => void;
  setSoundtrackMood: (mood: SoundtrackMood, isManual?: boolean) => void;
  setAudioToggles: (
    patch: Partial<
      Pick<
        MusicAndAudioPersistState,
        'duckingEnabled' | 'beatPulseEnabled' | 'nonExclusiveAudioFocus' | 'manualMoodOverride'
      >
    >,
  ) => void;
  evaluateAdaptiveSoundtrack: () => void;
  createMusicPlaylist: (name: string) => MusicPlaylist | null;
  deleteMusicPlaylist: (playlistId: string) => Promise<void>;
  selectMusicPlaylist: (playlistId: string | null) => void;
  importTracksToPlaylist: (playlistId: string, files: readonly ImportMusicFileInput[]) => Promise<void>;
  removeTrackFromPlaylistWithUndo: (playlistId: string, index: number) => void;
  reorderPlaylistTrack: (playlistId: string, fromIndex: number, toIndex: number) => void;
  playPlaylistTrackAt: (playlistId: string, sha256: string) => Promise<void>;
  toggleMusicPlayPause: () => Promise<void>;
  nextMusicTrack: (autoAdvance?: boolean) => Promise<void>;
  prevMusicTrack: () => Promise<void>;
  seekMusicTrack: (seconds: number) => void;
  toggleMusicShuffle: () => void;
  cycleMusicLoop: () => void;
}

let callbacksRegistered = false;

export const createSettingsSlice: SliceCreator<SettingsSlice> = (set, get) => {
  const ensureAudioCallbacks = () => {
    if (callbacksRegistered) return;
    callbacksRegistered = true;
    setPlaylistPlaybackCallbacks({
      onEnded: () => {
        void get().settings.nextMusicTrack(true);
      },
      onTimeUpdate: (sec) => {
        set((s) => ({
          settings: {
            ...s.settings,
            currentTrackSec: sec,
          },
        }));
      },
    });
  };

  return {
    settings: createDefaultSettings(),
    musicAudio: createDefaultMusicAudioState(),
    currentTrackSec: 0,
    lastMusicImportSummary: null,
    lastBuildActivitySec: 999,

    updateSettings: (patch) => {
      const next: SettingsState = {
        ...get().settings.settings,
        ...patch,
      };
      const curVol = get().settings.musicAudio.volumes;
      const nextMaster = typeof patch.volume === 'number' ? patch.volume : curVol.master;
      audioEngine.setConfig(next.muted, nextMaster);
      setMixerConfig({ muted: next.muted, master: nextMaster });
      setNativeHapticsEnabled(next.hapticsEnabled);

      set((s) => ({
        settings: {
          ...s.settings,
          settings: { ...next, volume: nextMaster },
          musicAudio: {
            ...s.settings.musicAudio,
            volumes: {
              ...s.settings.musicAudio.volumes,
              master: nextMaster,
            },
          },
        },
      }));
      void saveUserPrefs(next, get().world.activeSlotId);
      if ('lightingMood' in patch) {
        simBus.emit('LIGHTING_MOOD_CHANGED', { mood: next.lightingMood });
      }
      simBus.emit('scene:invalidate');
    },

    setLightingMood: (mood) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ lightingMood: mood });
    },

    cycleLightingMood: () => {
      const order: LightingMood[] = ['auto', 'daylight', 'golden', 'twilight'];
      const cur = get().settings.settings.lightingMood;
      const next = order[(order.indexOf(cur) + 1) % order.length] ?? 'auto';
      get().settings.setLightingMood(next);
    },

    setQualityPreset: (preset) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ qualityPreset: preset });
    },

    setCameraPreset: (preset) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ cameraPreset: preset });
    },

    setThemeMode: (mode) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ themeMode: mode });
    },

    setColorblindMode: (mode) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ colorblindMode: mode });
    },

    setTextScale: (scale) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ textScale: scale });
    },

    setSheetHeightMode: (mode) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ sheetHeightMode: mode });
    },

    cycleSheetHeightMode: () => {
      const order: SheetHeightMode[] = ['peek', 'half', 'full'];
      const cur = get().settings.settings.sheetHeightMode;
      const next = order[(order.indexOf(cur) + 1) % order.length] ?? 'half';
      get().settings.setSheetHeightMode(next);
    },

    setLocale: (locale) => {
      playUiFoleyCue('key_down');
      if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
        document.documentElement.dataset.locale = locale;
      }
      get().settings.updateSettings({ locale });
    },

    setConciseTipsMode: (enabled) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ conciseTipsMode: enabled });
    },

    rebindKeybinding: (action, code) => {
      const res = rebindAction(get().settings.settings.keybindings, action, code);
      if (!res.ok) {
        playUiFoleyCue('error_soft');
        if (res.reason) get().ui.pushToast(res.reason, 'warning');
        return { ok: false, reason: res.reason };
      }
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ keybindings: res.nextBindings });
      if (res.swappedAction) {
        get().ui.pushToast('Updated shortcut and swapped conflict cleanly', 'neutral');
      }
      return { ok: true };
    },

    resetKeybindings: () => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ keybindings: resetAllKeybindings() });
      get().ui.pushToast('Keyboard shortcuts restored to defaults', 'success');
    },

    toggleMute: () => {
      const current = get().settings.settings;
      const nextMuted = !current.muted;
      get().settings.updateSettings({ muted: nextMuted });
      if (!nextMuted) {
        playUiFoleyCue('key_down');
      }
    },

    toggleShowAllTabs: () => {
      const current = get().settings.settings;
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ showAllTabs: !current.showAllTabs });
    },

    setNotificationsEnabled: async (enabled) => {
      playUiFoleyCue('key_down');
      if (!enabled) {
        await cancelAllColonyNotifications();
        get().settings.updateSettings({ notificationsEnabled: false });
        get().ui.pushToast(MICROCOPY.notices.remindersDisabled, 'neutral');
        return false;
      }

      const perm = await requestOptInNotificationPermission();
      if (!perm.granted) {
        get().settings.updateSettings({ notificationsEnabled: false });
        get().ui.pushToast(MICROCOPY.notices.remindersDenied, 'warning');
        return false;
      }

      get().settings.updateSettings({ notificationsEnabled: true });
      get().ui.pushToast(MICROCOPY.notices.remindersEnabled, 'success');
      return true;
    },

    setTerraformTool: (tool) => {
      playUiFoleyCue('key_down');
      const next: SettingsState = {
        ...get().settings.settings,
        activeTerraformTool: tool,
      };
      set((s) => ({
        settings: {
          ...s.settings,
          settings: next,
          lastBuildActivitySec: tool !== 'none' ? 0 : s.settings.lastBuildActivitySec,
        },
        world: {
          ...s.world,
          flattenMode: tool !== 'none',
          placementType: tool !== 'none' ? null : s.world.placementType,
          selectedBuildingId: tool !== 'none' ? null : s.world.selectedBuildingId,
        },
        ui: {
          ...s.ui,
          activeDrawer: tool !== 'none' ? 'none' : s.ui.activeDrawer,
        },
      }));
      simBus.emit('scene:invalidate');
    },

    setTerraformBrushRadius: (radius) => {
      playUiFoleyCue('key_down');
      get().settings.updateSettings({ terraformBrushRadius: radius });
      simBus.emit('scene:invalidate');
    },

    hydrateMusicAudio: (music) => {
      const hydrated: MusicAndAudioPersistState = {
        ...music,
        playbackState: 'stopped',
      };
      setMixerConfig({
        muted: get().settings.settings.muted,
        master: hydrated.volumes.master,
        uiSfx: hydrated.volumes.uiSfx,
        ambience: hydrated.volumes.ambience,
        creatures: hydrated.volumes.creatures,
        music: hydrated.volumes.music,
      });
      setMixerToggles({
        duckingEnabled: hydrated.duckingEnabled,
        nonExclusiveAudioFocus: hydrated.nonExclusiveAudioFocus,
      });
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: hydrated,
          currentTrackSec: 0,
        },
      }));
    },

    setChannelVolume: (channel, value) => {
      const clamped = Math.max(0, Math.min(1, value));
      const nextVol = {
        ...get().settings.musicAudio.volumes,
        [channel]: clamped,
      };
      setMixerConfig({
        master: nextVol.master,
        uiSfx: nextVol.uiSfx,
        ambience: nextVol.ambience,
        creatures: nextVol.creatures,
        music: nextVol.music,
      });
      if (channel === 'master') {
        audioEngine.setConfig(get().settings.settings.muted, clamped);
      }
      set((s) => ({
        settings: {
          ...s.settings,
          settings:
            channel === 'master' ? { ...s.settings.settings, volume: clamped } : s.settings.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            volumes: nextVol,
          },
        },
      }));
    },

    setSoundtrackSource: (source) => {
      playUiFoleyCue('key_down');
      const ma = get().settings.musicAudio;
      if (source === 'synth') {
        stopPlaylistAudioElement();
        if (ma.playbackState === 'playing') {
          void startOrCrossfadeSoundtrackMood(ma.activeMood, 'synth');
        }
      } else if (source === 'off') {
        stopSoundtrackSynth();
        stopPlaylistAudioElement();
      } else if (source === 'playlist') {
        stopSoundtrackSynth();
      }
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            soundtrackSource: source,
            playbackState: source === 'off' ? 'stopped' : s.settings.musicAudio.playbackState,
          },
        },
      }));
    },

    setSoundtrackMood: (mood, isManual = true) => {
      const ma = get().settings.musicAudio;
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            activeMood: mood,
            manualMoodOverride: isManual ? true : s.settings.musicAudio.manualMoodOverride,
          },
        },
      }));
      if (ma.soundtrackSource === 'synth' && ma.playbackState === 'playing') {
        void startOrCrossfadeSoundtrackMood(mood, 'synth');
      }
    },

    setAudioToggles: (patch) => {
      playUiFoleyCue('key_down');
      const prev = get().settings.musicAudio;
      const next = { ...prev, ...patch };
      setMixerToggles({
        duckingEnabled: next.duckingEnabled,
        nonExclusiveAudioFocus: next.nonExclusiveAudioFocus,
      });
      syncBeatPulseSampler(
        next.playbackState === 'playing',
        next.soundtrackSource,
        next.beatPulseEnabled,
      );
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: next,
        },
      }));
    },

    evaluateAdaptiveSoundtrack: () => {
      const state = get();
      const ma = state.settings.musicAudio;
      if (ma.soundtrackSource !== 'synth' || ma.manualMoodOverride) return;

      const isPlacingOrTerraforming =
        Boolean(state.world.placementType) ||
        Boolean(state.world.placementCatalogId) ||
        Boolean(state.world.activeStampId) ||
        state.settings.settings.activeTerraformTool !== 'none';

      const targetMood = resolveAdaptiveSoundtrackMood({
        combatActive: state.sprint.combat.active,
        sprintActive: state.sprint.sprint.active,
        weatherState: state.world.weatherState,
        isPlacingOrTerraforming,
        recentBuildSec: state.settings.lastBuildActivitySec,
      });

      if (targetMood !== ma.activeMood) {
        set((s) => ({
          settings: {
            ...s.settings,
            musicAudio: {
              ...s.settings.musicAudio,
              activeMood: targetMood,
            },
          },
        }));
        if (ma.playbackState === 'playing') {
          void startOrCrossfadeSoundtrackMood(targetMood, 'synth');
        }
      }
    },

    createMusicPlaylist: (name) => {
      const ma = get().settings.musicAudio;
      const res = createPlaylistObject(ma.playlists, name);
      if (!res.ok) {
        playUiFoleyCue('error_soft');
        get().ui.pushToast(MICROCOPY.notices.musicPlaylistLimit, 'warning');
        return null;
      }
      playUiFoleyCue('craft_complete');
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            playlists: [...s.settings.musicAudio.playlists, res.playlist],
            activePlaylistId: s.settings.musicAudio.activePlaylistId ?? res.playlist.id,
          },
        },
      }));
      return res.playlist;
    },

    deleteMusicPlaylist: async (playlistId) => {
      const ma = get().settings.musicAudio;
      const remaining = ma.playlists.filter((p) => p.id !== playlistId);
      const { nextTrackLibrary } = await pruneOrphanMusicTracks(remaining, ma.trackLibrary);
      const nextActivePlaylistId =
        ma.activePlaylistId === playlistId ? remaining[0]?.id ?? null : ma.activePlaylistId;

      if (ma.activePlaylistId === playlistId && ma.soundtrackSource === 'playlist') {
        stopPlaylistAudioElement();
      }

      playUiFoleyCue('build_dismantle');
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            playlists: remaining,
            trackLibrary: nextTrackLibrary,
            activePlaylistId: nextActivePlaylistId,
            activeTrackSha256:
              ma.activePlaylistId === playlistId ? null : s.settings.musicAudio.activeTrackSha256,
            playbackState:
              ma.activePlaylistId === playlistId ? 'stopped' : s.settings.musicAudio.playbackState,
          },
        },
      }));
    },

    selectMusicPlaylist: (playlistId) => {
      playUiFoleyCue('key_down');
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            activePlaylistId: playlistId,
          },
        },
      }));
    },

    importTracksToPlaylist: async (playlistId, files) => {
      const ma = get().settings.musicAudio;
      const target = ma.playlists.find((p) => p.id === playlistId);
      if (!target) return;

      const res = await importFilesIntoPlaylist(target, ma.trackLibrary, files);
      const nextPlaylists = ma.playlists.map((p) =>
        p.id === playlistId ? res.nextPlaylist : p,
      );

      const parts: string[] = [];
      if (res.addedCount > 0) {
        parts.push(`Added ${res.addedCount} ${res.addedCount === 1 ? 'track' : 'tracks'}`);
      }
      if (res.deduplicatedCount > 0) parts.push(`Deduplicated ${res.deduplicatedCount}`);
      if (res.rejectedCount > 0) parts.push(`Rejected ${res.rejectedCount}`);
      if (res.skippedForCapCount > 0) parts.push(`Skipped ${res.skippedForCapCount} at cap`);
      const summary = parts.join(' · ') || 'No valid tracks added';

      if (res.rejectedReasons.some((r) => r.includes('OGG'))) {
        get().ui.pushToast(MICROCOPY.notices.musicOggBlocked, 'warning');
      } else if (res.addedCount > 0) {
        playUiFoleyCue('discovery_log');
        get().ui.pushToast(`${MICROCOPY.notices.musicAdded}: ${res.addedCount}`, 'success');
      } else if (res.capReachedReason) {
        playUiFoleyCue('error_soft');
        get().ui.pushToast(res.capReachedReason, 'warning');
      }

      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            playlists: nextPlaylists,
            trackLibrary: res.nextTrackLibrary,
            activeTrackSha256:
              s.settings.musicAudio.activeTrackSha256 ?? res.nextPlaylist.trackSha256s[0] ?? null,
          },
          lastMusicImportSummary: summary,
        },
      }));
    },

    removeTrackFromPlaylistWithUndo: (playlistId, index) => {
      const ma = get().settings.musicAudio;
      const pl = ma.playlists.find((p) => p.id === playlistId);
      if (!pl || index < 0 || index >= pl.trackSha256s.length) return;
      const sha256 = pl.trackSha256s[index]!;
      const title = ma.trackLibrary[sha256]?.title ?? 'Track';

      const nextShas = pl.trackSha256s.filter((_, i) => i !== index);
      const updatedPlaylist = recomputePlaylistDuration(
        { ...pl, trackSha256s: nextShas, updatedAt: Date.now() },
        ma.trackLibrary,
      );
      const nextPlaylists = ma.playlists.map((p) =>
        p.id === playlistId ? updatedPlaylist : p,
      );

      playUiFoleyCue('build_dismantle');
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            playlists: nextPlaylists,
          },
        },
      }));

      const staged = stageUndoDeletion(
        {
          kind: 'music_track',
          playlistId,
          sha256,
          index,
        },
        `${MICROCOPY.notices.musicTrackRemoved} (${title})`,
        () => new Set(),
        () => {
          const latest = get().settings.musicAudio;
          void pruneOrphanMusicTracks(latest.playlists, latest.trackLibrary).then(
            ({ nextTrackLibrary }) => {
              set((s) => ({
                settings: {
                  ...s.settings,
                  musicAudio: {
                    ...s.settings.musicAudio,
                    trackLibrary: nextTrackLibrary,
                  },
                },
              }));
            },
          );
          if (get().ui.pendingUndo?.token === staged.token) {
            get().ui.clearPendingUndo();
          }
        },
      );
      get().ui.setPendingUndo({ token: staged.token, label: staged.label });
    },

    reorderPlaylistTrack: (playlistId, fromIndex, toIndex) => {
      const ma = get().settings.musicAudio;
      const pl = ma.playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= pl.trackSha256s.length ||
        toIndex >= pl.trackSha256s.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const nextShas = [...pl.trackSha256s];
      const [moved] = nextShas.splice(fromIndex, 1);
      if (!moved) return;
      nextShas.splice(toIndex, 0, moved);
      const nextPlaylists = ma.playlists.map((p) =>
        p.id === playlistId ? { ...p, trackSha256s: nextShas, updatedAt: Date.now() } : p,
      );
      playUiFoleyCue('key_down');
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            playlists: nextPlaylists,
          },
        },
      }));
    },

    playPlaylistTrackAt: async (playlistId, sha256) => {
      ensureAudioCallbacks();
      const ma = get().settings.musicAudio;
      const meta = ma.trackLibrary[sha256];
      if (!meta) return;

      stopSoundtrackSynth();
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            soundtrackSource: 'playlist',
            activePlaylistId: playlistId,
            activeTrackSha256: sha256,
            playbackState: 'playing',
          },
          currentTrackSec: 0,
        },
      }));

      await playPlaylistTrackBinary(meta, ma.beatPulseEnabled);
      playUiFoleyCue('playlist_skip');
    },

    toggleMusicPlayPause: async () => {
      ensureAudioCallbacks();
      const ma = get().settings.musicAudio;

      if (ma.soundtrackSource === 'off') {
        set((s) => ({
          settings: {
            ...s.settings,
            musicAudio: {
              ...s.settings.musicAudio,
              soundtrackSource: 'synth',
              playbackState: 'playing',
            },
          },
        }));
        await resumeSoundtrackSynth(ma.activeMood);
        return;
      }

      if (ma.soundtrackSource === 'synth') {
        if (ma.playbackState === 'playing') {
          stopSoundtrackSynth();
          set((s) => ({
            settings: {
              ...s.settings,
              musicAudio: { ...s.settings.musicAudio, playbackState: 'paused' },
            },
          }));
        } else {
          set((s) => ({
            settings: {
              ...s.settings,
              musicAudio: { ...s.settings.musicAudio, playbackState: 'playing' },
            },
          }));
          await resumeSoundtrackSynth(ma.activeMood);
        }
        return;
      }

      const activePl =
        ma.playlists.find((p) => p.id === ma.activePlaylistId) ?? ma.playlists[0] ?? null;
      if (!activePl || activePl.trackSha256s.length === 0) {
        playUiFoleyCue('error_soft');
        return;
      }

      if (ma.playbackState === 'playing') {
        pausePlaylistAudioElement();
        set((s) => ({
          settings: {
            ...s.settings,
            musicAudio: { ...s.settings.musicAudio, playbackState: 'paused' },
          },
        }));
      } else {
        const targetSha =
          ma.activeTrackSha256 && activePl.trackSha256s.includes(ma.activeTrackSha256)
            ? ma.activeTrackSha256
            : activePl.trackSha256s[0]!;
        await get().settings.playPlaylistTrackAt(activePl.id, targetSha);
      }
    },

    nextMusicTrack: async (autoAdvance = false) => {
      ensureAudioCallbacks();
      const ma = get().settings.musicAudio;
      const activePl =
        ma.playlists.find((p) => p.id === ma.activePlaylistId) ?? ma.playlists[0] ?? null;
      const res = resolveNextTrackSha256({
        playlist: activePl,
        currentSha: ma.activeTrackSha256,
        direction: 1,
        shuffle: ma.shuffle,
        shuffleSeed: ma.shuffleSeed,
        loop: ma.loop,
        autoAdvance,
      });

      if (res.shouldStop || !res.nextSha || !activePl) {
        stopPlaylistAudioElement();
        set((s) => ({
          settings: {
            ...s.settings,
            musicAudio: { ...s.settings.musicAudio, playbackState: 'stopped' },
            currentTrackSec: 0,
          },
        }));
        return;
      }

      await get().settings.playPlaylistTrackAt(activePl.id, res.nextSha);
    },

    prevMusicTrack: async () => {
      ensureAudioCallbacks();
      const ma = get().settings.musicAudio;
      const activePl =
        ma.playlists.find((p) => p.id === ma.activePlaylistId) ?? ma.playlists[0] ?? null;
      const res = resolveNextTrackSha256({
        playlist: activePl,
        currentSha: ma.activeTrackSha256,
        direction: -1,
        shuffle: ma.shuffle,
        shuffleSeed: ma.shuffleSeed,
        loop: ma.loop,
        autoAdvance: false,
      });
      if (res.nextSha && activePl) {
        await get().settings.playPlaylistTrackAt(activePl.id, res.nextSha);
      }
    },

    seekMusicTrack: (seconds) => {
      seekPlaylistAudioElement(seconds);
      set((s) => ({
        settings: {
          ...s.settings,
          currentTrackSec: Math.max(0, seconds),
        },
      }));
    },

    toggleMusicShuffle: () => {
      playUiFoleyCue('key_down');
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            shuffle: !s.settings.musicAudio.shuffle,
            shuffleSeed: s.settings.musicAudio.shuffleSeed + 1,
          },
        },
      }));
    },

    cycleMusicLoop: () => {
      playUiFoleyCue('key_down');
      const order: MusicAndAudioPersistState['loop'][] = ['off', 'all', 'one'];
      const cur = get().settings.musicAudio.loop;
      const next = order[(order.indexOf(cur) + 1) % order.length] ?? 'all';
      set((s) => ({
        settings: {
          ...s.settings,
          musicAudio: {
            ...s.settings.musicAudio,
            loop: next,
          },
        },
      }));
    },
  };
};
