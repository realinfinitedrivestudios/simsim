import { useEffect, useRef } from 'react';
import { Disc3, Pause, Play, SkipForward } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { simBus } from '../../services/simBus';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

const MOOD_LABEL: Record<string, string> = {
  explore: MICROCOPY.music.moodExplore,
  build: MICROCOPY.music.moodBuild,
  twilight: MICROCOPY.music.moodTwilight,
  sprint: MICROCOPY.music.moodSprint,
};

/**
 * Slim top-right Audio/Music HUD Pill nested cleanly beside utility keycaps.
 * Collapses gracefully on 390px mobile viewports so zero overflow occurs and 75%+ 3D viewport stays open.
 */
export function MiniMusicPill() {
  const playbackState = useSimStore((s) => s.settings.musicAudio.playbackState);
  const soundtrackSource = useSimStore((s) => s.settings.musicAudio.soundtrackSource);
  const activeMood = useSimStore((s) => s.settings.musicAudio.activeMood);
  const activeTrackSha256 = useSimStore((s) => s.settings.musicAudio.activeTrackSha256);
  const trackLibrary = useSimStore((s) => s.settings.musicAudio.trackLibrary);
  const reducedMotion = useSimStore((s) => s.settings.settings.reducedMotion);
  const activeDrawer = useSimStore((s) => s.ui.activeDrawer);

  const togglePlayPause = useSimStore((s) => s.settings.toggleMusicPlayPause);
  const nextTrack = useSimStore((s) => s.settings.nextMusicTrack);
  const openDrawer = useSimStore((s) => s.ui.openDrawer);

  const bar1Ref = useRef<HTMLSpanElement>(null);
  const bar2Ref = useRef<HTMLSpanElement>(null);
  const bar3Ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const applyBars = (bass: number, treble: number) => {
      if (reducedMotion || playbackState !== 'playing') {
        if (bar1Ref.current) bar1Ref.current.style.transform = 'scaleY(0.35)';
        if (bar2Ref.current) bar2Ref.current.style.transform = 'scaleY(0.55)';
        if (bar3Ref.current) bar3Ref.current.style.transform = 'scaleY(0.4)';
        return;
      }
      const b1 = Math.max(0.28, Math.min(1, 0.32 + bass * 0.68));
      const b2 = Math.max(0.32, Math.min(1, 0.4 + (bass * 0.45 + treble * 0.45)));
      const b3 = Math.max(0.26, Math.min(1, 0.3 + treble * 0.7));
      if (bar1Ref.current) bar1Ref.current.style.transform = `scaleY(${b1.toFixed(2)})`;
      if (bar2Ref.current) bar2Ref.current.style.transform = `scaleY(${b2.toFixed(2)})`;
      if (bar3Ref.current) bar3Ref.current.style.transform = `scaleY(${b3.toFixed(2)})`;
    };

    applyBars(0, 0);
    return simBus.on('PLAYLIST_BEAT_TICK', ({ bassEnergy01, trebleEnergy01 }) => {
      applyBars(bassEnergy01, trebleEnergy01);
    });
  }, [playbackState, reducedMotion]);

  const isPlaying = playbackState === 'playing';
  const activeTrack = activeTrackSha256 ? trackLibrary[activeTrackSha256] : undefined;
  const labelText =
    soundtrackSource === 'playlist' && activeTrack
      ? activeTrack.title
      : `${MOOD_LABEL[activeMood] ?? MICROCOPY.music.moodExplore} · ${MICROCOPY.music.sourceSynth}`;

  return (
    <div
      data-testid="mini-music-pill"
      className="pointer-events-auto flex items-center gap-1 rounded-[var(--radius-keycap)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-hud)] p-1 shadow-md"
    >
      <TactileButton
        variant={isPlaying ? 'primary' : 'ghost'}
        size="icon"
        tabIndex={-1}
        data-testid="mini-music-play-btn"
        className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px]"
        aria-label={isPlaying ? MICROCOPY.music.pause : MICROCOPY.music.play}
        dataTip={MICROCOPY.tooltips.musicPlayPause}
        onClick={(e) => {
          e.currentTarget.blur();
          void togglePlayPause();
        }}
      >
        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </TactileButton>

      <TactileButton
        variant="ghost"
        size="sm"
        tabIndex={-1}
        active={activeDrawer === 'music'}
        data-testid="mini-music-open-btn"
        className="min-h-[38px] max-w-[148px] px-2 sm:min-h-[40px] sm:max-w-[220px] sm:px-2.5"
        aria-label={MICROCOPY.music.title}
        dataTip={MICROCOPY.tooltips.musicTab}
        onClick={(e) => {
          e.currentTarget.blur();
          openDrawer('music');
        }}
      >
        <Disc3 className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-starlight)]" />
        <span className="hidden truncate text-[11px] font-medium text-[var(--color-ink-primary)] sm:inline">
          {labelText}
        </span>
        <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
          <span
            ref={bar1Ref}
            className="h-3 w-0.5 origin-bottom rounded-full bg-[var(--color-accent-cyan)] transition-transform duration-75"
          />
          <span
            ref={bar2Ref}
            className="h-3 w-0.5 origin-bottom rounded-full bg-[var(--color-accent-solar)] transition-transform duration-75"
          />
          <span
            ref={bar3Ref}
            className="h-3 w-0.5 origin-bottom rounded-full bg-[var(--color-accent-bio)] transition-transform duration-75"
          />
        </span>
      </TactileButton>

      {soundtrackSource === 'playlist' && (
        <TactileButton
          variant="ghost"
          size="icon"
          tabIndex={-1}
          data-testid="mini-music-next-btn"
          className="hidden min-h-[38px] min-w-[38px] sm:inline-flex sm:min-h-[40px] sm:min-w-[40px]"
          aria-label={MICROCOPY.music.next}
          dataTip={MICROCOPY.tooltips.musicNext}
          onClick={(e) => {
            e.currentTarget.blur();
            void nextTrack();
          }}
        >
          <SkipForward className="h-3.5 w-3.5" />
        </TactileButton>
      )}
    </div>
  );
}
