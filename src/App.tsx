import { useEffect } from 'react';
import { BottomSheet } from './components/BottomSheet';
import { CanvasErrorBoundary } from './components/CanvasErrorBoundary';
import { GlobalTooltipLayer } from './components/GlobalTooltipLayer';
import { HudOverlay } from './components/HudOverlay';
import { StatusModals } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { CloudConflictModal } from './components/cloud/CloudConflictModal';
import { CloudSyncModal } from './components/cloud/CloudSyncModal';
import { VisorScannerHud } from './components/discovery/VisorScannerHud';
import { PhotoModeOverlay } from './components/hud/PhotoModeOverlay';
import { ShortcutHelpModal } from './components/hud/ShortcutHelpModal';
import { LiveRegionAnnouncer } from './components/ui/LiveRegionAnnouncer';
import { RelicDraftModal } from './components/sprint/RelicDraftModal';
import { SprintHudOverlay } from './components/sprint/SprintHudOverlay';
import { SprintRecapModal } from './components/sprint/SprintRecapModal';
import { LocalFileLivePreview } from './components/preview/LocalFileLivePreview';
import { SimClock } from './engine/simClock';
import { SimCanvas } from './scene/SimCanvas';
import { audioEngine } from './services/audioEngine';
import { scheduleOfflineCapNotification } from './services/localNotifications';
import {
  type BackButtonStateContext,
  handleAppStateChange,
  registerNativeAppListeners,
  registerNativeLifecycleFlushHandler,
  setNativeHapticsEnabled,
} from './services/nativeBridge';
import { stopDioramaAmbience } from './services/proceduralAudioBio';
import { loadSavedPrefs, saveColonyToSlot } from './services/saveManager';
import { simBus } from './services/simBus';
import { syncWakeLock } from './services/wakeLockManager';
import { registerLocaleReader, t } from './services/i18n';
import { useSimStore } from './store/useSimStore';
import { isTypingTarget, resolveActionForKeyCode } from './systems/keybindingManager';

registerLocaleReader(
  () => useSimStore.getState().settings.settings.locale,
  () => useSimStore.getState().settings.settings.conciseTipsMode,
);

function buildBackContext(): BackButtonStateContext {
  const s = useSimStore.getState();
  return {
    phase: s.ui.phase,
    hasCloudConflict: Boolean(s.ui.pendingCloudConflict),
    cloudSyncModalOpen: s.ui.cloudSyncModalOpen,
    shortcutHelpOpen: s.ui.shortcutHelpOpen,
    activePreviewAssetId: s.ui.activePreviewAssetId,
    hasRunRecap: Boolean(s.sprint.lastRunRecap),
    hasOfflineReceipt: Boolean(s.economy.offlineReceipt),
    photoMode: s.ui.photoMode,
    visorActive: s.ui.visorActive,
    exocraftDriving: s.fleet.exocraftDriving,
    movingBuildingId: s.world.movingBuildingId,
    activeStampId: s.world.activeStampId,
    placementCatalogId: s.world.placementCatalogId,
    placementType: s.world.placementType,
    activeTerraformTool: s.settings.settings.activeTerraformTool,
    flattenMode: s.world.flattenMode,
    activeDrawer: s.ui.activeDrawer,
    focusMode: s.ui.focusMode,
    closeCloudConflict: () => {
      void s.ui.resolveCloudConflictChoice('keep_local');
    },
    closeCloudSyncModal: () => s.ui.closeCloudSyncModal(),
    closeShortcutHelp: () => s.ui.toggleShortcutHelp(false),
    closePreviewCard: () => s.ui.closePreviewCard(),
    closeRunRecap: () => s.sprint.dismissRunRecap(false),
    closeOfflineReceipt: () => s.economy.dismissOfflineReceipt(),
    exitPhotoMode: () => s.ui.togglePhotoMode(false),
    exitVisor: () => s.ui.toggleVisor(false),
    exitExocraft: () => s.fleet.setExocraftDriving(false),
    clearPlacementAndTools: () => {
      s.world.startMoveBuilding(null);
      s.world.setActiveStamp(null);
      s.world.setPlacementCatalogId(null);
      s.world.setPlacementType(null);
      s.settings.setTerraformTool('none');
    },
    closeDrawer: () => s.ui.closeDrawer(),
    exitFocusMode: () => s.ui.toggleFocusMode(false),
    resumeFromPause: () => s.ui.setPhase('playing'),
    showExitPromptToast: (text) => s.ui.pushToast(text || t('notices.pressBackAgain'), 'neutral'),
    onFlushBeforeExit: async () => {
      const latest = useSimStore.getState();
      if (latest.sprint.combat.active) {
        latest.sprint.saveMidRunCheckpointNow();
      }
      const snap = latest.buildSaveSnapshot(latest.world.activeSlotId);
      await saveColonyToSlot(snap);
    },
  };
}

export default function App() {
  const phase = useSimStore((s) => s.ui.phase);
  const themeMode = useSimStore((s) => s.settings.settings.themeMode);
  const highContrastMode = useSimStore((s) => s.settings.settings.highContrastMode);
  const colorblindMode = useSimStore((s) => s.settings.settings.colorblindMode);
  const textScale = useSimStore((s) => s.settings.settings.textScale);
  const wakeLockEnabled = useSimStore((s) => s.settings.settings.wakeLockEnabled);
  const hapticsEnabled = useSimStore((s) => s.settings.settings.hapticsEnabled);
  const locale = useSimStore((s) => s.settings.settings.locale);

  // Sync game state machine to document.body.dataset.state
  useEffect(() => {
    const mapped = phase === 'sprint_summary' ? 'gameover' : phase;
    document.body.dataset.state = mapped;
  }, [phase]);

  // Sync root Theme, High Contrast, Colorblind Palette, Text Scale & Locale attributes
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = themeMode;
    root.dataset.contrast = highContrastMode ? 'high' : 'normal';
    root.dataset.colorblind = colorblindMode;
    root.dataset.textScale = textScale;
    root.lang = locale;
    root.dataset.locale = locale;
  }, [themeMode, highContrastMode, colorblindMode, textScale, locale]);

  // Sync Screen Wake Lock & Native Haptics state
  useEffect(() => {
    void syncWakeLock(phase === 'playing' && wakeLockEnabled);
  }, [phase, wakeLockEnabled]);

  useEffect(() => {
    setNativeHapticsEnabled(hapticsEnabled);
  }, [hapticsEnabled]);

  // Boot audio, hydrate Dexie save slots & prefs, wire Capacitor native lifecycle, and support ?autostart=1
  useEffect(() => {
    audioEngine.init();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      void useSimStore.getState().ui.startPlay(undefined);
    }

    const boot = async () => {
      const store = useSimStore.getState();
      await store.ui.refreshSlots();
      const prefs = await loadSavedPrefs();
      if (prefs) {
        store.settings.updateSettings(prefs.settings);
      }
      store.meta.syncDailyBountiesAndEvent();
    };
    void boot();

    registerNativeLifecycleFlushHandler(async () => {
      const s = useSimStore.getState();
      if (s.sprint.combat.active) {
        s.sprint.saveMidRunCheckpointNow();
      }
      if (s.ui.phase === 'playing' || s.sprint.combat.active) {
        const snap = s.buildSaveSnapshot(s.world.activeSlotId);
        await saveColonyToSlot(snap);
      }
      if (s.settings.settings.notificationsEnabled && s.settings.settings.notifyOnOfflineCap) {
        const capSec = Math.max(60, Math.round(s.economy.unlockedOfflineCapSec || 4 * 3600));
        await scheduleOfflineCapNotification({
          title: 'Colony storage reached offline cap',
          body: `${s.world.colonyName} solar grid is ready to collect.`,
          delaySec: capSec,
          enabled: true,
          categoryEnabled: true,
        });
      }
    });

    const unsubNative = registerNativeAppListeners(buildBackContext);

    const onVisibilityChange = () => {
      void handleAppStateChange(!document.hidden);
    };
    const unsubPlaced = simBus.on('BUILDING_PLACED', () => {
      const s = useSimStore.getState();
      s.meta.recordBountyProgress('place_buildings', 1);
      s.meta.evaluateUnlockChecklist();
    });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubNative();
      registerNativeLifecycleFlushHandler(null);
      unsubPlaced();
      stopDioramaAmbience();
      audioEngine.dispose();
    };
  }, []);

  // Decoupled 60 Hz Glenn Fiedler fixed-timestep accumulator (batched UI commit at ~10 Hz)
  useEffect(() => {
    const clock = new SimClock();
    let pendingSimDt = 0;

    const timerId = window.setInterval(() => {
      if (document.hidden) {
        clock.reset(useSimStore.getState().economy.totalPlaySeconds);
        return;
      }

      const state = useSimStore.getState();
      if (state.ui.phase !== 'playing') {
        clock.reset(state.economy.totalPlaySeconds);
        return;
      }

      clock.advance(performance.now(), (fixedDt) => {
        pendingSimDt += fixedDt;
      });

      if (pendingSimDt >= 0.1) {
        const dtToApply = pendingSimDt;
        pendingSimDt = 0;
        state.stepSimulation(dtToApply);
      }
    }, 50);

    return () => window.clearInterval(timerId);
  }, []);

  // Periodic crash-safe autosave every 30s while playing
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = useSimStore.getState();
      if (s.ui.phase !== 'playing') return;
      const snap = s.buildSaveSnapshot(s.world.activeSlotId);
      void saveColonyToSlot(snap);
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  // Centralized customizable keyboard shortcuts & Escape hierarchy
  useEffect(() => {
    const dismissTopLayer = (s: ReturnType<typeof useSimStore.getState>) => {
      if (s.ui.pendingCloudConflict) {
        void s.ui.resolveCloudConflictChoice('keep_local');
      } else if (s.ui.cloudSyncModalOpen) {
        s.ui.closeCloudSyncModal();
      } else if (s.ui.shortcutHelpOpen) {
        s.ui.toggleShortcutHelp(false);
      } else if (s.ui.activePreviewAssetId) {
        s.ui.closePreviewCard();
      } else if (s.ui.photoMode) {
        s.ui.togglePhotoMode(false);
      } else if (s.ui.phase === 'paused') {
        s.ui.setPhase('playing');
      } else if (s.fleet.exocraftDriving) {
        s.fleet.setExocraftDriving(false);
      } else if (s.ui.visorActive) {
        s.ui.toggleVisor(false);
      } else if (s.world.movingBuildingId) {
        s.world.startMoveBuilding(null);
      } else if (s.world.activeStampId) {
        s.world.setActiveStamp(null);
      } else if (s.world.placementCatalogId) {
        s.world.setPlacementCatalogId(null);
      } else if (s.world.placementType) {
        s.world.setPlacementType(null);
      } else if (s.settings.settings.activeTerraformTool !== 'none' || s.world.flattenMode) {
        s.settings.setTerraformTool('none');
      } else if (s.ui.activeDrawer !== 'none') {
        s.ui.closeDrawer();
      } else if (s.ui.focusMode) {
        s.ui.toggleFocusMode(false);
      } else if (s.ui.phase === 'playing') {
        s.ui.setPhase('paused');
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;

      const s = useSimStore.getState();
      if (s.ui.phase === 'title') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        dismissTopLayer(s);
        return;
      }

      // Support '?' (Shift+Slash or Slash) directly if unmodified or Shift+?
      if (e.key === '?' && s.ui.activeDrawer === 'none') {
        e.preventDefault();
        s.ui.toggleShortcutHelp();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const action = resolveActionForKeyCode(s.settings.settings.keybindings, e.code);
      if (!action) return;

      switch (action) {
        case 'togglePause':
          e.preventDefault();
          dismissTopLayer(s);
          break;
        case 'openShortcuts':
          if (s.ui.activeDrawer === 'none') {
            e.preventDefault();
            s.ui.toggleShortcutHelp();
          }
          break;
        case 'toggleMute':
          e.preventDefault();
          s.settings.toggleMute();
          break;
        case 'toggleFocusMode':
          if (s.ui.phase === 'playing' && s.ui.activeDrawer === 'none') {
            e.preventDefault();
            s.ui.toggleFocusMode();
          }
          break;
        case 'togglePhotoMode':
          if (s.ui.phase === 'playing' && s.ui.activeDrawer === 'none') {
            e.preventDefault();
            s.ui.togglePhotoMode();
          }
          break;
        case 'openBuild':
          if (s.ui.phase === 'playing') {
            e.preventDefault();
            s.ui.openDrawer('build');
          }
          break;
        case 'openSettings':
          if (s.ui.phase === 'playing') {
            e.preventDefault();
            s.ui.openDrawer('settings');
          }
          break;
        case 'cycleSheetHeight':
          if (s.ui.phase === 'playing' && s.ui.activeDrawer !== 'none') {
            e.preventDefault();
            s.settings.cycleSheetHeightMode();
          }
          break;
        case 'toggleVisor':
          if (s.ui.phase === 'playing' && s.ui.activeDrawer === 'none') {
            e.preventDefault();
            s.ui.toggleVisor();
          }
          break;
        case 'openSprint':
          if (
            s.ui.phase === 'playing' &&
            s.ui.activeDrawer === 'none' &&
            (s.settings.settings.showAllTabs || s.meta.unlockedTabs.includes('sprint'))
          ) {
            e.preventDefault();
            s.ui.openDrawer('sprint');
          }
          break;
        case 'rotateLeft':
        case 'rotateRight':
          if (
            s.ui.phase === 'playing' &&
            (s.world.activeStampId || s.world.placementCatalogId || s.world.placementType)
          ) {
            e.preventDefault();
            s.world.rotateStamp90(action === 'rotateRight' ? 1 : -1);
          }
          break;
        case 'tool1':
        case 'tool2':
        case 'tool3':
        case 'tool4':
        case 'tool5':
        case 'tool6': {
          if (
            s.ui.phase === 'playing' &&
            s.ui.activeDrawer === 'none' &&
            (s.settings.settings.showAllTabs || s.meta.unlockedTabs.includes('tools'))
          ) {
            const modeMap = ['mining', 'sculptor', 'visor', 'defense', 'builder', 'extractor'] as const;
            const idx = Number(action.replace('tool', '')) - 1;
            const targetMode = modeMap[idx];
            if (targetMode) {
              e.preventDefault();
              s.fleet.setActiveToolMode(targetMode);
            }
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[var(--color-void)]">
      {/* Single shared 3D R3F Canvas mounted cleanly inside error recovery boundary */}
      <CanvasErrorBoundary>
        <SimCanvas />
      </CanvasErrorBoundary>

      {/* Title Screen -> Playing HUD -> Photo Mode -> Active Combat Sprint HUD -> Bio-Visor -> Bottom Sheets -> Modals */}
      <TitleOverlay />
      <HudOverlay />
      <PhotoModeOverlay />
      <SprintHudOverlay />
      <VisorScannerHud />
      <BottomSheet />
      <ShortcutHelpModal />
      <RelicDraftModal />
      <SprintRecapModal />
      <StatusModals />
      <CloudSyncModal />
      <CloudConflictModal />
      <LocalFileLivePreview />

      {/* Polite Screen Reader Live Region & Root Portal Tooltips */}
      <LiveRegionAnnouncer />
      <GlobalTooltipLayer />
    </main>
  );
}
