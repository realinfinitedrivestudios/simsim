import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderPlus,
  ListMusic,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  ShieldCheck,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { getAudioMixerDiagnostics } from '../../services/audioMixer';
import { MAX_PLAYLISTS, type ImportMusicFileInput } from '../../services/musicPlayerEngine';
import { simBus } from '../../services/simBus';
import { useSimStore } from '../../store/useSimStore';
import type { AudioChannelVolumes, SoundtrackMood } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

type MusicDrawerTab = 'now_playing' | 'playlists' | 'mixer';

const MOODS: readonly { id: SoundtrackMood; label: string }[] = [
  { id: 'explore', label: MICROCOPY.music.moodExplore },
  { id: 'build', label: MICROCOPY.music.moodBuild },
  { id: 'twilight', label: MICROCOPY.music.moodTwilight },
  { id: 'sprint', label: MICROCOPY.music.moodSprint },
];

function formatDurationClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function MusicPlayerDrawer() {
  const [subTab, setSubTab] = useState<MusicDrawerTab>('now_playing');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [beatBarLevel, setBeatBarLevel] = useState({ bass: 0, treble: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const musicAudio = useSimStore((s) => s.settings.musicAudio);
  const currentTrackSec = useSimStore((s) => s.settings.currentTrackSec);
  const lastImportSummary = useSimStore((s) => s.settings.lastMusicImportSummary);
  const reducedMotion = useSimStore((s) => s.settings.settings.reducedMotion);

  const setChannelVolume = useSimStore((s) => s.settings.setChannelVolume);
  const setSoundtrackSource = useSimStore((s) => s.settings.setSoundtrackSource);
  const setSoundtrackMood = useSimStore((s) => s.settings.setSoundtrackMood);
  const setAudioToggles = useSimStore((s) => s.settings.setAudioToggles);
  const createMusicPlaylist = useSimStore((s) => s.settings.createMusicPlaylist);
  const deleteMusicPlaylist = useSimStore((s) => s.settings.deleteMusicPlaylist);
  const selectMusicPlaylist = useSimStore((s) => s.settings.selectMusicPlaylist);
  const importTracksToPlaylist = useSimStore((s) => s.settings.importTracksToPlaylist);
  const removeTrackWithUndo = useSimStore((s) => s.settings.removeTrackFromPlaylistWithUndo);
  const reorderPlaylistTrack = useSimStore((s) => s.settings.reorderPlaylistTrack);
  const playPlaylistTrackAt = useSimStore((s) => s.settings.playPlaylistTrackAt);
  const toggleMusicPlayPause = useSimStore((s) => s.settings.toggleMusicPlayPause);
  const nextMusicTrack = useSimStore((s) => s.settings.nextMusicTrack);
  const prevMusicTrack = useSimStore((s) => s.settings.prevMusicTrack);
  const seekMusicTrack = useSimStore((s) => s.settings.seekMusicTrack);
  const toggleMusicShuffle = useSimStore((s) => s.settings.toggleMusicShuffle);
  const cycleMusicLoop = useSimStore((s) => s.settings.cycleMusicLoop);

  useEffect(() => {
    if (subTab !== 'now_playing') return;
    return simBus.on('PLAYLIST_BEAT_TICK', ({ bassEnergy01, trebleEnergy01 }) => {
      setBeatBarLevel({ bass: bassEnergy01, treble: trebleEnergy01 });
    });
  }, [subTab]);

  const activePlaylist =
    musicAudio.playlists.find((p) => p.id === musicAudio.activePlaylistId) ??
    musicAudio.playlists[0] ??
    null;

  const activeTrack = musicAudio.activeTrackSha256
    ? musicAudio.trackLibrary[musicAudio.activeTrackSha256] ?? null
    : null;

  const isPlaying = musicAudio.playbackState === 'playing';
  const mixerDiag = getAudioMixerDiagnostics();

  const handleFilesSelected = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    let targetPlaylistId = activePlaylist?.id;
    if (!targetPlaylistId) {
      const created = createMusicPlaylist('Colony Mixtape');
      targetPlaylistId = created?.id;
    }
    if (!targetPlaylistId) return;

    const batch: ImportMusicFileInput[] = [];
    for (let i = 0; i < filesList.length; i++) {
      const f = filesList[i];
      if (!f) continue;
      const buf = await f.arrayBuffer();
      batch.push({
        name: f.name,
        buffer: buf,
        mimeType: f.type,
      });
    }
    await importTracksToPlaylist(targetPlaylistId, batch);
  };

  const handleCreatePlaylist = () => {
    const label = newPlaylistName.trim() || `Mixtape ${musicAudio.playlists.length + 1}`;
    const created = createMusicPlaylist(label);
    if (created) {
      setNewPlaylistName('');
      selectMusicPlaylist(created.id);
    }
  };

  const loopLabel =
    musicAudio.loop === 'one'
      ? MICROCOPY.music.loopOne
      : musicAudio.loop === 'all'
        ? MICROCOPY.music.loopAll
        : MICROCOPY.music.loopOff;

  const channelRows: { key: keyof AudioChannelVolumes; label: string }[] = [
    { key: 'master', label: MICROCOPY.music.mixerMaster },
    { key: 'uiSfx', label: MICROCOPY.music.mixerUiSfx },
    { key: 'ambience', label: MICROCOPY.music.mixerAmbience },
    { key: 'creatures', label: MICROCOPY.music.mixerCreatures },
    { key: 'music', label: MICROCOPY.music.mixerMusic },
  ];

  return (
    <div className="space-y-4" data-testid="music-player-drawer">
      {/* 3 Sub-Tabs: Now playing / Playlists (X / 15) / Mixer */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={MICROCOPY.music.title}>
        <TactileButton
          role="tab"
          aria-selected={subTab === 'now_playing'}
          variant={subTab === 'now_playing' ? 'primary' : 'secondary'}
          size="sm"
          data-testid="music-tab-now-playing"
          onClick={(e) => {
            e.currentTarget.blur();
            setSubTab('now_playing');
          }}
        >
          <Music2 className="h-3.5 w-3.5" />
          <span>{MICROCOPY.music.tabNowPlaying}</span>
        </TactileButton>

        <TactileButton
          role="tab"
          aria-selected={subTab === 'playlists'}
          variant={subTab === 'playlists' ? 'primary' : 'secondary'}
          size="sm"
          data-testid="music-tab-playlists"
          onClick={(e) => {
            e.currentTarget.blur();
            setSubTab('playlists');
          }}
        >
          <ListMusic className="h-3.5 w-3.5" />
          <span>
            {MICROCOPY.music.tabPlaylists} ({musicAudio.playlists.length}/{MAX_PLAYLISTS})
          </span>
        </TactileButton>

        <TactileButton
          role="tab"
          aria-selected={subTab === 'mixer'}
          variant={subTab === 'mixer' ? 'primary' : 'secondary'}
          size="sm"
          data-testid="music-tab-mixer"
          onClick={(e) => {
            e.currentTarget.blur();
            setSubTab('mixer');
          }}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>{MICROCOPY.music.tabMixer}</span>
        </TactileButton>
      </div>

      {/* TAB 1: NOW PLAYING & 4-MOOD SOUNDTRACK */}
      {subTab === 'now_playing' && (
        <div className="space-y-3.5">
          {/* Audio Source Toggle: Colony Synth vs My Playlists */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3">
            <span className="text-xs font-semibold text-[var(--color-ink-secondary)]">
              {MICROCOPY.music.sourceLabel}
            </span>
            <div className="flex gap-1.5">
              <TactileButton
                variant={musicAudio.soundtrackSource !== 'playlist' ? 'orbital' : 'secondary'}
                size="sm"
                data-testid="soundtrack-source-synth"
                onClick={() => setSoundtrackSource('synth')}
              >
                <span>{MICROCOPY.music.sourceSynth}</span>
              </TactileButton>
              <TactileButton
                variant={musicAudio.soundtrackSource === 'playlist' ? 'starlight' : 'secondary'}
                size="sm"
                data-testid="soundtrack-source-playlist"
                onClick={() => setSoundtrackSource('playlist')}
              >
                <span>{MICROCOPY.music.sourcePlaylist}</span>
              </TactileButton>
            </div>
          </div>

          {/* Transport Deck */}
          <div className="space-y-3 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-display text-base font-bold text-[var(--color-ink-primary)]">
                  {musicAudio.soundtrackSource === 'playlist'
                    ? activeTrack?.title ?? MICROCOPY.music.emptyTracks
                    : `${MOODS.find((m) => m.id === musicAudio.activeMood)?.label ?? MICROCOPY.music.moodExplore} · ${MICROCOPY.music.sourceSynth}`}
                </div>
                <div className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {musicAudio.soundtrackSource === 'playlist' && activeTrack
                    ? `.${activeTrack.ext.toUpperCase()} · ${formatDurationClock(currentTrackSec)} / ${formatDurationClock(activeTrack.durationSec)}`
                    : musicAudio.manualMoodOverride
                      ? MICROCOPY.music.manualMoodLabel
                      : MICROCOPY.music.autoMoodLabel}
                </div>
              </div>

              {/* Clean level meter bars */}
              <div className="flex h-8 items-end gap-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2 py-1.5">
                {[0.55, 0.9, 0.72, 0.85].map((weight, i) => {
                  const energy = i < 2 ? beatBarLevel.bass : beatBarLevel.treble;
                  const scale =
                    !isPlaying || reducedMotion
                      ? 0.25
                      : Math.max(0.22, Math.min(1, 0.22 + energy * weight));
                  return (
                    <span
                      key={i}
                      className="h-5 w-1 origin-bottom rounded-full bg-[var(--color-accent-cyan)] transition-transform duration-75"
                      style={{ transform: `scaleY(${scale.toFixed(2)})` }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Seek Scrubber for playlist playback */}
            {musicAudio.soundtrackSource === 'playlist' && activeTrack && (
              <label className="block">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.round(activeTrack.durationSec))}
                  step={1}
                  value={Math.min(Math.round(currentTrackSec), Math.round(activeTrack.durationSec))}
                  aria-label="Seek track position"
                  onChange={(e) => seekMusicTrack(Number(e.target.value))}
                  className="w-full accent-[var(--color-accent-starlight)]"
                />
              </label>
            )}

            {/* Playback Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <TactileButton
                  variant="secondary"
                  size="icon"
                  aria-label={MICROCOPY.music.prev}
                  dataTip={MICROCOPY.tooltips.musicPrev}
                  disabled={musicAudio.soundtrackSource !== 'playlist'}
                  onClick={() => void prevMusicTrack()}
                >
                  <SkipBack className="h-4 w-4" />
                </TactileButton>

                <TactileButton
                  variant="primary"
                  size="md"
                  data-testid="music-play-pause-btn"
                  dataTip={MICROCOPY.tooltips.musicPlayPause}
                  onClick={() => void toggleMusicPlayPause()}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? MICROCOPY.music.pause : MICROCOPY.music.play}</span>
                </TactileButton>

                <TactileButton
                  variant="secondary"
                  size="icon"
                  aria-label={MICROCOPY.music.next}
                  dataTip={MICROCOPY.tooltips.musicNext}
                  disabled={musicAudio.soundtrackSource !== 'playlist'}
                  onClick={() => void nextMusicTrack()}
                >
                  <SkipForward className="h-4 w-4" />
                </TactileButton>
              </div>

              <div className="flex items-center gap-1.5">
                <TactileButton
                  variant={musicAudio.shuffle ? 'orbital' : 'ghost'}
                  size="sm"
                  dataTip={MICROCOPY.tooltips.musicShuffle}
                  onClick={() => toggleMusicShuffle()}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.music.shuffle}</span>
                </TactileButton>

                <TactileButton
                  variant={musicAudio.loop !== 'off' ? 'bio' : 'ghost'}
                  size="sm"
                  dataTip={MICROCOPY.tooltips.musicLoop}
                  onClick={() => cycleMusicLoop()}
                >
                  {musicAudio.loop === 'one' ? (
                    <Repeat1 className="h-3.5 w-3.5" />
                  ) : (
                    <Repeat className="h-3.5 w-3.5" />
                  )}
                  <span>{loopLabel}</span>
                </TactileButton>
              </div>
            </div>
          </div>

          {/* 4-Mood Crossfade Selector */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-ink-primary)]">
                {MICROCOPY.music.moodLabel}
              </span>
              <TactileButton
                variant={!musicAudio.manualMoodOverride ? 'bio' : 'secondary'}
                size="sm"
                onClick={() =>
                  setAudioToggles({ manualMoodOverride: !musicAudio.manualMoodOverride })
                }
              >
                <span>
                  {!musicAudio.manualMoodOverride
                    ? MICROCOPY.music.autoMoodLabel
                    : MICROCOPY.music.manualMoodLabel}
                </span>
              </TactileButton>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {MOODS.map((m) => (
                <TactileButton
                  key={m.id}
                  variant={musicAudio.activeMood === m.id ? 'primary' : 'secondary'}
                  size="sm"
                  data-testid={`soundtrack-mood-${m.id}`}
                  onClick={() => {
                    if (musicAudio.soundtrackSource === 'playlist') {
                      setSoundtrackSource('synth');
                    }
                    setSoundtrackMood(m.id, true);
                  }}
                >
                  <span>{m.label}</span>
                </TactileButton>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 15-PLAYLIST DEVICE MUSIC MANAGER */}
      {subTab === 'playlists' && (
        <div className="space-y-3.5" data-testid="music-playlists-panel">
          {/* Create Playlist Row */}
          <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-2.5">
            <input
              type="text"
              maxLength={36}
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder={MICROCOPY.music.newPlaylistPlaceholder}
              aria-label={MICROCOPY.music.newPlaylistPlaceholder}
              data-testid="new-playlist-input"
              className="min-w-0 flex-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent-cyan)] focus:outline-none"
            />
            <TactileButton
              variant="primary"
              size="sm"
              data-testid="create-playlist-btn"
              disabled={musicAudio.playlists.length >= MAX_PLAYLISTS}
              onClick={handleCreatePlaylist}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>{MICROCOPY.music.createPlaylist}</span>
            </TactileButton>
          </div>

          {/* Playlist Picker Strip */}
          {musicAudio.playlists.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-4 text-center text-xs text-[var(--color-ink-secondary)]">
              {MICROCOPY.music.emptyPlaylists}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5" data-testid="playlist-selector-list">
              {musicAudio.playlists.map((pl) => (
                <TactileButton
                  key={pl.id}
                  variant={activePlaylist?.id === pl.id ? 'starlight' : 'secondary'}
                  size="sm"
                  onClick={() => selectMusicPlaylist(pl.id)}
                >
                  <span className="max-w-[120px] truncate">{pl.name}</span>
                  <span className="font-numeric text-[10px] opacity-80">
                    ({pl.trackSha256s.length})
                  </span>
                </TactileButton>
              ))}
            </div>
          )}

          {/* Active Playlist Tracks & Upload Controls */}
          {activePlaylist && (
            <div className="space-y-3 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--color-ink-primary)]">
                    {activePlaylist.name}
                  </h3>
                  <p className="text-[11px] font-numeric text-[var(--color-ink-muted)]">
                    {activePlaylist.trackSha256s.length} / 500 tracks ·{' '}
                    {formatDurationClock(activePlaylist.totalDurationSec)} / 15h 00m
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".mp3,.m4a,.wav,.aac,audio/mpeg,audio/mp4,audio/wav,audio/aac"
                    className="hidden"
                    onChange={(e) => {
                      void handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <TactileButton
                    variant="bio"
                    size="sm"
                    data-testid="add-music-files-btn"
                    dataTip={MICROCOPY.tooltips.musicImport}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{MICROCOPY.music.addTracksBtn}</span>
                  </TactileButton>

                  <TactileButton
                    variant="ghost"
                    size="icon"
                    className="min-h-[38px] min-w-[38px]"
                    aria-label={MICROCOPY.music.deletePlaylist}
                    onClick={() => void deleteMusicPlaylist(activePlaylist.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                  </TactileButton>
                </div>
              </div>

              {lastImportSummary && (
                <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--color-ink-secondary)]">
                  {lastImportSummary}
                </div>
              )}

              {activePlaylist.trackSha256s.length === 0 ? (
                <div className="py-4 text-center text-xs text-[var(--color-ink-muted)]">
                  {MICROCOPY.music.emptyTracks}
                </div>
              ) : (
                <div className="space-y-1.5" data-testid="active-playlist-tracks">
                  {activePlaylist.trackSha256s.map((sha, idx) => {
                    const meta = musicAudio.trackLibrary[sha];
                    const isCurrent =
                      musicAudio.activePlaylistId === activePlaylist.id &&
                      musicAudio.activeTrackSha256 === sha;
                    return (
                      <div
                        key={`${sha}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => void playPlaylistTrackAt(activePlaylist.id, sha)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface-base)] text-[var(--color-accent-starlight)]">
                            {isCurrent && isPlaying ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                              {meta?.title ?? sha.slice(0, 12)}
                            </div>
                            <div className="text-[10px] font-numeric text-[var(--color-ink-muted)]">
                              .{meta?.ext.toUpperCase() ?? 'AUDIO'} ·{' '}
                              {formatDurationClock(meta?.durationSec ?? 0)}
                            </div>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <TactileButton
                            variant="ghost"
                            size="icon"
                            className="min-h-[34px] min-w-[34px]"
                            disabled={idx === 0}
                            aria-label={MICROCOPY.tooltips.musicMoveUp}
                            dataTip={MICROCOPY.tooltips.musicMoveUp}
                            onClick={() => reorderPlaylistTrack(activePlaylist.id, idx, idx - 1)}
                          >
                            <ArrowUp className="h-3 w-3" />
                          </TactileButton>
                          <TactileButton
                            variant="ghost"
                            size="icon"
                            className="min-h-[34px] min-w-[34px]"
                            disabled={idx === activePlaylist.trackSha256s.length - 1}
                            aria-label={MICROCOPY.tooltips.musicMoveDown}
                            dataTip={MICROCOPY.tooltips.musicMoveDown}
                            onClick={() => reorderPlaylistTrack(activePlaylist.id, idx, idx + 1)}
                          >
                            <ArrowDown className="h-3 w-3" />
                          </TactileButton>
                          <TactileButton
                            variant="ghost"
                            size="icon"
                            className="min-h-[34px] min-w-[34px]"
                            aria-label={MICROCOPY.tooltips.musicRemoveTrack}
                            dataTip={MICROCOPY.tooltips.musicRemoveTrack}
                            onClick={() => removeTrackWithUndo(activePlaylist.id, idx)}
                          >
                            <Trash2 className="h-3 w-3 text-[var(--color-accent-danger)]" />
                          </TactileButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-[var(--color-ink-muted)]">{MICROCOPY.music.capsHint}</p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 5-CHANNEL MIXER & SAFETY LIMITER */}
      {subTab === 'mixer' && (
        <div className="space-y-3.5" data-testid="music-mixer-panel">
          <div className="space-y-3 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            {channelRows.map((row) => (
              <label key={row.key} className="block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--color-ink-primary)]">{row.label}</span>
                  <span className="font-numeric text-[var(--color-ink-secondary)]">
                    {Math.round((musicAudio.volumes[row.key] ?? 0) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={musicAudio.volumes[row.key]}
                  data-testid={`mixer-slider-${row.key}`}
                  onChange={(e) => setChannelVolume(row.key, Number(e.target.value))}
                  className="mt-1 w-full accent-[var(--color-accent-cyan)]"
                />
              </label>
            ))}
          </div>

          <div className="space-y-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--color-ink-primary)]">
                {MICROCOPY.music.duckingToggle}
              </span>
              <TactileButton
                variant={musicAudio.duckingEnabled ? 'bio' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={musicAudio.duckingEnabled}
                onClick={() => setAudioToggles({ duckingEnabled: !musicAudio.duckingEnabled })}
              >
                <span>{musicAudio.duckingEnabled ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--color-ink-primary)]">
                {MICROCOPY.music.beatPulseToggle}
              </span>
              <TactileButton
                variant={musicAudio.beatPulseEnabled ? 'orbital' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={musicAudio.beatPulseEnabled}
                onClick={() => setAudioToggles({ beatPulseEnabled: !musicAudio.beatPulseEnabled })}
              >
                <span>{musicAudio.beatPulseEnabled ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--color-ink-primary)]">
                {MICROCOPY.music.focusToggle}
              </span>
              <TactileButton
                variant={musicAudio.nonExclusiveAudioFocus ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={musicAudio.nonExclusiveAudioFocus}
                onClick={() =>
                  setAudioToggles({ nonExclusiveAudioFocus: !musicAudio.nonExclusiveAudioFocus })
                }
              >
                <span>{musicAudio.nonExclusiveAudioFocus ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>

            <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 text-[11px] text-[var(--color-ink-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-bio)]" />
              <span>
                {MICROCOPY.music.limiterNote} ({mixerDiag.buses.length} buses · threshold{' '}
                {mixerDiag.limiterSpec.threshold} dB)
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
