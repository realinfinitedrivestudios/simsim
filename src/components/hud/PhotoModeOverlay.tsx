import { useEffect, useState } from 'react';
import { Camera, Compass, Eye, EyeOff, Sun, X } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { capturePhotoDataUrl } from '../../scene/SimCanvas';
import { shareOrDownloadFile } from '../../services/nativeBridge';
import { playUiFoleyCue } from '../../services/uiFoleyBus';
import { simBus } from '../../services/simBus';
import { useSimStore } from '../../store/useSimStore';
import type { CameraPreset, LightingMood } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

const MOOD_LABELS: Record<LightingMood, string> = {
  auto: MICROCOPY.photo.moodAuto,
  daylight: MICROCOPY.photo.moodDaylight,
  golden: MICROCOPY.photo.moodGolden,
  twilight: MICROCOPY.photo.moodTwilight,
};

const CAMERA_PRESET_BUTTONS: ReadonlyArray<{
  id: CameraPreset;
  label: string;
  tip: string;
  testId: string;
}> = [
  {
    id: 'street',
    label: MICROCOPY.photo.presetStreet,
    tip: MICROCOPY.tooltips.presetStreet,
    testId: 'photo-preset-street',
  },
  {
    id: 'diorama',
    label: MICROCOPY.photo.presetDiorama,
    tip: MICROCOPY.tooltips.presetDiorama,
    testId: 'photo-preset-diorama',
  },
  {
    id: 'overview',
    label: MICROCOPY.photo.presetOverview,
    tip: MICROCOPY.tooltips.presetOverview,
    testId: 'photo-preset-overview',
  },
];

export function PhotoModeOverlay() {
  const phase = useSimStore((s) => s.ui.phase);
  const photoMode = useSimStore((s) => s.ui.photoMode);
  const seed = useSimStore((s) => s.world.activePortalCode);
  const lightingMood = useSimStore((s) => s.settings.settings.lightingMood);
  const cameraPreset = useSimStore((s) => s.settings.settings.cameraPreset);
  const photoFovDeg = useSimStore((s) => s.settings.settings.photoFovDeg);
  const reducedMotion = useSimStore((s) => s.settings.settings.reducedMotion);
  const toasts = useSimStore((s) => s.ui.toasts);

  const togglePhotoMode = useSimStore((s) => s.ui.togglePhotoMode);
  const pushToast = useSimStore((s) => s.ui.pushToast);
  const setCameraPreset = useSimStore((s) => s.settings.setCameraPreset);
  const cycleLightingMood = useSimStore((s) => s.settings.cycleLightingMood);
  const updateSettings = useSimStore((s) => s.settings.updateSettings);

  const [barHidden, setBarHidden] = useState(false);
  const [flashVisible, setFlashVisible] = useState(false);

  useEffect(() => {
    if (!photoMode) {
      setBarHidden(false);
    }
  }, [photoMode]);

  useEffect(() => {
    return simBus.on('PHOTO_CAPTURE_FLASH', () => {
      if (reducedMotion) return;
      setFlashVisible(true);
      window.setTimeout(() => setFlashVisible(false), 180);
    });
  }, [reducedMotion]);

  if (phase !== 'playing' || !photoMode) return null;

  const handleCapturePhoto = () => {
    playUiFoleyCue('key_down');
    simBus.emit('PHOTO_CAPTURE_FLASH');
    const dataUrl = capturePhotoDataUrl();
    if (dataUrl) {
      void shareOrDownloadFile({
        fileName: `simsim-photo-${seed.replace(/[^a-z0-9-]/gi, '').slice(0, 14)}.png`,
        data: dataUrl,
        mimeType: 'image/png',
        shareTitle: 'Sim Sim Photo Snapshot',
      });
      pushToast(MICROCOPY.notices.photoSaved, 'success');
    } else {
      pushToast(MICROCOPY.notices.photoSaved, 'neutral');
    }
  };

  return (
    <div
      data-testid="photo-mode-overlay"
      className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3 sm:p-5"
    >
      {/* Shutter Flash Pulse */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 bg-[var(--color-ink-primary)] transition-opacity duration-200 ${
          flashVisible ? 'opacity-45' : 'opacity-0'
        }`}
      />

      {/* Top Corner Compact Photo Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-primary)] shadow-md">
          <Camera className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.photo.title}</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <TactileButton
            variant="ghost"
            size="sm"
            data-testid="photo-hide-bar-btn"
            dataTip={MICROCOPY.tooltips.hidePhotoBar}
            onClick={() => setBarHidden((v) => !v)}
          >
            {barHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            <span>{barHidden ? MICROCOPY.photo.showBar : MICROCOPY.photo.hideBar}</span>
          </TactileButton>

          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="photo-exit-btn"
            dataTip={MICROCOPY.tooltips.exitPhoto}
            onClick={() => togglePhotoMode(false)}
          >
            <X className="h-4 w-4" />
            <span>{MICROCOPY.photo.exitPhoto}</span>
          </TactileButton>
        </div>
      </div>

      {/* Photo Confirmation Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none mx-auto mt-auto mb-2 flex flex-col items-center gap-1.5"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] shadow-md"
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

      {/* Collapsible Bottom Framing & Lighting Bar */}
      {!barHidden && (
        <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-hud)] p-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* 3 Camera Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {CAMERA_PRESET_BUTTONS.map((p) => (
                <TactileButton
                  key={p.id}
                  variant={cameraPreset === p.id ? 'primary' : 'ghost'}
                  size="sm"
                  active={cameraPreset === p.id}
                  data-testid={p.testId}
                  dataTip={p.tip}
                  onClick={() => setCameraPreset(p.id)}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>{p.label}</span>
                </TactileButton>
              ))}
            </div>

            {/* Lighting Cycle + Snapshot */}
            <div className="flex flex-wrap items-center gap-2">
              <TactileButton
                variant="secondary"
                size="sm"
                data-testid="photo-lighting-btn"
                dataTip={MICROCOPY.tooltips.lightingCycle}
                onClick={() => cycleLightingMood()}
              >
                <Sun className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
                <span>
                  {MICROCOPY.photo.lightingLabel}: {MOOD_LABELS[lightingMood]}
                </span>
              </TactileButton>

              <TactileButton
                variant="primary"
                size="sm"
                data-testid="photo-capture-btn"
                dataTip={MICROCOPY.tooltips.takePhoto}
                onClick={handleCapturePhoto}
              >
                <Camera className="h-4 w-4" />
                <span>{MICROCOPY.photo.takePhoto}</span>
              </TactileButton>
            </div>
          </div>

          {/* Field of View Slider (35° - 70°) */}
          <label className="mt-3 block">
            <div className="flex items-center justify-between text-xs text-[var(--color-ink-secondary)]">
              <span>{MICROCOPY.photo.fovLabel}</span>
              <span className="font-numeric font-semibold text-[var(--color-ink-primary)]">
                {Math.round(photoFovDeg)}°
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={70}
              step={1}
              value={photoFovDeg}
              data-testid="photo-fov-slider"
              data-tip={MICROCOPY.tooltips.photoFov}
              onChange={(e) => updateSettings({ photoFovDeg: Number(e.target.value) })}
              className="mt-1 w-full accent-[var(--color-accent-cyan)]"
            />
          </label>
        </div>
      )}
    </div>
  );
}
